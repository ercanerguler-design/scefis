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

final _amountRe = RegExp(r'(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})(?!\d)');

double? _lastAmount(String line) {
  final ms = _amountRe.allMatches(line).toList();
  if (ms.isEmpty) return null;
  return parseAmount(ms.last.group(1)!);
}

double? _amountNear(List<String> lines, bool Function(String) test, {bool fromEnd = false}) {
  final idx = List<int>.generate(lines.length, (i) => i);
  for (final i in fromEnd ? idx.reversed : idx) {
    if (!test(lines[i])) continue;
    final v = _lastAmount(lines[i]) ?? (i + 1 < lines.length ? _lastAmount(lines[i + 1]) : null);
    if (v != null) return v;
  }
  return null;
}

final _skipVendor = RegExp(
  r'TESEKKUR|HOSGELDINIZ|HOS GELDINIZ|TARIH|SAAT|FIS|TOPLAM|KDV|MERSIS|TEL|ADRES|WWW|E-ARSIV|BILGI FISI|^\W*$',
);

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

  // --- Genel toplam ---
  bool plainTotal(String l) =>
      RegExp(r'\bTOPLAM\b').hasMatch(l) && !l.contains('KDV') && !l.contains('ARA') && !l.contains('INDIRIM');
  // --- KDV ---
  p.tax = _amountNear(lines, (l) => RegExp(r'TOP\.?\s*KDV|TOPLAM\s*KDV|KDV\s*TOPLAM|HESAPLANAN\s*KDV').hasMatch(l)) ??
      _amountNear(lines, (l) => RegExp(r'^\W*KDV\b').hasMatch(l));

  // Aday toplamlar öncelik sırasıyla. KDV en fazla %20 olduğundan toplam ≥ 5 × KDV olmalı;
  // tutmayan aday (ör. satır karışıp KDV'yi toplam sanmak) atlanır.
  final candidates = <double?>[
    _amountNear(lines, (l) => RegExp(r'GENEL\s*TOPLAM').hasMatch(l)),
    _amountNear(lines, (l) => l.contains('ODENECEK')),
    _amountNear(lines, plainTotal, fromEnd: true),
    _amountNear(lines, (l) => RegExp(r'KRED[I1]\s*KART|BANKA\s*KART|\bKART\b').hasMatch(l) && !l.contains('NO')),
    _amountNear(lines, (l) => RegExp(r'\bTUTAR\b').hasMatch(l) && !l.contains('KDV'), fromEnd: true),
    _amountNear(lines, (l) => RegExp(r'\bNAKIT\b').hasMatch(l) && !l.contains('USTU')),
  ];
  bool plausible(double v) => v > 0 && (p.tax == null || v >= p.tax! * 5);
  p.total = candidates.whereType<double>().where(plausible).firstOrNull ?? candidates.whereType<double>().firstOrNull;
  if (p.tax != null && p.total != null && p.tax! >= p.total!) p.tax = null;

  // --- Akaryakıt ---
  if (RegExp(r'MOTORIN|DIZEL|DIESEL|EURODIESEL').hasMatch(all)) {
    p.fuelType = 'Motorin';
  } else if (RegExp(r'KURSUNSUZ|BENZIN|\b95\s*OKTAN').hasMatch(all)) {
    p.fuelType = 'Benzin';
  } else if (RegExp(r'\bLPG\b|OTOGAZ').hasMatch(all)) {
    p.fuelType = 'LPG';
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

  // --- Plaka (yalnızca "PLAKA" etiketiyle; yanlış eşleşmeyi önlemek için) ---
  final plateRe = RegExp(r'(?<!\d)(0[1-9]|[1-7]\d|8[01])\s*([A-Z]{1,3})\s*(\d{2,4})(?!\d)');
  for (var i = 0; i < lines.length; i++) {
    if (!lines[i].contains('PLAKA')) continue;
    final after = lines[i].substring(lines[i].indexOf('PLAKA') + 5);
    final m = plateRe.firstMatch(after) ?? (i + 1 < lines.length ? plateRe.firstMatch(lines[i + 1]) : null);
    if (m != null) {
      p.vehiclePlate = '${m.group(1)} ${m.group(2)} ${m.group(3)}';
      break;
    }
  }

  return p;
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
