// Türkiye ÖKC (yazar kasa) fişleri, akaryakıt fişleri ve e-Arşiv QR kodları için ayrıştırıcı.
// Saf Dart: cihazdan bağımsız test edilebilir. OCR sonucu kesin kabul edilmez;
// kullanıcı kontrol ekranında her alanı görüp düzeltir.

import 'dart:convert';

import '../core/format.dart';

class ParsedReceipt {
  String receiptType = 'expense'; // fuel | expense | other
  String source = 'ocr'; // ocr | qr | manual
  String? vendorName;
  String? vendorTaxNumber;
  String? receiptNumber;
  String? vehiclePlate;
  String? fuelType;
  String? qrPayload;
  String? ocrText;
  DateTime? date; // TR duvar saati
  double? total;
  double? tax;
  double? liters;
  double? unitPrice;

  /// receipt | invoice | slip
  String docKind = 'receipt';

  /// cash | card | mixed (bilinmiyorsa null)
  String? paymentMethod;

  /// Fişin altındaki POS bölümünde yazan banka
  String? bankName;
  String? cardLast4;
  String? approvalCode;

  /// Sunucuya giden "telefonun okuduğu" değerler: personelin elle düzelttiği alanları ayırmak için
  Map<String, dynamic> toOcrFields() => {
        'receipt_type': receiptType,
        'doc_kind': docKind,
        'receipt_number': receiptNumber,
        'vendor_name': vendorName,
        'vendor_tax_number': vendorTaxNumber,
        'vehicle_plate': vehiclePlate,
        'fuel_type': fuelType,
        'fuel_liters': liters,
        'unit_price': unitPrice,
        'receipt_date': date == null ? null : toIsoTr(date!),
        'tax_amount': tax,
        'total_amount': total,
        'payment_method': paymentMethod,
        'bank_name': bankName,
        'card_last4': cardLast4,
        'approval_code': approvalCode,
      };

  /// Kritik alanların bulunma oranı (0–1)
  double get confidence {
    final found = [total, date, receiptNumber, vendorName].where((e) => e != null).length;
    return found / 4;
  }

  /// QR'dan gelen dolu alanlar OCR'ın üzerine yazılır.
  void mergeQr(ParsedReceipt q) {
    vendorTaxNumber = q.vendorTaxNumber ?? vendorTaxNumber;
    receiptNumber = q.receiptNumber ?? receiptNumber;
    date = q.date ?? date;
    total = q.total ?? total;
    tax = q.tax ?? tax;
    qrPayload = q.qrPayload;
    if (q.docKind == 'invoice') docKind = 'invoice';
    if (q.total != null) source = 'qr';
  }
}

const _trMap = {'İ': 'I', 'I': 'I', 'Ş': 'S', 'Ğ': 'G', 'Ü': 'U', 'Ö': 'O', 'Ç': 'C', 'Â': 'A', 'Î': 'I', 'Û': 'U'};

/// Büyük harfe çevir ve Türkçe karakterleri sadeleştir (OCR karışıklıklarını azaltır).
String normalizeTr(String s) {
  final up = s.toUpperCase().replaceAll('̇', '');
  final b = StringBuffer();
  for (final r in up.runes) {
    final ch = String.fromCharCode(r);
    b.write(_trMap[ch] ?? ch);
  }
  return b.toString();
}

