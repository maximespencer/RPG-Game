/// Mirrors `common/interfaces/chat-message.interface.ts`.
class ChatMessage {
  const ChatMessage({
    required this.sender,
    required this.content,
    required this.time,
    this.id,
    this.createdAt,
    this.senderId,
    this.senderAvatar,
    this.senderNameColor,
  });

  /// Mirrors `DELETED_SENDER_NAME` in `common/constants/consts.ts`.
  static const deletedSenderName = '[supprimé]';

  final String sender;
  final String content;
  final String time;
  final int? id;
  final DateTime? createdAt;

  /// Set by the server from the sender's session, never by a client.
  final String? senderId;

  /// A predefined avatar path or a photo URL — see `accountAvatarImage`.
  final String? senderAvatar;

  /// The sender's equipped username color: a name-color item id, null for the
  /// default color — see `NameEffectText`.
  final String? senderNameColor;

  factory ChatMessage.fromJson(Map<String, dynamic> json) => ChatMessage(
    sender: json['sender']?.toString() ?? '',
    content: json['content']?.toString() ?? '',
    time: json['time']?.toString() ?? '',
    id: json['id'] is num ? (json['id'] as num).toInt() : null,
    createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? ''),
    senderId: json['senderId'] as String?,
    senderAvatar: json['senderAvatar'] as String?,
    senderNameColor: json['senderNameColor'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'sender': sender,
    'content': content,
    'time': time,
    'senderAvatar': senderAvatar,
    'senderNameColor': senderNameColor,
  };

  ChatMessage withTime(String time) => ChatMessage(
    sender: sender,
    content: content,
    time: time,
    id: id,
    createdAt: createdAt,
    senderId: senderId,
    senderAvatar: senderAvatar,
    senderNameColor: senderNameColor,
  );

  ChatMessage withIdentity(String sender, String? senderAvatar) => ChatMessage(
    sender: sender,
    content: content,
    time: time,
    id: id,
    createdAt: createdAt,
    senderId: senderId,
    senderAvatar: senderAvatar,
    senderNameColor: senderNameColor,
  );

  /// The message as its sender shows now that it wears another username
  /// effect.
  ChatMessage withNameColor(String? nameColor) => ChatMessage(
    sender: sender,
    content: content,
    time: time,
    id: id,
    createdAt: createdAt,
    senderId: senderId,
    senderAvatar: senderAvatar,
    senderNameColor: nameColor,
  );

  /// How a deleted account's message reads once it is gone (3.3.1.13).
  ChatMessage anonymized() => ChatMessage(
    sender: deletedSenderName,
    content: content,
    time: time,
    id: id,
    createdAt: createdAt,
    senderId: senderId,
  );
}
