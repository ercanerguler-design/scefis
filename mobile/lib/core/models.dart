import 'format.dart';

double? _d(dynamic v) => v == null ? null : (v as num).toDouble();

class Station {
  final String id;
  final String name;
  final String? code;
  Station({required this.id, required this.name, this.code});

  factory Station.fromJson(Map<String, dynamic> j) =>
      Station(id: j['id'] as String, name: j['name'] as String, code: j['code'] as String?);
}

class Me {
  final String userId;
  final String fullName;
  final String email;
  final String companyId;
  final String companyName;
  final String role;
  final String roleLabel;
  final String planName;
  final List<Station> stations;

  Me({
    required this.userId,
    required this.fullName,
    required this.email,
    required this.companyId,
    required this.companyName,
    required this.role,
    required this.roleLabel,
    this.planName = 'Ücretsiz',
    required this.stations,
  });

  bool get isAdmin => role == 'company_admin';
  bool get isManager => role != 'employee';

  factory Me.fromJson(Map<String, dynamic> j) {
    final u = j['user'] as Map<String, dynamic>;
    final c = j['company'] as Map<String, dynamic>;
    return Me(
      userId: u['id'] as String,
      fullName: u['full_name'] as String,
      email: u['email'] as String,
      companyId: c['id'] as String,
      companyName: c['name'] as String,
      role: j['role'] as String,
      roleLabel: (j['role_label'] ?? j['role']) as String,
      planName: ((c['plan'] as Map<String, dynamic>?)?['name'] as String?) ?? 'Ücretsiz',
      stations: (j['stations'] as List).map((e) => Station.fromJson(e as Map<String, dynamic>)).toList(),
    );
  }
}

const receiptTypeLabels = {'fuel': 'Akaryakıt', 'expense': 'Gider', 'other': 'Diğer'};
const receiptStatusLabels = {
  'draft': 'Sepette',
  'submitted': 'Onay bekliyor',
  'pending_review': 'Kontrol bekliyor',
  'approved': 'Onaylandı',
  'rejected': 'Reddedildi',
};

class Receipt {
  final String id;
  final String stationId;
  final String? stationName;
  final String uploadedBy;
  final String? uploaderName;
  final String receiptType;
  final String status;
  final String source;
  final String? receiptNumber;
  final String? vendorName;
  final String? vendorTaxNumber;
  final String? vehiclePlate;
  final String? fuelType;
  final double? fuelLiters;
  final double? unitPrice;
  final DateTime? receiptDate; // TR duvar saati
  final double? taxAmount;
  final double? totalAmount;
  final String? possibleDuplicateOf;
  final String? rejectionReason;
  final DateTime createdAt;
  final String? ocrText;
  final String docKind; // receipt | invoice | slip
  final String? paymentMethod;
  final String? bankName;
  final String? cardLast4;
  final String? approvalCode;
  final String? aiStatus; // pending | done | error | skipped
  final List<AiChange> aiChanges;
  final List<ReceiptFlag> flags;
  final bool hasMatchedSlip;

  Receipt({
    required this.id,
    required this.stationId,
    this.stationName,
    required this.uploadedBy,
    this.uploaderName,
    required this.receiptType,
    required this.status,
    required this.source,
    this.receiptNumber,
    this.vendorName,
    this.vendorTaxNumber,
    this.vehiclePlate,
    this.fuelType,
    this.fuelLiters,
    this.unitPrice,
    this.receiptDate,
    this.taxAmount,
    this.totalAmount,
    this.possibleDuplicateOf,
    this.rejectionReason,
    required this.createdAt,
    this.ocrText,
    this.docKind = 'receipt',
    this.paymentMethod,
    this.bankName,
    this.cardLast4,
    this.approvalCode,
    this.aiStatus,
    this.aiChanges = const [],
    this.flags = const [],
    this.hasMatchedSlip = false,
  });

  String get docKindLabel => docKindLabels[docKind] ?? 'Fiş';
  String? get paymentLabel => paymentLabels[paymentMethod];

  /// Uyarı (bilgi notları hariç)
  List<ReceiptFlag> get warnings => flags.where((f) => f.level != 'info').toList();

  /// Yapay zekânın düzelttiği alan sayısı
  int get aiFixed => aiChanges.where((c) => c.applied).length;

  String get typeLabel => receiptTypeLabels[receiptType] ?? receiptType;
  String get statusLabel => receiptStatusLabels[status] ?? status;
  DateTime get displayDate => receiptDate ?? createdAt;

  factory Receipt.fromJson(Map<String, dynamic> j) => Receipt(
        id: j['id'] as String,
        stationId: j['station_id'] as String,
        stationName: j['station_name'] as String?,
        uploadedBy: j['uploaded_by'] as String,
        uploaderName: j['uploader_name'] as String?,
        receiptType: j['receipt_type'] as String,
        status: j['status'] as String,
        source: (j['source'] ?? 'ocr') as String,
        receiptNumber: j['receipt_number'] as String?,
        vendorName: j['vendor_name'] as String?,
        vendorTaxNumber: j['vendor_tax_number'] as String?,
        vehiclePlate: j['vehicle_plate'] as String?,
        fuelType: j['fuel_type'] as String?,
        fuelLiters: _d(j['fuel_liters']),
        unitPrice: _d(j['unit_price']),
        receiptDate: fromIsoToTr(j['receipt_date'] as String?),
        taxAmount: _d(j['tax_amount']),
        totalAmount: _d(j['total_amount']),
        possibleDuplicateOf: j['possible_duplicate_of'] as String?,
        rejectionReason: j['rejection_reason'] as String?,
        createdAt: fromIsoToTr(j['created_at'] as String?) ?? DateTime.now(),
        ocrText: j['ocr_text'] as String?,
        docKind: (j['doc_kind'] ?? 'receipt') as String,
        paymentMethod: j['payment_method'] as String?,
        bankName: j['bank_name'] as String?,
        cardLast4: j['card_last4'] as String?,
        approvalCode: j['approval_code'] as String?,
        aiStatus: j['ai_status'] as String?,
        aiChanges: ((j['ai_changes'] as List?) ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(AiChange.fromJson)
            .toList(),
        flags: ((j['flags'] as List?) ?? const []).whereType<Map<String, dynamic>>().map(ReceiptFlag.fromJson).toList(),
        hasMatchedSlip: j['matched_slip_id'] != null || j['matched_receipt_id'] != null,
      );
}

const docKindLabels = {'receipt': 'Fiş', 'invoice': 'Fatura', 'slip': 'Banka slibi'};
const paymentLabels = {'cash': 'Nakit', 'card': 'Kart', 'mixed': 'Nakit + kart'};

/// Şüpheli fiş uyarısı (sunucu hesaplar)
class ReceiptFlag {
  final String code;
  final String level; // info | warn | danger
  final String message;
  ReceiptFlag(this.code, this.level, this.message);
  factory ReceiptFlag.fromJson(Map<String, dynamic> j) =>
      ReceiptFlag((j['code'] ?? '') as String, (j['level'] ?? 'info') as String, (j['message'] ?? '') as String);
}

/// Yapay zekânın okuduğu ve kayıttakinden farklı olan alan
class AiChange {
  final String field;
  final String label;
  final dynamic from;
  final dynamic to;
  final bool applied;
  AiChange(this.field, this.label, this.from, this.to, this.applied);
  factory AiChange.fromJson(Map<String, dynamic> j) =>
      AiChange((j['field'] ?? '') as String, (j['label'] ?? '') as String, j['from'], j['to'], j['applied'] == true);
}
