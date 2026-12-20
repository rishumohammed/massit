import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:massit_document_assistant/core/theme/app_theme.dart';
import 'package:massit_document_assistant/domain/models/chat.dart';
import 'package:massit_document_assistant/features/auth/auth_controller.dart';
import 'package:massit_document_assistant/features/chat/chat_screen.dart';

import '../fakes.dart';

void main() {
  testWidgets(
      'ChatScreen streams SSE answer, renders citation chip, and submits feedback',
      (tester) async {
    final chatRepo = FakeChatRepository()
      ..streamToEmit = const [
        ChatStreamMeta(
          userMessageId: 'u1',
          assistantMessageId: 'a1',
          language: 'en',
          insufficientEvidence: false,
          modelUsed: 'mock',
        ),
        ChatStreamToken('The rear setback is **1.5 meters**.'),
        ChatStreamCitations(
          citations: [
            MessageCitation(
              documentId: 'doc-1',
              documentTitle: 'KMBR 2019',
              versionNumber: '1.0',
              sectionRef: 'Rule 26(4)',
              pageNumber: 14,
              snippet: 'Minimum rear yard shall be 1.5m.',
            ),
          ],
          relatedInstruments: [],
        ),
        ChatStreamDone(
          assistantMessage: ChatMessage(
            id: 'a1',
            sessionId: 'sess-1',
            role: 'assistant',
            content: 'The rear setback is **1.5 meters**.',
            language: 'en',
            createdAt: '2026-01-01T00:00:00Z',
          ),
        ),
      ];

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          chatRepositoryProvider.overrideWithValue(chatRepo),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const ChatScreen(
            sessionId: 'sess-1',
            initialTitle: 'Setback enquiry',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const Key('chat_input_field')),
      'What is the rear setback?',
    );
    await tester.tap(find.byKey(const Key('chat_send_button')));
    await tester.pumpAndSettle();

    expect(find.textContaining('The rear setback is'), findsOneWidget);
    expect(find.text('KMBR 2019'), findsOneWidget);
    expect(find.text('v1.0 · Rule 26(4) · p. 14'), findsOneWidget);

    await tester.tap(find.byTooltip('Helpful'));
    await tester.pumpAndSettle();
    expect(chatRepo.lastFeedbackRating, 'helpful');
  });

  testWidgets('ChatScreen displays clear no-answer state when insufficientEvidence is true',
      (tester) async {
    final chatRepo = FakeChatRepository()
      ..sessionMessages = const [
        ChatMessage(
          id: 'a2',
          sessionId: 'sess-1',
          role: 'assistant',
          content: 'No permitted source covers nuclear zoning.',
          language: 'en',
          insufficientEvidence: true,
          createdAt: '2026-01-01T00:00:00Z',
        ),
      ];

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          chatRepositoryProvider.overrideWithValue(chatRepo),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const ChatScreen(sessionId: 'sess-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Insufficient source evidence'), findsOneWidget);
    expect(
      find.textContaining('No provisions or values have been fabricated'),
      findsOneWidget,
    );
  });
}
