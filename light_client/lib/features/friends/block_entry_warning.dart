import 'dart:async';

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/network/app_socket.dart';

class BlockEntryWarning extends StatefulWidget {
  const BlockEntryWarning({super.key, this.onCancelPreJoin, this.socket});
  final AppSocket? socket;
  final VoidCallback? onCancelPreJoin;
  @override
  State<BlockEntryWarning> createState() => _BlockEntryWarningState();
}

class _BlockEntryWarningState extends State<BlockEntryWarning> {
  AppSocket get _socket => widget.socket ?? AppSocket.instance;
  Map? _pending;
  late final void Function(dynamic) _handler;
  late final void Function(dynamic) _disconnect;
  Timer? _expiry;

  @override
  void initState() {
    super.initState();
    _handler = (data) {
      if (!mounted || data is! Map) return;
      setState(() => _pending = data);
      _expiry?.cancel();
      _expiry = Timer(const Duration(minutes: 5), () {
        if (mounted) setState(() => _pending = null);
      });
    };
    _disconnect = (_) {
      if (mounted) setState(() => _pending = null);
    };
    _socket.on('blockedUsersWarning', _handler);
    _socket.on('disconnect', _disconnect);
  }

  void _respond(bool accept) {
    final pending = _pending;
    setState(() => _pending = null);
    _expiry?.cancel();
    if (pending == null) return;
    if (accept) {
      _socket.emit(pending['event'] as String, pending['data']);
    } else {
      _socket.emit('blockedEntryCancelled', {
        'roomId': pending['data']['roomId'],
      });
      if (pending['event'] == 'joinRoom') widget.onCancelPreJoin?.call();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_pending == null) return const SizedBox.shrink();
    final l10n = AppLocalizations.of(context);
    return Positioned.fill(
      child: BlockSemantics(
        child: Stack(
          children: [
            const ModalBarrier(dismissible: false, color: Colors.black54),
            Center(
              child: Semantics(
                scopesRoute: true,
                explicitChildNodes: true,
                namesRoute: true,
                label: l10n.friendsBlockedWarning,
                child: AlertDialog(
                  content: Text(l10n.friendsBlockedWarning),
                  actions: [
                    TextButton(
                      onPressed: () => _respond(false),
                      child: Text(l10n.cancelButton),
                    ),
                    FilledButton(
                      onPressed: () => _respond(true),
                      child: Text(l10n.friendsEnterAnyway),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  void dispose() {
    _expiry?.cancel();
    _socket.off('blockedUsersWarning', _handler);
    _socket.off('disconnect', _disconnect);
    super.dispose();
  }
}
