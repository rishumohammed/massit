import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/theme/app_theme.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/splash_screen.dart';
import 'features/settings/reader_preferences_controller.dart';
import 'features/shell/main_shell.dart';

class ClientReaderApp extends ConsumerWidget {
  const ClientReaderApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final prefs = ref.watch(readerPreferencesProvider);
    final authState = ref.watch(authControllerProvider);

    return MaterialApp(
      title: 'Massit Reader',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
      themeMode: prefs.themeMode,
      home: switch (authState.status) {
        AuthStatus.unknown => const SplashScreen(),
        AuthStatus.unauthenticated => const LoginScreen(),
        AuthStatus.authenticated => const MainShell(),
      },
    );
  }
}

