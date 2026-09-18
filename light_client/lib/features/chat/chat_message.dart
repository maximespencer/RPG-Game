/// Mirrors `common/interfaces/chat-message.interface.ts`.
class ChatMessage {
  const ChatMessage({
    required this.sender,
    required this.content,
    required this.time,
  });

  final String sender;
  final String content;
  final String time;

  factory ChatMessage.fromJson(Map<String, dynamic> json) => ChatMessage(
    sender: json['sender']?.toString() ?? '',
    content: json['content']?.toString() ?? '',
    time: json['time']?.toString() ?? '',
  );

  Map<String, dynamic> toJson() => {
    'sender': sender,
    'content': content,
    'time': time,
  };
}
