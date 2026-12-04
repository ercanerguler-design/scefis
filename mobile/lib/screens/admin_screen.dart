import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/app_state.dart';
import '../core/theme.dart';
import '../widgets/common.dart';

const _roles = {
  'employee': 'Personel',
  'station_manager': 'İstasyon müdürü',
  'regional_manager': 'Bölge yöneticisi',
  'company_admin': 'Şirket yöneticisi',
};

/// Şirket yöneticisi: istasyon ve kullanıcı yönetimi
class AdminScreen extends StatelessWidget {
  const AdminScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Yönetim'),
          bottom: const TabBar(tabs: [Tab(text: 'İstasyonlar'), Tab(text: 'Kullanıcılar')]),
        ),
        body: const TabBarView(children: [_StationsTab(), _UsersTab()]),
      ),
    );
  }
}

class _StationsTab extends StatefulWidget {
  const _StationsTab();

  @override
  State<_StationsTab> createState() => _StationsTabState();
}

class _StationsTabState extends State<_StationsTab> {
  List<Map<String, dynamic>>? _items;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await app.api.get('/api/stations');
      if (mounted) setState(() => _items = (d['stations'] as List).cast<Map<String, dynamic>>());
    } catch (e) {
      if (mounted) setState(() => _error = app.errorText(e));
    }
  }

  Future<void> _add() async {
    final name = TextEditingController();
    final code = TextEditingController();
    final address = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Yeni istasyon / şube'),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: name, decoration: const InputDecoration(labelText: 'Ad *')),
            TextField(controller: code, decoration: const InputDecoration(labelText: 'Kod (ör. ANK01)')),
            TextField(controller: address, decoration: const InputDecoration(labelText: 'Adres')),
          ]),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Ekle')),
        ],
      ),
    );
    final body = {'name': name.text, 'code': code.text, 'address': address.text};
    name.dispose();
    code.dispose();
    address.dispose();
    if (ok != true) return;
    try {
      await app.api.post('/api/stations', body);
      await app.refreshMe();
      await _load();
      if (mounted) showSnack(context, 'İstasyon eklendi.');
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    return Scaffold(
      floatingActionButton: FloatingActionButton(onPressed: _add, child: const Icon(Icons.add_business_outlined)),
      body: items == null
          ? Center(child: _error != null ? Text(_error!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 90),
                children: [
                  if (items.isEmpty) const EmptyState(icon: Icons.store_outlined, text: 'Henüz istasyon yok. + ile ekleyin.'),
                  for (final s in items)
                    Card(
                      elevation: 0,
                      child: ListTile(
                        leading: const Icon(Icons.local_gas_station_outlined, color: Brand.navy),
                        title: Text(s['name'] as String),
                        subtitle: Text([
                          if (s['code'] != null) s['code'] as String,
                          '${s['member_count']} kullanıcı',
                          if (s['address'] != null) s['address'] as String,
                        ].join(' · ')),
                      ),
                    ),
                ],
              ),
            ),
    );
  }
}

class _UsersTab extends StatefulWidget {
  const _UsersTab();

  @override
  State<_UsersTab> createState() => _UsersTabState();
}

