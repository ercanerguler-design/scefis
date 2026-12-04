import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

String newUuid() {
  final r = Random.secure();
  final b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}

class QueuedReceipt {
  final String key; // idempotency_key
  final String userId;
  final Map<String, dynamic> payload; // fotoğraf hariç
  final String imagePath;
  final DateTime createdAt;
  String? lastError;
  bool? lastErrorPermanent; // veri hatası: tekrar denemek işe yaramaz

  QueuedReceipt({
    required this.key,
    required this.userId,
    required this.payload,
    required this.imagePath,
    required this.createdAt,
    this.lastError,
    this.lastErrorPermanent,
  });

  Map<String, dynamic> toJson() => {
        'key': key,
        'userId': userId,
        'payload': payload,
        'imagePath': imagePath,
        'createdAt': createdAt.toIso8601String(),
        'lastError': lastError,
        'lastErrorPermanent': lastErrorPermanent,
      };

  factory QueuedReceipt.fromJson(Map<String, dynamic> j) => QueuedReceipt(
        key: j['key'] as String,
        userId: j['userId'] as String,
        payload: Map<String, dynamic>.from(j['payload'] as Map),
        imagePath: j['imagePath'] as String,
        createdAt: DateTime.parse(j['createdAt'] as String),
        lastError: j['lastError'] as String?,
        lastErrorPermanent: j['lastErrorPermanent'] as bool?,
      );
}

enum SubmitStatus { uploaded, queued, accepted, duplicateImage, failed }

class SubmitResult {
  final SubmitStatus status;
  final String? message;
  final bool possibleDuplicate;
  SubmitResult(this.status, {this.message, this.possibleDuplicate = false});
}

/// Çevrimdışı kayıt kuyruğu.
/// Her fiş önce cihaza yazılır, sonra gönderilir: uygulama kapansa / internet kesilse bile fiş kaybolmaz.
/// Aynı idempotency_key ile tekrar gönderim sunucuda ikinci kayıt oluşturmaz.
class UploadQueue extends ChangeNotifier {
  static const _prefsKey = 'upload_queue_v1';
  late SharedPreferences _prefs;
  final List<QueuedReceipt> _items = [];
  bool _syncing = false;
  bool _again = false; // gönderim sürerken yeni fiş geldiyse tur bitince tekrar çalış

  List<QueuedReceipt> itemsFor(String userId) => _items.where((e) => e.userId == userId).toList();

  /// Sepete eklenmiş ama henüz sunucuya yüklenmemiş fişler
  List<QueuedReceipt> draftsFor(String userId) =>
      _items.where((e) => e.userId == userId && e.payload['draft'] == true).toList();

  /// Sepeti sıfırlarken telefonda bekleyen (yüklenmemiş) sepet fişlerini de sil
  Future<int> removeDrafts(String userId, {Set<String>? keys}) async {
    final list = draftsFor(userId).where((e) => keys == null || keys.contains(e.key)).toList();
    for (final e in list) {
      _items.removeWhere((x) => x.key == e.key);
      try {
        await File(e.imagePath).delete();
      } catch (_) {}
    }
    if (list.isNotEmpty) await _save();
    return list.length;
  }
  int countFor(String userId) => _items.where((e) => e.userId == userId).length;
  bool get syncing => _syncing;

  Future<void> init(SharedPreferences prefs) async {
    _prefs = prefs;
    final raw = prefs.getString(_prefsKey);
    if (raw != null) {
      try {
        _items.addAll((jsonDecode(raw) as List).map((e) => QueuedReceipt.fromJson(Map<String, dynamic>.from(e as Map))));
      } catch (_) {
        // bozuk kayıt: yok say
      }
    }
  }

  Future<void> _save() async {
    await _prefs.setString(_prefsKey, jsonEncode(_items.map((e) => e.toJson()).toList()));
    notifyListeners();
  }

