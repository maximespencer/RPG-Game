import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/widgets/pixel_dialog.dart';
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

  Future<void> _openForgotPassword() async {
    AuthScope.of(context).clearError();
    // The app's named routes are untyped (MaterialPageRoute<dynamic>), so no
    // <bool> here: the page pops `true` once the password is reset.
    final reset = await Navigator.of(context).pushNamed('/forgot-password');
    if (reset != true || !mounted) return;
    await showPixelAlert<void>(
      context,
      message: AppLocalizations.of(context).passwordResetSuccess,
      type: PixelAlertType.success,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final auth = AuthScope.of(context);
    final registration = ModalRoute.of(context)?.settings.arguments;
    return AuthPageScaffold(
      title: l10n.loginTitle,
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (registration is RegistrationResult) ...[
              Text(l10n.accountCreatedMessage),
              if (registration.cleanupCode != null)
                Text(l10n.sessionCleanupWarning),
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
              decoration: InputDecoration(
                hintText: l10n.usernameOrEmailHint,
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
                hintText: l10n.passwordHint,
                counterText: '',
                suffixIcon: IconButton(
                  tooltip: _showPassword
                      ? l10n.hidePasswordTooltip
                      : l10n.showPasswordTooltip,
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
              label: l10n.loginTitle,
            ),
            const SizedBox(height: 12),
            // One line even on a phone: the links shrink rather than wrap.
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextButton(
                    key: const ValueKey('login-signup-link'),
                    onPressed: auth.isBusy
                        ? null
                        : () {
                            auth.clearError();
                            Navigator.of(context)
                                .pushReplacementNamed('/signup');
                          },
                    child: Text(l10n.welcomeSignup),
                  ),
                  const Text('·', style: TextStyle(color: Colors.white54)),
                  TextButton(
                    key: const ValueKey('login-forgot-password-link'),
                    onPressed: auth.isBusy ? null : _openForgotPassword,
                    child: Text(l10n.loginForgotPassword),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
