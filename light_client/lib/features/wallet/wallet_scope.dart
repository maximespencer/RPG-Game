import 'package:flutter/widgets.dart';

import 'wallet_state.dart';

class WalletScope extends InheritedNotifier<WalletState> {
  const WalletScope({
    required WalletState state,
    required super.child,
    super.key,
  }) : super(notifier: state);

  static WalletState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<WalletScope>();
    assert(scope != null, 'WalletScope is missing above this context');
    return scope!.notifier!;
  }

  /// For widgets also shown outside the signed-in app (e.g. in tests).
  static WalletState? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<WalletScope>()?.notifier;
}
