import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'models.dart';
import 'upload_queue.dart';

/// Derleme sırasında verilir: flutter build apk --dart-define=API_URL=https://scefis.vercel.app
const String kDefaultApiUrl = String.fromEnvironment('API_URL', defaultValue: '');
const String kAppVersion = String.fromEnvironment('APP_VERSION', defaultValue: '1.0.0');

class AppState extends ChangeNotifier {
  late SharedPreferences _prefs;
  late ApiClient api;
  final queue = UploadQueue();
  Me? me;
  String? _stationId;
  bool ready = false;

  /// "Beni hatırla": e-posta + şifre cihazın güvenli deposunda (Android Keystore) şifreli tutulur.
  final _secure = const FlutterSecureStorage();
  String? savedEmail;
  String? savedPassword;
  bool rememberMe = true;

  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    await queue.init(_prefs);
    rememberMe = _prefs.getBool('remember_me') ?? true;
    try {
      savedEmail = await _secure.read(key: 'email') ?? _prefs.getString('last_email');
      savedPassword = await _secure.read(key: 'password');
    } catch (_) {
      // güvenli depo okunamazsa (ör. yedekten geri yükleme) sessizce geç
    }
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

  Future<void> login(String url, String email, String password, {bool? remember}) async {
    api.baseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    api.token = null;
    final d = await api.post('/api/auth/login', {'email': email.trim(), 'password': password});
    api.token = d['token'] as String;
    final meJson = d['me'] as Map<String, dynamic>;
    me = Me.fromJson(meJson);
    await _prefs.setString('api_url', api.baseUrl);
    await _prefs.setString('token', api.token!);
    await _prefs.setString('me', jsonEncode(meJson));
    await _prefs.setString('last_email', email.trim());
    if (remember != null) {
      rememberMe = remember;
      await _prefs.setBool('remember_me', remember);
      try {
        if (remember) {
          await _secure.write(key: 'email', value: email.trim());
          await _secure.write(key: 'password', value: password);
          savedEmail = email.trim();
          savedPassword = password;
        } else {
          await _secure.delete(key: 'password');
          savedPassword = null;
        }
      } catch (_) {}
    }
    _fixStation();
    notifyListeners();
    syncQueue();
  }

  /// Oturum süresi dolduğunda kayıtlı bilgilerle sessizce yeniden giriş dener.
  Future<bool> _silentRelogin() async {
    final e = savedEmail, p = savedPassword;
    if (!rememberMe || e == null || p == null) return false;
    try {
      await login(api.baseUrl, e, p);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<String> forgotPassword(String url, String email) async {
    api.baseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    final d = await api.post('/api/auth/forgot', {'email': email.trim()});
    return (d['message'] as String?) ?? 'Talebiniz alındı.';
  }

  Future<void> changePassword(String current, String next) async {
    await api.post('/api/me/password', {'current_password': current, 'new_password': next});
    if (rememberMe && savedPassword != null) {
      try {
        await _secure.write(key: 'password', value: next);
        savedPassword = next;
      } catch (_) {}
    }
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
      if (e.isUnauthorized && !await _silentRelogin()) await logout();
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
