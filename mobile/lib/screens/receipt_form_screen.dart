import 'dart:io';

import 'package:flutter/material.dart';

import '../core/app_state.dart';
import '../core/format.dart';
import '../core/models.dart';
import '../core/theme.dart';
import '../core/upload_queue.dart';
import '../ocr/receipt_parser.dart';
import '../widgets/common.dart';
import 'qr_scan_screen.dart';

/// Fiş kontrol / düzeltme ekranı.
/// - create: tarama sonrası OCR sonuçlarını gösterir, personel düzeltip kaydeder.
/// - edit: mevcut fişi düzeltir (PATCH).
class ReceiptFormScreen extends StatefulWidget {
  final String? imagePath;
  final ParsedReceipt? parsed;
  final Receipt? existing;
  final int seriesIndex; // seri taramada kaçıncı fiş (1'den başlar)

  const ReceiptFormScreen.create(
      {super.key, required String this.imagePath, required ParsedReceipt this.parsed, this.seriesIndex = 1})
      : existing = null;
  const ReceiptFormScreen.edit({super.key, required Receipt this.existing})
      : imagePath = null,
        parsed = null,
        seriesIndex = 1;

  bool get isEdit => existing != null;

  @override
  State<ReceiptFormScreen> createState() => _ReceiptFormScreenState();
}

