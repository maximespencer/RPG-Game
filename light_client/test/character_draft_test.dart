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
      expect(draft.avatar, inInclusiveRange(1, characterAvatarCount));
      expect(draft.bonus, isNotNull);
      expect(draft.combat, isNotNull);
    }
    draft.reset();
    expect(draft.avatar, isNull);
    expect(draft.bonus, isNull);
    expect(draft.combat, isNull);
  });
}
