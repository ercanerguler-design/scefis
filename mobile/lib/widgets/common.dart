import 'package:flutter/material.dart';

import '../core/app_state.dart';
import '../core/format.dart';
import '../core/models.dart';
import '../core/theme.dart';

class StatusChip extends StatelessWidget {
  final String status;
  final String label;
  const StatusChip({super.key, required this.status, required this.label});

  @override
  Widget build(BuildContext context) {
    final c = statusColor(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: c.withAlpha(28),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(label, style: TextStyle(color: c, fontSize: 11, fontWeight: FontWeight.w600)),
    );
  }
}

IconData receiptIcon(String type) => switch (type) {
      'fuel' => Icons.local_gas_station_rounded,
      'expense' => Icons.shopping_bag_outlined,
      _ => Icons.receipt_long_outlined,
    };

class ReceiptTile extends StatelessWidget {
  final Receipt r;
  final VoidCallback? onTap;
  const ReceiptTile({super.key, required this.r, this.onTap});

  @override
  Widget build(BuildContext context) {
    final sub = [
      fmtDateTime(r.displayDate),
      if (r.stationName != null) r.stationName!,
      if (app.me?.isManager == true && r.uploaderName != null) r.uploaderName!,
    ].join(' · ');
    return Card(
      elevation: 0,
      margin: const EdgeInsets.symmetric(vertical: 4),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      child: ListTile(
        onTap: onTap,
        leading: CircleAvatar(
          backgroundColor: r.receiptType == 'fuel' ? const Color(0x2214B8C4) : const Color(0x140B1F3A),
          child: Icon(receiptIcon(r.receiptType), color: Brand.navy),
        ),
        title: Text(
          r.vendorName ?? '${r.typeLabel} fişi',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis),
            if (r.warnings.isNotEmpty || r.aiStatus == 'done' || r.aiStatus == 'pending')
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: r.warnings.isNotEmpty
                    ? Text('⚠ ${r.warnings.length} uyarı',
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: r.warnings.any((f) => f.level == 'danger') ? Brand.red : Brand.orange))
                    : AiBadge(r: r, compact: true),
              ),
          ],
        ),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text(fmtMoney(r.totalAmount), style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            StatusChip(status: r.status, label: r.statusLabel),
          ],
        ),
      ),
    );
  }
}

Future<Station?> pickStation(BuildContext context, {String title = 'İstasyon seçin'}) {
  final stations = app.me?.stations ?? const <Station>[];
  return showModalBottomSheet<Station>(
    context: context,
    showDragHandle: true,
    builder: (ctx) => SafeArea(
      child: ListView(
        shrinkWrap: true,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
          ),
          for (final s in stations)
            ListTile(
              leading: const Icon(Icons.store_mall_directory_outlined),
              title: Text(s.name),
              subtitle: s.code == null ? null : Text(s.code!),
              trailing: s.id == app.station?.id ? const Icon(Icons.check, color: Brand.green) : null,
              onTap: () => Navigator.pop(ctx, s),
            ),
        ],
      ),
    ),
  );
}

void showFullImage(BuildContext context, ImageProvider image) {
  Navigator.of(context).push(MaterialPageRoute<void>(
    builder: (_) => Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(backgroundColor: Colors.black, foregroundColor: Colors.white),
      body: Center(child: InteractiveViewer(maxScale: 6, child: Image(image: image))),
    ),
  ));
}

class EmptyState extends StatelessWidget {
  final IconData icon;
  final String text;
  const EmptyState({super.key, required this.icon, required this.text});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
        child: Column(
          children: [
            Icon(icon, size: 48, color: Brand.muted),
            const SizedBox(height: 12),
            Text(text, textAlign: TextAlign.center, style: const TextStyle(color: Brand.muted)),
          ],
        ),
      );
}


/// Yapay zekâ okuma durumu
class AiBadge extends StatelessWidget {
  final Receipt r;
  final bool compact;
  const AiBadge({super.key, required this.r, this.compact = false});

  @override
  Widget build(BuildContext context) {
    final (IconData icon, String text, Color color) = switch (r.aiStatus) {
      'pending' => (Icons.auto_awesome, 'Yapay zekâ kontrol ediyor…', Brand.navyLight),
      'done' when r.aiFixed > 0 => (Icons.auto_fix_high, 'Yapay zekâ ${r.aiFixed} alanı düzeltti', Brand.green),
      'done' => (Icons.verified_outlined, 'Yapay zekâ doğruladı', Brand.green),
      'error' => (Icons.info_outline, 'Yapay zekâ okuyamadı', Brand.muted),
      _ => (Icons.circle, '', Colors.transparent),
    };
    if (text.isEmpty) return const SizedBox.shrink();
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: compact ? 13 : 17, color: color),
        const SizedBox(width: 4),
        Flexible(
          child: Text(text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: compact ? 12 : 13.5, fontWeight: FontWeight.w600, color: color)),
        ),
      ],
    );
  }
}

/// Şüpheli fiş uyarıları
class FlagList extends StatelessWidget {
  final List<ReceiptFlag> flags;
  const FlagList({super.key, required this.flags});

  @override
  Widget build(BuildContext context) {
    if (flags.isEmpty) return const SizedBox.shrink();
    return Column(
      children: [
        for (final f in flags)
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(top: 6),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            decoration: BoxDecoration(
              color: switch (f.level) { 'danger' => const Color(0xFFFDECEC), 'warn' => const Color(0xFFFFF4E5), _ => const Color(0xFFF1F4F9) },
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  f.level == 'info' ? Icons.info_outline : Icons.warning_amber_rounded,
                  size: 18,
                  color: switch (f.level) { 'danger' => Brand.red, 'warn' => Brand.orange, _ => Brand.muted },
                ),
                const SizedBox(width: 8),
                Expanded(child: Text(f.message, style: const TextStyle(fontSize: 13.5))),
              ],
            ),
          ),
      ],
    );
  }
}

/// Yapay zekâ değişikliğindeki değeri okunur biçime getirir
String fmtAiValue(String field, dynamic v) {
  if (v == null || v == '') return '—';
  if (const ['total_amount', 'tax_amount', 'unit_price'].contains(field)) return fmtMoney((v as num).toDouble());
  if (field == 'fuel_liters') return '${fmtNumber((v as num).toDouble(), decimals: 3)} L';
  if (field == 'receipt_date') {
    final d = fromIsoToTr(v.toString());
    return d == null ? v.toString() : fmtDateTime(d);
  }
  if (field == 'doc_kind') return docKindLabels[v] ?? v.toString();
  if (field == 'payment_method') return paymentLabels[v] ?? v.toString();
  if (field == 'receipt_type') return receiptTypeLabels[v] ?? v.toString();
  return v.toString();
}
