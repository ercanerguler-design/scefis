import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/app_state.dart';
import '../core/theme.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController(text: app.savedEmail ?? '');
  final _password = TextEditingController(text: app.rememberMe ? (app.savedPassword ?? '') : '');
  final _server = TextEditingController(text: app.apiUrl);
  bool _busy = false;
  bool _showServer = app.apiUrl.isEmpty;
  bool _obscure = true;
  bool _remember = app.rememberMe;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _server.dispose();
    super.dispose();
  }

  Future<void> _login() async {
    if (_email.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = 'E-posta ve şifrenizi girin.');
      return;
    }
    if (_server.text.trim().isEmpty) {
      setState(() {
        _showServer = true;
        _error = 'Sunucu adresini girin.';
      });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await app.login(_server.text, _email.text, _password.text, remember: _remember);
    } catch (e) {
      if (mounted) setState(() => _error = app.errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _forgot() async {
    final ctrl = TextEditingController(text: _email.text.trim());
    final email = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Şifremi unuttum'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Kayıtlı e-posta adresinizi yazın. Talebiniz yöneticiye iletilir ve size yeni şifre verilir.',
                style: TextStyle(color: Brand.muted)),
            const SizedBox(height: 14),
            TextField(
              controller: ctrl,
              keyboardType: TextInputType.emailAddress,
              autofocus: true,
              decoration: fieldDecoration.copyWith(labelText: 'E-posta', prefixIcon: const Icon(Icons.mail_outline)),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, ctrl.text.trim()), child: const Text('Talep gönder')),
        ],
      ),
    );
    if (email == null || email.isEmpty || !mounted) return;
    try {
      final msg = await app.forgotPassword(_server.text, email);
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          icon: const Icon(Icons.mark_email_read_outlined, color: Brand.green, size: 36),
          title: const Text('Talebiniz alındı'),
          content: Text(msg),
          actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Tamam'))],
        ),
      );
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    }
  }

  Future<void> _register() async {
    final base = _server.text.trim().replaceAll(RegExp(r'/+$'), '');
    if (base.isEmpty) return;
    await launchUrl(Uri.parse('$base/kayit'), mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: Stack(
        children: [
          // Üstte marka degrade bandı
          Container(
            height: 300,
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFFE9FAFB), Color(0xFFF4F7FC)],
              ),
            ),
          ),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(22, 24, 22, 24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Center(
                        child: Container(
                          width: 64,
                          height: 64,
                          decoration: BoxDecoration(
                            color: Brand.navy,
                            borderRadius: BorderRadius.circular(18),
                            boxShadow: [BoxShadow(color: Brand.navy.withAlpha(50), blurRadius: 20, offset: const Offset(0, 8))],
                          ),
                          child: const Icon(Icons.document_scanner_outlined, color: Brand.turquoise, size: 32),
                        ),
                      ),
                      const SizedBox(height: 16),
                      const Text.rich(
                        TextSpan(children: [
                          TextSpan(text: 'SCE ', style: TextStyle(color: Brand.navy)),
                          TextSpan(text: 'FİŞ', style: TextStyle(color: Color(0xFF0E8F99))),
                        ]),
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 34, fontWeight: FontWeight.w800, letterSpacing: .5),
                      ),
                      const SizedBox(height: 4),
                      const Text('Tara. Topla. Raporla.',
                          textAlign: TextAlign.center, style: TextStyle(color: Brand.muted, fontSize: 15)),
                      const SizedBox(height: 28),
                      Container(
                        padding: const EdgeInsets.all(22),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(22),
                          border: Border.all(color: const Color(0xFFE3E9F2)),
                          boxShadow: const [BoxShadow(color: Color(0x140B1F3A), blurRadius: 30, offset: Offset(0, 12))],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text('Giriş yap',
                                style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: Brand.navy)),
                            const SizedBox(height: 4),
                            const Text('Şirketinizin verdiği hesapla giriş yapın.',
                                style: TextStyle(color: Brand.muted, fontSize: 13.5)),
                            const SizedBox(height: 18),
                            TextField(
                              controller: _email,
                              keyboardType: TextInputType.emailAddress,
                              autocorrect: false,
                              autofillHints: const [AutofillHints.username, AutofillHints.email],
                              textInputAction: TextInputAction.next,
                              decoration: fieldDecoration.copyWith(
                                labelText: 'E-posta adresi',
                                prefixIcon: const Icon(Icons.mail_outline),
                              ),
                            ),
                            const SizedBox(height: 12),
                            TextField(
                              controller: _password,
                              obscureText: _obscure,
                              autofillHints: const [AutofillHints.password],
                              onSubmitted: (_) => _login(),
                              decoration: fieldDecoration.copyWith(
                                labelText: 'Şifre',
                                prefixIcon: const Icon(Icons.lock_outline),
                                suffixIcon: IconButton(
                                  icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                                  onPressed: () => setState(() => _obscure = !_obscure),
                                ),
                              ),
                            ),
                            const SizedBox(height: 4),
                            Row(
                              children: [
                                Expanded(
                                  child: InkWell(
                                    borderRadius: BorderRadius.circular(8),
                                    onTap: () => setState(() => _remember = !_remember),
                                    child: Row(children: [
                                      Checkbox(
                                        value: _remember,
                                        visualDensity: VisualDensity.compact,
                                        onChanged: (v) => setState(() => _remember = v ?? true),
                                      ),
                                      const Text('Beni hatırla', style: TextStyle(fontWeight: FontWeight.w500)),
                                    ]),
                                  ),
                                ),
                                TextButton(onPressed: _forgot, child: const Text('Şifremi unuttum')),
                              ],
                            ),
                            if (_showServer) ...[
                              const SizedBox(height: 6),
                              TextField(
                                controller: _server,
                                keyboardType: TextInputType.url,
                                autocorrect: false,
                                decoration: fieldDecoration.copyWith(
                                  labelText: 'Sunucu adresi',
                                  hintText: 'https://scefis.vercel.app',
                                  prefixIcon: const Icon(Icons.cloud_outlined),
                                ),
                              ),
                            ],
                            if (_error != null) ...[
                              const SizedBox(height: 12),
                              Container(
                                padding: const EdgeInsets.all(12),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFFDECEC),
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Row(children: [
                                  const Icon(Icons.error_outline, color: Brand.red, size: 20),
                                  const SizedBox(width: 8),
                                  Expanded(child: Text(_error!, style: const TextStyle(color: Brand.red))),
                                ]),
                              ),
                            ],
                            const SizedBox(height: 16),
                            FilledButton(
                              onPressed: _busy ? null : _login,
                              style: FilledButton.styleFrom(
                                minimumSize: const Size.fromHeight(54),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              ),
                              child: _busy
                                  ? const SizedBox(
                                      width: 22,
                                      height: 22,
                                      child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                                  : const Text('Giriş yap', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 18),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Text('Hesabınız yok mu?', style: TextStyle(color: Brand.muted)),
                          TextButton(onPressed: _register, child: const Text('İşletme kaydı')),
                        ],
                      ),
                      if (!_showServer)
                        TextButton(
                          onPressed: () => setState(() => _showServer = true),
                          style: TextButton.styleFrom(foregroundColor: Brand.muted),
                          child: const Text('Sunucu ayarı', style: TextStyle(fontSize: 12.5)),
                        ),
                      const SizedBox(height: 8),
                      const Text('© SCE INNOVATION',
                          textAlign: TextAlign.center, style: TextStyle(color: Brand.muted, fontSize: 12)),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
