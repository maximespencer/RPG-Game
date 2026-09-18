import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_application_1/features/character/character_draft.dart';

void main() {
  test('bonus choices stay exclusive and update values', () {
    final draft = CharacterDraft()..bonus = AttributeBonus.life;
    expect([draft.life, draft.speed], [6, 4]);
    draft.bonus = AttributeBonus.speed;
    expect([draft.life, draft.speed], [4, 6]);
    draft.combat = CombatBonus.attack;
    expect([draft.attackDie, draft.defenseDie], ['D6', 'D4']);
    draft.combat = CombatBonus.defense;
    expect([draft.attackDie, draft.defenseDie], ['D4', 'D6']);
  });

  test('random characters are valid and reset clears all choices', () {
    final draft = CharacterDraft();
    for (var i = 0; i < 100; i++) {
      draft.randomize();
      expect(draft.nameError, isNull);
      expect(draft.avatar, inInclusiveRange(1, 12));
      expect(draft.bonus, isNotNull);
      expect(draft.combat, isNotNull);
    }
    draft.reset();
    expect(draft.name, isEmpty);
    expect(draft.avatar, isNull);
    expect(draft.bonus, isNull);
    expect(draft.combat, isNull);
  });

  test('name validation follows heavy client rules', () {
    final draft = CharacterDraft();
    for (final name in [
      '',
      'ab',
      '123',
      'null',
      'un defined',
      ' Name',
      'Name ',
      'Two  Spaces',
      'Élias',
      'abcdefghijklmno',
    ]) {
      draft.name = name;
      expect(draft.nameError, isNotNull, reason: name);
    }
    draft.name = 'Elias 42';
    expect(draft.nameError, isNull);
  });
}
