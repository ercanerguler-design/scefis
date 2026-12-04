import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../core/app_state.dart';
import '../ocr/ocr_service.dart';
import '../ocr/receipt_parser.dart';
import 'batch_screen.dart';
import 'receipt_form_screen.dart';

/// Fiş tarama akışı: fotoğraf → cihazda OCR → kontrol ekranı → sepete ekle.
/// "Sepete ekle ve sıradaki" seçilirse kamera hemen yeniden açılır (art arda toplu tarama).
/// Tarama bitince sepet açılır: personel toplamı görür, "Onaya gönder" ile yöneticiye iletir.
Future<void> startScanFlow(BuildContext context, {bool fromGallery = false, bool openBatch = true}) async {
  if (app.station == null) {
    showSnack(context, 'Size atanmış bir istasyon yok. Yöneticinize başvurun.', error: true);
    return;
  }
  final picker = ImagePicker();
  final ocr = OcrService();
  var count = 0;
  try {
    while (context.mounted) {
      final XFile? shot;
      try {
        shot = await picker.pickImage(
          source: fromGallery ? ImageSource.gallery : ImageSource.camera,
          // Küçük yazılar (tutar, KDV) net okunsun diye yüksek çözünürlük; dosya ~0,5–1,5 MB kalır
          maxWidth: 1800,
          maxHeight: 3600,
          imageQuality: 80,
        );
      } catch (e) {
        if (context.mounted) showSnack(context, 'Kamera açılamadı: $e', error: true);
        break;
      }
      if (shot == null || !context.mounted) break;

      final parsed = await _runOcr(context, ocr, shot.path);
      if (!context.mounted) break;

      final result = await Navigator.of(context).push<String>(
        MaterialPageRoute(
            builder: (_) => ReceiptFormScreen.create(imagePath: shot!.path, parsed: parsed, seriesIndex: count + 1)),
      );
      if (result == null) break; // vazgeçildi
      count++;
      if (result != 'next' || fromGallery) break;
    }
  } finally {
    ocr.dispose();
  }
  if (count > 0 && openBatch && context.mounted) {
    await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const BatchScreen()));
  }
}

Future<ParsedReceipt> _runOcr(BuildContext context, OcrService ocr, String path) async {
  showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (_) => const PopScope(
      canPop: false,
      child: AlertDialog(
        content: Row(
          children: [
            CircularProgressIndicator(),
            SizedBox(width: 20),
            Expanded(child: Text('Fiş okunuyor…')),
          ],
        ),
      ),
    ),
  );
  ParsedReceipt parsed;
  try {
    final text = await ocr.readReceipt(path);
    parsed = parseReceiptText(text);
  } catch (_) {
    parsed = ParsedReceipt()..source = 'manual';
  }
  if (context.mounted) Navigator.of(context, rootNavigator: true).pop();
  return parsed;
}
