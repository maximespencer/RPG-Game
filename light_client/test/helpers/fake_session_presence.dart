import 'dart:async';

import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/session_presence.dart';

class FakeSessionPresence implements SessionPresence {
  final events = StreamController<AuthErrorCode>.broadcast(sync: true);
  Future<void> Function()? onStart;
  String? token;
  int starts = 0;
  @override
  bool connected = false;
  @override
  Stream<AuthErrorCode> get interruptions => events.stream;
  @override
  Future<void> start(String accessToken) async {
    starts++;
    token = accessToken;
    if (onStart != null) await onStart!();
    connected = true;
  }

  void interrupt([AuthErrorCode reason = AuthErrorCode.sessionInterrupted]) {
    connected = false;
    events.add(reason);
  }

  @override
  void stop() => connected = false;
  @override
  void dispose() {
    stop();
    events.close();
  }
}
