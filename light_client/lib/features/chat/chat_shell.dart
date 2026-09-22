import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../shared/theme/app_theme.dart';
import 'active_room.dart';
import 'chat_panel.dart';
import 'reactions.dart';
import 'shake_detector.dart';

enum _ChatChannel { general, party }

const _tabSize = 56.0;
const _panelWidth = 340.0;
const _totalDrawerWidth = _tabSize + _panelWidth;

/// Global slide-out chat drawer, mirroring heavy_client's `ChatShellComponent`.
/// Mounted once above the whole app (see `InvasionApp.builder`) so it stays
/// visible across every screen, not just the waiting room.
class ChatShell extends StatefulWidget {
  const ChatShell({super.key});

  @override
  State<ChatShell> createState() => _ChatShellState();
}

class _ChatShellState extends State<ChatShell> {
  bool _isExpanded = false;
  _ChatChannel _activeChannel = _ChatChannel.general;
  String _selectedReaction = kReactions.first;
  ShakeDetector? _shakeDetector;
  final _partyChatKey = GlobalKey<ChatPanelState>();

  @override
  void dispose() {
    _shakeDetector?.stop();
    super.dispose();
  }

  // Started/stopped from build() via the ValueListenableBuilder below —
  // a plain field mutation, not a setState, so it's safe to run during
  // build and needs no separate listener/lifecycle wiring of its own.
  void _syncShakeDetector(ActiveRoomInfo? room) {
    if (room != null && _shakeDetector == null) {
      _shakeDetector = ShakeDetector()..start(_handleShake);
    } else if (room == null && _shakeDetector != null) {
      _shakeDetector?.stop();
      _shakeDetector = null;
    }
  }

  void _handleShake(ShakeDirection direction) {
    final partyChat = _partyChatKey.currentState;
    if (partyChat == null) return;
    if (direction == ShakeDirection.vertical) {
      partyChat.sendReaction(_selectedReaction);
    } else {
      partyChat.resendLastMessage();
    }
  }

