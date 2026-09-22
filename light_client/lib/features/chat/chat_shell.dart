import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../shared/theme/app_theme.dart';
import 'active_room.dart';
import 'chat_panel.dart';
import 'general_chat_session.dart';

enum _ChatChannel { general, party }

const _tabSize = 56.0;
const _panelWidth = 340.0;
const _totalDrawerWidth = _tabSize + _panelWidth;

/// Global slide-out chat drawer, mirroring heavy_client's `ChatShellComponent`.
/// Mounted once above the whole app (see `InvasionApp.builder`) so it stays
/// visible across every screen, not just the waiting room.
class ChatShell extends StatefulWidget {
  const ChatShell({required this.session, super.key});

  final GeneralChatSession session;

  @override
  State<ChatShell> createState() => _ChatShellState();
}

class _ChatShellState extends State<ChatShell> {
  bool _isExpanded = false;
  _ChatChannel _activeChannel = _ChatChannel.general;
  ActiveRoomInfo? _room;

  @override
  void initState() {
    super.initState();
    _room = ActiveRoom.instance.current.value;
    ActiveRoom.instance.current.addListener(_onRoomChanged);
  }

  @override
  void dispose() {
    ActiveRoom.instance.current.removeListener(_onRoomChanged);
    super.dispose();
  }

  void _onRoomChanged() {
    final room = ActiveRoom.instance.current.value;
    setState(() {
      _room = room;
      if (room == null) _activeChannel = _ChatChannel.general;
    });
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.session,
    builder: (context, _) => _buildDrawer(context),
  );

  Widget _buildDrawer(BuildContext context) {
    final screenHeight = MediaQuery.of(context).size.height;
    final panelHeight = (screenHeight * 0.65).clamp(280.0, 520.0);
    const closedFraction = _panelWidth / _totalDrawerWidth;

    return Material(
      type: MaterialType.transparency,
      child: Align(
        alignment: Alignment.centerRight,
        child: AnimatedSlide(
          duration: const Duration(milliseconds: 320),
          curve: const Cubic(0.22, 1, 0.36, 1),
          offset: _isExpanded ? Offset.zero : const Offset(closedFraction, 0),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [_toggleTab(), _panel(panelHeight)],
          ),
        ),
      ),
    );
  }

  Widget _toggleTab() => GestureDetector(
    key: const ValueKey('chat-toggle'),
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

  Widget _panel(double height) => Container(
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
        BoxShadow(color: Colors.black45, blurRadius: 20, offset: Offset(-4, 4)),
      ],
    ),
    child: Column(
      children: [
        _header(),
        Expanded(child: _channelView()),
      ],
    ),
  );

  Widget _header() {
    if (_room == null) {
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
            child: _channelTab(_ChatChannel.general, Icons.public, 'Général'),
          ),
          Expanded(
            child: _channelTab(_ChatChannel.party, Icons.groups, 'Partie'),
          ),
        ],
      ),
    );
  }

  Widget _channelTab(_ChatChannel channel, IconData icon, String label) {
    final active = _activeChannel == channel;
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

  Widget _channelView() {
    final room = _room;
    return Stack(
      children: [
        Positioned.fill(
          child: Offstage(
            offstage: room != null && _activeChannel != _ChatChannel.general,
            child: Column(
              children: [
                if (!widget.session.joined)
                  Padding(
                    padding: const EdgeInsets.all(8),
                    child: Column(
                      children: [
                        Text(
                          widget.session.error ?? 'Connexion au chat…',
                          style: const TextStyle(fontSize: 12),
                          textAlign: TextAlign.center,
                        ),
                        if (widget.session.error != null)
                          TextButton(
                            onPressed: widget.session.retry,
                            child: const Text('Réessayer'),
                          ),
                      ],
                    ),
                  ),
                if (widget.session.chat case final service?)
                  Expanded(
                    key: const ValueKey('general-chat-panel'),
                    child: ChatPanel(
                      key: ObjectKey(service),
                      roomId: generalChannelId,
                      playerName: widget.session.username ?? '',
                      service: service,
                      enabled: widget.session.canSend,
                    ),
                  ),
              ],
            ),
          ),
        ),
        if (room != null)
          Positioned.fill(
            child: Offstage(
              offstage: _activeChannel != _ChatChannel.party,
              child: ChatPanel(
                key: ValueKey(room.roomId),
                roomId: room.roomId,
                playerName: room.playerName,
              ),
            ),
          ),
      ],
    );
  }
}
