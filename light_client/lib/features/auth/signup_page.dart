import 'dart:async';

import 'package:flutter/material.dart';

import 'auth_feedback.dart';
import 'auth_avatar_picker.dart';
import 'auth_field_status.dart';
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
  FieldStatus? _emailFeedback;
  FieldStatus? _usernameFeedback;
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
      if (value.isEmpty) return;
      final version = _emailCheck;
      _emailTimer = Timer(
        const Duration(milliseconds: 400),
        () => RegistrationRules.isEmailValid(value)
            ? _checkAvailability(auth, value, email: true, version: version)
            : setState(
                () => _emailFeedback = const FieldStatus.invalid(
                  'Ce courriel ne semble pas valide.',
                ),
              ),
      );
    } else {
      _usernameTimer?.cancel();
      _usernameCheck++;
      setState(() => _usernameFeedback = null);
      if (value.isEmpty) return;
      final version = _usernameCheck;
      _usernameTimer = Timer(
        const Duration(milliseconds: 400),
        () => RegistrationRules.isUsernameValid(value)
            ? _checkAvailability(auth, value, email: false, version: version)
            : setState(
                () => _usernameFeedback = const FieldStatus.invalid(
                  'Le pseudonyme doit contenir de 3 à 15 caractères.',
                ),
              ),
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
    void publish(FieldStatus? status) {
      if (!mounted || version != (email ? _emailCheck : _usernameCheck)) return;
      setState(() {
        if (email) {
          _emailFeedback = status;
        } else {
          _usernameFeedback = status;
        }
      });
    }

    try {
      final available = email
          ? await auth.checkEmailAvailable(value)
          : await auth.checkUsernameAvailable(value);
      publish(
        available
            ? FieldStatus.valid(
                email ? 'Courriel disponible' : 'Pseudonyme disponible',
              )
            : FieldStatus.invalid(
                email
                    ? 'Un compte existe déjà avec ce courriel.'
                    : 'Ce pseudonyme est déjà utilisé.',
              ),
      );
    } catch (_) {
      publish(
        const FieldStatus.unknown(
          'Vérification indisponible. Elle sera réessayée à la soumission.',
        ),
      );
    }
  }

  Future<void> _submit() async {
    final auth = AuthScope.of(context);
    if (auth.isBusy) return;
    setState(() => _submitted = true);
    final avatar = _avatar;
    if (!_form.currentState!.validate() || avatar == null) return;
    _emailTimer?.cancel();
    _usernameTimer?.cancel();
    FocusScope.of(context).unfocus();
    final result = await auth.register(
      email: _email.text,
      username: _username.text,
      password: _password.text,
      passwordConfirmation: _confirmation.text,
      avatar: avatar,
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
                inputFormatters: RegistrationRules.noWhitespaceInput,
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
                decoration: InputDecoration(
                  hintText: 'nom@domaine.com',
                  counterText: '',
                  suffixIcon: FieldStatusIcon(
                    _emailFeedback,
                    key: const ValueKey('email-availability'),
                  ),
                ),
              ),
              if (_emailFeedback case FieldStatus(
                isValid: null,
                :final message,
              ))
                Text(message),
              const SizedBox(height: 24),
              const AuthFieldLabel('Pseudonyme'),
              TextFormField(
                key: const ValueKey('signup-username'),
                controller: _username,
                style: AuthVisuals.input,
                enabled: !auth.isBusy,
                maxLength: 15,
                inputFormatters: RegistrationRules.noWhitespaceInput,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.newUsername],
                autocorrect: false,
                onChanged: (value) => _scheduleCheck(value, email: false),
                validator: (value) =>
                    RegistrationRules.isUsernameValid(value ?? '')
                    ? null
                    : 'Utilisez de 3 à 15 caractères.',
                decoration: InputDecoration(
                  hintText: '3 à 15 caractères',
                  counterText: '',
                  suffixIcon: FieldStatusIcon(
                    _usernameFeedback,
                    key: const ValueKey('username-availability'),
                  ),
                ),
              ),
              if (_usernameFeedback case FieldStatus(
                isValid: null,
                :final message,
              ))
                Text(message),
              const SizedBox(height: 24),
              const AuthFieldLabel('Mot de passe'),
              TextFormField(
                key: const ValueKey('signup-password'),
                inputFormatters: RegistrationRules.noWhitespaceInput,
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
                  suffixIcon: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      FieldStatusIcon(
                        _password.text.isEmpty
                            ? null
                            : RegistrationRules.isPasswordValid(_password.text)
                            ? const FieldStatus.valid('Mot de passe valide')
                            : const FieldStatus.invalid(
                                'Le mot de passe ne respecte pas les critères ci-dessous.',
                              ),
                        key: const ValueKey('password-status'),
                      ),
                      IconButton(
                        tooltip: _showPassword
                            ? 'Masquer le mot de passe'
                            : 'Afficher le mot de passe',
                        onPressed: auth.isBusy
                            ? null
                            : () => setState(
                                () => _showPassword = !_showPassword,
                              ),
                        icon: Icon(
                          _showPassword
                              ? Icons.visibility_off
                              : Icons.visibility,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 8),
              AuthPasswordRules(password: _password.text),
              const SizedBox(height: 24),
              const AuthFieldLabel('Confirmer le mot de passe'),
              TextFormField(
                key: const ValueKey('signup-confirmation'),
                inputFormatters: RegistrationRules.noWhitespaceInput,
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
                  suffixIcon: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      FieldStatusIcon(
                        _confirmation.text.isEmpty
                            ? null
                            : _confirmation.text == _password.text
                            ? const FieldStatus.valid(
                                'Les mots de passe correspondent',
                              )
                            : const FieldStatus.invalid(
                                'Les mots de passe ne correspondent pas.',
                              ),
                        key: const ValueKey('confirmation-status'),
                      ),
                      IconButton(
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
                    ],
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
                        _avatar == null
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
