class VisibleMap {
  const VisibleMap({
    required this.id,
    required this.name,
    required this.description,
    required this.size,
    required this.mode,
    required this.image,
    required this.lastModified,
    this.state = 'public',
    this.ownerId,
    this.ownerUsername,
  });

  factory VisibleMap.fromJson(Map<String, dynamic> json) {
    return VisibleMap(
      id: json['_id'] as String,
      name: json['name'] as String,
      description: json['description'] as String? ?? '',
      size: int.parse(json['size'].toString()),
      mode: json['mode'] as String,
      image: json['image'] as String? ?? '',
      lastModified: json['lastModified'] as String? ?? '',
      state: json['state'] as String? ?? 'public',
      ownerId: json['ownerId'] as String?,
      ownerUsername: json['ownerUsername'] as String?,
    );
  }

  final String id;
  final String name;
  final String description;
  final int size;
  final String mode;
  final String image;
  final String lastModified;

  /// 'public', 'private' or 'shared' (privé-partagé).
  final String state;
  final String? ownerId;

  /// Null for legacy maps without an owner, or when the server could not look the name up.
  final String? ownerUsername;
}