  Future<QueuedReceipt> enqueue(String userId, Map<String, dynamic> payload, String sourceImagePath) async {
    final key = payload['idempotency_key'] as String;
    final dir = Directory('${(await getApplicationDocumentsDirectory()).path}/queue');
    await dir.create(recursive: true);
    final dest = '${dir.path}/$key.jpg';
    if (sourceImagePath != dest) await File(sourceImagePath).copy(dest);
    final item = QueuedReceipt(key: key, userId: userId, payload: payload, imagePath: dest, createdAt: DateTime.now());
    _items.add(item);
    await _save();
    return item;
  }

  Future<void> remove(QueuedReceipt item) async {
    _items.removeWhere((e) => e.key == item.key);
    try {
      await File(item.imagePath).delete();
    } catch (_) {}
    await _save();
  }

  /// Tek bir kaydı göndermeyi dener.
  Future<SubmitResult> _upload(ApiClient api, QueuedReceipt item) async {
    try {
      final bytes = await File(item.imagePath).readAsBytes();
      final res = await api.post(
        '/api/receipts',
        {...item.payload, 'image_base64': base64Encode(bytes)},
        timeout: const Duration(seconds: 60),
      );
      await remove(item);
      return SubmitResult(SubmitStatus.uploaded, possibleDuplicate: res['possible_duplicate'] == true);
    } on NetworkException catch (e) {
      item.lastError = e.message;
      await _save();
      return SubmitResult(SubmitStatus.queued, message: e.message);
    } on ApiException catch (e) {
      if (e.status == 409 && e.body['code'] == 'duplicate_image') {
        await remove(item);
        return SubmitResult(SubmitStatus.duplicateImage, message: e.message);
      }
      if (e.status == 401 || e.status >= 500) {
        item.lastError = e.message;
        await _save();
        return SubmitResult(SubmitStatus.queued, message: e.message);
      }
      // 400/403/413: veri hatası — kuyrukta hata notuyla kalır, kullanıcı silebilir
      item.lastError = e.message;
      item.lastErrorPermanent = true;
      await _save();
      return SubmitResult(SubmitStatus.failed, message: e.message);
    } on FileSystemException {
      await remove(item);
      return SubmitResult(SubmitStatus.failed, message: 'Fiş fotoğrafı cihazda bulunamadı');
    }
  }

  // Veri hatasıyla (400/403) kalan kayıtlar her turda boşuna denenmesin; ağ/sunucu hataları tekrar denenir
  bool _retryable(QueuedReceipt e) => !(e.lastErrorPermanent ?? false);

  /// Yeni fiş: önce kuyruğa yaz, sonra hemen göndermeyi dene.
  Future<SubmitResult> submit(ApiClient api, String userId, Map<String, dynamic> payload, String imagePath) async {
    final item = await enqueue(userId, payload, imagePath);
    return _upload(api, item);
  }

  /// Seri tarama: fiş telefona yazılır, gönderim arka planda yapılır; personel beklemeden sıradaki fişe geçer.
  Future<SubmitResult> submitInBackground(ApiClient api, String userId, Map<String, dynamic> payload, String imagePath) async {
    await enqueue(userId, payload, imagePath);
    // ignore: discarded_futures
    sync(api, userId);
    return SubmitResult(SubmitStatus.accepted);
  }

  /// Bekleyen tüm fişleri sırayla gönder. Dönüş: gönderilen sayısı.
  Future<int> sync(ApiClient api, String userId) async {
    if (_syncing) {
      _again = true;
      return 0;
    }
    _syncing = true;
    notifyListeners();
    var sent = 0;
    try {
      do {
        _again = false;
        var offline = false;
        for (final item in itemsFor(userId).where(_retryable)) {
          final r = await _upload(api, item);
          if (r.status == SubmitStatus.uploaded) sent++;
          if (r.status == SubmitStatus.queued) {
            offline = true; // bağlantı yok: sonra tekrar
            break;
          }
        }
        if (offline) break;
      } while (_again);
    } finally {
      _syncing = false;
      notifyListeners();
    }
    return sent;
  }
}