/// OCR'ın rakam bölgelerinde yaptığı tipik karıştırmaları düzeltir (normalizeTr sonrası, büyük harf metin).
///  "1.25O,00" → "1.250,00", "2.486, 00" → "2.486,00", "1I5" → "115"
String fixOcrDigits(String l) {
  var s = l;
  // rakam/ayraçtan sonra gelen O ya da ayraçtan önce gelen O → 0
  s = s.replaceAllMapped(RegExp(r'(?<=[\d][.,]?)O|O(?=[.,]\d)'), (_) => '0');
  // iki rakam arasındaki I / L → 1
  s = s.replaceAllMapped(RegExp(r'(?<=\d)[IL](?=\d)'), (_) => '1');
  // ondalık ayraçtan sonra kaçan boşluk: "2.486, 00" / "2.486 ,00"
  s = s.replaceAllMapped(RegExp(r'(\d)\s*([.,])\s+(\d{2})(?!\d)'), (m) => '${m[1]}${m[2]}${m[3]}');
  s = s.replaceAllMapped(RegExp(r'(\d)\s+([.,])(\d{2})(?!\d)'), (m) => '${m[1]}${m[2]}${m[3]}');
  return s;
}

final _amountRe = RegExp(r'(?<![%\d.,])(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})(?![\d%])');

double? _lastAmount(String line) {
  final ms = _amountRe.allMatches(line).toList();
  if (ms.isEmpty) return null;
  return parseAmount(ms.last.group(1)!);
}

final _skipVendor = RegExp(
  r'TESEKKUR|HOSGELDINIZ|HOS GELDINIZ|TARIH|SAAT|FIS|TOPLAM|KDV|MERSIS|TEL|ADRES|WWW|E-ARSIV|BILGI FISI|^\W*$',
);

/// Etiket aramak için: harflerin arasına karışmış rakamları harfe çevirir ("T0PLAM" → "TOPLAM", "GENEL T0PLAM").
/// Tutarlar bu metinden okunmaz.
String _kw(String l) => l
    .replaceAllMapped(RegExp(r'(?<=[A-Z])0|0(?=[A-Z]{2})'), (_) => 'O')
    .replaceAllMapped(RegExp(r'(?<=[A-Z])1(?=[A-Z])'), (_) => 'I')
    .replaceAllMapped(RegExp(r'(?<=[A-Z])5(?=[A-Z])'), (_) => 'S')
    .replaceAll('TOPLAN', 'TOPLAM')
    .replaceAll('TOPIAM', 'TOPLAM')
    .replaceAll('TOPLAH', 'TOPLAM');

/// Satırda yalnızca tutar varsa (etiketsiz "*2.486,00" satırı)
bool _amountOnly(String l) =>
    _amountRe.hasMatch(l) && RegExp(r'[A-Z]').allMatches(l.replaceAll(RegExp(r'\bTL\b'), '')).length < 2;

/// Etiketin satırındaki tutar; yoksa hemen altındaki (veya üstündeki) yalnız-tutar satırı.
/// Dönüş: (tutar, komşu satırdan mı)
(double, bool)? _amountAt(List<String> lines, int i) {
  final own = _lastAmount(lines[i]);
  if (own != null) return (own, false);
  if (i + 1 < lines.length && _amountOnly(lines[i + 1])) return (_lastAmount(lines[i + 1])!, true);
  if (i > 0 && _amountOnly(lines[i - 1])) return (_lastAmount(lines[i - 1])!, true);
  return null;
}

final _taxTotalRe = RegExp(r'TOP\.?\s*KDV|TOPLAM\s*KDV|KDV\s*TOPLAM|HESAPLANAN\s*KDV|KDV\s*TUTARI|TOPLAM\s*VERGI');
final _taxLineRe = RegExp(r'\bKDV\b|^\W*%\s?\d{1,2}\b');

