import 'package:flutter/material.dart';

/// SCE INNOVATION logosu — vektör çizim, her boyutta net.
/// Mavi S ve C üstte tek bantla E'ye bağlanır; S'nin alt çubuğu ve E'nin orta/alt
/// çubukları turuncu. C'nin kıvrımı S'yi ince bir boşlukla keser.
/// [light]: koyu zeminde mavi kısımlar beyaz olur.
class SceLogo extends StatelessWidget {
  final double height;
  final bool light;
  const SceLogo({super.key, this.height = 40, this.light = false});

  static const blue = Color(0xFF1E78C2);
  static const orange = Color(0xFFF5A52A);

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      width: height * _w / _h,
      child: CustomPaint(painter: _SceLogoPainter(light: light)),
    );
  }
}

// Çizim alanı (500×500 tuvalde logonun kutusu)
const double _x0 = 48, _y0 = 166, _w = 394, _h = 192;

class _SceLogoPainter extends CustomPainter {
  final bool light;
  _SceLogoPainter({required this.light});

  Paint _stroke(Color c, [double w = 37]) => Paint()
    ..color = c
    ..style = PaintingStyle.stroke
    ..strokeWidth = w
    ..strokeCap = StrokeCap.butt;

  @override
  void paint(Canvas canvas, Size size) {
    final blue = light ? Colors.white : SceLogo.blue;
    canvas.scale(size.width / _w, size.height / _h);
    canvas.translate(-_x0, -_y0);

    // S: üst bant (E'ye kadar), sol kıvrım, orta çubuk, sağ alt kıvrım + turuncu alt çubuk
    canvas.saveLayer(const Rect.fromLTWH(0, 0, 500, 500), Paint());
    final sBlue = Path()
      ..moveTo(440, 186.5)
      ..lineTo(107, 186.5)
      ..arcToPoint(const Offset(107, 263.5), radius: const Radius.circular(38.5), clockwise: false)
      ..lineTo(160, 263.5)
      ..arcToPoint(const Offset(197, 300.5), radius: const Radius.circular(37));
    canvas.drawPath(sBlue, _stroke(blue));
    final sOrange = Path()
      ..moveTo(197, 300.5)
      ..arcToPoint(const Offset(160, 337.5), radius: const Radius.circular(37))
      ..lineTo(58, 337.5);
    canvas.drawPath(sOrange, _stroke(SceLogo.orange));

    // C'nin kıvrımı boyunca S'yi kes (üst bandın altında)
    canvas.save();
    canvas.clipRect(const Rect.fromLTWH(0, 206, 500, 300));
    final cut = Path()
      ..moveTo(295, 186.5)
      ..arcToPoint(const Offset(295, 337.5), radius: const Radius.circular(75.5), clockwise: false);
    canvas.drawPath(cut, _stroke(Colors.black, 51)..blendMode = BlendMode.clear);
    canvas.restore();
    canvas.restore();

    // C
    final c = Path()
      ..moveTo(440, 186.5)
      ..lineTo(295, 186.5)
      ..arcToPoint(const Offset(295, 337.5), radius: const Radius.circular(75.5), clockwise: false)
      ..lineTo(322, 337.5);
    canvas.drawPath(c, _stroke(blue));

    // Üst bant: birleşim izi kalmasın diye düz dikdörtgen
    canvas.drawRect(const Rect.fromLTWH(106, 168, 334, 37), Paint()..color = blue);

    // E: turuncu orta ve alt çubuk
    final fill = Paint()..color = SceLogo.orange;
    canvas.drawRect(const Rect.fromLTWH(330, 245, 110, 37), fill);
    canvas.drawRect(const Rect.fromLTWH(330, 319, 110, 37), fill);
  }

  @override
  bool shouldRepaint(covariant _SceLogoPainter old) => old.light != light;
}
