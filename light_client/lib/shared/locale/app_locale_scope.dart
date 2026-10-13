import 'package:flutter/widgets.dart';

import 'app_locale.dart';

/// Shares the single application locale, mirroring AuthScope.
class AppLocaleScope extends InheritedNotifier<AppLocale> {
  const AppLocaleScope({
    required AppLocale locale,
    required super.child,
    super.key,
  }) : super(notifier: locale);

  static AppLocale of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppLocaleScope>();
    assert(scope != null, 'AppLocaleScope is required above the app');
    return scope!.notifier!;
  }
}
