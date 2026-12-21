import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/theme/app_spacing.dart';
import '../../auth/auth_controller.dart';
import '../../documents/document_providers.dart';
import '../reader_preferences_controller.dart';

/// Shows a dialog to pick a preset or custom backend Server URL.
Future<void> showServerUrlDialog(
  BuildContext context,
  WidgetRef ref, {
  bool refreshDocumentsOnSave = false,
}) async {
  final current = ref.read(readerPreferencesProvider).serverBaseUrl;
  final result = await showDialog<String>(
    context: context,
    builder: (_) => _ServerUrlDialog(initialUrl: current),
  );
  if (result == null) return;

  final normalized = await ref
      .read(readerPreferencesProvider.notifier)
      .setServerBaseUrl(result);
  ref.read(apiClientProvider).setBaseUrl(normalized);

  if (refreshDocumentsOnSave) {
    ref.invalidate(authorizedDocumentsProvider);
    ref.invalidate(documentCategoriesProvider);
  }

  if (context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Server updated to $normalized'),
        duration: const Duration(seconds: 2),
      ),
    );
  }
}

class _ServerUrlDialog extends StatefulWidget {
  const _ServerUrlDialog({required this.initialUrl});

  final String initialUrl;

  @override
  State<_ServerUrlDialog> createState() => _ServerUrlDialogState();
}

class _ServerUrlDialogState extends State<_ServerUrlDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialUrl);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AlertDialog(
      title: const Text('Backend Server URL'),
      content: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Enter your API server URL or reset to the default production server.',
                style: theme.textTheme.bodySmall,
              ),
              const SizedBox(height: AppSpacing.sm),
              Wrap(
                spacing: AppSpacing.xs,
                runSpacing: AppSpacing.xs,
                children: [
                  ActionChip(
                    label: const Text('Production (api.manqo.in)'),
                    onPressed: () =>
                        _controller.text = AppConfig.productionApiUrl,
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              TextFormField(
                key: const Key('server_url_input'),
                controller: _controller,
                keyboardType: TextInputType.url,
                decoration: const InputDecoration(
                  labelText: 'Server URL',
                  hintText: 'https://api.manqo.in',
                ),
                validator: (value) {
                  final raw = value?.trim() ?? '';
                  if (raw.isEmpty) return 'Enter a server URL';
                  final uri = Uri.tryParse(raw);
                  if (uri == null ||
                      !uri.hasScheme ||
                      (uri.scheme != 'http' && uri.scheme != 'https') ||
                      uri.host.isEmpty) {
                    return 'Enter a valid http:// or https:// URL';
                  }
                  return null;
                },
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          key: const Key('server_url_save_button'),
          onPressed: () {
            if (!_formKey.currentState!.validate()) return;
            Navigator.of(context).pop(_controller.text.trim());
          },
          child: const Text('Save'),
        ),
      ],
    );
  }
}
