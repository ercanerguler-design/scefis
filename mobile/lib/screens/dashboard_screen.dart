import 'package:flutter/material.dart';

import '../core/app_state.dart';
import '../core/format.dart';
import '../core/models.dart';
import '../core/theme.dart';
import '../widgets/common.dart';
import 'batch_screen.dart';
import 'receipt_detail_screen.dart';
import 'scan_flow.dart';

class DashboardScreen extends StatefulWidget {
  final Future<void> Function() onScan;
  final VoidCallback onOpenArchive;
  const DashboardScreen({super.key, required this.onScan, required this.onOpenArchive});

  @override
  State<DashboardScreen> createState() => DashboardScreenState();
}

class DashboardScreenState extends State<DashboardScreen> {
  Map<String, dynamic>? _today;
  int _pendingReview = 0;
  int _batchCount = 0;
  double _batchTotal = 0;
  List<Receipt> _recent = [];
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    reload();
  }

  Future<void> reload() async {
    setState(() => _loading = true);
    await app.syncQueue();
    try {
      final d = await app.api.get('/api/stats');
      if (!mounted) return;
      setState(() {
        _today = d['today'] as Map<String, dynamic>;
        _pendingReview = (d['pending_review'] as num).toInt();
        final b = d['batch'] as Map<String, dynamic>?;
        _batchCount = (b?['count'] as num?)?.toInt() ?? 0;
        _batchTotal = (b?['total'] as num?)?.toDouble() ?? 0;
        _recent = (d['recent'] as List).map((e) => Receipt.fromJson(e as Map<String, dynamic>)).toList();
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = app.errorText(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = app.me!;
    return ListenableBuilder(
      listenable: Listenable.merge([app, app.queue]),
      builder: (context, _) {
        final station = app.station;
        final localDrafts = app.queue.draftsFor(me.userId);
        final queued = app.queue.countFor(me.userId) - localDrafts.length;
        final batchCount = _batchCount + localDrafts.length;
        final batchTotal = _batchTotal +
            localDrafts.fold<double>(0, (t, e) => t + ((e.payload['total_amount'] as num?)?.toDouble() ?? 0));
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: EdgeInsets.zero,
            children: [
              _Header(
                company: me.companyName,
                station: station?.name ?? 'İstasyon atanmamış',
                canSwitch: me.stations.length > 1,
                onSwitch: () async {
                  final s = await pickStation(context, title: 'Fişler hangi istasyona kaydedilsin?');
                  if (s != null) app.selectStation(s.id);
                },
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (queued > 0)
                      Card(
                        color: const Color(0xFFFFF4E5),
                        elevation: 0,
                        child: ListTile(
                          leading: const Icon(Icons.cloud_upload_outlined, color: Brand.orange),
                          title: Text('$queued fiş gönderilmeyi bekliyor'),
                          subtitle: const Text('İnternet bağlantısı gelince otomatik gönderilir.'),
                          trailing: app.queue.syncing
                              ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                              : TextButton(onPressed: reload, child: const Text('Gönder')),
                        ),
                      ),
                    if (batchCount > 0)
                      _BatchCard(
                        count: batchCount,
                        total: batchTotal,
                        onTap: () async {
                          await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const BatchScreen()));
                          reload();
                        },
                      ),
                    _TodayCard(today: _today, loading: _loading && _today == null),
                    if (me.isManager && _pendingReview > 0)
                      Card(
                        elevation: 0,
                        child: ListTile(
                          leading: const Icon(Icons.rule, color: Brand.orange),
                          title: Text('$_pendingReview fiş kontrol bekliyor'),
                          subtitle: const Text('Olası mükerrer kayıtlar'),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: widget.onOpenArchive,
                        ),
                      ),
                    const SizedBox(height: 12),
                    _ScanButton(onTap: station == null ? null : widget.onScan),
                    Align(
                      alignment: Alignment.center,
                      child: TextButton.icon(
                        onPressed: station == null
                            ? null
                            : () async {
                                await startScanFlow(context, fromGallery: true);
                                reload();
                              },
                        icon: const Icon(Icons.photo_library_outlined),
                        label: const Text('Galeriden fiş yükle'),
                      ),
                    ),
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Text(_error!, style: const TextStyle(color: Brand.red), textAlign: TextAlign.center),
                      ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        const Text('Son işlemler', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                        const Spacer(),
                        TextButton(onPressed: widget.onOpenArchive, child: const Text('Tümünü gör →')),
                      ],
                    ),
                    if (_recent.isEmpty && !_loading)
                      const EmptyState(icon: Icons.receipt_long_outlined, text: 'Henüz fiş yok. İlk fişi tarayın.'),
                    for (final r in _recent)
                      ReceiptTile(
                        r: r,
                        onTap: () async {
                          final changed = await Navigator.of(context).push<bool>(
                            MaterialPageRoute(builder: (_) => ReceiptDetailScreen(id: r.id)),
                          );
                          if (changed == true) reload();
                        },
                      ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _Header extends StatelessWidget {
  final String company;
  final String station;
  final bool canSwitch;
  final VoidCallback onSwitch;
  const _Header({required this.company, required this.station, required this.canSwitch, required this.onSwitch});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(colors: [Brand.navy, Brand.navyLight], begin: Alignment.topLeft, end: Alignment.bottomRight),
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(20, MediaQuery.of(context).padding.top + 16, 20, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text.rich(TextSpan(children: [
            TextSpan(text: 'SCE ', style: TextStyle(color: Colors.white)),
            TextSpan(text: 'FİŞ', style: TextStyle(color: Brand.turquoise)),
          ]), style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          const SizedBox(height: 2),
          Text(company, style: const TextStyle(color: Colors.white70)),
          const SizedBox(height: 12),
          InkWell(
            onTap: canSwitch ? onSwitch : null,
            borderRadius: BorderRadius.circular(12),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(color: const Color(0x22FFFFFF), borderRadius: BorderRadius.circular(12)),
              child: Row(
                children: [
                  const Icon(Icons.local_gas_station_outlined, color: Colors.white, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(station,
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
                        overflow: TextOverflow.ellipsis),
                  ),
                  if (canSwitch) const Icon(Icons.expand_more, color: Colors.white),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _TodayCard extends StatelessWidget {
  final Map<String, dynamic>? today;
  final bool loading;
  const _TodayCard({required this.today, required this.loading});

  @override
  Widget build(BuildContext context) {
    int n(String k) => (today?[k] as num?)?.toInt() ?? 0;
    final total = (today?['total_amount'] as num?)?.toDouble() ?? 0;
    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('BUGÜN ONAYA GÖNDERİLEN FİŞLER',
                style: TextStyle(fontSize: 12, letterSpacing: 0.8, color: Brand.muted, fontWeight: FontWeight.w600)),
            const SizedBox(height: 6),
            loading
                ? const SizedBox(height: 44, child: Center(child: LinearProgressIndicator()))
                : Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text('${n('total_count')}', style: const TextStyle(fontSize: 40, fontWeight: FontWeight.w800, color: Brand.navy)),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Text(fmtMoney(total),
                              style: const TextStyle(fontSize: 16, color: Brand.muted), overflow: TextOverflow.ellipsis),
                        ),
                      ),
                    ],
                  ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(child: _Mini(icon: Icons.local_gas_station_rounded, label: 'Akaryakıt', value: n('fuel_count'))),
                const SizedBox(width: 12),
                Expanded(child: _Mini(icon: Icons.shopping_bag_outlined, label: 'Gider', value: n('expense_count'))),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Mini extends StatelessWidget {
  final IconData icon;
  final String label;
  final int value;
  const _Mini({required this.icon, required this.label, required this.value});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: Brand.bg, borderRadius: BorderRadius.circular(12)),
        child: Row(
          children: [
            Icon(icon, color: Brand.turquoise),
            const SizedBox(width: 8),
            Expanded(child: Text(label, style: const TextStyle(color: Brand.muted), overflow: TextOverflow.ellipsis)),
            Text('$value', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
          ],
        ),
      );
}

class _ScanButton extends StatelessWidget {
  final VoidCallback? onTap;
  const _ScanButton({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: onTap == null ? Colors.grey : Brand.turquoise,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: const Padding(
          padding: EdgeInsets.symmetric(vertical: 26),
          child: Column(
            children: [
              Icon(Icons.document_scanner_rounded, size: 44, color: Brand.navy),
              SizedBox(height: 8),
              Text('FİŞ TARA', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Brand.navy)),
              Text('Kamerayı aç ve fişi okut', style: TextStyle(color: Brand.navy)),
            ],
          ),
        ),
      ),
    );
  }
}

/// Sepette bekleyen (onaya gönderilmemiş) fişler
class _BatchCard extends StatelessWidget {
  final int count;
  final double total;
  final VoidCallback onTap;
  const _BatchCard({required this.count, required this.total, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 0,
      color: const Color(0xFFE8F7EF),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: Color(0xFFBFE7CF)),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              const CircleAvatar(
                backgroundColor: Brand.green,
                child: Icon(Icons.shopping_basket_outlined, color: Colors.white),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Sepette $count fiş · ${fmtMoney(total)}',
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: Brand.navy)),
                    const Text('Henüz onaya gönderilmedi. Kontrol edip gönderin.',
                        style: TextStyle(color: Brand.muted, fontSize: 13)),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: Brand.green),
            ],
          ),
        ),
      ),
    );
  }
}
