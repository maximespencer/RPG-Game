import 'package:flutter/material.dart';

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
    );
  }
}