/// KDV: önce "TOPKDV / TOPLAM KDV" etiketli satır; yoksa oranlı KDV satırlarının toplamı.
double? _findTax(List<String> lines) {
  for (var i = 0; i < lines.length; i++) {
    final k = _kw(lines[i]);
    if (_taxTotalRe.hasMatch(k) && !k.contains('DAHIL')) {
      final a = _amountAt(lines, i);
      if (a != null) return a.$1;
    }
  }
  final rated = <double>[];
  double? plain;
  for (var i = 0; i < lines.length; i++) {
    final k = _kw(lines[i]);
    if (!_taxLineRe.hasMatch(k) || k.contains('DAHIL') || k.contains('MATRAH') || RegExp(r'\bTOPLAM\b').hasMatch(k)) continue;
    if (!RegExp(r'\bKDV\b').hasMatch(k) && !RegExp(r'^\W*%').hasMatch(k)) continue;
    final v = _lastAmount(lines[i]);
    if (v == null) continue;
    if (RegExp(r'%\s?\d').hasMatch(k)) {
      rated.add(v);
    } else {
      plain ??= v;
    }
  }
  if (rated.length > 1) return double.parse(rated.fold<double>(0, (s, e) => s + e).toStringAsFixed(2));
  return rated.firstOrNull ?? plain;
}

class _Cand {
  final double v;
  final int line;
  final String label;
  double score;
  _Cand(this.v, this.line, this.label, this.score);
}

/// Toplam etiketleri ve taban puanları. Sıra önemlidir: bir satır ilk uyan etikete sayılır.
final List<(String, RegExp, double)> _totalLabels = [
  ('GENEL TOPLAM', RegExp(r'GENEL\s*TOPLAM|G\.\s?TOPLAM|GENELTOPLAM'), 100),
  ('KDV DAHIL', RegExp(r'KDV\s*DAHIL\s*(?:TOPLAM|TUTAR)|TOPLAM\s*\(?KDV\s*DAHIL'), 96),
  ('ODENECEK', RegExp(r'ODENECEK|ODENMESI\s*GEREKEN'), 95),
  ('TOPLAM TUTAR', RegExp(r'TOPLAM\s*TUTAR|TUTAR\s*TOPLAM'), 92),
  ('TOPLAM', RegExp(r'(?<![A-Z])TOPLAM(?![A-Z])|(?<![A-Z])TOP\.?(?=\s*[*\d])|(?<![A-Z])TOTAL(?![A-Z])'), 90),
  ('NET TUTAR', RegExp(r'NET\s*TUTAR|SATIS\s*TUTARI|(?<![A-Z])TUTAR(?![A-Z])|(?<![A-Z])TUTARI(?![A-Z])'), 72),
  ('KART', RegExp(r'KRED[I1]\s*KART|BANKA\s*KART|(?<![A-Z])KART(?:I)?(?![A-Z])|\bPOS\b|VISA|MASTER|BONUS|MAXIMUM|WORLD|AXESS|PARAF|TEMASSIZ'), 66),
  ('ODENEN', RegExp(r'ODENEN|TAHSIL\s*EDILEN|ALINAN'), 60),
  ('NAKIT', RegExp(r'(?<![A-Z])NAKIT(?![A-Z])'), 56),
];

/// Toplam olamayacak satırlar
final _notTotal = RegExp(
  r'ARA\s*TOP|ARATOP|INDIRIM|ISKONTO|MIKTAR|ADET|LITRE|\bLT\b|BIRIM|MATRAH|USTU|PARA\s*UST|BAKIYE|PUAN|KALAN|TAKSIT\s*TUT|ONCEKI',
);

