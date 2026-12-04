import 'package:flutter_test/flutter_test.dart';
import 'package:sce_fis/core/format.dart';
import 'package:sce_fis/ocr/receipt_parser.dart';

void main() {
  group('format', () {
    test('parseAmount', () {
      expect(parseAmount('*2.486,00'), 2486.0);
      expect(parseAmount('850,50 TL'), 850.5);
      expect(parseAmount('1.234.567,89'), 1234567.89);
      expect(parseAmount('2486.50'), 2486.5);
      expect(parseAmount('1.250'), 1250.0);
      expect(parseAmount('abc'), null);
    });
    test('parseDecimal', () {
      expect(parseDecimal('45,200'), 45.2);
      expect(parseDecimal('55,0000'), 55.0);
      expect(parseDecimal('45.200'), 45.2);
    });
    test('fmt', () {
      expect(fmtNumber(2486.5), '2.486,50');
      expect(fmtNumber(1234567.891), '1.234.567,89');
      expect(fmtMoney(850), '850,00 ₺');
      expect(fmtInput(45.2), '45,2');
      expect(fmtInput(2486), '2486');
      expect(toIsoTr(DateTime(2026, 12, 4, 14, 32)), '2026-12-04T14:32:00+03:00');
      expect(fromIsoToTr('2026-12-04T11:32:00.000Z'), DateTime(2026, 12, 4, 14, 32));
      expect(parseTrDateTime('04.12.2026 14:32'), DateTime(2026, 12, 4, 14, 32));
      expect(parseTrDateTime('31.02.2026'), null);
    });
  });

  group('akaryakıt fişi', () {
    const text = '''
ÖRNEK PETROL A.Ş.
ANKARA MERKEZ İSTASYONU
KIZILAY V.D. 1234567890
TARİH : 04.12.2026   SAAT : 14:32
FİŞ NO : 0045
PLAKA: 06 ABC 123
MOTORİN  %20
45,200 LT X 55,000
                      *2.486,00
TOPKDV                *414,33
TOPLAM              *2.486,00
NAKİT               *2.486,00
''';
    final p = parseReceiptText(text);
    test('alanlar', () {
      expect(p.vendorName, 'ÖRNEK PETROL A.Ş.');
      expect(p.vendorTaxNumber, '1234567890');
      expect(p.receiptNumber, '0045');
      expect(p.date, DateTime(2026, 12, 4, 14, 32));
      expect(p.total, 2486.0);
      expect(p.tax, 414.33);
      expect(p.receiptType, 'fuel');
      expect(p.fuelType, 'Motorin');
      expect(p.liters, 45.2);
      expect(p.unitPrice, 55.0);
      expect(p.vehiclePlate, '06 ABC 123');
      expect(p.confidence, 1.0);
    });
  });

  group('market / gider fişi', () {
    const text = '''
KIRTASİYE DÜNYASI LTD. ŞTİ.
Atatürk Bulv. No:12 Çankaya
ÇANKAYA VD 9876543210
04/12/2026
13:18
FİŞ NO:0112
A4 KAĞIT 2 AD X 250,00
                  *500,00
KALEM SETİ         *350,00
ARA TOPLAM         *850,00
KDV %20            *141,67
TOPLAM             *850,00
KREDİ KARTI        *850,00
''';
    final p = parseReceiptText(text);
    test('alanlar', () {
      expect(p.vendorName, 'KIRTASİYE DÜNYASI LTD. ŞTİ.');
      expect(p.vendorTaxNumber, '9876543210');
      expect(p.receiptNumber, '0112');
      expect(p.date, DateTime(2026, 12, 4, 13, 18));
      expect(p.total, 850.0);
      expect(p.tax, 141.67);
      expect(p.receiptType, 'expense');
      expect(p.vehiclePlate, null);
    });
  });

  group('QR', () {
    test('GİB e-Arşiv JSON', () {
      final q = parseQr(
        '{"vkntckn":"1234567890","avkntckn":"11111111111","senaryo":"EARSIVFATURA","tip":"SATIS",'
        '"tarih":"2026-12-04","no":"GIB2026000000123","ettn":"x","parabirimi":"TRY",'
        '"malhizmettoplam":"2071.67","kdvmatrah(20)":"2071.67","hesaplanankdv(20)":"414.33",'
        '"vergidahil":"2486.00","odenecek":"2486.00"}',
      );
      expect(q.vendorTaxNumber, '1234567890');
      expect(q.receiptNumber, 'GIB2026000000123');
      expect(q.date, DateTime(2026, 12, 4));
      expect(q.total, 2486.0);
      expect(q.tax, 414.33);
    });
    test('tanınmayan QR', () {
      final q = parseQr('https://ornek.com/fis/123');
      expect(q.qrPayload, 'https://ornek.com/fis/123');
      expect(q.total, null);
    });
    test('birleştirme', () {
      final p = parseReceiptText('MARKET\nTOPLAM *100,00');
      p.mergeQr(parseQr('{"odenecek":"120.00","no":"A1"}'));
      expect(p.total, 120.0);
      expect(p.receiptNumber, 'A1');
      expect(p.source, 'qr');
    });
  });
}
