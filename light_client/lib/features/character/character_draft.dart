import 'dart:math';

enum AttributeBonus { life, speed }

enum CombatBonus { attack, defense }

class CharacterDraft {
  String name = '';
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

  String? get nameError {
    if (name.trim().isEmpty) return 'Veuillez entrer le nom du personnage';
    if (name != name.trim() || RegExp(r'\s{2,}').hasMatch(name)) {
      return 'Le nom ne peut contenir que des lettres et des chiffres';
    }
    final normalized = name.replaceAll(RegExp(r'\s+'), '').toLowerCase();
    if (normalized == 'null' || normalized == 'undefined') {
      return 'Le nom ne peut pas être "null" ou "undefined"';
    }
    if (normalized.length < 3) {
      return 'Le nom doit contenir au moins 3 caractères';
    }
    // Same boundary as validateCharacterName in the heavy client.
    if (normalized.length >= 15) {
      return 'Le nom ne peut pas dépasser 15 caractères';
    }
    if (!RegExp(r'^[a-zA-Z0-9 ]+$').hasMatch(name)) {
      return 'Le nom ne peut contenir que des lettres et des chiffres';
    }
    if (RegExp(r'^\d+$').hasMatch(normalized)) {
      return 'Le nom ne peut pas être uniquement composé de chiffres';
    }
    return null;
  }

  void reset() {
    name = '';
    avatar = null;
    bonus = null;
    combat = null;
  }

  void randomize({List<int>? availableAvatars}) {
    final random = Random();
    const names = [
      'Zylar Vex',
      'Oriona Quill',
      'Kael thar',
      'Luma Nox',
      'Vyris Talon',
      'Saphyra Drift',
      'Toren Axion',
      'Nyxara Veil',
      'Cryon Flux',
      'Rivak Solis',
      'Eryndra Pulse',
      'Quorix Zenith',
    ];
    name = names[random.nextInt(names.length)];
    final choices = availableAvatars ?? List.generate(12, (index) => index + 1);
    avatar = choices.isEmpty ? null : choices[random.nextInt(choices.length)];
    bonus = AttributeBonus.values[random.nextInt(2)];
    combat = CombatBonus.values[random.nextInt(2)];
  }
}
