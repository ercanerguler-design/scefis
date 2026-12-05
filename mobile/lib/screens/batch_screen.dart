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
import 'scan_flow.dart';

/// Toplama sepeti: personelin taradığı fişler burada birikir.
/// Yönetici bu fişleri "Onaya gönder" denene kadar görmez. Fişler karıştıysa "Sıfırla" ile toplam sıfırlanır.
class BatchScreen extends StatefulWidget {
  const BatchScreen({super.key});

  @override
  State<BatchScreen> createState() => _BatchScreenState();
}

class _BatchScreenState extends State<BatchScreen> {
  List<Receipt> _server = [];
  bool _loading = true;
  bool _busy = false;
  String? _error;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _load({bool sync = true, bool quiet = false}) async {
    if (!quiet) setState(() => _loading = true);
    if (sync) await app.syncQueue();
    try {
      final d = await app.api.get('/api/receipts/batch');
      if (!mounted) return;
      setState(() {
        _server = (d['receipts'] as List).map((e) => Receipt.fromJson(e as Map<String, dynamic>)).toList();
        _error = null;
      });
      // Yapay zekâ okuması süren fiş varsa: düzeltilen tutarlar sepete yansısın diye sessizce yenile
      _poll?.cancel();
      if (_server.any((r) => r.aiStatus == 'pending')) {
        _poll = Timer(const Duration(seconds: 4), () => _load(sync: false, quiet: true));
      }
    } catch (e) {
      if (mounted) setState(() => _error = app.errorText(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<QueuedReceipt> get _local => app.queue.draftsFor(app.me!.userId);

  double get _total {
    var t = 0.0;
    for (final r in _server) {
      t += r.totalAmount ?? 0;
    }
    for (final q in _local) {
      t += (q.payload['total_amount'] as num?)?.toDouble() ?? 0;
    }
    return t;
  }

  int get _count => _server.length + _local.length;

  /// Gönderim sürüyorsa bitmesini bekle (en fazla ~60 sn)
  Future<void> _waitSync() async {
    for (var i = 0; i < 120 && app.queue.syncing; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
  }

  Future<void> _submit() async {
    if (_count == 0) return;
    setState(() => _busy = true);
    try {
      await app.syncQueue();
      await _waitSync();
      final waiting = _local;
      if (waiting.isNotEmpty) {
        final permanent = waiting.where((e) => e.lastErrorPermanent == true).toList();
        if (mounted) {
          showSnack(
            context,
            permanent.isNotEmpty
                ? '${permanent.length} fiş yüklenemedi (${permanent.first.lastError}). Fişi sepetten çıkarıp yeniden tarayın.'
                : '${waiting.length} fiş henüz yüklenmedi. İnternet bağlantınızı kontrol edip tekrar deneyin.',
            error: true,
          );
        }
        return;
      }
      final count = _server.length;
      final total = _total;
      if (!mounted) return;
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          icon: const Icon(Icons.send_rounded, color: Brand.green),
          title: const Text('Onaya gönderilsin mi?'),
          content: Text('$count fiş · toplam ${fmtMoney(total)}\n\nGönderdikten sonra fişler yöneticinizin onayına düşer.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Gönder')),
          ],
        ),
      );
      if (ok != true) return;
      final res = await app.api.post('/api/receipts/batch', {'ids': _server.map((e) => e.id).toList()});
      if (!mounted) return;
      final review = (res['pending_review'] as num?)?.toInt() ?? 0;
      showSnack(
        context,
        '${res['count']} fiş onaya gönderildi · ${fmtMoney((res['total'] as num).toDouble())}'
        '${review > 0 ? ' · $review fiş olası mükerrer olarak işaretlendi' : ''}',
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reset() async {
    if (_count == 0) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.restart_alt_rounded, color: Brand.red),
        title: const Text('Sepet sıfırlansın mı?'),
        content: Text('Sepetteki $_count fiş (${fmtMoney(_total)}) silinecek ve toplam sıfırlanacak. '
            'Fişleri baştan yeniden tarayabilirsiniz.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Brand.red),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Sıfırla'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await app.queue.removeDrafts(app.me!.userId);
      await _waitSync();
      await app.api.delete('/api/receipts/batch');
      if (!mounted) return;
      showSnack(context, 'Sepet sıfırlandı. Fişleri yeniden tarayabilirsiniz.');
      await _load(sync: false);
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
      await _load(sync: false);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _removeServer(Receipt r) async {
    try {
      await app.api.delete('/api/receipts/${r.id}');
      if (!mounted) return;
      setState(() => _server.removeWhere((e) => e.id == r.id));
      showSnack(context, 'Fiş sepetten çıkarıldı.');
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    }
  }

  Future<void> _removeLocal(QueuedReceipt q) async {
    await app.queue.removeDrafts(app.me!.userId, keys: {q.key});
    // yükleme o sırada bittiyse sunucudan da kaldır
    await _load(sync: false);
  }

  Future<bool> _confirmRemove(String what) async =>
      await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Sepetten çıkar'),
          content: Text('$what sepetten çıkarılsın mı?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
            TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Çıkar', style: TextStyle(color: Brand.red))),
          ],
        ),
      ) ==
      true;

  Future<void> _scanMore() async {
    await startScanFlow(context, openBatch: false);
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: app.queue,
      builder: (context, _) {
        final local = _local;
        final empty = _count == 0;
        return Scaffold(
          appBar: AppBar(
            title: const Text('Toplama sepeti'),
            actions: [
              IconButton(tooltip: 'Yenile', onPressed: _busy ? null : () => _load(), icon: const Icon(Icons.refresh)),
            ],
          ),
          body: RefreshIndicator(
            onRefresh: _load,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                _Summary(count: _count, total: _total, uploading: local.length, syncing: app.queue.syncing),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: _busy || app.station == null ? null : _scanMore,
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                  icon: const Icon(Icons.document_scanner_outlined),
                  label: const Text('Sepete fiş ekle'),
                ),
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Text(_error!, style: const TextStyle(color: Brand.red), textAlign: TextAlign.center),
                  ),
                const SizedBox(height: 8),
                if (_loading && empty) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
                if (!_loading && empty)
                  const EmptyState(
                    icon: Icons.shopping_basket_outlined,
                    text: 'Sepet boş.\nFiş taradıkça burada toplanır; bitince “Onaya gönder” deyin.',
                  ),
                for (final q in local)
                  _LocalTile(
                    q: q,
                    onRemove: _busy
                        ? null
                        : () async {
                            if (await _confirmRemove('Bu fiş')) await _removeLocal(q);
                          },
                  ),
                for (final r in _server)
                  Dismissible(
                    key: ValueKey(r.id),
                    direction: _busy ? DismissDirection.none : DismissDirection.endToStart,
                    background: Container(
                      alignment: Alignment.centerRight,
                      padding: const EdgeInsets.only(right: 20),
                      decoration: BoxDecoration(color: Brand.red, borderRadius: BorderRadius.circular(14)),
                      child: const Icon(Icons.delete_outline, color: Colors.white),
                    ),
                    confirmDismiss: (_) => _confirmRemove('${fmtMoney(r.totalAmount)} tutarındaki fiş'),
                    onDismissed: (_) => _removeServer(r),
                    child: ReceiptTile(
                      r: r,
                      onTap: () async {
                        final changed = await Navigator.of(context).push<bool>(
                          MaterialPageRoute(builder: (_) => ReceiptDetailScreen(id: r.id)),
                        );
                        if (changed == true) _load(sync: false);
                      },
                    ),
                  ),
                if (_server.isNotEmpty)
                  const Padding(
                    padding: EdgeInsets.only(top: 6),
                    child: Text('Düzeltmek için fişe dokunun · çıkarmak için sola kaydırın',
                        textAlign: TextAlign.center, style: TextStyle(color: Brand.muted, fontSize: 12.5)),
                  ),
              ],
            ),
          ),
          bottomNavigationBar: SafeArea(
            minimum: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Row(
              children: [
                Expanded(
                  flex: 2,
                  child: OutlinedButton.icon(
                    onPressed: _busy || empty ? null : _reset,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Brand.red,
                      minimumSize: const Size.fromHeight(52),
                      side: BorderSide(color: empty ? Colors.black12 : Brand.red),
                    ),
                    icon: const Icon(Icons.restart_alt_rounded),
                    label: const FittedBox(child: Text('Sıfırla')),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 3,
                  child: FilledButton.icon(
                    onPressed: _busy || empty ? null : _submit,
                    style: FilledButton.styleFrom(backgroundColor: Brand.green, minimumSize: const Size.fromHeight(52)),
                    icon: _busy
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.send_rounded),
                    label: FittedBox(child: Text(empty ? 'Onaya gönder' : 'Onaya gönder ($_count)')),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _Summary extends StatelessWidget {
  final int count;
  final double total;
  final int uploading;
  final bool syncing;
  const _Summary({required this.count, required this.total, required this.uploading, required this.syncing});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(colors: [Brand.navy, Brand.navyLight], begin: Alignment.topLeft, end: Alignment.bottomRight),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('SEPET TOPLAMI',
              style: TextStyle(color: Colors.white70, fontSize: 12, letterSpacing: 0.8, fontWeight: FontWeight.w600)),
          const SizedBox(height: 4),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(fmtMoney(total), style: const TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w800)),
          ),
          const SizedBox(height: 2),
          Text('$count fiş · yöneticiniz henüz görmüyor', style: const TextStyle(color: Colors.white70)),
          if (uploading > 0) ...[
            const SizedBox(height: 10),
            Row(children: [
              if (syncing)
                const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: Brand.turquoise))
              else
                const Icon(Icons.cloud_upload_outlined, color: Brand.turquoise, size: 18),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  syncing ? '$uploading fiş yükleniyor…' : '$uploading fiş telefonda bekliyor (internet gelince yüklenir)',
                  style: const TextStyle(color: Brand.turquoise, fontSize: 13),
                ),
              ),
            ]),
          ],
        ],
      ),
    );
  }
}

class _LocalTile extends StatelessWidget {
  final QueuedReceipt q;
  final VoidCallback? onRemove;
  const _LocalTile({required this.q, required this.onRemove});

  @override
  Widget build(BuildContext context) {
    final p = q.payload;
    final total = (p['total_amount'] as num?)?.toDouble();
    final err = q.lastErrorPermanent == true;
    return Card(
      elevation: 0,
      margin: const EdgeInsets.symmetric(vertical: 4),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      child: ListTile(
        leading: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: Image.file(File(q.imagePath), width: 40, height: 40, fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => const Icon(Icons.receipt_long_outlined)),
        ),
        title: Text((p['vendor_name'] as String?) ?? 'Fiş', maxLines: 1, overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text(
          err ? (q.lastError ?? 'Yüklenemedi') : 'Yükleniyor…',
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(color: err ? Brand.red : Brand.muted),
        ),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(fmtMoney(total), style: const TextStyle(fontWeight: FontWeight.w700)),
            IconButton(onPressed: onRemove, icon: const Icon(Icons.close, size: 20), tooltip: 'Çıkar'),
          ],
        ),
      ),
    );
  }
}