/// Genel toplamı puanlayarak seçer:
/// - Etiket gücü (GENEL TOPLAM > ÖDENECEK > TOPLAM > TUTAR > KART > NAKİT)
/// - Aynı tutarın başka etiketlerde de geçmesi (TOPLAM = KART ödemesi)
/// - KDV ile uyum (%1, %8, %10, %18, %20 dahil fiyattan hesap), toplam ≥ 5 × KDV
/// - Akaryakıtta litre × birim fiyat ≈ toplam
/// - Nakitte para üstü varsa: nakit − para üstü
double? _pickTotal(List<String> lines, {double? tax, double? liters, double? unitPrice}) {
  final cands = <_Cand>[];
  for (var i = 0; i < lines.length; i++) {
    final k = _kw(lines[i]);
    for (final (label, re, base) in _totalLabels) {
      if (!re.hasMatch(k)) continue;
      if (label != 'KDV DAHIL' && (_notTotal.hasMatch(k) || (label != 'KART' && _taxTotalRe.hasMatch(k)))) break;
      if ((label == 'TOPLAM' || label == 'NET TUTAR') && RegExp(r'\bKDV\b').hasMatch(k)) break;
      if (label == 'KART' && RegExp(r'\bNO\b|\*{3,}|X{4,}|\d{4}\s*\*').hasMatch(k) && _lastAmount(lines[i]) == null) break;
      final a = _amountAt(lines, i);
      if (a == null) break;
      cands.add(_Cand(a.$1, i, label, base - (a.$2 ? 8 : 0)));
      break;
    }
  }

  // Nakit ödemede para üstü: toplam = nakit − para üstü
  for (var i = 0; i < lines.length; i++) {
    final k = _kw(lines[i]);
    if (!RegExp(r'PARA\s*UST|USTU').hasMatch(k)) continue;
    final change = _lastAmount(lines[i]);
    if (change == null) continue;
    for (final c in cands.where((c) => c.label == 'NAKIT').toList()) {
      final net = double.parse((c.v - change).toStringAsFixed(2));
      if (net > 0) {
        c.score -= 30; // verilen nakit, toplam değil
        cands.add(_Cand(net, c.line, 'NAKIT-USTU', 70));
      }
    }
  }

  // Etiket hiç bulunamadıysa: fişin alt yarısındaki en büyük yıldızlı tutar (ÖKC fişlerinde tutarlar "*" ile basılır)
  if (cands.isEmpty) {
    double? best;
    for (var i = lines.length ~/ 2; i < lines.length; i++) {
      if (_notTotal.hasMatch(lines[i]) || RegExp(r'\bKDV\b').hasMatch(lines[i]) || !lines[i].contains('*')) continue;
      final v = _lastAmount(lines[i]);
      if (v != null && (best == null || v > best)) best = v;
    }
    return best;
  }

  bool near(double a, double b) => (a - b).abs() < 0.015;
  for (final c in cands) {
    // aynı tutar başka etiketlerde de varsa güçlenir
    final others = cands.where((o) => o != c && o.label != c.label && near(o.v, c.v)).length;
    c.score += [0, 25, 38, 45][others.clamp(0, 3)];

    if (tax != null && tax > 0) {
      if (c.v <= tax || c.v < tax * 5) {
        c.score -= 80; // KDV toplamdan büyük olamaz; %20'de bile toplam ≥ 6 × KDV
      } else {
        const rates = [0.01, 0.08, 0.10, 0.18, 0.20];
        final exact = rates.any((r) {
          final expected = c.v * r / (1 + r);
          return (expected - tax).abs() <= (0.02 + c.v * 0.0005);
        });
        if (exact) {
          c.score += 25;
        } else if (tax / c.v <= 0.17) {
          c.score += 8; // birden fazla oran karışık olabilir
        }
      }
    }
    if (liters != null && unitPrice != null && liters > 0 && unitPrice > 0) {
      final calc = liters * unitPrice;
      if ((calc - c.v).abs() <= (c.v * 0.01).clamp(0.5, 5)) c.score += 30;
    }
    if (c.v <= 0) c.score -= 100;
  }
  // Eşit puanda: fişin en altındaki TOPLAM (ara toplam üstte kalır)
  cands.sort((a, b) {
    final s = b.score.compareTo(a.score);
    return s != 0 ? s : b.line.compareTo(a.line);
  });
  return cands.first.v;
}

