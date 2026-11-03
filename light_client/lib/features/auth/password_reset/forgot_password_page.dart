import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../l10n/generated/app_localizations.dart';
import '../../../shared/widgets/pixel_dialog.dart';
import '../auth_page_scaffold.dart';
import '../auth_password_rules.dart';
import '../auth_visuals.dart';
import '../registration_rules.dart';
import 'password_reset_api.dart';

enum ForgotPasswordStep { email, code, password }

/// Same three steps as the heavy client's /forgot-password: email, 6-digit
/// code, new password. Pops `true` once the password is reset, so the login
/// page it was opened from can confirm it.
class ForgotPasswordPage extends StatefulWidget {
  const ForgotPasswordPage({this.api, super.key});

  /// Defaults to one talking to our server; tests pass a fake.
  final PasswordResetApi? api;

  @override
  State<ForgotPasswordPage> createState() => _ForgotPasswordPageState();
}

class _ForgotPasswordPageState extends State<ForgotPasswordPage> {
  /// Same wait as the server's PASSWORD_RESET.resendDelayMinutes; the server
  /// stays the authority (it answers RESEND_TOO_SOON with the real wait).
  static const resendDelaySeconds = 120;
  static final _codePattern = RegExp(r'^\d{6}$');
  static final _compactLink = TextButton.styleFrom(
    padding: const EdgeInsets.symmetric(horizontal: 6),
  );

  late final PasswordResetApi _api = widget.api ?? PasswordResetApi();
  final _email = TextEditingController();
  final _code = TextEditingController();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();

  ForgotPasswordStep _step = ForgotPasswordStep.email;
  bool _busy = false;
  bool _showPassword = false;
  String? _resetToken;
  int _resendSecondsLeft = 0;
  Timer? _resendTimer;

  String get _trimmedEmail => _email.text.trim();

  @override
  void dispose() {
    _resendTimer?.cancel();
    if (widget.api == null) _api.close();
    _email.dispose();
    _code.dispose();
    _password.dispose();
    _confirmation.dispose();
    super.dispose();
  }

  Future<void> _sendCode() async {
    if (_busy || !RegistrationRules.isEmailValid(_trimmedEmail)) return;
    await _run(() async {
      try {
        await _api.requestCode(_trimmedEmail);
        _startResendTimer(resendDelaySeconds);
      } on PasswordResetException catch (error) {
        // A code went out less than 2 minutes ago: it still works, go enter it.
        if (error.code != PasswordResetErrorCode.resendTooSoon) rethrow;
        _startResendTimer(error.retryAfterSeconds ?? resendDelaySeconds);
      }
      _code.clear();
      _step = ForgotPasswordStep.code;
    });
  }

  Future<void> _resendCode() async {
    if (_busy || _resendSecondsLeft > 0) return;
    final sent = await _run(() async {
      try {
        await _api.requestCode(_trimmedEmail);
      } on PasswordResetException catch (error) {
        if (error.code == PasswordResetErrorCode.resendTooSoon) {
          _startResendTimer(error.retryAfterSeconds ?? resendDelaySeconds);
        }
        rethrow;
      }
      _code.clear();
      _startResendTimer(resendDelaySeconds);
    });
    if (sent && mounted) {
      await showPixelAlert<void>(
        context,
        message: AppLocalizations.of(context).passwordResetCodeResent,
        type: PixelAlertType.success,
      );
    }
  }

  /// A refused code keeps the user on this step: the reset form only opens
  /// for a verified code.
  Future<void> _verifyCode() async {
    if (_busy || !_codePattern.hasMatch(_code.text)) return;
    await _run(() async {
      _resetToken = await _api.verifyCode(_trimmedEmail, _code.text);
      _stopResendTimer();
      _step = ForgotPasswordStep.password;
    });
  }

  Future<void> _resetPassword() async {
    final token = _resetToken;
    if (_busy || token == null || !_canSubmitPassword) return;
    final done = await _run(() async {
      try {
        await _api.resetPassword(token, _password.text);
      } on PasswordResetException catch (error) {
        // The verified code is spent and its token refused: start over.
        if (error.code == PasswordResetErrorCode.invalidResetToken) _restart();
        rethrow;
      }
    });
    if (done && mounted) Navigator.of(context).pop(true);
  }