  @override
  Widget build(BuildContext context) {
    final screenHeight = MediaQuery.of(context).size.height;
    final panelHeight = (screenHeight * 0.65).clamp(280.0, 520.0);
    const closedFraction = _panelWidth / _totalDrawerWidth;

    return ValueListenableBuilder<ActiveRoomInfo?>(
      valueListenable: ActiveRoom.instance.current,
      builder: (context, room, _) {
        _syncShakeDetector(room);
        final activeChannel = room == null
            ? _ChatChannel.general
            : _activeChannel;

        return Material(
          type: MaterialType.transparency,
          child: Align(
            alignment: Alignment.centerRight,
            child: AnimatedSlide(
              duration: const Duration(milliseconds: 320),
              curve: const Cubic(0.22, 1, 0.36, 1),
              offset: _isExpanded
                  ? Offset.zero
                  : const Offset(closedFraction, 0),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  _toggleTab(),
                  _panel(panelHeight, room, activeChannel),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _toggleTab() => GestureDetector(
    onTap: () => setState(() => _isExpanded = !_isExpanded),
    child: Container(
      width: _tabSize,
      height: _tabSize,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: _isExpanded ? AppTheme.darkBlue : AppTheme.purple,
        border: Border.all(color: Colors.black, width: 3),
        boxShadow: const [
          BoxShadow(color: Colors.black, offset: Offset(-3, 3)),
        ],
      ),
      child: Icon(
        _isExpanded ? Icons.chevron_right : Icons.forum,
        color: Colors.white,
      ),
    ),
  );

  Widget _panel(double height, ActiveRoomInfo? room, _ChatChannel activeChannel) =>
      Container(
        width: _panelWidth,
        height: height,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: const Color(0xBF141428),
          border: Border.all(color: const Color(0x66636463), width: 2),
          borderRadius: const BorderRadius.only(
            topLeft: Radius.circular(10),
            bottomLeft: Radius.circular(10),
          ),
          boxShadow: const [
            BoxShadow(
              color: Colors.black45,
              blurRadius: 20,
              offset: Offset(-4, 4),
            ),
          ],
        ),
        child: Column(
          children: [
            _header(room, activeChannel),
            Expanded(child: _channelView(room, activeChannel)),
          ],
        ),
      );

  Widget _header(ActiveRoomInfo? room, _ChatChannel activeChannel) {
    if (room == null) {
      return Container(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
        decoration: const BoxDecoration(
          color: Color(0x40000000),
          border: Border(bottom: BorderSide(color: Colors.white10)),
        ),
        child: Row(
          children: [
            const Icon(Icons.public, color: AppTheme.accentCool, size: 18),
            const SizedBox(width: 6),
            Text(
              'Général',
              style: GoogleFonts.spaceMono(
                color: Colors.white,
                fontWeight: FontWeight.bold,
                fontSize: 13,
              ),
            ),
          ],
        ),
      );
    }
    return Container(
      decoration: const BoxDecoration(
        color: Color(0x40000000),
        border: Border(bottom: BorderSide(color: Colors.white10)),
      ),
      child: Row(
        children: [
          Expanded(
            child: _channelTab(
              _ChatChannel.general,
              Icons.public,
              'Général',
              activeChannel,
            ),
          ),
          Expanded(
            child: _channelTab(
              _ChatChannel.party,
              Icons.groups,
              'Partie',
              activeChannel,
            ),
          ),
        ],
      ),
    );
  }

  Widget _channelTab(
    _ChatChannel channel,
    IconData icon,
    String label,
    _ChatChannel activeChannel,
  ) {
    final active = activeChannel == channel;
    return InkWell(
      onTap: () => setState(() => _activeChannel = channel),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(
              color: active ? AppTheme.accentCool : Colors.transparent,
              width: 2,
            ),
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 16, color: active ? Colors.white : Colors.white60),
            const SizedBox(width: 6),
            Text(
              label,
              style: GoogleFonts.spaceMono(
                fontSize: 12,
                fontWeight: FontWeight.bold,
                color: active ? Colors.white : Colors.white60,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _channelView(ActiveRoomInfo? room, _ChatChannel activeChannel) {
    return Stack(
      children: [
        Positioned.fill(
          child: Offstage(
            offstage: room != null && activeChannel != _ChatChannel.general,
            child: const _GeneralPlaceholder(),
          ),
        ),
        if (room != null)
          Positioned.fill(
            child: Offstage(
              offstage: activeChannel != _ChatChannel.party,
              child: Column(
                children: [
                  _reactionPicker(),
                  Expanded(
                    child: ChatPanel(
                      key: _partyChatKey,
                      roomId: room.roomId,
                      playerName: room.playerName,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _reactionPicker() => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: Colors.white10)),
    ),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [for (final emoji in kReactions) _reactionButton(emoji)],
    ),
  );

  Widget _reactionButton(String emoji) {
    final selected = emoji == _selectedReaction;
    return GestureDetector(
      onTap: () => setState(() => _selectedReaction = emoji),
      child: Container(
        padding: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: selected
              ? AppTheme.midBlue.withValues(alpha: 0.4)
              : Colors.transparent,
          border: Border.all(
            color: selected ? AppTheme.accentCool : Colors.transparent,
            width: 2,
          ),
        ),
        child: Text(emoji, style: const TextStyle(fontSize: 20)),
      ),
    );
  }
}

class _GeneralPlaceholder extends StatelessWidget {
  const _GeneralPlaceholder();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.lock_outline, color: Colors.white38, size: 32),
            const SizedBox(height: 10),
            Text(
              'Connexion requise',
              style: GoogleFonts.spaceMono(
                color: Colors.white70,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Le chat général sera disponible une fois connecté à un compte.',
              textAlign: TextAlign.center,
              style: GoogleFonts.spaceMono(color: Colors.white38, fontSize: 12),
            ),
          ],
        ),
      ),
    );
  }
}
