import 'package:flutter_test/flutter_test.dart';
import 'package:sce_fis/ocr/receipt_parser.dart';

/// Gerçek fiş düzenine benzer örnekler: üstte işyeri, altta POS / banka bölümü.
void main() {
  group('fişin altındaki banka bilgisi', () {
    test('akaryakıt fişi + İş Bankası POS bölümü', () {
      final p = parseReceiptText('''
OPET PETROLCULUK A.S.
ANKARA YOLU 5. KM
V.D. BUYUK MUKELLEFLER VKN 6490046706
TARIH 05.12.2026 SAAT 08:41
FIS NO 0045
PLAKA 06 ABC 123
EURODIESEL
45,200 LT X 55,000
*2.486,00
TOPKDV *414,33
TOPLAM *2.486,00
KREDI KARTI *2.486,00
--------------------------------
TURKIYE IS BANKASI A.S.
ISYERI NO 000123456  TERMINAL 12345678
5440 **** **** 4321
SATIS  2.486,00 TL
ONAY KODU: 482913
''');
      expect(p.total, 2486.00);
      expect(p.bankName, 'İş Bankası');
      expect(p.cardLast4, '4321');
      expect(p.approvalCode, '482913');
      expect(p.paymentMethod, 'card');
      expect(p.vehiclePlate, '06 ABC 123');
      expect(p.fuelType, 'Motorin');
      expect(p.docKind, 'receipt');
    });

    test('Garanti BBVA, maskeli kart XXXX ile', () {
      final p = parseReceiptText('''
MIGROS TICARET A.S.
FIS NO 12
TARIH 04.12.2026 18:02
EKMEK *15,00
SUT *42,50
TOPKDV *2,37
TOPLAM *57,50
BANKA KARTI *57,50
GARANTI BBVA
KART NO XXXX XXXX XXXX 9876
PROV NO 0A12B3
''');
      expect(p.bankName, 'Garanti BBVA');
      expect(p.cardLast4, '9876');
      expect(p.approvalCode, '0A12B3');
      expect(p.total, 57.50);
    });

    test('üstteki işyeri unvanı banka sanılmaz', () {
      final p = parseReceiptText('''
AKBANK YANI KAFE LTD
FIS NO 7
TARIH 04.12.2026 12:00
TOST *80,00
TOPLAM *80,00
NAKIT *100,00
PARA USTU *20,00
''');
      expect(p.bankName, isNull);
      expect(p.paymentMethod, 'cash');
      expect(p.total, 80.00);
    });

    test('kart + nakit birlikte → karma ödeme', () {
      final p = parseReceiptText('''
BIM BIRLESIK MAGAZALAR
FIS NO 99
TARIH 04.12.2026 10:00
TOPLAM *300,00
NAKIT *100,00
KREDI KARTI *200,00
YAPI KREDI BANKASI
**** 1111
''');
      expect(p.paymentMethod, 'mixed');
      expect(p.bankName, 'Yapı Kredi');
      expect(p.cardLast4, '1111');
    });

    test('katılım bankası doğru tanınır', () {
      final p = parseReceiptText('''
SHELL PETROL A.S.
FIS NO 3
TARIH 04.12.2026 09:00
TOPLAM *1.000,00
KREDI KARTI *1.000,00
ZIRAAT KATILIM BANKASI
''');
      expect(p.bankName, 'Ziraat Katılım');
    });
  });

  group('belge türü', () {
    test('e-Arşiv fatura', () {
      final p = parseReceiptText('''
ABC YAZILIM A.S.
e-ARSIV FATURA
FATURA NO GIB2026000000123
FATURA TARIHI 01.12.2026
ODENECEK TUTAR 11.800,00
''');
      expect(p.docKind, 'invoice');
      expect(p.total, 11800.00);
    });

    test('yalnızca banka slibi', () {
      final p = parseReceiptText('''
SHELL OTOMOTIV
ISYERI NO 1234
AKBANK T.A.S.
SATIS
**** **** **** 5555
TUTAR 777,77 TL
ONAY KODU 123456
''');
      expect(p.docKind, 'slip');
      expect(p.bankName, 'Akbank');
      expect(p.total, 777.77);
    });

    test('ÖKC fişi fatura sanılmaz', () {
      final p = parseReceiptText('''
MARKET
FIS NO 1
TARIH 04.12.2026
TOPKDV *1,00
TOPLAM *10,00
''');
      expect(p.docKind, 'receipt');
    });
  });

  group('plaka ve yakıt', () {
    test('ARAÇ etiketi', () {
      final p = parseReceiptText('''
PO PETROL
TARIH 04.12.2026 07:30
ARAC: 34 XY 1234
MOTORIN 30,00 LT X 50,00
TOPLAM *1.500,00
''');
      expect(p.vehiclePlate, '34 XY 1234');
    });

    test('etiketsiz ama tek başına basılmış plaka (akaryakıt fişi)', () {
      final p = parseReceiptText('''
TOTAL ISTASYON
TARIH 04.12.2026 07:30
35 KLM 852
KURSUNSUZ 95 20,00 LT X 52,00
TOPLAM *1.040,00
''');
      expect(p.vehiclePlate, '35 KLM 852');
      expect(p.fuelType, 'Benzin');
    });

    test('telefon / fiş no plaka sanılmaz', () {
      final p = parseReceiptText('''
GIDA MARKET
TEL 0312 444 55 66
FIS NO 06123
TARIH 04.12.2026
TOPLAM *50,00
''');
      expect(p.vehiclePlate, isNull);
    });

    test('marka ürün adları: Ultra Force Dizel → Motorin, Otogaz → LPG', () {
      expect(parseReceiptText('OPET\nULTRA FORCE DIZEL 40,00 LT X 55,00\nTOPLAM *2.200,00').fuelType, 'Motorin');
      expect(parseReceiptText('AYTEMIZ\nOTOGAZ 25,00 LT X 24,00\nTOPLAM *600,00').fuelType, 'LPG');
      expect(parseReceiptText('BP\nADBLUE 10,00 LT X 30,00\nTOPLAM *300,00').fuelType, 'AdBlue');
    });

    test('ocr_fields sunucu biçiminde', () {
      final p = parseReceiptText('OPET\nTARIH 05.12.2026 08:41\nPLAKA 06 ABC 123\nMOTORIN 45,200 LT X 55,000\nTOPLAM *2.486,00');
      final f = p.toOcrFields();
      expect(f['total_amount'], 2486.0);
      expect(f['receipt_date'], '2026-12-05T08:41:00+03:00');
      expect(f['vehicle_plate'], '06 ABC 123');
      expect(f['receipt_type'], 'fuel');
    });
  });
}
