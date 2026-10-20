import 'package:flutter/widgets.dart';

import 'registration_rules.dart';

/// Image for an account avatar as the server and Supabase store it: a
/// predefined `assets/profile-avatars/…` path (bundled under the same path
/// here) or the public URL of a captured/uploaded photo. Null for anything
/// else, so the caller shows its placeholder.
ImageProvider? accountAvatarImage(String? avatar) {
  if (avatar == null || avatar.isEmpty) return null;
  if (avatar.startsWith('http')) return NetworkImage(avatar);
  return RegistrationRules.avatars.contains(avatar) ? AssetImage(avatar) : null;
}
