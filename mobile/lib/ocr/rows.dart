import 'dart:math' as math;

/// OCR'ın bulduğu tek bir metin satırı (görüntü koordinatlarında).
class OcrLine {
  final String text;
  final double left, top, right, bottom;

  /// Satırın eğimi (radyan): sol-üst köşeden sağ-üst köşeye açı. Bilinmiyorsa 0.
  final double angle;
  const OcrLine(this.text, this.left, this.top, this.right, this.bottom, {this.angle = 0});

  double get cx => (left + right) / 2;
  double get cy => (top + bottom) / 2;
  double get height => bottom - top;
}

double _median(List<double> v) {
  if (v.isEmpty) return 0;
  final s = [...v]..sort();
  return s[s.length ~/ 2];
}

/// Fiş satırlarını yukarıdan aşağı, soldan sağa yeniden dizer.
///
/// - Fotoğraf eğik çekildiyse (fiş birkaç derece dönükse) satırların ortanca eğimi bulunur ve
///   koordinatlar bu açıyla düzeltilir; böylece soldaki "TOPLAM" ile sağdaki "*2.486,00" aynı satıra düşer.
/// - Aynı satırdaki parçalar arasına iki boşluk konur.
String joinRows(List<OcrLine> lines) {
  if (lines.isEmpty) return '';

  // Yalnızca yeterince geniş satırların açısı güvenilir
  final angles = lines.where((l) => (l.right - l.left) > l.height * 3).map((l) => l.angle).toList();
  var a = _median(angles);
  if (a.abs() > 0.35) a = 0; // ~20°'den fazlası açı tahmini hatası sayılır
  final cosA = math.cos(-a), sinA = math.sin(-a);

  // Döndürülmüş merkez y'si
  double ry(OcrLine l) => l.cx * sinA + l.cy * cosA;
  double rx(OcrLine l) => l.cx * cosA - l.cy * sinA;

  final items = [...lines]..sort((p, q) => ry(p).compareTo(ry(q)));
  final medH = _median(lines.map((l) => l.height).toList());

  final rows = <List<OcrLine>>[];
  final rowY = <double>[];
  for (final l in items) {
    final y = ry(l);
    final tol = math.max(4.0, medH * 0.55);
    if (rows.isNotEmpty && (y - rowY.last).abs() <= tol) {
      rows.last.add(l);
      // satırın y'sini ortalamayla güncelle
      rowY[rowY.length - 1] = rows.last.map(ry).reduce((s, e) => s + e) / rows.last.length;
      continue;
    }
    rows.add([l]);
    rowY.add(y);
  }
  return rows.map((r) {
    r.sort((p, q) => rx(p).compareTo(rx(q)));
    return r.map((e) => e.text.trim()).join('  ');
  }).join('\n');
}
