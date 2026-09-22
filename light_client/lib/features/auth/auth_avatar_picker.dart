import 'package:flutter/material.dart';

import 'auth_visuals.dart';
import 'registration_rules.dart';

class AuthAvatarPicker extends StatelessWidget {
  const AuthAvatarPicker({
    required this.value,
    required this.enabled,
    required this.onChanged,
    super.key,
  });
  final String? value;
  final bool enabled;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final selectedIndex = RegistrationRules.avatars.indexOf(value ?? '');
    return OutlinedButton(
      key: const ValueKey('signup-avatar-picker'),
      style: OutlinedButton.styleFrom(
        foregroundColor: Colors.white,
        backgroundColor: const Color(0x14FFFFFF),
        side: const BorderSide(color: Color(0x66636463), width: 2),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      ),
      onPressed: !enabled
          ? null
          : () async {
              final picked = await showDialog<String>(
                context: context,
                builder: (context) => _AvatarDialog(selected: value),
              );
              if (context.mounted && picked != null) onChanged(picked);
            },
      child: Row(
        children: [
          CircleAvatar(
            radius: 20,
            backgroundColor: const Color(0x1AFFFFFF),
            foregroundImage: selectedIndex < 0
                ? null
                : AssetImage('assets/avatars/avatar${selectedIndex + 1}.webp'),
            child: selectedIndex < 0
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
              value == null ? 'Choisir un avatar' : 'Changer d’avatar',
              style: const TextStyle(fontFamily: 'monospace', fontSize: 15),
            ),
          ),
        ],
      ),
    );
  }
}

class _AvatarDialog extends StatelessWidget {
  const _AvatarDialog({this.selected});
  final String? selected;

  @override
  Widget build(BuildContext context) => Theme(
    data: AuthVisuals.theme(context),
    child: Dialog(
      backgroundColor: const Color(0xF2141428),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(15),
        side: const BorderSide(color: Color(0x66636463), width: 2),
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
                'Choisissez votre avatar',
                textAlign: TextAlign.center,
                style: AuthVisuals.heading.copyWith(fontSize: 16),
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
                    Semantics(
                      button: true,
                      label: 'Avatar ${index + 1}',
                      selected: selected == RegistrationRules.avatars[index],
                      child: InkWell(
                        key: ValueKey('signup-avatar-${index + 1}'),
                        customBorder: const CircleBorder(),
                        onTap: () =>
                            Navigator.of(context)
                                .pop(RegistrationRules.avatars[index]),
                        child: Container(
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              width: 3,
                              color:
                                  selected == RegistrationRules.avatars[index]
                                  ? const Color(0xFF00AAFF)
                                  : Colors.transparent,
                            ),
                          ),
                          child: ClipOval(
                            child: Image.asset(
                              'assets/avatars/avatar${index + 1}.webp',
                              fit: BoxFit.cover,
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 20),
              AuthSubmitButton(
                buttonKey: const ValueKey('avatar-picker-close'),
                label: 'Fermer',
                onPressed: () => Navigator.of(context).pop(),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