class _UsersTabState extends State<_UsersTab> {
  List<Map<String, dynamic>>? _items;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await app.api.get('/api/users');
      if (mounted) setState(() => _items = (d['users'] as List).cast<Map<String, dynamic>>());
    } catch (e) {
      if (mounted) setState(() => _error = app.errorText(e));
    }
  }

  Future<void> _add() async {
    await app.refreshMe();
    if (!mounted) return;
    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _NewUserSheet(),
    );
    if (created == true) {
      await _load();
      if (mounted) showSnack(context, 'Kullanıcı oluşturuldu. Giriş bilgilerini kendisine iletin.');
    }
  }

  String _genPassword() {
    const a = 'ABCDEFGHJKLMNPRSTUVYZabcdefghjkmnprstuvyz23456789';
    final r = Random.secure();
    return 'Sce-${List.generate(8, (_) => a[r.nextInt(a.length)]).join()}';
  }

  Future<void> _changePassword(Map<String, dynamic> u) async {
    final c = TextEditingController(text: _genPassword());
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Şifre değiştir'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(u['full_name'] as String, style: const TextStyle(fontWeight: FontWeight.w700)),
          Text(u['email'] as String, style: const TextStyle(color: Brand.muted)),
          const SizedBox(height: 12),
          TextField(controller: c, decoration: fieldDecoration.copyWith(labelText: 'Yeni şifre (en az 6)')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Kaydet')),
        ],
      ),
    );
    final pw = c.text.trim();
    c.dispose();
    if (ok != true) return;
    try {
      await app.api.patch('/api/users/${u['id']}', {'password': pw});
      await Clipboard.setData(ClipboardData(
          text: 'SCE FİŞ giriş bilgileriniz\nE-posta: ${u['email']}\nŞifre: $pw\n(Profil > Şifre değiştir bölümünden değiştirebilirsiniz.)'));
      if (mounted) showSnack(context, 'Şifre değişti. Giriş bilgileri panoya kopyalandı, personele iletin.');
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    }
  }

  Future<void> _toggle(Map<String, dynamic> u) async {
    final active = u['is_active'] == true;
    try {
      await app.api.patch('/api/users/${u['id']}', {'is_active': !active});
      await _load();
      if (mounted) showSnack(context, active ? 'Kullanıcı pasifleştirildi (giriş yapamaz).' : 'Kullanıcı yeniden aktif.');
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    }
  }

  Future<void> _delete(Map<String, dynamic> u) async {
    final receipts = (u['receipt_count'] as num?)?.toInt() ?? 0;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.person_remove_outlined, color: Brand.red),
        title: const Text('Kullanıcıyı sil'),
        content: Text('${u['full_name']} silinsin mi?\n\n'
            '${receipts > 0 ? 'Hesap kapatılır. Eklediği $receipts fiş şirket kayıtlarında korunur.' : 'Hesap tamamen silinir.'}\n'
            'Bu işlem geri alınamaz.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Brand.red),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Sil'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await app.api.delete('/api/users/${u['id']}');
      await _load();
      if (mounted) showSnack(context, '${u['full_name']} silindi.');
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    }
  }

  Future<void> _actions(Map<String, dynamic> u) async {
    final self = u['id'] == app.me?.userId;
    final active = u['is_active'] == true;
    final action = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(
            title: Text(u['full_name'] as String, style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('${u['email']} · ${u['role_label'] ?? u['role']}'),
          ),
          const Divider(height: 1),
          ListTile(
            leading: const Icon(Icons.key_outlined),
            title: const Text('Şifresini değiştir'),
            onTap: () => Navigator.pop(ctx, 'password'),
          ),
          if (!self)
            ListTile(
              leading: Icon(active ? Icons.pause_circle_outline : Icons.play_circle_outline),
              title: Text(active ? 'Pasifleştir (giriş yapamaz)' : 'Aktifleştir'),
              onTap: () => Navigator.pop(ctx, 'toggle'),
            ),
          if (!self)
            ListTile(
              leading: const Icon(Icons.delete_outline, color: Brand.red),
              title: const Text('Kullanıcıyı sil', style: TextStyle(color: Brand.red)),
              onTap: () => Navigator.pop(ctx, 'delete'),
            ),
          const SizedBox(height: 8),
        ]),
      ),
    );
    switch (action) {
      case 'password':
        await _changePassword(u);
      case 'toggle':
        await _toggle(u);
      case 'delete':
        await _delete(u);
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    return Scaffold(
      floatingActionButton: FloatingActionButton(onPressed: _add, child: const Icon(Icons.person_add_alt_1)),
      body: items == null
          ? Center(child: _error != null ? Text(_error!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 90),
                children: [
                  for (final u in items)
                    Card(
                      elevation: 0,
                      child: ListTile(
                        onTap: () => _actions(u),
                        leading: CircleAvatar(
                          child: Text((u['full_name'] as String).isEmpty ? '?' : (u['full_name'] as String)[0]),
                        ),
                        title: Text(u['full_name'] as String),
                        subtitle: Text([
                          u['email'] as String,
                          (u['role_label'] ?? u['role']) as String,
                          ...((u['stations'] as List).map((s) => (s as Map)['name'] as String)),
                        ].join(' · '), maxLines: 2, overflow: TextOverflow.ellipsis),
                        trailing: u['is_active'] == true
                            ? const Icon(Icons.more_vert)
                            : const Text('Pasif', style: TextStyle(color: Brand.red)),
                      ),
                    ),
                ],
              ),
            ),
    );
  }
}

class _NewUserSheet extends StatefulWidget {
  const _NewUserSheet();

  @override
  State<_NewUserSheet> createState() => _NewUserSheetState();
}

class _NewUserSheetState extends State<_NewUserSheet> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  String _role = 'employee';
  final Set<String> _stations = {};
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final s = app.station;
    if (s != null) _stations.add(s.id);
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await app.api.post('/api/users', {
        'full_name': _name.text,
        'email': _email.text,
        'password': _password.text,
        'role': _role,
        'station_ids': _stations.toList(),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = app.errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final stations = app.me?.stations ?? const [];
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Yeni kullanıcı', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
            const SizedBox(height: 12),
            TextField(controller: _name, decoration: fieldDecoration.copyWith(labelText: 'Ad soyad')),
            const SizedBox(height: 10),
            TextField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              autocorrect: false,
              decoration: fieldDecoration.copyWith(labelText: 'E-posta'),
            ),
            const SizedBox(height: 10),
            TextField(controller: _password, decoration: fieldDecoration.copyWith(labelText: 'Geçici şifre (en az 6)')),
            const SizedBox(height: 14),
            const Text('Rol', style: TextStyle(fontWeight: FontWeight.w700)),
            Wrap(
              spacing: 8,
              children: [
                for (final e in _roles.entries)
                  ChoiceChip(label: Text(e.value), selected: _role == e.key, onSelected: (_) => setState(() => _role = e.key)),
              ],
            ),
            const SizedBox(height: 14),
            Text(_role == 'company_admin' ? 'İstasyonlar (yönetici hepsini görür)' : 'Yetkili olduğu istasyonlar',
                style: const TextStyle(fontWeight: FontWeight.w700)),
            for (final s in stations)
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _stations.contains(s.id),
                title: Text(s.name),
                onChanged: (v) => setState(() => v == true ? _stations.add(s.id) : _stations.remove(s.id)),
              ),
            if (_error != null) Text(_error!, style: const TextStyle(color: Brand.red)),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: _busy ? null : _save,
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
              child: Text(_busy ? 'Kaydediliyor…' : 'Kullanıcıyı oluştur'),
            ),
          ],
        ),
      ),
    );
  }
}
