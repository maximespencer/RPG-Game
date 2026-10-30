import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../auth/auth_state.dart';
import 'active_room.dart';
import 'chat_service.dart';

const generalChannelId = 'general';

/// Presentation and translated messages belong to the UI — see
/// chat_shell.dart's mapping to AppLocalizations.
enum ChatSessionErrorCode {
  sessionUnavailable,
  disconnected,
  connectFailed,
  joinRejected,
  connectRetryFailed,
  notResponding,
}

/// Mirrors the heavy client's authenticated general-channel subscription.
/// The game socket is shared with party chat; presence monitoring remains separate.
class GeneralChatSession extends ChangeNotifier {
  GeneralChatSession({required this._auth, AppSocket? socket})
    : _socket = socket ?? AppSocket.instance {
    _auth.addListener(_syncAccount);
    _nameColorSaved = _auth.nameColorSaved.listen((_) {
      // The server reads the new effect back from the profile, then
      // repaints this account's messages on every client.
      if (joined && _socket.connected) {
        _socket.emit(SocketEvents.nameColorChanged);
      }
    });
    _syncAccount();
  }

  final AuthState _auth;
  final AppSocket _socket;
  late final StreamSubscription<String?> _nameColorSaved;
  final _handlers = <String, void Function(dynamic)>{};
  Timer? _joinTimeout;
  String? _userId;
  String? username;
  ChatService? chat;
  bool joined = false;
  ChatSessionErrorCode? error;
  int _generation = 0;
  bool _disposed = false;

  bool get canSend =>
      !_disposed &&
      joined &&
      _socket.connected &&
      _auth.isAuthenticated &&
      _auth.user?.id == _userId;

  void _syncAccount() {
    final user = _auth.user;
    if (_userId == user?.id) {
      // Same account renamed: keep the session, send under the new name.
      if (user != null && username != user.username) {
        username = user.username;
        notifyListeners();
      }
      return;
    }
    _stop();
    if (user != null) {
      _userId = user.id;
      username = user.username;
      chat = ChatService(appSocket: _socket, canSend: () => canSend);
      final generation = _generation;
      void listen(String event, void Function(dynamic) handler) {
        _handlers[event] = (data) {
          if (!_disposed && generation == _generation) handler(data);
        };
        _socket.on(event, _handlers[event]!);
      }

      // Do not open a connection if the local SDK no longer has a token.
      if (_auth.accessToken == null) {
        error = ChatSessionErrorCode.sessionUnavailable;
      } else {
        chat!.start(generalChannelId);
        listen('connect', (_) => _join());
        listen(
          'disconnect',
          (_) => _unavailable(ChatSessionErrorCode.disconnected),
        );
        listen(
          'connect_error',
          (_) => _unavailable(ChatSessionErrorCode.connectFailed),
        );
        listen(SocketEvents.generalChannelJoined, (_) {
          if (_joinTimeout == null || !_socket.connected) return;
          _joinTimeout?.cancel();
          _joinTimeout = null;
          joined = true;
          error = null;
          chat?.loadHistory();
          notifyListeners();
        });
        listen(
          SocketEvents.generalChannelJoinRejected,
          (_) => _unavailable(ChatSessionErrorCode.joinRejected),
        );
        unawaited(retry());
      }
    }
    notifyListeners();
  }

  Future<void> retry() async {
    if (_disposed || _userId == null || _auth.accessToken == null) return;
    final generation = _generation;
    if (_socket.connected) {
      _join();
      return;
    }
    try {
      // The connect event joins both initial connections and reconnections.
      await _socket.connect();
    } catch (_) {
      if (!_disposed && generation == _generation) {
        _unavailable(ChatSessionErrorCode.connectRetryFailed);
      }
    }
  }

  void _join() {
    final token = _auth.accessToken;
    if (token == null || _auth.user?.id != _userId) return;
    joined = false;
    error = null;
    _joinTimeout?.cancel();
    _joinTimeout = Timer(const Duration(seconds: 10), () {
      _unavailable(ChatSessionErrorCode.notResponding);
    });
    _socket.emit(SocketEvents.joinGeneralChannel, {'accessToken': token});
    notifyListeners();
  }

  void _unavailable(ChatSessionErrorCode code) {
    _joinTimeout?.cancel();
    _joinTimeout = null;
    joined = false;
    error = code;
    notifyListeners();
  }

  void _stop() {
    _generation++;
    _joinTimeout?.cancel();
    _joinTimeout = null;
    for (final entry in _handlers.entries) {
      _socket.off(entry.key, entry.value);
    }
    _handlers.clear();
    chat?.dispose();
    chat = null;
    if (_userId != null) {
      ActiveRoom.instance.current.value = null;
      _socket.disconnect();
    }
    _userId = null;
    username = null;
    joined = false;
    error = null;
  }

  @override
  void dispose() {
    _disposed = true;
    _auth.removeListener(_syncAccount);
    _nameColorSaved.cancel();
    _stop();
    super.dispose();
  }
}
