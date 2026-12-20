import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:massit_document_assistant/core/theme/app_theme.dart';
import 'package:massit_document_assistant/features/auth/auth_controller.dart';
import 'package:massit_document_assistant/features/settings/account_settings_screen.dart';
import 'package:massit_document_assistant/features/settings/theme_controller.dart';

import '../fakes.dart';

void main() {
  testWidgets('AccountSettingsScreen toggles theme mode and logs out',
      (tester) async {
    final prefs = InMemoryPreferencesStorage();
    final authRepo = FakeAuthRepository();
    final tokenStorage = InMemoryTokenStorage();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          preferencesStorageProvider.overrideWithValue(prefs),
          authRepositoryProvider.overrideWithValue(authRepo),
          tokenStorageProvider.overrideWithValue(tokenStorage),
        ],
        child: Consumer(
          builder: (context, ref, _) {
            final mode = ref.watch(themeControllerProvider);
            return MaterialApp(
              theme: AppTheme.light,
              darkTheme: AppTheme.dark,
              themeMode: mode,
              home: const AccountSettingsScreen(),
            );
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Dark'));
    await tester.pumpAndSettle();
    expect(await prefs.getThemeMode(), ThemeMode.dark);

    await tester.tap(find.byKey(const Key('logout_button')));
    await tester.pumpAndSettle();
    expect(authRepo.logoutCalled, isTrue);
  });
}
