import 'package:flutter/widgets.dart';

import 'friends_state.dart';

class FriendsScope extends InheritedNotifier<FriendsState> {
  const FriendsScope({
    required FriendsState state,
    required super.child,
    super.key,
  }) : super(notifier: state);

  static FriendsState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<FriendsScope>();
    assert(scope != null, 'FriendsScope is missing above this context');
    return scope!.notifier!;
  }
}
