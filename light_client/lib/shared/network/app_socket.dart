import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

import '../config/server_config.dart';

class AppSocket {
  AppSocket._();

  static final instance = AppSocket._();

  io.Socket? _socket;
  Completer<void>? _connection;

  io.Socket get socket => _socket ??= io.io(
    serverUrl,
    io.OptionBuilder()
        .setTransports(['websocket', 'polling'])
        .enableForceNew()
        .disableMultiplex()
        .disableAutoConnect()
        .build(),
  );

  String? get id => socket.id;
  bool get connected => _socket?.connected ?? false;

  Future<void> connect() {
    if (socket.connected) return Future.value();
    if (_connection != null) return _connection!.future;

    final connection = Completer<void>();
    _connection = connection;
    socket
      ..once('connect', (_) {
        if (!connection.isCompleted) connection.complete();
        _connection = null;
      })
      ..once('connect_error', (error) {
        if (!connection.isCompleted) connection.completeError(error);
        _connection = null;
      })
      ..connect();
    return connection.future.timeout(const Duration(seconds: 10));
  }

  void emit(String event, [dynamic data]) => socket.emit(event, data);
  void on(String event, void Function(dynamic) handler) =>
      socket.on(event, handler);
  void off(String event, [void Function(dynamic)? handler]) =>
      _socket?.off(event, handler);

  void disconnect() {
    final connection = _connection;
    if (connection != null && !connection.isCompleted) {
      connection.completeError(StateError('Connexion annulée'));
    }
    _connection = null;
    _socket?.dispose();
    _socket = null;
  }
}
