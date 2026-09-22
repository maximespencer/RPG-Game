import 'dart:async';

import 'package:sensors_plus/sensors_plus.dart';

enum ShakeDirection { vertical, horizontal }

/// Detects a vertical shake (screen up/down) separately from a horizontal
/// shake (screen left/right).
///
/// This app is locked to landscape, but the tablet's hardware sensor axes
/// stay tied to its natural (portrait) orientation: once rotated into
/// landscape, the hardware x-axis tracks vertical screen movement and the
/// hardware y-axis tracks horizontal screen movement.
///
/// A shake is detected from the jerk (frame-to-frame delta) on each axis
/// rather than raw acceleration, so gravity doesn't need to be compensated
/// for. [threshold] and [dominanceRatio] together set the "reasonable
/// tolerance" the spec asks for: small movements or an ambiguous tilt that
/// moves both axes similarly won't trigger a send. [cooldown] prevents a
/// single physical shake from firing repeatedly.
class ShakeDetector {
  ShakeDetector({
    this.threshold = 18.0,
    this.dominanceRatio = 1.5,
    this.cooldown = const Duration(milliseconds: 900),
  });

  final double threshold;
  final double dominanceRatio;
  final Duration cooldown;

  StreamSubscription<AccelerometerEvent>? _subscription;
  double? _lastX;
  double? _lastY;
  DateTime? _lastShake;

  void start(void Function(ShakeDirection direction) onShake) {
    _subscription = accelerometerEventStream().listen((event) {
      final lastX = _lastX;
      final lastY = _lastY;
      _lastX = event.x;
      _lastY = event.y;
      if (lastX == null || lastY == null) return;

      final now = DateTime.now();
      final last = _lastShake;
      if (last != null && now.difference(last) < cooldown) return;

      final dx = (event.x - lastX).abs();
      final dy = (event.y - lastY).abs();

      if (dx > threshold && dx > dy * dominanceRatio) {
        _lastShake = now;
        onShake(ShakeDirection.vertical);
      } else if (dy > threshold && dy > dx * dominanceRatio) {
        _lastShake = now;
        onShake(ShakeDirection.horizontal);
      }
    });
  }

  void stop() {
    _subscription?.cancel();
    _subscription = null;
  }
}
