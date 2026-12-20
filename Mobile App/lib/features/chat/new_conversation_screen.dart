import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import 'chat_providers.dart';
import 'chat_screen.dart';

/// New Conversation screen (Screen 4 of Section 8.1) allowing language
/// selection (English / Malayalam) and suggested starter questions.
class NewConversationScreen extends ConsumerStatefulWidget {
  const NewConversationScreen({super.key});

  @override
  ConsumerState<NewConversationScreen> createState() =>
      _NewConversationScreenState();
}

class _NewConversationScreenState extends ConsumerState<NewConversationScreen> {
  final _promptController = TextEditingController();
  String _selectedLanguage = 'en';
  bool _isCreating = false;

  static const _englishStarters = [
    'What is the currently applicable setback rule for residential buildings?',
    'Which amendments or special orders affect this regulation?',
    'What provision applied prior to the latest amendment?',
  ];

  static const _malayalamStarters = [
    'നിലവിലെ കെട്ടിട നിർമ്മാണ ചട്ടങ്ങൾ എന്തൊക്കെയാണ്?',
    'ഈ നിയമത്തിൽ വരുത്തിയ പ്രധാന ഭേദഗതികൾ എന്തൊക്കെയാണ്?',
  ];

  @override
  void dispose() {
    _promptController.dispose();
    super.dispose();
  }

  Future<void> _start([String? overridePrompt]) async {
    final prompt = (overridePrompt ?? _promptController.text).trim();
    if (prompt.isEmpty || _isCreating) return;
    setState(() => _isCreating = true);
    try {
      final session = await ref
          .read(chatSessionsProvider.notifier)
          .createSession(title: prompt, language: _selectedLanguage);
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (_) => ChatScreen(
            sessionId: session.id,
            initialTitle: session.displayTitle,
            initialPrompt: prompt,
            initialLanguage: _selectedLanguage,
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _isCreating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final starters =
        _selectedLanguage == 'ml' ? _malayalamStarters : _englishStarters;

    return Scaffold(
      appBar: AppBar(
        title: const Text('New Conversation'),
      ),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          Text('Conversation Language', style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'en', label: Text('English')),
              ButtonSegment(value: 'ml', label: Text('Malayalam (മലയാളം)')),
            ],
            selected: {_selectedLanguage},
            onSelectionChanged: (val) {
              setState(() => _selectedLanguage = val.first);
            },
          ),
          const SizedBox(height: AppSpacing.lg),
          Text('Ask a Question', style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          TextField(
            controller: _promptController,
            minLines: 3,
            maxLines: 6,
            decoration: InputDecoration(
              hintText: _selectedLanguage == 'ml'
                  ? 'നിങ്ങളുടെ ചോദ്യം മലയാളത്തിൽ ടൈപ്പ് ചെയ്യുക…'
                  : 'Ask about provisions, dates, or amendments…',
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          ElevatedButton(
            onPressed: _isCreating ? null : () => _start(),
            child: _isCreating
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Text('Start Chat'),
          ),
          const SizedBox(height: AppSpacing.xl),
          Text('Suggested Questions', style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          ...starters.map(
            (q) => Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: AppCard(
                onTap: () => _start(q),
                child: Row(
                  children: [
                    Icon(
                      Icons.auto_awesome_outlined,
                      size: 18,
                      color: theme.colorScheme.primary,
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(q, style: theme.textTheme.bodyMedium),
                    ),
                    const Icon(Icons.chevron_right_rounded, size: 18),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
