import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

/// Mirrors heavy_client's `ChatAnchorService`: where a page (the game page)
/// wants the global [ChatShell] drawer to open, in global coordinates. Null:
/// the drawer opens in its usual place.
class ChatAnchor {
  ChatAnchor._();

  static final instance = ChatAnchor._();

  final ValueNotifier<Rect?> rect = ValueNotifier(null);
}

/// Marks the space the chat drawer opens over (on the game page: under the
/// player list). Its box is reported after every layout, so the chat keeps
/// fitting when players join or leave.
class ChatAnchorTarget extends StatefulWidget {
  const ChatAnchorTarget({super.key});

  @override
  State<ChatAnchorTarget> createState() => _ChatAnchorTargetState();
}

class _ChatAnchorTargetState extends State<ChatAnchorTarget> {
  @override
  void dispose() {
    // Deferred: the shell may be rebuilding in this same frame.
    SchedulerBinding.instance.addPostFrameCallback((_) {
      if (!mounted) ChatAnchor.instance.rect.value = null;
    });
    super.dispose();
  }

  void _report() {
    if (!mounted) return;
    final box = context.findRenderObject();
    if (box is! RenderBox || !box.hasSize) return;
    final rect = box.localToGlobal(Offset.zero) & box.size;
    if (ChatAnchor.instance.rect.value != rect) {
      ChatAnchor.instance.rect.value = rect;
    }
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      SchedulerBinding.instance.addPostFrameCallback((_) => _report());
      return const SizedBox.expand();
    },
  );
}
