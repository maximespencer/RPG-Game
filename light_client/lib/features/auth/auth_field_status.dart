import 'package:flutter/material.dart';

import 'auth_visuals.dart';

/// A form field's verdict, shown inside the field like the heavy client.
class FieldStatus {
  const FieldStatus.valid(this.message) : isValid = true;
  const FieldStatus.invalid(this.message) : isValid = false;

  /// No verdict (e.g. the check failed); the page shows [message] as text.
  const FieldStatus.unknown(this.message) : isValid = null;

  final bool? isValid;
  final String message;
}

/// A check when valid; an X whose reason appears on tap, like the heavy
/// client's hover tooltip. Nothing without a verdict.
class FieldStatusIcon extends StatelessWidget {
  const FieldStatusIcon(this.status, {super.key});

  final FieldStatus? status;

  @override
  Widget build(BuildContext context) {
    final status = this.status;
    if (status == null || status.isValid == null) {
      return const SizedBox.shrink();
    }
    if (status.isValid!) {
      return Semantics(
        liveRegion: true,
        label: status.message,
        child: const Padding(
          padding: EdgeInsets.symmetric(horizontal: 12),
          child: Icon(Icons.check, color: AuthVisuals.green, size: 22),
        ),
      );
    }
    return Tooltip(
      message: status.message,
      triggerMode: TooltipTriggerMode.tap,
      showDuration: const Duration(seconds: 3),
      decoration: BoxDecoration(
        color: AuthVisuals.pink,
        borderRadius: BorderRadius.circular(10),
      ),
      textStyle: const TextStyle(color: Colors.white, fontSize: 13),
      child: Semantics(
        liveRegion: true,
        label: status.message,
        child: const Padding(
          padding: EdgeInsets.symmetric(horizontal: 12),
          child: Icon(Icons.close, color: AuthVisuals.pink, size: 22),
        ),
      ),
    );
  }
}