ParsedReceipt parseReceiptText(String text) {
  final p = ParsedReceipt()..ocrText = text;
  final raw = text.split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
  final lines = raw.map((l) => fixOcrDigits(normalizeTr(l))).toList();
  final all = lines.join('\n');

  // --- Firma adı: üst satırlardan ilk anlamlı metin ---
  for (var i = 0; i < raw.length && i < 5; i++) {
    final letters = RegExp(r'[A-Za-zÇĞİÖŞÜçğıöşü]').allMatches(raw[i]).length;
    if (letters >= 3 && !_skipVendor.hasMatch(lines[i]) && !_amountRe.hasMatch(lines[i])) {
      p.vendorName = raw[i].replaceAll(RegExp(r'\s{2,}'), ' ');
      break;
    }
  }

  // --- VKN / TCKN ---
  final vkn = RegExp(r'(?:VKN|V\.?\s?K\.?\s?N|VERGI\s*(?:NO|NUMARASI)|V\.\s?D\.?|\bVD\b|TCKN)\D{0,25}?(\d{10,11})(?!\d)')
      .firstMatch(all);
  p.vendorTaxNumber = vkn?.group(1);

  // --- Fiş numarası ---
  final no = RegExp(r'(?:F[I1L]S|BELGE|FATURA)\s*(?:NO|N0|NUMARASI|#)\.?\s*[:.]?\s*([A-Z]{0,4}\d[\dA-Z]{0,19})').firstMatch(all);
  p.receiptNumber = no?.group(1);

  // --- Tarih ve saat ---
  final dateRe = RegExp(r'(?<![\d,])(\d{1,2})\s?[./-]\s?(\d{1,2})\s?[./-]\s?(\d{4}|\d{2})(?![\d,])');
  final timeRe = RegExp(r'(?<!\d)([01]\d|2[0-3])[:.]([0-5]\d)(?![\d,])');
  int? dateLine;
  for (var i = 0; i < lines.length; i++) {
    for (final m in dateRe.allMatches(lines[i])) {
      final y = m.group(3)!.length == 2 ? '20${m.group(3)}' : m.group(3)!;
      final d = parseTrDateTime('${m.group(1)}.${m.group(2)}.$y');
      // Gelecekteki tarih kabul edilmez (ör. "12.05.45" saatini tarih sanmamak için)
      if (d != null && d.year >= 2000 && !d.isAfter(DateTime.now().add(const Duration(days: 2)))) {
        p.date = d;
        dateLine = i;
        break;
      }
    }
    if (p.date != null) break;
  }
  if (p.date != null) {
    RegExpMatch? t;
    // Önce tarih satırı (tarih kısmı çıkarılarak), sonra SAAT etiketli satır, sonra yakın satırlar
    final sameLine = lines[dateLine!].replaceAll(dateRe, ' ');
    t = timeRe.firstMatch(sameLine);
    if (t == null) {
      for (final l in lines.where((l) => l.contains('SAAT'))) {
        t = timeRe.firstMatch(l);
        if (t != null) break;
      }
    }
    if (t == null) {
      for (var i = dateLine - 2; i <= dateLine + 2 && t == null; i++) {
        if (i >= 0 && i < lines.length && i != dateLine) t = timeRe.firstMatch(lines[i]);
      }
    }
    if (t != null) {
      final d = p.date!;
      p.date = DateTime(d.year, d.month, d.day, int.parse(t.group(1)!), int.parse(t.group(2)!));
    }
  }

  // --- Akaryakıt (marka ürün adları dahil) ---
  final motorin = RegExp(r'MOTORIN|DIZEL|DIESEL|EURODIESEL|EURO\s*DIZEL|ULTRA\s*FORCE\s*D|OPTIMUM\s*D|PRIMO\s*D|EXCELLIUM\s*D|MAXIMA\s*D');
  final benzin = RegExp(r'KURSUNSUZ|BENZIN|\b95\s*OKTAN|\b97\s*OKTAN|EXCELLIUM\s*95|V/?MAX\s*K');
  final lpg = RegExp(r'\bLPG\b|OTOGAZ|AUTOGAS|AUTO\s*GAZ');
  final m1 = motorin.hasMatch(all), b1 = benzin.hasMatch(all);
  if (m1 && b1) {
    // ikisi de geçiyorsa: litre satırına yakın olan (yoksa motorin)
    final qtyLine = lines.indexWhere((l) => RegExp(r'\d[.,]\d{1,3}\s*(?:LT|LITRE|L)\b').hasMatch(l));
    final near = qtyLine < 0 ? '' : lines.sublist((qtyLine - 1).clamp(0, lines.length), (qtyLine + 2).clamp(0, lines.length)).join(' ');
    p.fuelType = benzin.hasMatch(near) && !motorin.hasMatch(near) ? 'Benzin' : 'Motorin';
  } else if (m1) {
    p.fuelType = 'Motorin';
  } else if (b1) {
    p.fuelType = 'Benzin';
  } else if (lpg.hasMatch(all)) {
    p.fuelType = 'LPG';
  } else if (RegExp(r'ADBLUE|AD\s*BLUE').hasMatch(all)) {
    p.fuelType = 'AdBlue';
  }
  final qty = RegExp(r'(\d{1,4}[.,]\d{1,3})\s*(?:LT|LITRE|L)\b\.?\s*[X\*×]\s*\*?\s*(\d{1,4}[.,]\d{1,4})').firstMatch(all);
  if (qty != null) {
    p.liters = parseDecimal(qty.group(1)!);
    p.unitPrice = parseDecimal(qty.group(2)!);
  } else {
    final l = RegExp(r'(\d{1,4}[.,]\d{1,3})\s*(?:LT|LITRE)\b').firstMatch(all) ??
        RegExp(r'(?:LITRE|MIKTAR|MIK\.)\s*[:=]?\s*(\d{1,4}[.,]\d{1,3})').firstMatch(all);
    if (l != null) p.liters = parseDecimal(l.group(1)!);
    final u = RegExp(r'(?:BIRIM\s*FIYAT[I]?|B\.\s*FIYAT|LT\s*FIYAT[I]?|FIYAT[I]?)\s*(?:\(?TL/?L?T?\)?)?\s*[:=]?\s*\*?(\d{1,4}[.,]\d{2,4})')
        .firstMatch(all);
    if (u != null) p.unitPrice = parseDecimal(u.group(1)!);
  }

  // --- KDV ---
  p.tax = _findTax(lines);

  // --- Genel toplam: puanlamalı seçim (bkz. [_pickTotal]) ---
  p.total = _pickTotal(lines, tax: p.tax, liters: p.liters, unitPrice: p.unitPrice);
  if (p.tax != null && p.total != null && p.tax! >= p.total!) p.tax = null;

  // Eksik olanı toplamdan tamamla (litre × birim fiyat ≈ toplam)
  final t = p.total;
  if (t != null && t > 0) {
    if (p.liters != null && p.unitPrice == null && p.liters! > 0) {
      p.unitPrice = double.parse((t / p.liters!).toStringAsFixed(2));
    } else if (p.unitPrice != null && p.liters == null && p.unitPrice! > 0 && (p.fuelType != null)) {
      p.liters = double.parse((t / p.unitPrice!).toStringAsFixed(2));
    }
  }
  if (p.fuelType != null || p.liters != null) p.receiptType = 'fuel';

  // --- Plaka: önce etiketli ("PLAKA", "ARAC", "PLK"), yoksa tek başına basılmış açık plaka satırı ---
  final plateRe = RegExp(r'(?<![\dA-Z])(0[1-9]|[1-7]\d|8[01])\s*([A-Z]{1,3})\s*(\d{2,4})(?![\dA-Z])');
  final plateLabel = RegExp(r'PLAKA|PLK\b|ARAC\s*(?:NO|PLAKA)?|TASIT');
  for (var i = 0; i < lines.length; i++) {
    final lm = plateLabel.firstMatch(lines[i]);
    if (lm == null) continue;
    final after = lines[i].substring(lm.end);
    final m = plateRe.firstMatch(after) ?? (i + 1 < lines.length ? plateRe.firstMatch(lines[i + 1]) : null);
    if (m != null) {
      p.vehiclePlate = '${m.group(1)} ${m.group(2)} ${m.group(3)}';
      break;
    }
  }
  if (p.vehiclePlate == null && p.receiptType == 'fuel') {
    final strict = RegExp(r'^\W*(0[1-9]|[1-7]\d|8[01])\s+([A-Z]{1,3})\s+(\d{2,4})\W*$');
    for (final l in lines) {
      final m = strict.firstMatch(l);
      if (m != null) {
        p.vehiclePlate = '${m.group(1)} ${m.group(2)} ${m.group(3)}';
        break;
      }
    }
  }

  _readPayment(p, lines, all);

  // --- Belge türü ---
  if (RegExp(r'E-?ARSIV\s*FATURA|E-?FATURA|\bFATURA\s*(?:NO|TARIHI)|SATIS\s*FATURASI').hasMatch(all) && !all.contains('BILGI FISI')) {
    p.docKind = 'invoice';
  } else if (p.bankName != null && !RegExp(r'\bKDV|TOPKDV|FIS\s*NO').hasMatch(all) && RegExp(r'\bSATIS\b|SALE').hasMatch(all)) {
    p.docKind = 'slip';
  }

  return p;
}

