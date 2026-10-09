import 'dart:async';

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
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
    final l10n = AppLocalizations.of(context);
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
                () => _emailFeedback = FieldStatus.invalid(
                  l10n.invalidEmailFeedback,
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
                () => _usernameFeedback = FieldStatus.invalid(
                  l10n.invalidUsernameFeedback,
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
    final l10n = AppLocalizations.of(context);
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
                email
                    ? l10n.emailAvailableFeedback
                    : l10n.usernameAvailableFeedback,
              )
            : FieldStatus.invalid(
                email ? l10n.emailTakenFeedback : l10n.usernameTakenFeedback,
              ),
      );
    } catch (_) {
      publish(FieldStatus.unknown(l10n.checkUnavailableFeedback));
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
    final l10n = AppLocalizations.of(context);
    final auth = AuthScope.of(context);
    return AuthPageScaffold(
      title: l10n.signupTitle,
      maxWidth: 500,
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AuthFieldLabel(l10n.emailLabel),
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
                    : l10n.emailValidatorError,
                decoration: InputDecoration(
                  hintText: l10n.emailHint,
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
              AuthFieldLabel(l10n.usernameLabel),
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
                    : l10n.usernameValidatorError,
                decoration: InputDecoration(
                  hintText: l10n.usernameHint,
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
              AuthFieldLabel(l10n.passwordLabel),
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
                    : l10n.passwordValidatorError,
                decoration: InputDecoration(
                  hintText: l10n.passwordHint,
                  counterText: '',
                  suffixIcon: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      FieldStatusIcon(
                        _password.text.isEmpty
                            ? null
                            : RegistrationRules.isPasswordValid(_password.text)
                            ? FieldStatus.valid(l10n.passwordValidStatus)
                            : FieldStatus.invalid(l10n.passwordInvalidStatus),
                        key: const ValueKey('password-status'),
                      ),
                      IconButton(
                        tooltip: _showPassword
                            ? l10n.hidePasswordTooltip
                            : l10n.showPasswordTooltip,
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
              AuthFieldLabel(l10n.confirmPasswordLabel),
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
                    : l10n.confirmPasswordValidatorError,
                decoration: InputDecoration(
                  hintText: l10n.confirmPasswordHint,
                  counterText: '',
                  suffixIcon: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      FieldStatusIcon(
                        _confirmation.text.isEmpty
                            ? null
                            : _confirmation.text == _password.text
                            ? FieldStatus.valid(l10n.passwordsMatchStatus)
                            : FieldStatus.invalid(l10n.passwordsMismatchStatus),
                        key: const ValueKey('confirmation-status'),
                      ),
                      IconButton(
                        tooltip: _showConfirmation
                            ? l10n.hideConfirmationTooltip
                            : l10n.showConfirmationTooltip,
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
              AuthFieldLabel(l10n.avatarLabel),
              AuthAvatarPicker(
                value: _avatar,
                enabled: !auth.isBusy,
                onChanged: (value) => setState(() => _avatar = value),
              ),
              if (_submitted && _avatar == null)
                Text(
                  l10n.chooseAvatarValidation,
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
                label: l10n.createAccountButton,
              ),
              const SizedBox(height: 24),
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(l10n.alreadyHaveAccountQuestion),
                  TextButton(
                    key: const ValueKey('signup-login-link'),
                    onPressed: auth.isBusy
                        ? null
                        : () {
                            auth.clearError();
                            Navigator.of(context)
                                .pushReplacementNamed('/login');
                          },
                    child: Text(l10n.loginTitle),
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
