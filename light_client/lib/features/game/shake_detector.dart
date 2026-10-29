import 'dart:async';
import 'dart:collection';

import 'package:sensors_plus/sensors_plus.dart';

enum ShakeDirection { vertical, horizontal }

class _Sample {
  const _Sample(this.time, this.value);
  final DateTime time;
  final double value;
}

/// Detects a vertical shake (screen up/down) separately from a horizontal
/// shake (screen left/right).
///
/// This app is locked to landscape, but the tablet's hardware sensor axes
/// stay tied to its natural orientation, which may or may not require a
/// swap to line up with what the user sees on screen — see [xIsVertical].
///
/// Rather than compare only two consecutive samples (which misses a shake
/// entirely if the two samples happen to land near the same point in the
/// oscillation), this tracks the peak-to-peak range of each axis over a
/// short rolling [windowDuration]. That's robust to exactly when samples
/// land relative to the shake's phase. [threshold] and [dominanceRatio]
/// set the "reasonable tolerance" the spec asks for: small movements, or
/// an ambiguous tilt that moves both axes similarly, won't trigger a send.
/// [cooldown] prevents a single physical shake from firing repeatedly.
class ShakeDetector {
  ShakeDetector({
    this.threshold = 12.0,
    this.dominanceRatio = 1.3,
    this.cooldown = const Duration(milliseconds: 900),
    this.windowDuration = const Duration(milliseconds: 300),
    this.xIsVertical = true,
  });

  final double threshold;
  final double dominanceRatio;
  final Duration cooldown;
  final Duration windowDuration;
  final bool xIsVertical;

  StreamSubscription<AccelerometerEvent>? _subscription;
  final _xWindow = Queue<_Sample>();
  final _yWindow = Queue<_Sample>();
  DateTime? _lastShake;

  void start(void Function(ShakeDirection direction) onShake) {
    _subscription =
        accelerometerEventStream(samplingPeriod: SensorInterval.gameInterval)
            .listen((event) {
              final now = DateTime.now();
              _xWindow.addLast(_Sample(now, event.x));
              _yWindow.addLast(_Sample(now, event.y));
              _trim(_xWindow, now);
              _trim(_yWindow, now);

              final xRange = _peakToPeak(_xWindow);
              final yRange = _peakToPeak(_yWindow);

              final last = _lastShake;
              if (last != null && now.difference(last) < cooldown) return;

              final verticalRange = xIsVertical ? xRange : yRange;
              final horizontalRange = xIsVertical ? yRange : xRange;

              if (verticalRange > threshold &&
                  verticalRange > horizontalRange * dominanceRatio) {
                _lastShake = now;
                onShake(ShakeDirection.vertical);
              } else if (horizontalRange > threshold &&
                  horizontalRange > verticalRange * dominanceRatio) {
                _lastShake = now;
                onShake(ShakeDirection.horizontal);
              }
            });
  }

  void _trim(Queue<_Sample> window, DateTime now) {
    while (window.isNotEmpty &&
        now.difference(window.first.time) > windowDuration) {
      window.removeFirst();
    }
  }

  double _peakToPeak(Queue<_Sample> window) {
    if (window.isEmpty) return 0;
    var min = window.first.value;
    var max = window.first.value;
    for (final sample in window) {
      if (sample.value < min) min = sample.value;
      if (sample.value > max) max = sample.value;
    }
    return max - min;
  }

  void stop() {
    _subscription?.cancel();
    _subscription = null;
    _xWindow.clear();
    _yWindow.clear();
  }
}