/// Banka adları (OCR metni sadeleştirilmiş: Türkçe harfsiz, büyük harf). Katılım bankaları önce.
final List<(String, RegExp)> _banks = [
  ('Türkiye Finans', RegExp(r'TURKIYE\s*FINANS')),
  ('Vakıf Katılım', RegExp(r'VAKIF\s*KATILIM')),
  ('Ziraat Katılım', RegExp(r'ZIRAAT\s*KATILIM')),
  ('Emlak Katılım', RegExp(r'EMLAK\s*KATILIM')),
  ('Garanti BBVA', RegExp(r'GARANTI|BBVA|BONUS\s*CARD')),
  ('İş Bankası', RegExp(r'IS\s*BANK|ISBANK|T\.\s*IS\b|TURKIYE\s*IS\b|MAXIMUM\s*KART')),
  ('Ziraat Bankası', RegExp(r'ZIRAAT|BANKKART')),
  ('Yapı Kredi', RegExp(r'YAPI\s*KREDI|\bYKB\b|WORLD\s*CARD')),
  ('Akbank', RegExp(r'AKBANK|AXESS|\bWINGS\b')),
  ('QNB', RegExp(r'\bQNB|FINANSBANK|CARDFINANS')),
  ('Halkbank', RegExp(r'HALK\s*BANK|PARAF')),
  ('VakıfBank', RegExp(r'VAKIF\s*BANK|VAKIFLAR')),
  ('Denizbank', RegExp(r'DENIZ\s*BANK')),
  ('TEB', RegExp(r'\bTEB\b|TURK\s*EKONOMI')),
  ('ING', RegExp(r'\bING\s*BANK|\bING\b')),
  ('Kuveyt Türk', RegExp(r'KUVEYT')),
  ('Albaraka', RegExp(r'ALBARAKA')),
  ('Şekerbank', RegExp(r'SEKERBANK')),
  ('Odeabank', RegExp(r'ODEA\s*BANK|ODEABANK')),
  ('Enpara', RegExp(r'ENPARA')),
  ('Fibabanka', RegExp(r'FIBA\s*BANK|FIBABANKA')),
  ('HSBC', RegExp(r'HSBC')),
  ('Burgan Bank', RegExp(r'BURGAN')),
  ('Anadolubank', RegExp(r'ANADOLU\s*BANK')),
];

