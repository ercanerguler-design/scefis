import 'dart:async';

import 'package:flutter/material.dart';

import '../core/app_state.dart';
import '../core/format.dart';
import '../core/models.dart';
import '../core/theme.dart';
import '../widgets/common.dart';
import 'receipt_form_screen.dart';

class ReceiptDetailScreen extends StatefulWidget {
  final String id;
  const ReceiptDetailScreen({super.key, required this.id});

  @override
  State<ReceiptDetailScreen> createState() => _ReceiptDetailScreenState();
}

class _ReceiptDetailScreenState extends State<ReceiptDetailScreen> {
  Receipt? _r;
  String? _error;
  bool _busy = false;
  bool _changed = false;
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

  Future<void> _load() async {
    try {
      final d = await app.api.get('/api/receipts/${widget.id}');
      if (!mounted) return;
      setState(() => _r = Receipt.fromJson(d['receipt'] as Map<String, dynamic>));
      // Yapay zekâ okuması sürüyorsa birkaç saniye sonra tekrar bak
      _poll?.cancel();
      if (_r!.aiStatus == 'pending') _poll = Timer(const Duration(seconds: 4), _load);
    } catch (e) {
      if (mounted) setState(() => _error = app.errorText(e));
    }
  }

  Future<void> _reread() async {
    setState(() => _busy = true);
    try {
      final d = await app.api.post('/api/receipts/${widget.id}/ai', {});
      if (!mounted) return;
      setState(() {
        _r = Receipt.fromJson(d['receipt'] as Map<String, dynamic>);
        _changed = true;
      });
      showSnack(context, 'Yapay zekâ fişi yeniden okudu.');
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _setStatus(String status) async {
    String? reason;
    if (status == 'rejected') {
      final c = TextEditingController();
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Fişi reddet'),
          content: TextField(controller: c, decoration: const InputDecoration(labelText: 'Ret nedeni (ör. mükerrer)')),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Reddet')),
          ],
        ),
      );
      reason = c.text.trim();
      c.dispose();
      if (ok != true) return;
    }
    setState(() => _busy = true);
    try {
      final d = await app.api.patch('/api/receipts/${widget.id}', {
        'status': status,
        if (reason != null && reason.isNotEmpty) 'rejection_reason': reason,
      });
      if (!mounted) return;
      setState(() {
        _r = Receipt.fromJson(d['receipt'] as Map<String, dynamic>);
        _changed = true;
      });
      showSnack(context, 'Durum: ${_r!.statusLabel}');
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete() async {
    final r = _r!;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(r.status == 'draft' ? 'Sepetten çıkar' : 'Fişi sil'),
        content: Text('${fmtMoney(r.totalAmount)} tutarındaki fiş kalıcı olarak silinsin mi?'),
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
    setState(() => _busy = true);
    try {
      await app.api.delete('/api/receipts/${r.id}');
      if (!mounted) return;
      showSnack(context, 'Fiş silindi.');
      Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _edit() async {
    final res = await Navigator.of(context)
        .push<String>(MaterialPageRoute(builder: (_) => ReceiptFormScreen.edit(existing: _r!)));
    if (res != null) {
      _changed = true;
      _load();
    }
  }

  Widget _row(String k, String? v) => v == null || v.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.symmetric(vertical: 7),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(width: 110, child: Text(k, style: const TextStyle(color: Brand.muted))),
              Expanded(child: Text(v, style: const TextStyle(fontWeight: FontWeight.w600))),
            ],
          ),
        );

