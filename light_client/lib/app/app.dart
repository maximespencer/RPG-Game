import 'package:flutter/material.dart';

import '../features/chat/chat_shell.dart';
import '../features/home/home_page.dart';
import '../shared/theme/app_theme.dart';

class InvasionApp extends StatelessWidget {
  const InvasionApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Invasion',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.dark(),
      home: const HomePage(),
      builder: (context, child) => Stack(
        fit: StackFit.expand,
        children: [
          ?child,
          const ChatShell(),
        ],
      ),
    );
  }
}
