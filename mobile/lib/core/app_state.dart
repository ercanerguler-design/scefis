import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'models.dart';
import 'upload_queue.dart';

/// Derleme sırasında verilir: flutter build apk --dart-define=API_URL=https://sce-fis.vercel.app
const String kDefaultApiUrl = String.fromEnvironment('API_URL', defaultValue: '');
const String kAppVersion = String.fromEnvironment('APP_VERSION', defaultValue: '1.0.0');

class AppState extends ChangeNotifier {
  late SharedPreferences _prefs;
  late ApiClient api;
  final queue = UploadQueue();
  Me? me;
  String? _stationId;
  bool ready = false;

  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    await queue.init(_prefs);
    api = ApiClient(baseUrl: _prefs.getString('api_url') ?? kDefaultApiUrl, token: _prefs.getString('token'));
    final meJson = _prefs.getString('me');
    if (api.token != null && meJson != null) {
      try {
        me = Me.fromJson(jsonDecode(meJson) as Map<String, dynamic>);
        _stationId = _prefs.getString('station_id');
        _fixStation();
      } catch (_) {
        me = null;
      }
    }
    ready = true;
    notifyListeners();
    if (me != null) {
      refreshMe();
      syncQueue();
    }
  }

  String get apiUrl => api.baseUrl;

  Station? get station {
    final m = me;
    if (m == null || m.stations.isEmpty) return null;
    return m.stations.firstWhere((s) => s.id == _stationId, orElse: () => m.stations.first);
  }

  void selectStation(String id) {
    _stationId = id;
    _prefs.setString('station_id', id);
    notifyListeners();
  }

  void _fixStation() {
    final s = station;
    _stationId = s?.id;
  }

  Future<void> login(String url, String email, String password) async {
    api.baseUrl = url.trim();
    api.token = null;
    final d = await api.post('/api/auth/login', {'email': email.trim(), 'password': password});
    api.token = d['token'] as String;
    final meJson = d['me'] as Map<String, dynamic>;
    me = Me.fromJson(meJson);
    await _prefs.setString('api_url', api.baseUrl);
    await _prefs.setString('token', api.token!);
    await _prefs.setString('me', jsonEncode(meJson));
    _fixStation();
    notifyListeners();
    syncQueue();
  }

  Future<void> refreshMe() async {
    if (api.token == null) return;
    try {
      final d = await api.get('/api/me');
      me = Me.fromJson(d);
      await _prefs.setString('me', jsonEncode(d));
      _fixStation();
      notifyListeners();
    } on ApiException catch (e) {
      if (e.isUnauthorized) await logout();
    } on NetworkException {
      // çevrimdışı: önbellekteki bilgiyle devam
    }
  }

  Future<int> syncQueue() async {
    final m = me;
    if (m == null) return 0;
    return queue.sync(api, m.userId);
  }

  Future<void> logout() async {
    api.token = null;
    me = null;
    await _prefs.remove('token');
    await _prefs.remove('me');
    notifyListeners();
  }

  /// Ekranlar için ortak hata işleme: oturum düştüyse çıkış yapar.
  String errorText(Object e) {
    if (e is ApiException && e.isUnauthorized) {
      logout();
      return 'Oturum süresi doldu, tekrar giriş yapın.';
    }
    if (e is ApiException) return e.message;
    if (e is NetworkException) return e.message;
    return 'Beklenmeyen hata: $e';
  }
}

final app = AppState();

void showSnack(BuildContext context, String text, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(text),
      backgroundColor: error ? const Color(0xFFB3261E) : null,
      behavior: SnackBarBehavior.floating,
    ));
}
