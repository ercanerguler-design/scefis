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
  });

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
      );
}
