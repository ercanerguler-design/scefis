// Türkçe sayı / tarih biçimleri. Saf Dart (Flutter bağımlılığı yok).

String _group(String digits) {
  final buf = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) buf.write('.');
    buf.write(digits[i]);
  }
  return buf.toString();
}

/// 2486.5 → "2.486,50"
String fmtNumber(double? v, {int decimals = 2}) {
  if (v == null) return '-';
  final s = v.abs().toStringAsFixed(decimals);
  final parts = s.split('.');
  final head = '${v < 0 ? '-' : ''}${_group(parts[0])}';
  return parts.length > 1 ? '$head,${parts[1]}' : head;
}

/// 2486.5 → "2.486,50 ₺"
String fmtMoney(double? v) => v == null ? '-' : '${fmtNumber(v)} ₺';

/// Form alanları için: 45.2 → "45,2"   2486 → "2486"
String fmtInput(double? v) {
  if (v == null) return '';
  var s = v.toStringAsFixed(4);
  s = s.replaceFirst(RegExp(r'0+$'), '').replaceFirst(RegExp(r'\.$'), '');
  return s.replaceAll('.', ',');
}

/// Kullanıcı girişi: "2.486,50" / "2486,5" / "2486.50" → 2486.5
double? parseAmount(String raw) {
  var s = raw.replaceAll(RegExp(r'[^0-9.,]'), '');
  if (s.isEmpty) return null;
  if (s.contains(',')) {
    s = s.replaceAll('.', '').replaceAll(',', '.');
  } else if (RegExp(r'^\d{1,3}(\.\d{3})+$').hasMatch(s)) {
    s = s.replaceAll('.', '');
  }
  final parts = s.split('.');
  if (parts.length > 2) s = '${parts.sublist(0, parts.length - 1).join()}.${parts.last}';
  return double.tryParse(s);
}

/// Litre / birim fiyat gibi binlik ayırıcısı olmayan ondalıklar: "45,200" → 45.2
double? parseDecimal(String raw) {
  var s = raw.replaceAll(RegExp(r'[^0-9.,]'), '');
  if (s.isEmpty) return null;
  if (s.contains(',') && s.contains('.')) s = s.replaceAll('.', '');
  return double.tryParse(s.replaceAll(',', '.'));
}

String _two(int n) => n.toString().padLeft(2, '0');

/// Tarihler uygulama içinde "Türkiye duvar saati" olarak tutulur (alanları TR saatini gösterir).
String fmtDate(DateTime d) => '${_two(d.day)}.${_two(d.month)}.${d.year}';
String fmtDateTime(DateTime d) => '${fmtDate(d)} ${_two(d.hour)}:${_two(d.minute)}';
String fmtIsoDay(DateTime d) => '${d.year}-${_two(d.month)}-${_two(d.day)}';

/// TR duvar saati → sunucuya gidecek ISO metin (Türkiye: UTC+3)
String toIsoTr(DateTime d) => '${fmtIsoDay(d)}T${_two(d.hour)}:${_two(d.minute)}:00+03:00';

/// Sunucudan gelen ISO → TR duvar saati
DateTime? fromIsoToTr(String? iso) {
  if (iso == null || iso.isEmpty) return null;
  final t = DateTime.tryParse(iso);
  if (t == null) return null;
  final u = t.toUtc().add(const Duration(hours: 3));
  return DateTime(u.year, u.month, u.day, u.hour, u.minute);
}

/// "04.12.2026 14:32" veya "04.12.2026" → DateTime
DateTime? parseTrDateTime(String s) {
  final m = RegExp(r'^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+(\d{1,2})[:.](\d{2}))?\s*$').firstMatch(s);
  if (m == null) return null;
  final day = int.parse(m.group(1)!), month = int.parse(m.group(2)!), year = int.parse(m.group(3)!);
  final h = m.group(4) != null ? int.parse(m.group(4)!) : 0;
  final min = m.group(5) != null ? int.parse(m.group(5)!) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || h > 23 || min > 59) return null;
  final d = DateTime(year, month, day, h, min);
  if (d.month != month) return null; // 31.02 gibi
  return d;
}
