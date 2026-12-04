import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/app_state.dart';
import 'core/theme.dart';
import 'screens/home_shell.dart';
import 'screens/login_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await app.init();
  runApp(const SceFisApp());
}

class SceFisApp extends StatefulWidget {
  const SceFisApp({super.key});

  @override
  State<SceFisApp> createState() => _SceFisAppState();
}

class _SceFisAppState extends State<SceFisApp> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    // Uygulamaya geri dönüldüğünde bekleyen fişleri gönder
    _lifecycle = AppLifecycleListener(onResume: () => app.syncQueue());
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SCE Fiş',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      locale: const Locale('tr', 'TR'),
      supportedLocales: const [Locale('tr', 'TR'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      // Telefonda yazı boyutu çok büyük ayarlıysa ekranlar taşmasın: ölçek 0.9–1.15 arasında tutulur
      builder: (context, child) {
        final mq = MediaQuery.of(context);
        return MediaQuery(
          data: mq.copyWith(textScaler: mq.textScaler.clamp(minScaleFactor: 0.9, maxScaleFactor: 1.15)),
          child: child!,
        );
      },
      home: ListenableBuilder(
        listenable: app,
        builder: (context, _) => app.me == null ? const LoginScreen() : const HomeShell(),
      ),
    );
  }
}