  @override
  Widget build(BuildContext context) {
    final r = _r;
    final me = app.me!;
    final draft = r?.status == 'draft';
    final mine = r?.uploadedBy == me.userId;
    final canDelete = r != null && (draft ? mine : me.isManager && r.status != 'approved');
    final review = me.isManager && !draft;
    final canEdit = r != null &&
        ((me.isManager && r.status != 'approved') ||
            (!me.isManager && mine && const ['draft', 'submitted', 'pending_review'].contains(r.status)));
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) Navigator.of(context).pop(_changed);
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Fiş detayı'),
          actions: [
            if (canEdit && r.aiStatus != null && r.aiStatus != 'skipped')
              IconButton(
                tooltip: 'Yapay zekâ ile yeniden oku',
                onPressed: _busy || r.aiStatus == 'pending' ? null : _reread,
                icon: const Icon(Icons.auto_awesome),
              ),
            if (canEdit)
              IconButton(tooltip: 'Düzelt', onPressed: _busy ? null : _edit, icon: const Icon(Icons.edit_outlined)),
            if (canDelete)
              IconButton(tooltip: 'Sil', onPressed: _busy ? null : _delete, icon: const Icon(Icons.delete_outline)),
          ],
        ),
        body: r == null
            ? Center(child: _error != null ? Text(_error!, style: const TextStyle(color: Brand.red)) : const CircularProgressIndicator())
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Builder(builder: (context) {
                    final img = NetworkImage(app.api.uri('/api/receipts/${r.id}/image').toString(),
                        headers: app.api.authHeaders);
                    return GestureDetector(
                      onTap: () => showFullImage(context, img),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: Image(
                          image: img,
                          height: 240,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) =>
                              const SizedBox(height: 80, child: Center(child: Text('Fotoğraf yüklenemedi'))),
                        ),
                      ),
                    );
                  }),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: Text(fmtMoney(r.totalAmount),
                            style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Brand.navy)),
                      ),
                      StatusChip(status: r.status, label: r.statusLabel),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Wrap(spacing: 10, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                    if (r.docKind != 'receipt')
                      Chip(label: Text(r.docKindLabel), visualDensity: VisualDensity.compact),
                    AiBadge(r: r),
                  ]),
                  FlagList(flags: r.flags),
                  if (r.aiFixed > 0)
                    Card(
                      elevation: 0,
                      margin: const EdgeInsets.only(top: 10),
                      color: const Color(0xFFF2F7F4),
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('Yapay zekânın düzelttiği alanlar', style: TextStyle(fontWeight: FontWeight.w700)),
                            const SizedBox(height: 6),
                            for (final c in r.aiChanges.where((c) => c.applied))
                              Padding(
                                padding: const EdgeInsets.symmetric(vertical: 3),
                                child: Row(children: [
                                  Expanded(child: Text(c.label, style: const TextStyle(color: Brand.muted))),
                                  Text(fmtAiValue(c.field, c.from),
                                      style: const TextStyle(decoration: TextDecoration.lineThrough, color: Brand.muted)),
                                  const Text('  →  '),
                                  Flexible(
                                    child: Text(fmtAiValue(c.field, c.to),
                                        textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w700)),
                                  ),
                                ]),
                              ),
                          ],
                        ),
                      ),
                    ),
                  if (draft)
                    const Padding(
                      padding: EdgeInsets.only(top: 8),
                      child: Row(children: [
                        Icon(Icons.shopping_basket_outlined, color: Brand.muted),
                        SizedBox(width: 6),
                        Expanded(child: Text('Sepette — “Onaya gönder” denene kadar yönetici görmez.')),
                      ]),
                    ),
                  if (r.rejectionReason != null) _row('Ret nedeni', r.rejectionReason),
                  const Divider(height: 28),
                  _row('Tür', r.typeLabel),
                  _row('Fiş tarihi', r.receiptDate == null ? null : fmtDateTime(r.receiptDate!)),
                  _row('Fiş no', r.receiptNumber),
                  _row('Firma', r.vendorName),
                  _row('VKN / TCKN', r.vendorTaxNumber),
                  _row('Plaka', r.vehiclePlate),
                  _row('Yakıt', r.fuelType),
                  _row('Litre', r.fuelLiters == null ? null : '${fmtNumber(r.fuelLiters, decimals: 3)} L'),
                  _row('Birim fiyat', r.unitPrice == null ? null : '${fmtNumber(r.unitPrice, decimals: 2)} ₺'),
                  _row('KDV', r.taxAmount == null ? null : fmtMoney(r.taxAmount)),
                  _row('Belge', r.docKind == 'receipt' ? null : r.docKindLabel),
                  _row('Ödeme', r.paymentLabel),
                  _row(
                      'Banka',
                      [r.bankName, if (r.cardLast4 != null) '**** ${r.cardLast4}', if (r.approvalCode != null) 'Onay ${r.approvalCode}']
                          .whereType<String>()
                          .join(' · ')),
                  if (r.hasMatchedSlip) _row('Banka slibi', 'Eşleşti ✓'),
                  _row('İstasyon', r.stationName),
                  _row('Ekleyen', r.uploaderName),
                  _row('Kayıt zamanı', fmtDateTime(r.createdAt)),
                  _row('Kaynak', r.source.toUpperCase()),
                  if (review) ...[
                    const SizedBox(height: 20),
                    if (r.status != 'approved')
                      FilledButton.icon(
                        onPressed: _busy ? null : () => _setStatus('approved'),
                        style: FilledButton.styleFrom(backgroundColor: Brand.green, minimumSize: const Size.fromHeight(48)),
                        icon: const Icon(Icons.verified_outlined),
                        label: const Text('Onayla'),
                      ),
                    const SizedBox(height: 8),
                    if (r.status != 'rejected' && r.status != 'approved')
                      OutlinedButton.icon(
                        onPressed: _busy ? null : () => _setStatus('rejected'),
                        style: OutlinedButton.styleFrom(foregroundColor: Brand.red, minimumSize: const Size.fromHeight(48)),
                        icon: const Icon(Icons.block),
                        label: const Text('Reddet'),
                      ),
                    if (r.status == 'approved' || r.status == 'rejected')
                      OutlinedButton.icon(
                        onPressed: _busy ? null : () => _setStatus('submitted'),
                        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                        icon: const Icon(Icons.undo),
                        label: Text(r.status == 'approved' ? 'Onayı geri al' : 'Reddi geri al'),
                      ),
                  ],
                ],
              ),
      ),
    );
  }
}
