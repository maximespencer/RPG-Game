import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

import '../../shared/config/server_config.dart';
import 'auth_service_exception.dart';

abstract interface class SessionPresence {
  /// Why a registered session ended: [AuthErrorCode.sessionRevoked] when the
  /// server handed the account to another device, [AuthErrorCode.sessionExpired]
  /// when its lease lapsed with nobody else involved, else sessionInterrupted.
  Stream<AuthErrorCode> get interruptions;
  bool get connected;
  Future<void> start(String accessToken);
  void stop();
  void dispose();
}

/// A dedicated socket lets the server release presence after a killed process.
/// It never joins chat and never silently reconnects an expired application session.
class SocketSessionPresence implements SessionPresence {
  SocketSessionPresence({
    String? baseUrl,
    io.Socket Function()? socketFactory,
    this.timeout = const Duration(seconds: 10),
  }) : _createSocket =
           socketFactory ??
           (() => io.io(
             baseUrl ?? serverUrl,
             io.OptionBuilder()
                 .setTransports(['websocket'])
                 .enableForceNew()
                 .disableMultiplex()
                 .disableAutoConnect()
                 .disableReconnection()
                 .build(),
           ));

  final io.Socket Function() _createSocket;
  final Duration timeout;
  final _interruptions = StreamController<AuthErrorCode>.broadcast();
  io.Socket? _socket;
  Completer<void>? _pending;
  bool _registered = false;
  AuthErrorCode? _endReason;

  @override
  Stream<AuthErrorCode> get interruptions => _interruptions.stream;
  @override
  bool get connected => _registered && (_socket?.connected ?? false);

  @override
  Future<void> start(String accessToken) async {
    stop();
    final socket = _createSocket();
    final pending = Completer<void>();
    _socket = socket;
    _pending = pending;
    _endReason = null;
    void fail() {
      if (!identical(_socket, socket)) return;
      final wasRegistered = _registered;
      _registered = false;
      if (!pending.isCompleted) {
        pending.completeError(
          const AuthServiceException(AuthErrorCode.networkError),
        );
      } else if (wasRegistered) {
        _interruptions.add(_endReason ?? AuthErrorCode.sessionInterrupted);
      }
    }

    socket
      ..onConnect((_) {
        socket.emitWithAck(
          'watchSession',
          {'accessToken': accessToken},
          ack: (dynamic response) {
            if (!identical(_socket, socket) || pending.isCompleted) return;
            if (response is Map && response['ok'] == true && socket.connected) {
              _registered = true;
              pending.complete();
            } else {
              pending.completeError(
                const AuthServiceException(AuthErrorCode.serverError),
              );
            }
          },
        );
      })
      // The server emits one of these just before closing the socket itself.
      ..on(
        'sessionRevoked',
        (_) => _endWith(socket, AuthErrorCode.sessionRevoked),
      )
      ..on(
        'sessionExpired',
        (_) => _endWith(socket, AuthErrorCode.sessionExpired),
      )
      ..onConnectError((_) => fail())
      ..onDisconnect((_) => fail())
      ..connect();
    try {
      await pending.future.timeout(timeout);
    } catch (_) {
      stop();
      rethrow;
    } finally {
      if (identical(_pending, pending)) _pending = null;
    }
  }

  void _endWith(io.Socket socket, AuthErrorCode reason) {
    if (identical(_socket, socket)) _endReason = reason;
  }

  @override
  void stop() {
    final socket = _socket;
    _socket = null;
    _registered = false;
    final pending = _pending;
    _pending = null;
    if (pending != null && !pending.isCompleted) {
      pending.completeError(
        const AuthServiceException(AuthErrorCode.networkError),
      );
    }
    socket?.dispose();
  }

  @override
  void dispose() {
    stop();
    _interruptions.close();
  }
}
