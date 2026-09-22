import 'package:flutter/widgets.dart';

import 'auth_state.dart';

/// Shares the single application state using Flutter's built-in mechanism.
class AuthScope extends InheritedNotifier<AuthState> {
  const AuthScope({required AuthState state, required super.child, super.key})
    : super(notifier: state);

  static AuthState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AuthScope>();
    assert(
      scope != null,
      'AuthScope is required above authenticated navigation',
    );
    return scope!.notifier!;
  }
}
