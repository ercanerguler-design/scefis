import 'package:flutter/material.dart';

class Brand {
  static const navy = Color(0xFF0B1F3A);
  static const navyLight = Color(0xFF12325C);
  static const turquoise = Color(0xFF14B8C4);
  static const green = Color(0xFF1E9E5A);
  static const orange = Color(0xFFE8890C);
  static const red = Color(0xFFB3261E);
  static const bg = Color(0xFFF4F6FA);
  static const muted = Color(0xFF6B7280);
}

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: Brand.navy,
    primary: Brand.navy,
    secondary: Brand.turquoise,
    surface: Colors.white,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: Brand.bg,
  );
}

Color statusColor(String status) {
  switch (status) {
    case 'approved':
      return Brand.green;
    case 'pending_review':
      return Brand.orange;
    case 'rejected':
      return Brand.red;
    default:
      return Brand.turquoise;
  }
}

const fieldDecoration = InputDecoration(
  border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(12))),
  filled: true,
  fillColor: Colors.white,
  isDense: true,
);
