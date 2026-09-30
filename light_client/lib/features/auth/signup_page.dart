import 'dart:async';

import 'package:flutter/material.dart';

import 'auth_feedback.dart';
import 'auth_avatar_picker.dart';
import 'auth_password_rules.dart';
import 'auth_visuals.dart';
import 'auth_page_scaffold.dart';
import 'auth_scope.dart';
import 'auth_state.dart';
import 'avatar_selection.dart';
import 'registration_rules.dart';

class SignupPage extends StatefulWidget {
  const SignupPage({super.key});

  @override
  State<SignupPage> createState() => _SignupPageState();
}

class _SignupPageState extends State<SignupPage> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _username = TextEditingController();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();
  Timer? _emailTimer;
  Timer? _usernameTimer;
  int _emailCheck = 0;
  int _usernameCheck = 0;
  String? _emailFeedback;
  String? _usernameFeedback;
  AvatarSelection? _avatar;
  bool _submitted = false;
  bool _showPassword = false;
  bool _showConfirmation = false;

  @override
  void dispose() {
    _emailTimer?.cancel();
    _usernameTimer?.cancel();
    _email.dispose();
    _username.dispose();
    _password.dispose();
    _confirmation.dispose();
    super.dispose();
  }

  void _scheduleCheck(String value, {required bool email}) {
    final auth = AuthScope.of(context);
    if (email) {
      _emailTimer?.cancel();
      _emailCheck++;
      setState(() => _emailFeedback = null);
      if (!RegistrationRules.isEmailValid(value)) return;
      final version = _emailCheck;
      _emailTimer = Timer(
        const Duration(milliseconds: 400),
        () => _checkAvailability(auth, value, email: true, version: version),
      );
    } else {
      _usernameTimer?.cancel();
      _usernameCheck++;
      setState(() => _usernameFeedback = null);
      if (!RegistrationRules.isUsernameValid(value)) return;
      final version = _usernameCheck;
      _usernameTimer = Timer(
        const Duration(milliseconds: 400),
        () => _checkAvailability(auth, value, email: false, version: version),
      );
    }
  }

  Future<void> _checkAvailability(
    AuthState auth,
    String value, {
    required bool email,
    required int version,
  }) async {
    if (!mounted || auth.isBusy) return;
    void publish(String message) {
      if (!mounted || version != (email ? _emailCheck : _usernameCheck)) return;
      setState(() {
        if (email) {
          _emailFeedback = message;
        } else {
          _usernameFeedback = message;
        }
      });
    }

    publish('Vérification en cours…');
    try {
      final available = email
          ? await auth.checkEmailAvailable(value)
          : await auth.checkUsernameAvailable(value);
      publish(available ? 'Disponible' : 'Déjà utilisé');
    } catch (_) {
      publish(
        'Vérification indisponible. Elle sera réessayée à la soumission.',
      );
    }
  }

  Future<void> _submit() async {
    final auth = AuthScope.of(context);
    if (auth.isBusy) return;
    setState(() => _submitted = true);
    final avatar = _avatar;
    // A captured photo cannot be submitted until registration knows how to
    // upload it (separate step); the submit button stays disabled for that
    // case in the meantime, so this only guards against a stale call.
    if (!_form.currentState!.validate() || avatar is! PredefinedAvatar) return;
    _emailTimer?.cancel();
    _usernameTimer?.cancel();
    FocusScope.of(context).unfocus();
    final result = await auth.register(
      email: _email.text,
      username: _username.text,
      password: _password.text,
      passwordConfirmation: _confirmation.text,
      avatar: avatar.path,
    );
    if (!mounted || result == null) return;
    Navigator.of(context).pushReplacementNamed('/login', arguments: result);
  }

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    return AuthPageScaffold(
      title: 'Créer un compte',
      maxWidth: 500,
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const AuthFieldLabel('Courriel'),
              TextFormField(
                key: const ValueKey('signup-email'),
                controller: _email,
                style: AuthVisuals.input,
                enabled: !auth.isBusy,
                maxLength: 254,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.email],
                autocorrect: false,
                onChanged: (value) => _scheduleCheck(value, email: true),
                validator: (value) =>
                    RegistrationRules.isEmailValid(value ?? '')
                    ? null
                    : 'Entrez un courriel valide.',
                decoration: const InputDecoration(
                  hintText: 'nom@domaine.com',
                  counterText: '',
                ),
              ),
              if (_emailFeedback != null)
                Text(
                  _emailFeedback!,
                  key: const ValueKey('email-availability'),
                ),
              const SizedBox(height: 24),
              const AuthFieldLabel('Pseudonyme'),
              TextFormField(
                key: const ValueKey('signup-username'),
                controller: _username,
                style: AuthVisuals.input,
                enabled: !auth.isBusy,
                maxLength: 15,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.newUsername],
                autocorrect: false,
                onChanged: (value) => _scheduleCheck(value, email: false),
                validator: (value) =>
                    RegistrationRules.isUsernameValid(value ?? '')
                    ? null
                    : 'Utilisez de 3 à 15 caractères.',
                decoration: const InputDecoration(
                  hintText: '3 à 15 caractères',
                  counterText: '',
                ),
              ),
              if (_usernameFeedback != null)
                Text(
                  _usernameFeedback!,
                  key: const ValueKey('username-availability'),
                ),
              const SizedBox(height: 24),
              const AuthFieldLabel('Mot de passe'),
              TextFormField(
                key: const ValueKey('signup-password'),
                controller: _password,
                onChanged: (_) => setState(() {}),
                style: AuthVisuals.input,
                enabled: !auth.isBusy,
                obscureText: !_showPassword,
                maxLength: 72,
                autocorrect: false,
                enableSuggestions: false,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.newPassword],
                validator: (value) =>
                    RegistrationRules.isPasswordValid(value ?? '')
                    ? null
                    : 'Respectez toutes les règles du mot de passe.',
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
              const SizedBox(height: 8),
              AuthPasswordRules(password: _password.text),
              const SizedBox(height: 24),
              const AuthFieldLabel('Confirmer le mot de passe'),
              TextFormField(
                key: const ValueKey('signup-confirmation'),
                controller: _confirmation,
                onChanged: (_) => setState(() {}),
                style: AuthVisuals.input,
                enabled: !auth.isBusy,
                obscureText: !_showConfirmation,
                maxLength: 72,
                autocorrect: false,
                enableSuggestions: false,
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => _submit(),
                validator: (value) =>
                    value == _password.text && value!.isNotEmpty
                    ? null
                    : 'Les mots de passe ne correspondent pas.',
                decoration: InputDecoration(
                  hintText: 'Confirmer le mot de passe',
                  counterText: '',
                  suffixIcon: IconButton(
                    tooltip: _showConfirmation
                        ? 'Masquer la confirmation'
                        : 'Afficher la confirmation',
                    onPressed: auth.isBusy
                        ? null
                        : () => setState(
                            () => _showConfirmation = !_showConfirmation,
                          ),
                    icon: Icon(
                      _showConfirmation
                          ? Icons.visibility_off
                          : Icons.visibility,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 20),
              const AuthFieldLabel('Avatar'),
              AuthAvatarPicker(
                value: _avatar,
                enabled: !auth.isBusy,
                onChanged: (value) => setState(() => _avatar = value),
              ),
              if (_submitted && _avatar == null)
                Text(
                  'Choisissez un avatar.',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              if (_avatar is CapturedAvatar)
                Text(
                  'L’envoi d’une photo prise à la caméra arrive bientôt : '
                  'choisissez un avatar prédéfini pour créer votre compte '
                  'dès maintenant.',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              const SizedBox(height: 20),
              const AuthFeedback(),
              AuthSubmitButton(
                buttonKey: const ValueKey('signup-button'),
                onPressed:
                    auth.isBusy ||
                        !RegistrationRules.isEmailValid(_email.text) ||
                        !RegistrationRules.isUsernameValid(_username.text) ||
                        !RegistrationRules.isPasswordValid(_password.text) ||
                        _password.text != _confirmation.text ||
                        _avatar is! PredefinedAvatar
                    ? null
                    : _submit,
                label: 'Créer mon compte',
              ),
              const SizedBox(height: 24),
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  const Text('Déjà un compte ?'),
                  TextButton(
                    key: const ValueKey('signup-login-link'),
                    onPressed: auth.isBusy
                        ? null
                        : () {
                            auth.clearError();
                            Navigator.of(context)
                                .pushReplacementNamed('/login');
                          },
                    child: const Text('Se connecter'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
