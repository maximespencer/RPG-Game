import 'package:flutter/foundation.dart';
import 'package:flutter_foreground_task/flutter_foreground_task.dart';

/// Keeps the process running while the app is in the background, so its
/// sockets keep answering the server's pings.
///
/// Without it Android freezes a backgrounded app within moments: the presence
/// socket stops answering, the server drops it after its ping timeout (~20 s)
/// and releases the session lease, and returning to the app ends the session.
abstract interface class SessionKeepAlive {
  Future<void> start();
  Future<void> stop();
}

/// Tests and platforms without background restrictions keep nothing alive.
class NoSessionKeepAlive implements SessionKeepAlive {
  const NoSessionKeepAlive();

  @override
  Future<void> start() async {}

  @override
  Future<void> stop() async {}
}

/// An Android foreground service that does no work of its own: its only job is
/// to hold the process at foreground priority (with its permanent notification)
/// for as long as the user is signed in.
class AndroidSessionKeepAlive implements SessionKeepAlive {
  bool _initialized = false;

  @override
  Future<void> start() async {
    try {
      _initialize();
      // Android 13+ hides the notification without this permission, but the
      // service still runs: asking is a courtesy, not a requirement.
      if (await FlutterForegroundTask.checkNotificationPermission() !=
          NotificationPermission.granted) {
        await FlutterForegroundTask.requestNotificationPermission();
      }
      if (await FlutterForegroundTask.isRunningService) return;
      await FlutterForegroundTask.startService(
        serviceId: 202,
        // Unlike dataSync, remoteMessaging has no daily time limit on Android 15.
        serviceTypes: [ForegroundServiceTypes.remoteMessaging],
        notificationTitle: 'Invasion',
        notificationText: 'Session active en arrière-plan',
      );
    } catch (error) {
      // Best effort: without the service the session survives only while the
      // app is in the foreground, which must never block signing in.
      debugPrint('SessionKeepAlive.start failed: $error');
    }
  }

  @override
  Future<void> stop() async {
    try {
      if (await FlutterForegroundTask.isRunningService) {
        await FlutterForegroundTask.stopService();
      }
    } catch (error) {
      debugPrint('SessionKeepAlive.stop failed: $error');
    }
  }

  void _initialize() {
    if (_initialized) return;
    _initialized = true;
    FlutterForegroundTask.init(
      androidNotificationOptions: AndroidNotificationOptions(
        channelId: 'session_keep_alive',
        channelName: 'Session active',
        channelDescription: 'Garde la session connectée quand l’application est en arrière-plan.',
        onlyAlertOnce: true,
      ),
      iosNotificationOptions: const IOSNotificationOptions(
        showNotification: false,
      ),
      foregroundTaskOptions: ForegroundTaskOptions(
        eventAction: ForegroundTaskEventAction.nothing(),
        // The CPU and Wi-Fi must stay up for the sockets to answer pings with
        // the screen off.
        allowWakeLock: true,
        allowWifiLock: true,
      ),
    );
  }
}
