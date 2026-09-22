import 'dart:async';

import 'package:flutter_application_1/features/auth/session_presence.dart';

class FakeSessionPresence implements SessionPresence {
  final events = StreamController<void>.broadcast(sync: true);
  Future<void> Function()? onStart;
  String? token;
  int starts = 0;
  @override
  bool connected = false;
  @override
  Stream<void> get interruptions => events.stream;
  @override
  Future<void> start(String accessToken) async {
    starts++;
    token = accessToken;
    if (onStart != null) await onStart!();
    connected = true;
  }

  void interrupt() {
    connected = false;
    events.add(null);
  }

  @override
  void stop() => connected = false;
  @override
  void dispose() {
    stop();
    events.close();
  }
}
