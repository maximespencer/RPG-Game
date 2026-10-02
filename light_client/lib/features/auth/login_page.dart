import 'package:flutter/material.dart';

import 'auth_feedback.dart';
import 'auth_page_scaffold.dart';
import 'auth_scope.dart';
import 'registration_result.dart';
import 'auth_visuals.dart';
import 'registration_rules.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _identifier = TextEditingController();
  final _password = TextEditingController();
  bool _showPassword = false;

  @override
  void dispose() {
    _identifier.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final auth = AuthScope.of(context);
    if (auth.isBusy || _identifier.text.isEmpty || _password.text.isEmpty) {
      return;
    }
    FocusScope.of(context).unfocus();
    await auth.login(identifier: _identifier.text, password: _password.text);
  }

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final registration = ModalRoute.of(context)?.settings.arguments;
    return AuthPageScaffold(
      title: 'Se connecter',
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (registration is RegistrationResult) ...[
              const Text(
                'Compte créé ! Vous pouvez maintenant vous connecter.',
              ),
              if (registration.cleanupCode != null)
                const Text(
                  'La fermeture de la session temporaire n’a pas pu être confirmée. Le compte est bien créé.',
                ),
              const SizedBox(height: 16),
            ],
            TextField(
              key: const ValueKey('login-identifier'),
              inputFormatters: RegistrationRules.noWhitespaceInput,
              controller: _identifier,
              style: AuthVisuals.input,
              enabled: !auth.isBusy,
              autocorrect: false,
              autofillHints: const [AutofillHints.username],
              textInputAction: TextInputAction.next,
              maxLength: 254,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                hintText: 'Pseudonyme ou courriel',
                counterText: '',
              ),
            ),
            const SizedBox(height: 30),
            TextField(
              key: const ValueKey('login-password'),
              inputFormatters: RegistrationRules.noWhitespaceInput,
              controller: _password,
              style: AuthVisuals.input,
              enabled: !auth.isBusy,
              obscureText: !_showPassword,
              autocorrect: false,
              enableSuggestions: false,
              autofillHints: const [AutofillHints.password],
              textInputAction: TextInputAction.done,
              maxLength: 72,
              onChanged: (_) => setState(() {}),
              onSubmitted: (_) => _submit(),
              decoration: InputDecoration(
                hintText: 'Mot de passe',
                counterText: '',
                suffixIcon: IconButton(
                  tooltip: _showPassword
                      ? 'Masquer le mot de passe'
                      : 'Afficher le mot de passe',
                  onPressed: auth.isBusy
                      ? null
                      : () => setState(() => _showPassword = !_showPassword),
                  icon: Icon(
                    _showPassword ? Icons.visibility_off : Icons.visibility,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 30),
            const AuthFeedback(),
            AuthSubmitButton(
              buttonKey: const ValueKey('login-button'),
              onPressed:
                  auth.isBusy ||
                      _identifier.text.isEmpty ||
                      _password.text.isEmpty
                  ? null
                  : _submit,
              label: 'Se connecter',
            ),
            const SizedBox(height: 12),
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                const Text('Nouveau ici ?'),
                TextButton(
                  key: const ValueKey('login-signup-link'),
                  onPressed: auth.isBusy
                      ? null
                      : () {
                          auth.clearError();
                          Navigator.of(context).pushReplacementNamed('/signup');
                        },
                  child: const Text('Créer un compte'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
