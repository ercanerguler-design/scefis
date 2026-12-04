import 'package:flutter_test/flutter_test.dart';
import 'package:sce_fis/ocr/receipt_parser.dart';
import 'package:sce_fis/ocr/rows.dart';

// Gerçek kamera çekimlerinde görülen OCR hataları ve fiş düzenleri
void main() {
  test('OCR rakam düzeltmeleri', () {
    expect(fixOcrDigits('TOPLAM *1.25O,00'), 'TOPLAM *1.250,00');
    expect(fixOcrDigits('TOPLAM *2.486, 00'), 'TOPLAM *2.486,00');
    expect(fixOcrDigits('KDV *41 4,33'), 'KDV *41 4,33'); // belirsiz: dokunma
    expect(fixOcrDigits('TUTAR 1I5,50'), 'TUTAR 115,50');
    expect(fixOcrDigits('MOTORIN 95 OKTAN'), 'MOTORIN 95 OKTAN');
    expect(fixOcrDigits('FIS NO:0045'), 'FIS NO:0045');
  });

  group('market fişi, OCR hatalı', () {
    const text = '''
MİGROS TİCARET A.Ş.
ATAKÖY ŞUBESİ
BEŞİKTAŞ V.D. 6220529513
TARİH:05/11/26 SAAT:09:41
FlS NO:0123
EKMEK                 *15,00
SÜT 1L                *42,50
TOPKDV                *208,33
TOPLAM             *1.25O,00
KREDİ KARTI        *1.250,00
''';
    final p = parseReceiptText(text);
    test('alanlar', () {
      expect(p.vendorName, 'MİGROS TİCARET A.Ş.');
      expect(p.vendorTaxNumber, '6220529513');
      expect(p.receiptNumber, '0123');
      expect(p.date, DateTime(2026, 11, 5, 9, 41));
      expect(p.total, 1250.0);
      expect(p.tax, 208.33);
      expect(p.receiptType, 'expense');
    });
  });

  group('satırlar karışınca KDV toplam sanılmaz', () {
    const text = '''
ABC KIRTASİYE
TARİH 01.12.2026 10:05
FİŞ NO 77
TOPLAM                *208,33
TOPKDV                *208,33
KREDİ KARTI        *1.250,00
''';
    final p = parseReceiptText(text);
    test('toplam kart ödemesinden', () {
      expect(p.tax, 208.33);
      expect(p.total, 1250.0);
    });
  });

  group('akaryakıt: etiketli litre ve birim fiyat', () {
    const text = '''
AYTEMİZ AKARYAKIT
ETİMESGUT İST.
TARİH: 03.12.2026 SAAT: 18:20
FİŞ NO: 0912
PLAKA:34ABC1234
EURODIESEL
MİKTAR: 30,50 LT
BİRİM FİYAT: 43,90
KDV %20               *223,16
TUTAR              *1.338,95
''';
    final p = parseReceiptText(text);
    test('alanlar', () {
      expect(p.receiptType, 'fuel');
      expect(p.fuelType, 'Motorin');
      expect(p.liters, 30.5);
      expect(p.unitPrice, 43.9);
      expect(p.total, 1338.95);
      expect(p.tax, 223.16);
      expect(p.vehiclePlate, '34 ABC 1234');
      expect(p.date, DateTime(2026, 12, 3, 18, 20));
    });
  });

  group('akaryakıt: birim fiyat yoksa toplamdan hesaplanır', () {
    const text = '''
OTOGAZ İSTASYONU
04.12.2026 08:15
FİŞ NO 5
LPG
40,00 LT
TOPLAM *1.000,00
''';
    final p = parseReceiptText(text);
    test('alanlar', () {
      expect(p.fuelType, 'LPG');
      expect(p.liters, 40.0);
      expect(p.total, 1000.0);
      expect(p.unitPrice, 25.0);
    });
  });

  test('saat tarih sanılmaz (gelecek tarih reddedilir)', () {
    final p = parseReceiptText('DENEME LTD\nSAAT 12.05.45\nTARIH 02.12.2026\nTOPLAM *10,00');
    expect(p.date?.year, 2026);
    expect(p.date?.month, 12);
    expect(p.date?.day, 2);
  });

  group('eğik fotoğrafta satır birleştirme', () {
    // Fiş ~3° dönük: sağdaki tutarlar soldaki etiketten ~20px aşağıda görünür
    const a = 0.05;
    final lines = [
      const OcrLine('TOPKDV', 10, 460, 100, 480, angle: a),
      const OcrLine('*414,33', 400, 479.8, 500, 499.8, angle: a),
      const OcrLine('TOPLAM', 10, 500, 100, 520, angle: a),
      const OcrLine('*2.486,00', 380, 519.0, 500, 539.0, angle: a),
      const OcrLine('NAKIT', 10, 540, 90, 560, angle: a),
      const OcrLine('*2.486,00', 380, 559.0, 500, 579.0, angle: a),
    ];
    test('etiket ve tutar aynı satırda', () {
      expect(joinRows(lines), 'TOPKDV  *414,33\nTOPLAM  *2.486,00\nNAKIT  *2.486,00');
    });
    test('düz fotoğraf da bozulmaz', () {
      final flat = [
        const OcrLine('*50,00', 300, 100, 380, 120),
        const OcrLine('TOPLAM', 10, 101, 100, 121),
        const OcrLine('ABC LTD', 10, 50, 120, 70),
      ];
      expect(joinRows(flat), 'ABC LTD\nTOPLAM  *50,00');
    });
    test('ayrıştırıcıyla birlikte', () {
      final p = parseReceiptText('ÖRNEK PETROL\n04.12.2026 14:32\n${joinRows(lines)}');
      expect(p.total, 2486.0);
      expect(p.tax, 414.33);
    });
  });

  group('toplam tutar: zor durumlar', () {
    double? total(String t) => parseReceiptText(t).total;

    test('ara toplam ve indirim toplam sanılmaz', () {
      expect(total('MARKET A.S.\nARA TOPLAM *120,00\nINDIRIM *-20,00\nKDV %10 *9,09\nTOPLAM *100,00\nKART *100,00'), 100.0);
    });
    test('nakit ve para üstü: toplam = nakit - para üstü', () {
      expect(total('BUFE\nKDV *4,17\nNAKIT *100,00\nPARA USTU *75,00'), 25.0);
    });
    test('nakit ve para üstü, toplam satırı da varsa toplam', () {
      expect(total('BUFE\nTOPLAM *25,00\nNAKIT *100,00\nPARA USTU *75,00'), 25.0);
    });
    test('OCR TOPLAM kelimesini bozsa da (T0PLAM / TOPLAN)', () {
      expect(total('X LTD\nT0PLAM *356,40\nKREDI KARTI *356,40'), 356.4);
      expect(total('X LTD\nTOPKDV *59,40\nTOPLAN *356,40'), 356.4);
    });
    test('tutar etiketin altındaki satırda', () {
      expect(total('X LTD\nTOPKDV  *33,33\nGENEL TOPLAM\n*200,00\nTESEKKURLER'), 200.0);
    });
    test('KDV dahil toplam etiketi', () {
      expect(total('X LTD\nKDV DAHIL TOPLAM 1.180,00 TL\nKDV TUTARI 180,00 TL'), 1180.0);
    });
    test('ödenecek tutar (e-arşiv/fatura biçimi)', () {
      expect(total('MAL HIZMET TOPLAM TUTARI 1.000,00\nHESAPLANAN KDV (%20) 200,00\nVERGILER DAHIL TOPLAM TUTAR 1.200,00\nODENECEK TUTAR 1.200,00'), 1200.0);
    });
    test('oran (%20,00) tutar sanılmaz', () {
      final p = parseReceiptText('X LTD\nKDV %20,00 *20,00\nTOPLAM *120,00');
      expect(p.total, 120.0);
      expect(p.tax, 20.0);
    });
    test('birden fazla KDV oranı toplanır', () {
      final p = parseReceiptText('MARKET\nEKMEK *10,10\nDETERJAN *120,00\n%1 *0,10\n%20 *20,00\nTOPLAM *130,10');
      expect(p.tax, 20.1);
      expect(p.total, 130.1);
    });
    test('akaryakıt: litre x fiyat toplamı doğrular, yanlış TOPLAM elenir', () {
      final p = parseReceiptText('PETROL OFISI\nMOTORIN\n20,00 LT X 50,00\nTOPKDV *166,67\nTOPLAM *166,67\nKREDI KARTI *1.000,00');
      expect(p.total, 1000.0);
      expect(p.liters, 20.0);
      expect(p.unitPrice, 50.0);
    });
    test('kart numarası satırı tutar sanılmaz', () {
      expect(total('X\nKART NO ************1234\nTOPLAM *75,50\nKREDI KARTI *75,50'), 75.5);
    });
    test('etiket yoksa alt kısımdaki en büyük yıldızlı tutar', () {
      expect(total('X LTD\nURUN A *10,00\nURUN B *15,00\n*25,00'), 25.0);
    });
  });
}
