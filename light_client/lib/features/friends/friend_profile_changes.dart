import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

abstract interface class FriendProfileChanges {
  void start({
    required VoidCallback onChange,
    required VoidCallback onSubscribed,
  });
  void stop();
  void dispose();
}

class SupabaseFriendProfileChanges implements FriendProfileChanges {
  SupabaseFriendProfileChanges({this._client});

  final SupabaseClient? _client;
  RealtimeChannel? _channel;
  var _sequence = 0;

  SupabaseClient get _supabase => _client ?? Supabase.instance.client;

  @override
  void start({
    required VoidCallback onChange,
    required VoidCallback onSubscribed,
  }) {
    stop();
    final channel = _supabase
        .channel('friend-profile-search-${++_sequence}')
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'profiles',
          callback: (_) => onChange(),
        )
        .onPostgresChanges(
          event: PostgresChangeEvent.update,
          schema: 'public',
          table: 'profiles',
          callback: (_) => onChange(),
        );
    _channel = channel;
    channel.subscribe((status, _) {
      if (identical(_channel, channel) &&
          status == RealtimeSubscribeStatus.subscribed) {
        onSubscribed();
      }
    });
  }

  @override
  void stop() {
    final channel = _channel;
    _channel = null;
    if (channel != null) channel.unsubscribe();
  }

  @override
  void dispose() => stop();
}
