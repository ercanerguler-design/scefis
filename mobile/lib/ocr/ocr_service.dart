import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

/// Cihaz üzerinde (internetsiz) OCR. Fiş satırlarını yukarıdan aşağı, soldan sağa yeniden dizer:
/// "TOPLAM" etiketi ile "*2.486,00" tutarı ayrı bloklarda gelse bile aynı satırda birleşir.
class OcrService {
  final TextRecognizer _recognizer = TextRecognizer(script: TextRecognitionScript.latin);

  Future<String> readReceipt(String imagePath) async {
    final result = await _recognizer.processImage(InputImage.fromFilePath(imagePath));
    final lines = <TextLine>[];
    for (final b in result.blocks) {
      lines.addAll(b.lines);
    }
    if (lines.isEmpty) return '';

    lines.sort((a, b) => a.boundingBox.center.dy.compareTo(b.boundingBox.center.dy));
    final rows = <List<TextLine>>[];
    for (final l in lines) {
      if (rows.isNotEmpty) {
        final ref = rows.last.first.boundingBox;
        final tolerance = ref.height * 0.6;
        if ((l.boundingBox.center.dy - ref.center.dy).abs() <= tolerance) {
          rows.last.add(l);
          continue;
        }
      }
      rows.add([l]);
    }
    return rows.map((r) {
      r.sort((a, b) => a.boundingBox.left.compareTo(b.boundingBox.left));
      return r.map((e) => e.text).join('  ');
    }).join('\n');
  }

  void dispose() => _recognizer.close();
}
