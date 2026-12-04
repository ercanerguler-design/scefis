import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

class ApiException implements Exception {
  final int status;
  final String message;
  final Map<String, dynamic> body;
  ApiException(this.status, this.message, [this.body = const {}]);
  bool get isUnauthorized => status == 401;
  @override
  String toString() => message;
}

class NetworkException implements Exception {
  final String message;
  NetworkException([this.message = 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.']);
  @override
  String toString() => message;
}

class ApiClient {
  String baseUrl;
  String? token;
  final http.Client _http = http.Client();

  ApiClient({required this.baseUrl, this.token});

  String get _base => baseUrl.trim().replaceAll(RegExp(r'/+$'), '');

  Uri uri(String path, [Map<String, String>? query]) {
    final u = Uri.parse('$_base$path');
    return (query == null || query.isEmpty) ? u : u.replace(queryParameters: query);
  }

  Uri _safeUri(String path, Map<String, String>? query) {
    Uri? u;
    try {
      u = uri(path, query);
    } on FormatException {
      u = null;
    }
    if (u == null || !u.hasScheme || u.host.isEmpty) {
      throw NetworkException('Sunucu adresi geçersiz: $baseUrl');
    }
    return u;
  }

  Map<String, String> get authHeaders => token == null ? {} : {'Authorization': 'Bearer $token'};

  Future<Map<String, dynamic>> get(String path, [Map<String, String>? query]) =>
      _send('GET', path, query: query);

  Future<Map<String, dynamic>> post(String path, Map<String, dynamic> body,
          {Duration timeout = const Duration(seconds: 25)}) =>
      _send('POST', path, body: body, timeout: timeout);

  Future<Map<String, dynamic>> patch(String path, Map<String, dynamic> body) =>
      _send('PATCH', path, body: body);

  Future<Map<String, dynamic>> delete(String path, [Map<String, dynamic>? body]) =>
      _send('DELETE', path, body: body);

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Map<String, String>? query,
    Duration timeout = const Duration(seconds: 20),
  }) async {
    final target = _safeUri(path, query);
    final req = http.Request(method, target);
    req.headers.addAll(authHeaders);
    req.headers['Accept'] = 'application/json';
    if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.body = jsonEncode(body);
    }

    http.Response res;
    try {
      final streamed = await _http.send(req).timeout(timeout);
      res = await http.Response.fromStream(streamed).timeout(timeout);
    } on SocketException {
      throw NetworkException();
    } on TimeoutException {
      throw NetworkException('Sunucu yanıt vermedi (zaman aşımı).');
    } on HandshakeException {
      throw NetworkException('Güvenli bağlantı kurulamadı.');
    } on http.ClientException {
      throw NetworkException();
    }

    Map<String, dynamic> data = {};
    try {
      final d = jsonDecode(utf8.decode(res.bodyBytes));
      if (d is Map<String, dynamic>) data = d;
    } catch (_) {}

    if (res.statusCode >= 400) {
      throw ApiException(res.statusCode, (data['error'] as String?) ?? 'İşlem başarısız (${res.statusCode})', data);
    }
    return data;
  }
}
