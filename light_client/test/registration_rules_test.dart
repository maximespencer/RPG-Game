import 'package:flutter_application_1/features/auth/registration_rules.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('email follows the heavy format and 254-character limit', () {
    for (final email in [
      '',
      'test',
      'test@host',
      'test@host.x',
      ' test@host.test',
      'test@@host.test',
      'test@host.test\n',
    ]) {
      expect(RegistrationRules.isEmailValid(email), isFalse, reason: email);
    }
    expect(RegistrationRules.isEmailValid('test+tag@example.test'), isTrue);
    expect(RegistrationRules.isEmailValid('${'a' * 249}@b.co'), isTrue);
    expect(RegistrationRules.isEmailValid('${'a' * 250}@b.co'), isFalse);
  });

  test('username has 3–15 UTF-16 units and no whitespace', () {
    expect(RegistrationRules.isUsernameValid('ab'), isFalse);
    expect(RegistrationRules.isUsernameValid('abc'), isTrue);
    expect(RegistrationRules.isUsernameValid('a' * 15), isTrue);
    expect(RegistrationRules.isUsernameValid('a' * 16), isFalse);
    expect(RegistrationRules.isUsernameValid('ÉÉÉ'), isTrue);
    for (final username in [' É ', 'a b', 'ab	', 'a b']) {
      expect(
        RegistrationRules.isUsernameValid(username),
        isFalse,
        reason: username,
      );
    }
    expect(RegistrationRules.isUsernameValid('😀a'), isTrue);
    expect(RegistrationRules.isUsernameValid('😀' * 8), isFalse);
  });

  test('password requires length, upper/lower case, digit, special character and no space', () {
    for (final password in [
      'Aa1!aaa',
      'aa1!aaaa',
      'AA1!AAAA',
      'Aaa!aaaa',
      'Aa12aaaa',
      'Aa1!${'a' * 69}',
    ]) {
      expect(
        RegistrationRules.isPasswordValid(password),
        isFalse,
        reason: password,
      );
    }
    expect(RegistrationRules.isPasswordValid('Aa1!aaaa'), isTrue);
    expect(RegistrationRules.isPasswordValid('Aa1!${'a' * 68}'), isTrue);
    // Like the heavy client, a space is refused and is not a special character.
    expect(RegistrationRules.isPasswordValid('Aa1 aaaa'), isFalse);
    expect(RegistrationRules.isPasswordValid('Aa1! aaaa'), isFalse);
  });

  test(
    'account avatars are their own sixteen images, never a character (3.4.1.2)',
    () {
      expect(RegistrationRules.avatars.length, RegistrationRules.avatarCount);
      expect(
        RegistrationRules.avatars.first,
        'assets/profile-avatars/profile1.webp',
      );
      expect(
        RegistrationRules.avatars.last,
        'assets/profile-avatars/profile16.webp',
      );
      expect(
        RegistrationRules.avatars.where(
          (avatar) =>
              avatar.startsWith('assets/images/avatar') ||
              avatar.startsWith('assets/avatars/'),
        ),
        isEmpty,
      );
    },
  );
}
