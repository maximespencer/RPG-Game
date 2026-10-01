import 'dart:typed_data';

/// Either one of the 12 built-in avatars, or a photo captured on-device.
/// Registration submission (`AuthService.register`) still only accepts the
/// predefined case for now — uploading a [CapturedAvatar] to Supabase
/// Storage is wired in separately.
sealed class AvatarSelection {
  const AvatarSelection();
}

class PredefinedAvatar extends AvatarSelection {
  const PredefinedAvatar(this.path);
  final String path;

  @override
  bool operator ==(Object other) =>
      other is PredefinedAvatar && other.path == path;

  @override
  int get hashCode => path.hashCode;
}

class CapturedAvatar extends AvatarSelection {
  const CapturedAvatar(this.bytes);
  final Uint8List bytes;

  @override
  bool operator ==(Object other) =>
      other is CapturedAvatar && identical(other.bytes, bytes);

  @override
  int get hashCode => identityHashCode(bytes);
}
