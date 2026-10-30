import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/game/game_page.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';

// A flag transfer request is worded by the client, in the user's language
// (SRS 3.8.1.6): the server only sends who asks and what for.
void main() {
  final fr = lookupAppLocalizations(const Locale('fr'));
  final en = lookupAppLocalizations(const Locale('en'));

  test('words an offer and a request in the user language', () {
    final offer = {'currPlayerName': 'Alice', 'isGiving': true};
    final ask = {'currPlayerName': 'Alice', 'isGiving': false};

    expect(
      flagTransferRequestMessage(fr, offer),
      'Alice souhaite te donner le drapeau. Acceptes-tu ?',
    );
    expect(
      flagTransferRequestMessage(fr, ask),
      'Alice te demande le drapeau. Acceptes-tu ?',
    );
    expect(
      flagTransferRequestMessage(en, offer),
      'Alice wants to give you the flag. Do you accept?',
    );
    expect(
      flagTransferRequestMessage(en, ask),
      'Alice asks you for the flag. Do you accept?',
    );
  });

  test('ignores a request without a name', () {
    expect(flagTransferRequestMessage(en, {'isGiving': true}), isNull);
  });
}
