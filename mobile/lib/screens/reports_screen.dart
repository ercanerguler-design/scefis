import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/app_state.dart';
import '../core/format.dart';
import '../core/theme.dart';

class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});

  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  late DateTimeRange _range;
  final Set<String> _stations = {};
  String? _type;
  bool _approvedOnly = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _range = DateTimeRange(start: DateTime(now.year, now.month, 1), end: DateTime(now.year, now.month, now.day));
  }

  Future<void> _pickRange() async {
    final now = DateTime.now();
    final r = await showDateRangePicker(
      context: context,
      firstDate: DateTime(now.year - 5),
      lastDate: DateTime(now.year, now.month, now.day),
      initialDateRange: _range,
    );
    if (r != null) setState(() => _range = r);
  }

  void _quick(int days) {
    final now = DateTime.now();
    final end = DateTime(now.year, now.month, now.day);
    setState(() => _range = DateTimeRange(start: end.subtract(Duration(days: days - 1)), end: end));
  }

  Future<void> _export() async {
    setState(() => _busy = true);
    try {
      final d = await app.api.post('/api/exports', {
        'from': fmtIsoDay(_range.start),
        'to': fmtIsoDay(_range.end),
        if (_stations.isNotEmpty) 'station_ids': _stations.toList(),
        if (_type != null) 'receipt_type': _type,
        if (_approvedOnly) 'status': 'approved',
      });
      final ok = await launchUrl(Uri.parse(d['url'] as String), mode: LaunchMode.externalApplication);
      if (!mounted) return;
      showSnack(context, ok ? 'Excel dosyası indiriliyor…' : 'Tarayıcı açılamadı', error: !ok);
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = app.me!;
    return Scaffold(
      appBar: AppBar(title: const Text('Excel raporu')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (!me.isManager)
            const Card(
              elevation: 0,
              child: ListTile(
                leading: Icon(Icons.info_outline),
                title: Text('Raporda yalnızca sizin eklediğiniz fişler yer alır.'),
              ),
            ),
          const Text('Tarih aralığı', style: TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          ListTile(
            tileColor: Colors.white,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            leading: const Icon(Icons.date_range),
            title: Text('${fmtDate(_range.start)} — ${fmtDate(_range.end)}'),
            trailing: const Icon(Icons.edit_calendar_outlined),
            onTap: _pickRange,
          ),
          const SizedBox(height: 8),
          Wrap(spacing: 8, children: [
            ActionChip(label: const Text('Bugün'), onPressed: () => _quick(1)),
            ActionChip(label: const Text('Son 7 gün'), onPressed: () => _quick(7)),
            ActionChip(label: const Text('Son 30 gün'), onPressed: () => _quick(30)),
          ]),
          const SizedBox(height: 18),
          if (me.stations.length > 1) ...[
            Text(_stations.isEmpty ? 'İstasyonlar (tümü)' : 'İstasyonlar (${_stations.length} seçili)',
                style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final s in me.stations)
                  FilterChip(
                    label: Text(s.name),
                    selected: _stations.contains(s.id),
                    onSelected: (v) => setState(() => v ? _stations.add(s.id) : _stations.remove(s.id)),
                  ),
              ],
            ),
            const SizedBox(height: 18),
          ],
          const Text('Fiş türü', style: TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Wrap(spacing: 8, children: [
            ChoiceChip(label: const Text('Tümü'), selected: _type == null, onSelected: (_) => setState(() => _type = null)),
            ChoiceChip(
                label: const Text('Akaryakıt'), selected: _type == 'fuel', onSelected: (_) => setState(() => _type = 'fuel')),
            ChoiceChip(
                label: const Text('Gider'), selected: _type == 'expense', onSelected: (_) => setState(() => _type = 'expense')),
          ]),
          const SizedBox(height: 10),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Yalnızca onaylı fişler'),
            value: _approvedOnly,
            onChanged: (v) => setState(() => _approvedOnly = v),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: _busy ? null : _export,
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
            icon: _busy
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                : const Icon(Icons.download_rounded),
            label: const Text('Excel Oluştur', style: TextStyle(fontSize: 16)),
          ),
          const SizedBox(height: 16),
          const Text(
            'Dosyada şu sayfalar bulunur: Tüm Fişler, Akaryakıt, Giderler, İstasyon Özeti, Personel Özeti, Günlük Özet.',
            style: TextStyle(color: Brand.muted),
          ),
        ],
      ),
    );
  }
}
