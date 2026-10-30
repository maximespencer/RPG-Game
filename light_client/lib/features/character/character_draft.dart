import 'dart:math';

/// Game avatars 13 to 16 are sold in the boutique (see
/// `exclusiveGameAvatars`).
const characterAvatarCount = 16;

enum AttributeBonus { life, speed }

enum CombatBonus { attack, defense }

class CharacterDraft {
  int? avatar;
  AttributeBonus? bonus;
  CombatBonus? combat;

  int get life => bonus == AttributeBonus.life ? 6 : 4;
  int get speed => bonus == AttributeBonus.speed ? 6 : 4;
  String get attackDie => combat == null
      ? ''
      : combat == CombatBonus.attack
      ? 'D6'
      : 'D4';
  String get defenseDie => combat == null
      ? ''
      : combat == CombatBonus.defense
      ? 'D6'
      : 'D4';

  void reset() {
    avatar = null;
    bonus = null;
    combat = null;
  }

  void randomize({List<int>? availableAvatars}) {
    final random = Random();
    final choices =
        availableAvatars ??
        List.generate(characterAvatarCount, (index) => index + 1);
    avatar = choices.isEmpty ? null : choices[random.nextInt(choices.length)];
    bonus = AttributeBonus.values[random.nextInt(2)];
    combat = CombatBonus.values[random.nextInt(2)];
  }
}
