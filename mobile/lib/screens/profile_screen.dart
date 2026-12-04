import 'package:flutter/material.dart';

import '../core/app_state.dart';
import '../core/theme.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  Future<void> _logout(BuildContext context) async {
    final me = app.me!;
    final pending = app.queue.countFor(me.userId);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Çıkış yap'),
        content: Text(pending > 0
            ? '$pending fiş henüz gönderilmedi. Çıkış yaparsanız tekrar giriş yapana kadar gönderilmez. Devam edilsin mi?'
            : 'Hesabınızdan çıkış yapılsın mı?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Çıkış yap')),
        ],
      ),
    );
    if (ok == true) await app.logout();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([app, app.queue]),
      builder: (context, _) {
        final me = app.me;
        if (me == null) return const SizedBox.shrink();
        final pending = app.queue.countFor(me.userId);
        return Scaffold(
          appBar: AppBar(title: const Text('Profil')),
          body: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Card(
                elevation: 0,
                child: ListTile(
                  leading: CircleAvatar(
                    backgroundColor: Brand.navy,
                    foregroundColor: Colors.white,
                    child: Text(me.fullName.isEmpty ? '?' : me.fullName[0]),
                  ),
                  title: Text(me.fullName, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${me.email}\n${me.roleLabel} · ${me.companyName}'),
                  isThreeLine: true,
                ),
              ),
              Card(
                elevation: 0,
                child: Column(children: [
                  ListTile(
                    leading: const Icon(Icons.store_mall_directory_outlined),
                    title: const Text('Yetkili istasyonlar'),
                    subtitle: Text(me.stations.isEmpty ? 'Yok' : me.stations.map((s) => s.name).join(', ')),
                  ),
                  ListTile(
                    leading: const Icon(Icons.cloud_upload_outlined),
                    title: const Text('Gönderilmeyi bekleyen fişler'),
                    subtitle: Text(pending == 0 ? 'Hepsi gönderildi' : '$pending fiş'),
                    trailing: app.queue.syncing
                        ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        : pending == 0
                            ? null
                            : TextButton(
                                onPressed: () async {
                                  final n = await app.syncQueue();
                                  if (context.mounted) showSnack(context, '$n fiş gönderildi.');
                                },
                                child: const Text('Şimdi gönder'),
                              ),
                  ),
                  ListTile(
                    leading: const Icon(Icons.dns_outlined),
                    title: const Text('Sunucu'),
                    subtitle: Text(app.apiUrl),
                  ),
                  const ListTile(
                    leading: Icon(Icons.info_outline),
                    title: Text('Sürüm'),
                    subtitle: Text('SCE Fiş $kAppVersion · SCE INNOVATION'),
                  ),
                ]),
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: () => _logout(context),
                style: OutlinedButton.styleFrom(foregroundColor: Brand.red, minimumSize: const Size.fromHeight(50)),
                icon: const Icon(Icons.logout),
                label: const Text('Çıkış yap'),
              ),
              const SizedBox(height: 16),
              const Text(
                'SCE Fiş, fişlerin dijital arşivlenmesini ve raporlanmasını sağlar; resmi e-belgelerin yerine geçmez.',
                textAlign: TextAlign.center,
                style: TextStyle(color: Brand.muted, fontSize: 12),
              ),
            ],
          ),
        );
      },
    );
  }
}