class _ReceiptFormScreenState extends State<ReceiptFormScreen> {
  late String _type;
  late String _stationId;
  late String _source;
  String? _qrPayload;
  DateTime? _date;
  final _number = TextEditingController();
  final _vendor = TextEditingController();
  final _vkn = TextEditingController();
  final _plate = TextEditingController();
  final _fuel = TextEditingController();
  final _liters = TextEditingController();
  final _unit = TextEditingController();
  final _tax = TextEditingController();
  final _total = TextEditingController();
  final _bank = TextEditingController();
  final _card = TextEditingController();
  String _docKind = 'receipt';
  String? _payment;
  final Set<String> _missing = {};
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final e = widget.existing;
    if (e != null) {
      _type = e.receiptType;
      _stationId = e.stationId;
      _source = e.source;
      _date = e.receiptDate;
      _number.text = e.receiptNumber ?? '';
      _vendor.text = e.vendorName ?? '';
      _vkn.text = e.vendorTaxNumber ?? '';
      _plate.text = e.vehiclePlate ?? '';
      _fuel.text = e.fuelType ?? '';
      _liters.text = fmtInput(e.fuelLiters);
      _unit.text = fmtInput(e.unitPrice);
      _tax.text = fmtInput(e.taxAmount);
      _total.text = fmtInput(e.totalAmount);
      _docKind = e.docKind;
      _payment = e.paymentMethod;
      _bank.text = e.bankName ?? '';
      _card.text = e.cardLast4 ?? '';
    } else {
      final p = widget.parsed!;
      _stationId = app.station!.id;
      _apply(p);
      _source = p.source;
      if (p.total == null) _missing.add('total');
      if (p.date == null) _missing.add('date');
      if (p.receiptNumber == null) _missing.add('number');
    }
  }

  void _apply(ParsedReceipt p) {
    _type = p.receiptType;
    _date = p.date ?? _date;
    _qrPayload = p.qrPayload ?? _qrPayload;
    void set(TextEditingController c, String? v) {
      if (v != null && v.isNotEmpty) c.text = v;
    }

    set(_number, p.receiptNumber);
    set(_vendor, p.vendorName);
    set(_vkn, p.vendorTaxNumber);
    set(_plate, p.vehiclePlate);
    set(_fuel, p.fuelType);
    set(_liters, p.liters == null ? null : fmtInput(p.liters));
    set(_unit, p.unitPrice == null ? null : fmtInput(p.unitPrice));
    set(_tax, p.tax == null ? null : fmtInput(p.tax));
    set(_total, p.total == null ? null : fmtInput(p.total));
    set(_bank, p.bankName);
    set(_card, p.cardLast4);
    if (p.docKind != 'receipt') _docKind = p.docKind;
    _payment = p.paymentMethod ?? _payment;
  }

  @override
  void dispose() {
    for (final c in [_number, _vendor, _vkn, _plate, _fuel, _liters, _unit, _tax, _total, _bank, _card]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _scanQr() async {
    final raw = await Navigator.of(context).push<String>(MaterialPageRoute(builder: (_) => const QrScanScreen()));
    if (raw == null || !mounted) return;
    final q = parseQr(raw);
    setState(() {
      final keepType = _type;
      _apply(q);
      _type = keepType;
      if (q.total != null) {
        _source = 'qr';
        _missing.remove('total');
      }
      if (q.date != null) _missing.remove('date');
      if (q.receiptNumber != null) _missing.remove('number');
    });
    showSnack(context, q.total != null ? 'QR kod bilgileri aktarıldı.' : 'QR okundu, içerik fişe eklendi.');
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _date ?? now,
      firstDate: DateTime(now.year - 3),
      lastDate: now.add(const Duration(days: 1)),
    );
    if (d == null || !mounted) return;
    final t = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: _date?.hour ?? now.hour, minute: _date?.minute ?? now.minute),
    );
    setState(() {
      _date = DateTime(d.year, d.month, d.day, t?.hour ?? 0, t?.minute ?? 0);
      _missing.remove('date');
    });
  }

  String? _s(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();

  Map<String, dynamic> _fields() => {
        'station_id': _stationId,
        'receipt_type': _type,
        'receipt_number': _s(_number),
        'vendor_name': _s(_vendor),
        'vendor_tax_number': _s(_vkn),
        'vehicle_plate': _type == 'fuel' ? _s(_plate) : null,
        'fuel_type': _type == 'fuel' ? _s(_fuel) : null,
        'fuel_liters': _type == 'fuel' ? parseDecimal(_liters.text) : null,
        'unit_price': _type == 'fuel' ? parseDecimal(_unit.text) : null,
        'receipt_date': _date == null ? null : toIsoTr(_date!),
        'tax_amount': parseAmount(_tax.text),
        'total_amount': parseAmount(_total.text),
        'doc_kind': _docKind,
        'payment_method': _payment,
        'bank_name': _s(_bank),
        'card_last4': _s(_card),
      };

  Future<void> _save({bool next = false}) async {
    final f = _fields();
    if (f['total_amount'] == null) {
      showSnack(context, 'Genel toplam tutarını girin.', error: true);
      return;
    }
    final card = f['card_last4'] as String?;
    if (card != null && !RegExp(r'^\d{4}$').hasMatch(card)) {
      showSnack(context, 'Kartın son 4 hanesini rakamla girin.', error: true);
      return;
    }
    setState(() => _busy = true);
    try {
      if (widget.isEdit) {
        await app.api.patch('/api/receipts/${widget.existing!.id}', f);
        if (!mounted) return;
        showSnack(context, 'Fiş güncellendi.');
        Navigator.of(context).pop('saved');
        return;
      }

      final p = widget.parsed!;
      final payload = <String, dynamic>{
        ...f,
        'draft': true, // sepete: personel "Onaya gönder" deyince yöneticiye düşer
        'idempotency_key': newUuid(),
        'source': _source,
        'ocr_text': p.ocrText,
        'qr_payload': _qrPayload,
        'ocr_confidence': p.confidence,
        // telefonun ilk okuduğu değerler: sunucudaki yapay zekâ, personelin elle düzelttiği alanı değiştirmez
        'ocr_fields': p.toOcrFields(),
        if (p.approvalCode != null) 'approval_code': p.approvalCode,
      };
      // Fiş önce telefona yazılır, yükleme arka planda yapılır: personel beklemeden sıradaki fişe geçer
      final res = await app.queue.submitInBackground(app.api, app.me!.userId, payload, widget.imagePath!);
      if (!mounted) return;
      switch (res.status) {
        case SubmitStatus.uploaded:
          showSnack(
            context,
            res.possibleDuplicate
                ? 'Kaydedildi — aynı fiş daha önce eklenmiş olabilir, yönetici kontrolüne düştü.'
                : 'Fiş kaydedildi ✓',
            error: res.possibleDuplicate,
          );
          Navigator.of(context).pop(next ? 'next' : 'saved');
        case SubmitStatus.accepted:
          showSnack(context, '${widget.seriesIndex}. fiş sepete eklendi ✓ ${fmtMoney(f['total_amount'] as double?)}');
          Navigator.of(context).pop(next ? 'next' : 'saved');
        case SubmitStatus.queued:
          showSnack(context, 'İnternet yok: fiş telefonda saklandı, bağlantı gelince gönderilecek.');
          Navigator.of(context).pop(next ? 'next' : 'saved');
        case SubmitStatus.duplicateImage:
          await showDialog<void>(
            context: context,
            builder: (ctx) => AlertDialog(
              title: const Text('Mükerrer fiş'),
              content: const Text('Bu fotoğraf daha önce yüklenmiş. Kayıt yapılmadı.'),
              actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Tamam'))],
            ),
          );
          if (mounted) Navigator.of(context).pop(next ? 'next' : 'saved');
        case SubmitStatus.failed:
          showSnack(context, res.message ?? 'Kaydedilemedi', error: true);
      }
    } catch (e) {
      if (mounted) showSnack(context, app.errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _field(String label, TextEditingController c,
      {String? missingKey,
      TextInputType? keyboard,
      String? suffix,
      TextCapitalization caps = TextCapitalization.none,
      TextStyle? style}) {
    final missing = missingKey != null && _missing.contains(missingKey);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextField(
        controller: c,
        keyboardType: keyboard,
        textCapitalization: caps,
        style: style,
        onChanged: missing ? (_) => setState(() => _missing.remove(missingKey)) : null,
        decoration: fieldDecoration.copyWith(
          labelText: label,
          suffixText: suffix,
          helperMaxLines: 2,
          helperText: missing ? 'Okunamadı — lütfen fişten kontrol edin' : null,
          helperStyle: const TextStyle(color: Brand.orange),
          enabledBorder: missing
              ? const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(color: Brand.orange, width: 1.5),
                )
              : null,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final stations = app.me?.stations ?? const <Station>[];
    final station = stations.where((s) => s.id == _stationId).firstOrNull;
    const money = TextInputType.numberWithOptions(decimal: true);
    final ImageProvider image = widget.imagePath != null
        ? FileImage(File(widget.imagePath!))
        : NetworkImage(app.api.uri('/api/receipts/${widget.existing!.id}/image').toString(), headers: app.api.authHeaders);

    return Scaffold(
      appBar: AppBar(
        title: Text(widget.isEdit ? 'Fişi düzelt' : '${widget.seriesIndex}. fiş · kontrol et'),
        actions: [
          IconButton(tooltip: 'QR kod okut', onPressed: _busy ? null : _scanQr, icon: const Icon(Icons.qr_code_scanner)),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          GestureDetector(
              onTap: () => showFullImage(context, image),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: Image(
                  image: image,
                  height: 170,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => const SizedBox(height: 60, child: Center(child: Text('Fotoğraf yüklenemedi'))),
                ),
              ),
            ),
          if (!widget.isEdit) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Icon(
                  _missing.isEmpty ? Icons.check_circle : Icons.info_outline,
                  color: _missing.isEmpty ? Brand.green : Brand.orange,
                  size: 20,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(_missing.isEmpty
                      ? (_source == 'qr' ? 'QR kod okundu' : 'OCR okuması tamamlandı')
                      : 'Bazı alanlar okunamadı, turuncu alanları kontrol edin'),
                ),
              ],
            ),
          ],
          const SizedBox(height: 14),
          // Fişin en önemli alanı: genel toplam (büyük ve en üstte)
          _field('Genel toplam (₺) *', _total,
              keyboard: money,
              suffix: '₺',
              missingKey: 'total',
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Brand.navy)),
          SizedBox(
            width: double.infinity,
            child: SegmentedButton<String>(
              showSelectedIcon: false,
              style: const ButtonStyle(visualDensity: VisualDensity.compact),
              segments: const [
                ButtonSegment(value: 'fuel', label: FittedBox(child: Text('Akaryakıt'))),
                ButtonSegment(value: 'expense', label: FittedBox(child: Text('Gider'))),
                ButtonSegment(value: 'other', label: FittedBox(child: Text('Diğer'))),
              ],
              selected: {_type},
              onSelectionChanged: (s) => setState(() => _type = s.first),
            ),
          ),
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            child: SegmentedButton<String>(
              showSelectedIcon: false,
              style: const ButtonStyle(visualDensity: VisualDensity.compact),
              segments: const [
                ButtonSegment(value: 'receipt', label: FittedBox(child: Text('Fiş'))),
                ButtonSegment(value: 'invoice', label: FittedBox(child: Text('Fatura'))),
                ButtonSegment(value: 'slip', label: FittedBox(child: Text('Banka slibi'))),
              ],
              selected: {_docKind},
              onSelectionChanged: (s) => setState(() => _docKind = s.first),
            ),
          ),
          const SizedBox(height: 14),
          if (stations.length > 1)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: ListTile(
                tileColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                leading: const Icon(Icons.store_mall_directory_outlined),
                title: const Text('İstasyon / şube'),
                subtitle: Text(station?.name ?? '-'),
                trailing: const Icon(Icons.expand_more),
                onTap: () async {
                  final s = await pickStation(context);
                  if (s != null) setState(() => _stationId = s.id);
                },
              ),
            ),
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: ListTile(
              tileColor: Colors.white,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: _missing.contains('date') ? const BorderSide(color: Brand.orange, width: 1.5) : BorderSide.none,
              ),
              leading: const Icon(Icons.event_outlined),
              title: const Text('Fiş tarihi'),
              subtitle: Text(_date == null ? 'Seçilmedi' : fmtDateTime(_date!)),
              trailing: const Icon(Icons.edit_calendar_outlined),
              onTap: _pickDate,
            ),
          ),
          _field('Fiş numarası', _number, missingKey: 'number'),
          _field('Firma / işyeri', _vendor, caps: TextCapitalization.characters),
          _field('Vergi no (VKN/TCKN)', _vkn, keyboard: TextInputType.number),
          if (_type == 'fuel') ...[
            _field('Plaka', _plate, caps: TextCapitalization.characters),
            _field('Yakıt türü', _fuel, caps: TextCapitalization.words),
            Row(
              children: [
                Expanded(child: _field('Litre', _liters, keyboard: money, suffix: 'L')),
                const SizedBox(width: 12),
                Expanded(child: _field('Birim fiyat', _unit, keyboard: money, suffix: '₺')),
              ],
            ),
          ],
          _field('Toplam KDV', _tax, keyboard: money, suffix: '₺'),
          // Ödeme: kartla ödendiyse fişin altındaki banka bölümü
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Wrap(
              spacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                const Text('Ödeme:', style: TextStyle(fontWeight: FontWeight.w600)),
                for (final e in paymentLabels.entries)
                  ChoiceChip(
                    label: Text(e.value),
                    selected: _payment == e.key,
                    visualDensity: VisualDensity.compact,
                    onSelected: (on) => setState(() => _payment = on ? e.key : null),
                  ),
              ],
            ),
          ),
          if (_payment == 'card' || _payment == 'mixed' || _bank.text.isNotEmpty || _card.text.isNotEmpty)
            Row(
              children: [
                Expanded(flex: 3, child: _field('Banka (fişin altında)', _bank, caps: TextCapitalization.words)),
                const SizedBox(width: 12),
                Expanded(flex: 2, child: _field('Kart son 4', _card, keyboard: TextInputType.number)),
              ],
            ),
          if (!widget.isEdit)
            const Padding(
              padding: EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  Icon(Icons.auto_awesome, size: 18, color: Brand.turquoise),
                  SizedBox(width: 6),
                  Expanded(
                    child: Text('Fiş gönderilince yapay zekâ fotoğrafı yeniden okuyup tüm alanları kontrol eder.',
                        style: TextStyle(fontSize: 12.5, color: Colors.black54)),
                  ),
                ],
              ),
            ),
          if (!widget.isEdit && (widget.parsed?.ocrText ?? '').isNotEmpty)
            ExpansionTile(
              title: const Text('Okunan ham metin', style: TextStyle(fontSize: 14)),
              children: [
                SelectableText(widget.parsed!.ocrText!, style: const TextStyle(fontFamily: 'monospace', fontSize: 12)),
              ],
            ),
          const SizedBox(height: 8),
        ],
      ),
      // Butonlar ekranın altında sabit: aşağı kaydırmaya gerek yok
      bottomNavigationBar: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surface,
            boxShadow: const [BoxShadow(color: Color(0x1A0B1F3A), blurRadius: 12, offset: Offset(0, -2))],
          ),
          child: widget.isEdit
              ? FilledButton.icon(
                  onPressed: _busy ? null : () => _save(),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                  icon: _busy
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.check),
                  label: const Text('Değişiklikleri kaydet'),
                )
              : Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _busy ? null : () => _save(),
                        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50), padding: const EdgeInsets.symmetric(horizontal: 8)),
                        child: const FittedBox(child: Text('Ekle ve bitir')),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 3,
                      child: FilledButton.icon(
                        onPressed: _busy ? null : () => _save(next: true),
                        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), padding: const EdgeInsets.symmetric(horizontal: 10)),
                        icon: const Icon(Icons.add_a_photo_outlined, size: 20),
                        label: const FittedBox(child: Text('Sepete ekle · sıradaki')),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}
