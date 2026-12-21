import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:massit_client_reader/app.dart';
import 'package:massit_client_reader/features/auth/auth_controller.dart';
import 'package:massit_client_reader/features/reader/digital_reader_screen.dart';

import '../fakes.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  Widget buildApp({String? initialToken}) {
    final tokenStorage = FakeTokenStorage()..access = initialToken;
    return ProviderScope(
      overrides: [
        tokenStorageProvider.overrideWithValue(tokenStorage),
        authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
        readerRepositoryProvider.overrideWithValue(FakeReaderRepository()),
      ],
      child: const ClientReaderApp(),
    );
  }

  testWidgets('authenticates and navigates Documents, Index, Search tabs',
      (tester) async {
    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    expect(find.text('Sign In'), findsOneWidget);
    expect(find.textContaining('https://api.manqo.in'), findsOneWidget);

    await tester.tap(find.byKey(const Key('login_server_url_button')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('server_url_input')),
      'https://staging.manqo.in',
    );
    await tester.tap(find.byKey(const Key('server_url_save_button')));
    await tester.pumpAndSettle();
    expect(find.textContaining('https://staging.manqo.in'), findsWidgets);

    await tester.enterText(
      find.byKey(const Key('login_email_field')),
      'reader@massit.test',
    );
    await tester.enterText(
      find.byKey(const Key('login_password_field')),
      'Password123!',
    );
    await tester.tap(find.byKey(const Key('login_submit_button')));
    await tester.pumpAndSettle();

    // Documents tab shows each document separately
    expect(find.text('Digital Documents'), findsOneWidget);
    expect(find.text('Kerala Panchayat Building Rules 2019'), findsOneWidget);
    expect(find.text('Access Permit Guidelines'), findsOneWidget);

    // Switch to Index tab and expand a document's TOC
    await tester.tap(find.text('Index'));
    await tester.pumpAndSettle();
    expect(find.text('App Index'), findsOneWidget);
    expect(find.text('By Category'), findsOneWidget);

    await tester.tap(find.byKey(const Key('index_expand_doc-1')));
    await tester.pumpAndSettle();
    expect(find.text('CHAPTER I: PRELIMINARY'), findsOneWidget);

    // Switch to Search tab and run global search
    await tester.tap(find.text('Search'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('global_search_field')),
      'setback',
    );
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();

    expect(find.textContaining('Rule 24. Setbacks'), findsOneWidget);
    expect(find.textContaining('front setback of 3.0 m'), findsOneWidget);
  });

  testWidgets('DigitalReaderScreen renders prose, tables, TOC sheet & in-doc search',
      (tester) async {
    final tokenStorage = FakeTokenStorage()..access = 'fake-token';
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tokenStorageProvider.overrideWithValue(tokenStorage),
          authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
          readerRepositoryProvider.overrideWithValue(FakeReaderRepository()),
        ],
        child: const MaterialApp(
          home: DigitalReaderScreen(
            documentId: 'doc-1',
            initialTitle: 'Kerala Panchayat Building Rules 2019',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Clean prose & structured table rendered (no PDF viewer)
    expect(
      find.textContaining('Kerala Panchayat Building Rules.'),
      findsOneWidget,
    );
    expect(find.text('Table 1: Minimum Setback Distances'), findsOneWidget);
    expect(find.text('Group A1 Residential'), findsOneWidget);

    // Open in-document index sheet
    await tester.tap(find.byKey(const Key('reader_index_button')));
    await tester.pumpAndSettle();
    expect(find.text('Document Index'), findsOneWidget);
    await tester.tap(find.text('Rule 1. Short title and commencement').last);
    await tester.pumpAndSettle();

    // Toggle Find-in-Document search bar
    await tester.tap(find.byKey(const Key('reader_search_toggle')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('in_doc_search_field')),
      'setback',
    );
    await tester.pumpAndSettle();
    expect(find.text('1/2'), findsOneWidget);
  });
}

