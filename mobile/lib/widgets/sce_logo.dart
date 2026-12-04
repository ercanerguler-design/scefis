import 'package:flutter/material.dart';

/// SCE INNOVATION logosu (mavi S-C, turuncu E) — vektör çizim, her boyutta net.
class SceLogo extends StatelessWidget {
  final double height;
  final bool light;
  const SceLogo({super.key, this.height = 40, this.light = false});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      width: height * 150 / 80,
      child: CustomPaint(painter: _SceLogoPainter(light: light)),
    );
  }
}

class _SceLogoPainter extends CustomPainter {
  final bool light;
  _SceLogoPainter({required this.light});

  static const blue = Color(0xFF1F6FC5);
  static const orange = Color(0xFFF5A524);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 150, size.height / 80);
    final stroke = Paint()
      ..color = light ? Colors.white : blue
      ..style = PaintingStyle.stroke
      ..strokeWidth = 12
      ..strokeCap = StrokeCap.butt;

    // S
    final s = Path()
      ..moveTo(46, 16)
      ..lineTo(22, 16)
      ..arcToPoint(const Offset(22, 40), radius: const Radius.circular(12), clockwise: false)
      ..lineTo(32, 40)
      ..arcToPoint(const Offset(32, 64), radius: const Radius.circular(12))
      ..lineTo(6, 64);
    canvas.drawPath(s, stroke);

    // C
    final c = Path()
      ..moveTo(96, 16)
      ..lineTo(78, 16)
      ..arcToPoint(const Offset(78, 64), radius: const Radius.circular(24), clockwise: false)
      ..lineTo(96, 64);
    canvas.drawPath(c, stroke);

    // E (turuncu üç çubuk)
    final fill = Paint()..color = orange;
    canvas.drawRect(const Rect.fromLTWH(84, 10, 56, 12), fill);
    canvas.drawRect(const Rect.fromLTWH(96, 34, 44, 12), fill);
    canvas.drawRect(const Rect.fromLTWH(84, 58, 56, 12), fill);
  }

  @override
  bool shouldRepaint(covariant _SceLogoPainter old) => old.light != light;
}
