import 'package:flutter/material.dart';

import '../core/app_state.dart';
import 'admin_screen.dart';
import 'archive_screen.dart';
import 'dashboard_screen.dart';
import 'profile_screen.dart';
import 'reports_screen.dart';
import 'scan_flow.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;
  final _dashKey = GlobalKey<DashboardScreenState>();
  final _archiveKey = GlobalKey<ArchiveScreenState>();

  Future<void> _scan() async {
    await startScanFlow(context);
    _dashKey.currentState?.reload();
    _archiveKey.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) {
    final isAdmin = app.me?.isAdmin ?? false;
    final pages = <Widget>[
      DashboardScreen(key: _dashKey, onScan: _scan, onOpenArchive: () => setState(() => _index = 1)),
      ArchiveScreen(key: _archiveKey),
      const ReportsScreen(),
      if (isAdmin) const AdminScreen(),
      const ProfileScreen(),
    ];
    final destinations = <NavigationDestination>[
      const NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Ana'),
      const NavigationDestination(
          icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'Arşiv'),
      const NavigationDestination(
          icon: Icon(Icons.table_chart_outlined), selectedIcon: Icon(Icons.table_chart), label: 'Raporlar'),
      if (isAdmin)
        const NavigationDestination(
            icon: Icon(Icons.admin_panel_settings_outlined),
            selectedIcon: Icon(Icons.admin_panel_settings),
            label: 'Yönetim'),
      const NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profil'),
    ];
    final index = _index.clamp(0, pages.length - 1);

    return Scaffold(
      body: IndexedStack(index: index, children: pages),
      floatingActionButton: index == 1
          ? FloatingActionButton.extended(
              onPressed: _scan,
              icon: const Icon(Icons.document_scanner_outlined),
              label: const Text('Fiş Tara'),
            )
          : null,
      bottomNavigationBar: NavigationBar(
        height: 64,
        // 5 sekmede dar ekranlarda etiketler sığsın diye yalnızca seçili olanın etiketi gösterilir
        labelBehavior: destinations.length > 4
            ? NavigationDestinationLabelBehavior.onlyShowSelected
            : NavigationDestinationLabelBehavior.alwaysShow,
        selectedIndex: index,
        onDestinationSelected: (i) {
          setState(() => _index = i);
          if (i == 0) _dashKey.currentState?.reload();
          if (i == 1) _archiveKey.currentState?.reload();
        },
        destinations: destinations,
      ),
    );
  }
}