/// Fişin altındaki POS / banka bölümü: banka adı, kart son 4 hane, onay kodu, ödeme şekli.
/// Üstteki işyeri unvanı banka sanılmasın diye ilk 3 satıra bakılmaz.
void _readPayment(ParsedReceipt p, List<String> lines, String all) {
  for (var i = lines.length - 1; i >= 3; i--) {
    for (final (name, re) in _banks) {
      if (re.hasMatch(lines[i])) {
        p.bankName = name;
        break;
      }
    }
    if (p.bankName != null) break;
  }
  // Yalnızca banka slibinde (KDV yok, SATIŞ var) banka adı en üsttedir
  if (p.bankName == null && !RegExp(r'\bKDV|TOPKDV').hasMatch(all) && RegExp(r'\bSATIS\b|SALE').hasMatch(all)) {
    for (final l in lines) {
      for (final (name, re) in _banks) {
        if (re.hasMatch(l)) {
          p.bankName = name;
          break;
        }
      }
      if (p.bankName != null) break;
    }
  }
  final card = RegExp(r'(?:\*{2,}|X{3,}|#{2,})[\s*X#]*(\d{4})(?!\d)').firstMatch(all);
  if (card != null) p.cardLast4 = card.group(1);
  final appr = RegExp(r'(?:ONAY\s*(?:KODU|NO)|PROV(?:IZYON)?\.?\s*(?:KODU|NO)?|AUTH(?:\s*CODE)?)\s*[:.]?\s*([A-Z0-9]{4,8})\b')
      .firstMatch(all);
  if (appr != null && RegExp(r'\d').hasMatch(appr.group(1)!)) p.approvalCode = appr.group(1);

  final hasCard = p.bankName != null ||
      p.cardLast4 != null ||
      RegExp(r'KRED[I1]\s*KART|BANKA\s*KART|\bPOS\b|TEMASSIZ|KART\s*ILE|\bKART\b').hasMatch(all);
  // NAKİT satırında sıfırdan büyük tutar varsa nakit ödeme vardır
  var hasCash = false;
  for (final l in lines) {
    if (!RegExp(r'(?<![A-Z])NAKIT(?![A-Z])').hasMatch(l)) continue;
    final v = _lastAmount(l);
    if (v == null || v > 0) hasCash = true;
  }
  p.paymentMethod = hasCard && hasCash ? 'mixed' : hasCard ? 'card' : hasCash ? 'cash' : null;
}

