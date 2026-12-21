import 'package:flutter/material.dart';

import '../documents/documents_home_screen.dart';
import '../index/master_index_screen.dart';
import '../search/global_search_screen.dart';
import '../settings/account_settings_screen.dart';

/// Primary 4-tab shell: Documents, Index, Search, Account.
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      DocumentsHomeScreen(
        onOpenIndex: () => setState(() => _index = 1),
        onOpenSearch: () => setState(() => _index = 2),
      ),
      const MasterIndexScreen(),
      const GlobalSearchScreen(),
      const AccountSettingsScreen(),
    ];

    return Scaffold(
      body: IndexedStack(
        index: _index,
        children: pages,
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (idx) => setState(() => _index = idx),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.auto_stories_outlined),
            selectedIcon: Icon(Icons.auto_stories_rounded),
            label: 'Documents',
          ),
          NavigationDestination(
            icon: Icon(Icons.format_list_bulleted_rounded),
            selectedIcon: Icon(Icons.toc_rounded),
            label: 'Index',
          ),
          NavigationDestination(
            icon: Icon(Icons.search_rounded),
            selectedIcon: Icon(Icons.manage_search_rounded),
            label: 'Search',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline_rounded),
            selectedIcon: Icon(Icons.person_rounded),
            label: 'Account',
          ),
        ],
      ),
    );
  }
}

