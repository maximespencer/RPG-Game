import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_theme.dart';
import 'friends_models.dart';

class FriendAvatar extends StatelessWidget {
  const FriendAvatar({required this.profile, this.size = 52, super.key});

  final FriendProfile profile;
  final double size;

  @override
  Widget build(BuildContext context) {
    final image = _imageProvider();
    const placeholder = Icon(Icons.person, color: AppTheme.lightBlue);
    return Semantics(
      image: true,
      label: AppLocalizations.of(context)
          .avatarSemanticLabelOf(profile.username),
      child: ExcludeSemantics(
        child: Container(
          width: size,
          height: size,
          padding: const EdgeInsets.all(2),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: AppTheme.darkBlue,
            border: Border.all(color: AppTheme.midBlue, width: 2),
          ),
          child: ClipOval(
            child: image == null
                ? placeholder
                : Image(
                    image: image,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => placeholder,
                  ),
          ),
        ),
      ),
    );
  }

  ImageProvider? _imageProvider() {
    if (profile.customAvatarPath case final String path) {
      try {
        final url = Supabase.instance.client.storage
            .from('avatars')
            .getPublicUrl(path);
        return NetworkImage(url);
      } catch (_) {
        return null;
      }
    }
    if (profile.avatar.startsWith('http://') ||
        profile.avatar.startsWith('https://')) {
      return NetworkImage(profile.avatar);
    }
    final match = RegExp(r'avatar(\d+)\.webp$').firstMatch(profile.avatar);
    return match == null
        ? null
        : AssetImage('assets/avatars/avatar${match.group(1)}.webp');
  }
}