/// e-Arşiv / e-Fatura QR kodu (GİB JSON biçimi). Tanınmayan QR'da yalnızca ham içerik saklanır.
ParsedReceipt parseQr(String payload) {
  final p = ParsedReceipt()
    ..qrPayload = payload
    ..source = 'qr';
  dynamic data;
  try {
    data = jsonDecode(payload.trim());
  } catch (_) {
    return p;
  }
  if (data is! Map) return p;

  String? s(String k) {
    final v = data[k];
    if (v == null) return null;
    final t = v.toString().trim();
    return t.isEmpty ? null : t;
  }

  double? n(String? v) => v == null ? null : double.tryParse(v.replaceAll(',', '.'));

  p.vendorTaxNumber = s('vkntckn');
  // GİB e-Arşiv / e-Fatura karekodunda ETTN bulunur
  if (s('ettn') != null || s('senaryo') != null) p.docKind = 'invoice';
  p.receiptNumber = s('no');
  final tarih = s('tarih');
  if (tarih != null) {
    final d = DateTime.tryParse(tarih);
    if (d != null) p.date = DateTime(d.year, d.month, d.day, d.hour, d.minute);
  }
  p.total = n(s('odenecek')) ?? n(s('vergidahil'));
  double taxSum = 0;
  var hasTax = false;
  for (final e in data.entries) {
    if (e.key.toString().startsWith('hesaplanankdv')) {
      final v = n(e.value?.toString());
      if (v != null) {
        taxSum += v;
        hasTax = true;
      }
    }
  }
  if (hasTax) p.tax = double.parse(taxSum.toStringAsFixed(2));
  return p;
}
