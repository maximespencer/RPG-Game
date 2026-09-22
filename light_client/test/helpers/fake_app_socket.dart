import 'package:flutter_application_1/shared/network/app_socket.dart';

class FakeAppSocket implements AppSocket {
  final handlers = <String, List<void Function(dynamic)>>{};
  final sent = <({String event, dynamic data})>[];
  int disconnectCalls = 0;
  Future<void> Function()? onConnect;
  @override
  bool connected = false;

  void receive(String event, [dynamic data]) {
    for (final handler in List.of(
      handlers[event] ?? <void Function(dynamic)>[],
    )) {
      handler(data);
    }
  }

  @override
  Future<void> connect() async {
    if (connected) return;
    if (onConnect != null) return onConnect!();
    connected = true;
    receive('connect');
  }

  @override
  void on(String event, void Function(dynamic) handler) =>
      (handlers[event] ??= []).add(handler);

  @override
  void off(String event, [void Function(dynamic)? handler]) {
    if (handler == null) {
      handlers.remove(event);
    } else {
      handlers[event]?.remove(handler);
    }
  }

  @override
  void emit(String event, [dynamic data]) =>
      sent.add((event: event, data: data));

  @override
  void disconnect() {
    disconnectCalls++;
    connected = false;
    receive('disconnect');
    handlers.clear();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