  bool get _canSubmitPassword =>
      RegistrationRules.isPasswordValid(_password.text) &&
      _confirmation.text == _password.text;

  void _restart() {
    _stopResendTimer();
    _resetToken = null;
    _code.clear();
    _password.clear();
    _confirmation.clear();
    _step = ForgotPasswordStep.email;
  }

  /// Runs one request with the page locked, showing a refusal as an alert.
  /// Returns whether it succeeded.
  Future<bool> _run(Future<void> Function() action) async {
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    PasswordResetException? failure;
    try {
      await action();
    } on PasswordResetException catch (error) {
      failure = error;
    }
    if (!mounted) return false;
    setState(() => _busy = false);
    if (failure != null) {
      await showPixelAlert<void>(context, message: _message(failure.code));
    }
    return failure == null;
  }

  void _startResendTimer(int seconds) {
    _resendTimer?.cancel();
    _resendSecondsLeft = seconds;
    _resendTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return timer.cancel();
      setState(() => _resendSecondsLeft--);
      if (_resendSecondsLeft <= 0) _stopResendTimer();
    });
  }

  void _stopResendTimer() {
    _resendTimer?.cancel();
    _resendTimer = null;
    _resendSecondsLeft = 0;
  }

  String _message(PasswordResetErrorCode code) {
    final l10n = AppLocalizations.of(context);
    return switch (code) {
      PasswordResetErrorCode.resendTooSoon => l10n.passwordResetResendTooSoon,
      PasswordResetErrorCode.invalidCode => l10n.passwordResetInvalidCode,
      PasswordResetErrorCode.expiredCode => l10n.passwordResetExpiredCode,
      PasswordResetErrorCode.tooManyAttempts =>
        l10n.passwordResetTooManyAttempts,
      PasswordResetErrorCode.invalidResetToken =>
        l10n.passwordResetInvalidResetToken,
      PasswordResetErrorCode.weakPassword => l10n.errorInvalidPassword,
      PasswordResetErrorCode.unreachable => l10n.errorNetworkError,
      PasswordResetErrorCode.failed => l10n.errorGeneric,
    };
  }

  String get _countdown {
    final minutes = _resendSecondsLeft ~/ 60;
    final seconds = (_resendSecondsLeft % 60).toString().padLeft(2, '0');
    return '$minutes:$seconds';
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return AuthPageScaffold(
      title: l10n.passwordResetTitle,
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ...switch (_step) {
              ForgotPasswordStep.email => _emailStep(l10n),
              ForgotPasswordStep.code => _codeStep(l10n),
              ForgotPasswordStep.password => _passwordStep(l10n),
            },
            if (_busy) ...[
              const SizedBox(height: 16),
              const Center(child: CircularProgressIndicator()),
            ],
          ],
        ),
      ),
    );
  }

  Widget _intro(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 20),
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: const TextStyle(color: Colors.white70, height: 1.4),
    ),
  );

  List<Widget> _emailStep(AppLocalizations l10n) => [
    _intro(l10n.passwordResetEmailIntro),
    TextField(
      key: const ValueKey('forgot-email'),
      inputFormatters: RegistrationRules.noWhitespaceInput,
      controller: _email,
      style: AuthVisuals.input,
      enabled: !_busy,
      autocorrect: false,
      keyboardType: TextInputType.emailAddress,
      autofillHints: const [AutofillHints.email],
      textInputAction: TextInputAction.done,
      maxLength: 254,
      onChanged: (_) => setState(() {}),
      onSubmitted: (_) => _sendCode(),
      decoration: InputDecoration(hintText: l10n.emailHint, counterText: ''),
    ),
    const SizedBox(height: 30),
    AuthSubmitButton(
      buttonKey: const ValueKey('forgot-send-button'),
      onPressed: _busy || !RegistrationRules.isEmailValid(_trimmedEmail)
          ? null
          : _sendCode,
      label: l10n.passwordResetSendCode,
    ),
  ];

  List<Widget> _codeStep(AppLocalizations l10n) => [
    _intro(l10n.passwordResetCodeIntro(_trimmedEmail)),
    Center(
      child: SizedBox(
        width: 240,
        child: TextField(
          key: const ValueKey('forgot-code'),
          controller: _code,
          style: AuthVisuals.input.copyWith(letterSpacing: 8),
          textAlign: TextAlign.center,
          enabled: !_busy,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          autofillHints: const [AutofillHints.oneTimeCode],
          textInputAction: TextInputAction.done,
          maxLength: 6,
          onChanged: (_) => setState(() {}),
          onSubmitted: (_) => _verifyCode(),
          decoration: InputDecoration(
            hintText: l10n.passwordResetCodeHint,
            hintStyle: const TextStyle(letterSpacing: 0, fontSize: 15),
            counterText: '',
          ),
        ),
      ),
    ),
    const SizedBox(height: 30),
    AuthSubmitButton(
      buttonKey: const ValueKey('forgot-verify-button'),
      onPressed: _busy || !_codePattern.hasMatch(_code.text)
          ? null
          : _verifyCode,
      label: l10n.passwordResetVerify,
    ),
    const SizedBox(height: 12),
    // Side by side even on a phone: each link shrinks rather than wraps.
    Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Flexible(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: TextButton(
              key: const ValueKey('forgot-resend-button'),
              style: _compactLink,
              onPressed: _busy || _resendSecondsLeft > 0 ? null : _resendCode,
              child: Text(
                _resendSecondsLeft > 0
                    ? l10n.passwordResetResendIn(_countdown)
                    : l10n.passwordResetResend,
              ),
            ),
          ),
        ),
        Flexible(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: TextButton(
              key: const ValueKey('forgot-change-email-button'),
              style: _compactLink,
              onPressed: _busy ? null : () => setState(_restart),
              child: Text(l10n.passwordResetChangeEmail),
            ),
          ),
        ),
      ],
    ),
  ];

  List<Widget> _passwordStep(AppLocalizations l10n) => [
    _intro(l10n.passwordResetPasswordIntro),
    TextField(
      key: const ValueKey('forgot-password'),
      inputFormatters: RegistrationRules.noWhitespaceInput,
      controller: _password,
      style: AuthVisuals.input,
      enabled: !_busy,
      obscureText: !_showPassword,
      autocorrect: false,
      enableSuggestions: false,
      autofillHints: const [AutofillHints.newPassword],
      textInputAction: TextInputAction.next,
      maxLength: 72,
      onChanged: (_) => setState(() {}),
      decoration: InputDecoration(
        hintText: l10n.passwordResetNewPasswordHint,
        counterText: '',
        suffixIcon: IconButton(
          tooltip: _showPassword
              ? l10n.hidePasswordTooltip
              : l10n.showPasswordTooltip,
          onPressed: _busy
              ? null
              : () => setState(() => _showPassword = !_showPassword),
          icon: Icon(_showPassword ? Icons.visibility_off : Icons.visibility),
        ),
      ),
    ),
    const SizedBox(height: 12),
    AuthPasswordRules(password: _password.text),
    const SizedBox(height: 20),
    TextField(
      key: const ValueKey('forgot-confirmation'),
      inputFormatters: RegistrationRules.noWhitespaceInput,
      controller: _confirmation,
      style: AuthVisuals.input,
      enabled: !_busy,
      obscureText: !_showPassword,
      autocorrect: false,
      enableSuggestions: false,
      textInputAction: TextInputAction.done,
      maxLength: 72,
      onChanged: (_) => setState(() {}),
      onSubmitted: (_) => _resetPassword(),
      decoration: InputDecoration(
        hintText: l10n.confirmPasswordHint,
        counterText: '',
        errorText:
            _confirmation.text.isNotEmpty &&
                _confirmation.text != _password.text
            ? l10n.errorPasswordMismatch
            : null,
      ),
    ),
    const SizedBox(height: 30),
    AuthSubmitButton(
      buttonKey: const ValueKey('forgot-submit-button'),
      onPressed: _busy || !_canSubmitPassword ? null : _resetPassword,
      label: l10n.passwordResetSubmit,
    ),
  ];
}
