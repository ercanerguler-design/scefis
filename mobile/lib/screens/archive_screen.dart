import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';

import '../core/app_state.dart';
import '../core/format.dart';
import '../core/models.dart';
import '../core/theme.dart';
import '../core/upload_queue.dart';
import '../widgets/common.dart';
import 'receipt_detail_screen.dart';

class ArchiveScreen extends StatefulWidget {
  const ArchiveScreen({super.key});

  @override
  State<ArchiveScreen> createState() => ArchiveScreenState();
}

class ArchiveScreenState extends State<ArchiveScreen> {
  final _items = <Receipt>[];
  final _scroll = ScrollController();
  final _search = TextEditingController();
  Timer? _debounce;
  String? _type;
  String? _status;
  bool _loading = false;
  bool _hasMore = true;
  String? _error;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 300) _load();
    });
    reload();
  }

  @override
  void dispose() {
    _scroll.dispose();
    _search.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> reload() async {
    _generation++;
    setState(() {
      _items.clear();
      _hasMore = true;
      _loading = false;
      _error = null;
    });
    await _load();
  }

  Future<void> _load() async {
    if (_loading || !_hasMore) return;
    final gen = _generation;
    setState(() => _loading = true);
    try {
      final q = <String, String>{'limit': '30', 'offset': '${_items.length}'};
      if (_type != null) q['type'] = _type!;
      if (_status != null) q['status'] = _status!;
      if (_search.text.trim().isNotEmpty) q['q'] = _search.text.trim();
      final d = await app.api.get('/api/receipts', q);
      if (!mounted || gen != _generation) return;
      setState(() {
        _items.addAll((d['receipts'] as List).map((e) => Receipt.fromJson(e as Map<String, dynamic>)));
        _hasMore = d['has_more'] == true;
        _error = null;
      });
    } catch (e) {
      if (mounted && gen == _generation) setState(() => _error = app.errorText(e));
    } finally {
      if (mounted && gen == _generation) setState(() => _loading = false);
    }
  }

  Widget _chip(String label, String? value, String? current, void Function(String?) onSel) => Padding(
        padding: const EdgeInsets.only(right: 8),
        child: ChoiceChip(
          label: Text(label),
          selected: current == value,
          onSelected: (_) {
            onSel(value);
            reload();
          },
        ),
      );

  @override
  Widget build(BuildContext context) {
    final me = app.me!;
    return Scaffold(
      appBar: AppBar(title: const Text('Fiş arşivi')),
      body: RefreshIndicator(
        onRefresh: () async {
          await app.syncQueue();
          await reload();
        },
        child: ListView(
          controller: _scroll,
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 100),
          children: [
            TextField(
              controller: _search,
              textInputAction: TextInputAction.search,
              onChanged: (_) {
                _debounce?.cancel();
                _debounce = Timer(const Duration(milliseconds: 500), reload);
              },
              decoration: fieldDecoration.copyWith(
                hintText: 'Fiş no, firma veya plaka ara',
                prefixIcon: const Icon(Icons.search),
              ),
            ),
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(children: [
                _chip('Tümü', null, _type, (v) => _type = v),
                _chip('Akaryakıt', 'fuel', _type, (v) => _type = v),
                _chip('Gider', 'expense', _type, (v) => _type = v),
                _chip('Diğer', 'other', _type, (v) => _type = v),
              ]),
            ),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(children: [
                _chip('Her durum', null, _status, (v) => _status = v),
                _chip('Kontrol bekleyen', 'pending_review', _status, (v) => _status = v),
                _chip('Onaylı', 'approved', _status, (v) => _status = v),
                _chip('Reddedilen', 'rejected', _status, (v) => _status = v),
              ]),
            ),
            const SizedBox(height: 8),
            ListenableBuilder(
              listenable: app.queue,
              builder: (context, _) {
                final queued = app.queue.itemsFor(me.userId);
                if (queued.isEmpty) return const SizedBox.shrink();
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Text('Telefonda bekleyen (${queued.length})',
                          style: const TextStyle(fontWeight: FontWeight.w700, color: Brand.orange)),
                    ),
                    for (final q in queued) _QueuedTile(item: q),
                    const Divider(height: 24),
                  ],
                );
              },
            ),
            for (final r in _items)
              ReceiptTile(
                r: r,
                onTap: () async {
                  final changed = await Navigator.of(context)
                      .push<bool>(MaterialPageRoute(builder: (_) => ReceiptDetailScreen(id: r.id)));
                  if (changed == true) reload();
                },
              ),
            if (_loading) const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.all(16),
                child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: Brand.red)),
              ),
            if (!_loading && _items.isEmpty && _error == null)
              const EmptyState(icon: Icons.inbox_outlined, text: 'Bu filtreye uygun fiş yok.'),
          ],
        ),
      ),
    );
  }
}

class _QueuedTile extends StatelessWidget {
  final QueuedReceipt item;
  const _QueuedTile({required this.item});

  @override
  Widget build(BuildContext context) {
    final total = item.payload['total_amount'] as num?;
    return Card(
      elevation: 0,
      color: const Color(0xFFFFF4E5),
      child: ListTile(
        leading: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: Image.file(File(item.imagePath), width: 44, height: 44, fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => const Icon(Icons.image_not_supported_outlined)),
        ),
        title: Text((item.payload['vendor_name'] as String?) ?? 'Gönderilmemiş fiş'),
        subtitle: Text(item.lastError ?? 'Gönderilmeyi bekliyor · ${fmtDateTime(item.createdAt)}',
            maxLines: 2, overflow: TextOverflow.ellipsis),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text(fmtMoney(total?.toDouble()), style: const TextStyle(fontWeight: FontWeight.w700)),
            InkWell(
              onTap: () async {
                final ok = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('Bekleyen fişi sil?'),
                    content: const Text('Bu fiş sunucuya hiç gönderilmedi. Silinirse geri alınamaz.'),
                    actions: [
                      TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
                      TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Sil')),
                    ],
                  ),
                );
                if (ok == true) await app.queue.remove(item);
              },
              child: const Padding(
                padding: EdgeInsets.only(top: 4),
                child: Text('Sil', style: TextStyle(color: Brand.red, fontSize: 12)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
