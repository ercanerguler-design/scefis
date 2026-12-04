import 'dart:math' as math;

import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

import 'rows.dart';

/// Cihaz üzerinde (internetsiz) OCR. Fiş satırları konumlarına göre yeniden dizilir
/// (bkz. [joinRows]): etiket ve tutar ayrı bloklarda gelse, fotoğraf eğik olsa bile aynı satırda birleşir.
class OcrService {
  final TextRecognizer _recognizer = TextRecognizer(script: TextRecognitionScript.latin);

  Future<String> readReceipt(String imagePath) async {
    final result = await _recognizer.processImage(InputImage.fromFilePath(imagePath));
    final lines = <OcrLine>[];
    for (final b in result.blocks) {
      for (final l in b.lines) {
        final r = l.boundingBox;
        var angle = 0.0;
        final c = l.cornerPoints;
        if (c.length >= 2) {
          final dx = (c[1].x - c[0].x).toDouble(), dy = (c[1].y - c[0].y).toDouble();
          if (dx.abs() > 1) angle = math.atan2(dy, dx);
        }
        lines.add(OcrLine(l.text, r.left, r.top, r.right, r.bottom, angle: angle));
      }
    }
    return joinRows(lines);
  }

  void dispose() => _recognizer.close();
}
