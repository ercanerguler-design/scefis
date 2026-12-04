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
        subtitle: Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis),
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
