import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:massit_document_assistant/core/theme/app_theme.dart';
import 'package:massit_document_assistant/features/auth/auth_controller.dart';
import 'package:massit_document_assistant/features/auth/login_screen.dart';

import '../fakes.dart';

void main() {
  testWidgets('LoginScreen validates empty fields and displays auth error',
      (tester) async {
    final authRepo = FakeAuthRepository()..failLogin = true;
    final tokenStorage = InMemoryTokenStorage();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(authRepo),
          tokenStorageProvider.overrideWithValue(tokenStorage),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const LoginScreen(),
        ),
      ),
    );

    // Submit empty form
    await tester.tap(find.byKey(const Key('login_submit_button')));
    await tester.pump();
    expect(find.text('Enter your account email'), findsOneWidget);
    expect(find.text('Enter your password'), findsOneWidget);

    // Submit invalid credentials
    await tester.enterText(
      find.byKey(const Key('login_email_field')),
      'user@massit.test',
    );
    await tester.enterText(
      find.byKey(const Key('login_password_field')),
      'wrong-password',
    );
    await tester.tap(find.byKey(const Key('login_submit_button')));
    await tester.pumpAndSettle();

    expect(find.text('Invalid email or password'), findsOneWidget);
  });
}
