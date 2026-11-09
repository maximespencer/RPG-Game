import 'dart:async';

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import 'friends_models.dart';
import 'friends_state.dart';

const friendRequestToastDuration = Duration(milliseconds: 3500);
const _toastTransitionDuration = Duration(milliseconds: 400);

class FriendRequestToast extends StatefulWidget {
  const FriendRequestToast({required this.state, super.key});

  final FriendsState state;

  @override
  State<FriendRequestToast> createState() => _FriendRequestToastState();
}

class _FriendRequestToastState extends State<FriendRequestToast>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  Timer? _exitTimer;
  Timer? _dismissTimer;
  FriendsToastNotification? _current;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: _toastTransitionDuration,
      reverseDuration: _toastTransitionDuration,
    );
    widget.state.addListener(_syncNotification);
    _syncNotification();
  }

  @override
  void didUpdateWidget(covariant FriendRequestToast oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.state == widget.state) return;
    oldWidget.state.removeListener(_syncNotification);
    widget.state.addListener(_syncNotification);
    _syncNotification();
  }

  void _syncNotification() {
    final next = widget.state.toastNotifications.firstOrNull;
    if (next?.id == _current?.id) return;
    _exitTimer?.cancel();
    _dismissTimer?.cancel();
    if (!mounted) return;
    setState(() => _current = next);
    if (next == null) {
      _controller.value = 0;
      return;
    }
    final reduceMotion = WidgetsBinding
        .instance
        .platformDispatcher
        .accessibilityFeatures
        .disableAnimations;
    if (reduceMotion) {
      _controller.value = 1;
    } else {
      _controller.forward(from: 0);
      _exitTimer = Timer(
        friendRequestToastDuration - _toastTransitionDuration,
        _controller.reverse,
      );
    }
    _dismissTimer = Timer(
      friendRequestToastDuration,
      () => widget.state.dismissToastNotification(next.id),
    );
  }

  @override
  void dispose() {
    widget.state.removeListener(_syncNotification);
    _exitTimer?.cancel();
    _dismissTimer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final notification = _current;
    if (notification == null) return const SizedBox.shrink();
    final palette = AppPalette.of(context);
    final message = _message(AppLocalizations.of(context), notification);
    return Positioned(
      top: MediaQuery.paddingOf(context).top + 18,
      left: 16,
      right: 16,
      child: IgnorePointer(
        child: AnimatedBuilder(
          animation: _controller,
          builder: (context, child) => Opacity(
            opacity: _controller.value,
            child: Transform.translate(
              offset: Offset(0, -90 * (1 - _controller.value)),
              child: child,
            ),
          ),
          child: Align(
            alignment: Alignment.topCenter,
            child: Semantics(
              liveRegion: true,
              label: message,
              child: Container(
                key: ValueKey('friend-request-toast-${notification.id}'),
                width: 460,
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 18,
                ),
                decoration: BoxDecoration(
                  color: palette.panelFill(0.96),
                  border: Border.all(
                    color: AppPalette.of(context).primary,
                    width: 2,
                  ),
                  borderRadius: BorderRadius.circular(8),
                  boxShadow: [
                    BoxShadow(
                      color: AppPalette.of(context).primary,
                      blurRadius: 12,
                    ),
                    BoxShadow(color: Colors.black45, blurRadius: 30),
                  ],
                ),
                child: Text(
                  message,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: palette.onBackground,
                    fontWeight: FontWeight.bold,
                    fontSize: 16,
                    decoration: TextDecoration.none,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  String _message(
    AppLocalizations l10n,
    FriendsToastNotification notification,
  ) => switch (notification.kind) {
    FriendsToastKind.requestReceived => l10n.friendRequestToast(
      notification.username,
    ),
    FriendsToastKind.friendOnline => l10n.friendOnlineToast(
      notification.username,
    ),
  };
}
