import 'dart:async';

import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/session_presence.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

void main() {
  late _Socket socket;
  late SocketSessionPresence presence;
  setUp(() {
    socket = _Socket();
    presence = SocketSessionPresence(socketFactory: () => socket);
    addTearDown(presence.dispose);
  });

  test('waits for acknowledgement and sends only the session token', () async {
    var complete = false;
    final operation = presence.start('test-token').then((_) => complete = true);
    await Future<void>.delayed(Duration.zero);
    expect(complete, isFalse);
    expect(presence.connected, isFalse);
    expect(socket.event, 'watchSession');
    expect(socket.payload, {'accessToken': 'test-token'});
    socket.reply!({'ok': true});
    await operation;
    expect(presence.connected, isTrue);
  });

  test(
    'a lost socket reports one interruption and cannot restore the session',
    () async {
      final events = <AuthErrorCode>[];
      final subscription = presence.interruptions.listen(events.add);
      addTearDown(subscription.cancel);
      final operation = presence.start('test-token');
      socket.reply!({'ok': true});
      await operation;
      socket.loseConnection();
      socket.loseConnection();
      await Future<void>.delayed(Duration.zero);
      expect(events, [AuthErrorCode.sessionInterrupted]);
      expect(presence.connected, isFalse);
      socket.reply!({'ok': true});
      expect(presence.connected, isFalse);
    },
  );

  test('a server revocation reports the session as revoked', () async {
    final events = <AuthErrorCode>[];
    final subscription = presence.interruptions.listen(events.add);
    addTearDown(subscription.cancel);
    final operation = presence.start('test-token');
    socket.reply!({'ok': true});
    await operation;
    socket.handlers['sessionRevoked']!(null);
    socket.loseConnection();
    await Future<void>.delayed(Duration.zero);
    expect(events, [AuthErrorCode.sessionRevoked]);
  });

  test('a lapsed lease reports the session as expired, not revoked', () async {
    final events = <AuthErrorCode>[];
    final subscription = presence.interruptions.listen(events.add);
    addTearDown(subscription.cancel);
    final operation = presence.start('test-token');
    socket.reply!({'ok': true});
    await operation;
    socket.handlers['sessionExpired']!(null);
    socket.loseConnection();
    await Future<void>.delayed(Duration.zero);
    expect(events, [AuthErrorCode.sessionExpired]);
  });

  test('an intentional stop emits no interruption', () async {
    final events = <AuthErrorCode>[];
    final subscription = presence.interruptions.listen(events.add);
    addTearDown(subscription.cancel);
    final operation = presence.start('test-token');
    socket.reply!({'ok': true});
    await operation;
    presence.stop();
    await Future<void>.delayed(Duration.zero);
    expect(events, isEmpty);
    expect(socket.disposed, isTrue);
    expect(presence.connected, isFalse);
  });

  test(
    'rejection or disconnection before acknowledgement fails the login watch',
    () async {
      final operation = presence.start('test-token');
      final assertion = expectLater(
        operation,
        throwsA(isA<AuthServiceException>()),
      );
      socket.reply!({'ok': false});
      await assertion;
      expect(socket.disposed, isTrue);
      socket = _Socket();
      final retry = presence.start('another-token');
      final retryAssertion = expectLater(
        retry,
        throwsA(isA<AuthServiceException>()),
      );
      socket.loseConnection();
      await retryAssertion;
      expect(presence.connected, isFalse);
    },
  );

  test(
    'a missing acknowledgement times out and late replies are ignored',
    () async {
      final short = SocketSessionPresence(
        socketFactory: () => socket,
        timeout: const Duration(milliseconds: 10),
      );
      addTearDown(short.dispose);
      await expectLater(
        short.start('test-token'),
        throwsA(isA<TimeoutException>()),
      );
      socket.reply!({'ok': true});
      expect(short.connected, isFalse);
      expect(socket.disposed, isTrue);
    },
  );
}

/// Drives transport events without opening a network connection.
class _Socket implements io.Socket {
  final handlers = <String, void Function(dynamic)>{};
  @override
  bool connected = false;

  @override
  void Function() on(String event, void Function(dynamic) handler) {
    handlers[event] = handler;
    return () => handlers.remove(event);
  }

  String? event;
  dynamic payload;
  Function? reply;
  bool disposed = false;

  @override
  io.Socket connect() {
    connected = true;
    handlers['connect']?.call(null);
    return this;
  }

  @override
  void emitWithAck(
    String event,
    dynamic data, {
    Function? ack,
    bool binary = false,
  }) {
    this.event = event;
    payload = data;
    reply = ack;
  }

  void loseConnection() {
    connected = false;
    handlers['disconnect']?.call('ping timeout');
  }

  @override
  void dispose() {
    disposed = true;
    loseConnection();
    handlers.clear();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
