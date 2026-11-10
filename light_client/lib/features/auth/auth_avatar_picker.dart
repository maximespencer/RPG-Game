import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import 'account_avatar.dart';
import 'auth_visuals.dart';
import '../boutique/boutique_catalog.dart';
import 'avatar_selection.dart';
import 'registration_rules.dart';

/// A new account owns nothing yet: the boutique's exclusive profile avatars
/// are left out unless the caller says otherwise.
bool _isFreeAvatar(String path) =>
    !exclusiveProfileAvatars.values.contains(path);

class AuthAvatarPicker extends StatelessWidget {
  const AuthAvatarPicker({
    required this.value,
    required this.enabled,
    required this.onChanged,
    this.canUse = _isFreeAvatar,
    super.key,
  });
  final AvatarSelection? value;
  final bool enabled;
  final ValueChanged<AvatarSelection> onChanged;

  /// Which predefined avatars to offer, by asset path.
  final bool Function(String path) canUse;

  @override
  Widget build(BuildContext context) {
    final selected = value;
    return OutlinedButton(
      key: const ValueKey('signup-avatar-picker'),
      style: OutlinedButton.styleFrom(
        // Pre-auth (signup) always resolves to the dark palette (no account
        // yet to carry a theme), so this stays white there; post-auth
        // (AccountPage) it now follows the account's own light/dark choice
        // instead of a hardcoded white that vanished on a light background.
        foregroundColor: AppPalette.of(context).onBackground,
        backgroundColor: const Color(0x14FFFFFF),
        side: BorderSide(
          color: AppPalette.of(context).isOrbital
              ? AppPalette.of(context).outline
              : const Color(0x66636463),
          width: 2,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      ),
      onPressed: !enabled
          ? null
          : () async {
              final picked = await showDialog<AvatarSelection>(
                context: context,
                builder: (context) =>
                    _AvatarDialog(selected: selected, canUse: canUse),
              );
              if (context.mounted && picked != null) onChanged(picked);
            },
      child: Row(
        children: [
          CircleAvatar(
            radius: 20,
            backgroundColor: const Color(0x1AFFFFFF),
            foregroundImage: switch (selected) {
              CapturedAvatar(:final bytes) => MemoryImage(bytes),
              PredefinedAvatar(:final path) => accountAvatarImage(path),
              _ => null,
            },
            child: selected == null
                ? const Text(
                    '?',
                    style: TextStyle(
                      fontFamily: 'monospace',
                      color: AuthVisuals.gray,
                      fontSize: 14,
                    ),
                  )
                : null,
          ),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              selected == null
                  ? AppLocalizations.of(context).chooseAvatarButton
                  : AppLocalizations.of(context).changeAvatarButton,
              style: const TextStyle(fontFamily: 'monospace', fontSize: 15),
            ),
          ),
        ],
      ),
    );
  }
}

class _AvatarDialog extends StatefulWidget {
  const _AvatarDialog({required this.canUse, this.selected});
  final AvatarSelection? selected;
  final bool Function(String path) canUse;

  @override
  State<_AvatarDialog> createState() => _AvatarDialogState();
}

class _AvatarDialogState extends State<_AvatarDialog> {
  String? _captureError;
  bool _capturing = false;

  Future<void> _takePhoto() async {
    setState(() {
      _captureError = null;
      _capturing = true;
    });
    try {
      final photo = await ImagePicker().pickImage(
        source: ImageSource.camera,
        maxWidth: 1024,
        maxHeight: 1024,
        imageQuality: 85,
      );
      if (photo == null) return;
      final bytes = await photo.readAsBytes();
      if (!mounted) return;
      Navigator.of(context).pop(CapturedAvatar(bytes));
    } catch (_) {
      if (mounted) {
        setState(
          () => _captureError = AppLocalizations.of(context).cameraAccessError,
        );
      }
    } finally {
      if (mounted) setState(() => _capturing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    return Theme(
      data: palette.isOrbital ? Theme.of(context) : AuthVisuals.theme(context),
      child: Dialog(
        backgroundColor: palette.isOrbital
            ? palette.surface
            : const Color(0xF2141428),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(15),
          side: BorderSide(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).outline
                : const Color(0x66636463),
            width: 2,
          ),
        ),
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: 420,
            maxHeight: MediaQuery.sizeOf(context).height * 0.85,
          ),
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  l10n.chooseYourAvatarTitle,
                  textAlign: TextAlign.center,
                  style: AuthVisuals.heading.copyWith(
                    fontSize: 16,
                    color: palette.isOrbital ? palette.onBackground : null,
                  ),
                ),
                const SizedBox(height: 20),
                GridView.count(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisCount: 4,
                  mainAxisSpacing: 16,
                  crossAxisSpacing: 16,
                  children: [
                    for (
                      var index = 0;
                      index < RegistrationRules.avatars.length;
                      index++
                    )
                      if (widget.canUse(RegistrationRules.avatars[index]))
                        Semantics(
                          button: true,
                          label: l10n.avatarSemanticLabelIndex(index + 1),
                          selected:
                              widget.selected ==
                              PredefinedAvatar(
                                RegistrationRules.avatars[index],
                              ),
                          child: InkWell(
                            key: ValueKey('signup-avatar-${index + 1}'),
                            customBorder: const CircleBorder(),
                            onTap: () => Navigator.of(context).pop(
                              PredefinedAvatar(
                                RegistrationRules.avatars[index],
                              ),
                            ),
                            child: Container(
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                border: Border.all(
                                  width: 3,
                                  color:
                                      widget.selected ==
                                          PredefinedAvatar(
                                            RegistrationRules.avatars[index],
                                          )
                                      ? const Color(0xFF00AAFF)
                                      : Colors.transparent,
                                ),
                              ),
                              child: ClipOval(
                                child: Image.asset(
                                  RegistrationRules.avatars[index],
                                  fit: BoxFit.cover,
                                ),
                              ),
                            ),
                          ),
                        ),
                  ],
                ),
                const SizedBox(height: 20),
                OutlinedButton.icon(
                  key: const ValueKey('signup-avatar-camera'),
                  onPressed: _capturing ? null : _takePhoto,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: palette.isOrbital
                        ? palette.onBackground
                        : Colors.white,
                    backgroundColor: widget.selected is CapturedAvatar
                        ? const Color(0x3300AAFF)
                        : const Color(0x14FFFFFF),
                    side: BorderSide(
                      color: AppPalette.of(context).isOrbital
                          ? AppPalette.of(context).outline
                          : const Color(0x66636463),
                      width: 2,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 12,
                    ),
                  ),
                  icon: _capturing
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.camera_alt_outlined),
                  label: Text(
                    widget.selected is CapturedAvatar
                        ? l10n.retakePhotoButton
                        : l10n.takePhotoButton,
                    style: const TextStyle(fontFamily: 'monospace'),
                  ),
                ),
                if (_captureError != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(
                      _captureError!,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                        fontFamily: 'monospace',
                        fontSize: 12,
                      ),
                    ),
                  ),
                const SizedBox(height: 20),
                AuthSubmitButton(
                  buttonKey: const ValueKey('avatar-picker-close'),
                  label: l10n.closeButton,
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
