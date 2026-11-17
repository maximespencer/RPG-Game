import 'dart:async';

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/locale/app_locale.dart';
import '../../shared/locale/app_locale_scope.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../auth/auth_avatar_picker.dart';
import '../auth/auth_password_rules.dart';
import '../auth/auth_scope.dart';
import '../auth/auth_visuals.dart';
import '../auth/avatar_selection.dart';
import '../auth/registration_rules.dart';
import '../auth/user_profile.dart';
import '../boutique/boutique_catalog.dart';
import '../boutique/boutique_item.dart';
import '../boutique/name_effect_text.dart';
import '../tutorial/tutorial_controller.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import '../wallet/wallet_scope.dart';
import 'delete_account_dialog.dart';
import 'user_statistics_service.dart';

/// Which section of [AccountPage] opens first. Mirrors the heavy client's
/// AccountTab: the username/avatar leads here on Profile, the settings gear
/// on Preferences.
enum AccountTab { profile, statistics, security, preferences, account }

/// What the tutorial lights up on each tab: the whole of what it holds.
TutorialSpot _tutorialSpotOf(AccountTab tab) => switch (tab) {
  AccountTab.profile => TutorialSpot.accountProfile,
  AccountTab.statistics => TutorialSpot.accountStatistics,
  AccountTab.security => TutorialSpot.accountSecurity,
  AccountTab.preferences => TutorialSpot.accountPreferences,
  AccountTab.account => TutorialSpot.accountManagement,
};

/// The tab the tutorial's [spot] is on, or null for one off this page.
AccountTab? _tabOfTutorialSpot(TutorialSpot? spot) => switch (spot) {
  TutorialSpot.accountProfile => AccountTab.profile,
  TutorialSpot.accountStatistics => AccountTab.statistics,
  TutorialSpot.accountSecurity => AccountTab.security,
  TutorialSpot.accountPreferences ||
  TutorialSpot.tutorialRestart => AccountTab.preferences,
  TutorialSpot.accountManagement => AccountTab.account,
  _ => null,
};

/// Why the username field's inline message is showing, resolved to actual
/// text only at render time (see [_ProfileTab]) - like heavy's `usernameError`
/// key piped through `| translate`, so switching the app's language updates
/// an already-shown message immediately, with no need to click anything again.
enum _UsernameIssue { invalidFormat, taken, checkFailed }

/// Same idea as [_UsernameIssue], for the email field.
enum _EmailIssue { invalidFormat, taken, checkFailed }

/// Same translucent fill/border as [AuthAvatarPicker]'s "Change avatar"
/// button (and the heavy client's own inputs/theme options): every field
/// and option tile on this page shares this one look.
const _fieldFill = Color(0x14FFFFFF);
const _fieldBorder = Color(0x66636463);

/// Replicates the heavy client's /account page: a single tabbed page for
/// profile, security, preferences (theme/language) and account management
/// (logout, delete account), reached from the home page's username or gear
/// icon.
class AccountPage extends StatefulWidget {
  const AccountPage({
    this.initialTab = AccountTab.profile,
    this.statisticsService,
    super.key,
  });

  final AccountTab initialTab;
  final UserStatisticsService? statisticsService;

  @override
  State<AccountPage> createState() => _AccountPageState();
}

class _AccountPageState extends State<AccountPage> {
  late AccountTab _activeTab = widget.initialTab;
  late final UserStatisticsService _statisticsService =
      widget.statisticsService ?? UserStatisticsService();
  late final bool _ownsStatisticsService = widget.statisticsService == null;
  bool _prefilled = false;

  List<UserGameModeStatistics>? _statistics;
  bool _loadingStatistics = false;
  bool _statisticsLoadFailed = false;

  final _username = TextEditingController();
  _UsernameIssue? _usernameIssue;
  bool _savingUsername = false;

  final _email = TextEditingController();
  _EmailIssue? _emailIssue;
  bool _savingEmail = false;

  AvatarSelection? _pendingAvatar;
  bool _savingAvatar = false;

  final _newPassword = TextEditingController();
  final _confirmNewPassword = TextEditingController();
  bool _showNewPassword = false;
  bool _showConfirmNewPassword = false;
  bool _savingPassword = false;

  bool _isDeleting = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // The tutorial walks through the tabs on this one page, one per step.
    final tutorialSpot = TutorialScope.maybeOf(context)?.step?.spot;
    if (_tabOfTutorialSpot(tutorialSpot) case final tab?
        when tab != _activeTab) {
      _selectTab(tab);
    }
    if (!_prefilled) {
      _prefilled = true;
      final user = AuthScope.of(context).user;
      if (user != null) {
        _username.text = user.username;
        _email.text = user.email ?? '';
      }
      if (_activeTab == AccountTab.statistics) _loadStatistics();
    }
  }

  @override
  void dispose() {
    _username.dispose();
    _email.dispose();
    _newPassword.dispose();
    _confirmNewPassword.dispose();
    if (_ownsStatisticsService) _statisticsService.dispose();
    super.dispose();
  }

  void _selectTab(AccountTab tab) {
    setState(() => _activeTab = tab);
    if (tab == AccountTab.statistics) _loadStatistics();
  }

  Future<void> _loadStatistics({bool force = false}) async {
    if (_loadingStatistics || (!force && _statistics != null)) return;
    setState(() {
      _loadingStatistics = true;
      _statisticsLoadFailed = false;
    });
    try {
      final statistics = await _statisticsService.fetchStatistics();
      if (!mounted) return;
      setState(() => _statistics = statistics);
    } catch (_) {
      if (!mounted) return;
      setState(() => _statisticsLoadFailed = true);
    } finally {
      if (mounted) setState(() => _loadingStatistics = false);
    }
  }

  Future<void> _showResult(bool success) => showPixelAlert(
    context,
    message: success
        ? AppLocalizations.of(context).profileUpdateSuccessMessage
        : AppLocalizations.of(context).errorGeneric,
    type: success ? PixelAlertType.success : PixelAlertType.error,
  );

  void _onUsernameChanged(String value) {
    setState(() => _usernameIssue = null);
  }

  bool get _isUsernameSaveDisabled {
    final user = AuthScope.of(context).user;
    if (user == null) return true;
    return _savingUsername || _username.text == user.username;
  }

  Future<void> _saveUsername() async {
    if (_isUsernameSaveDisabled) return;
    final auth = AuthScope.of(context);
    final value = _username.text;
    if (!RegistrationRules.isUsernameValid(value)) {
      setState(() => _usernameIssue = _UsernameIssue.invalidFormat);
      return;
    }
    setState(() => _savingUsername = true);
    // Only clicking Save ever triggers the availability check, and only its
    // result (not the attempt itself) can reveal a message - same as heavy.
    try {
      final available = await auth.checkUsernameAvailable(value);
      if (!mounted) return;
      if (!available) {
        setState(() {
          _usernameIssue = _UsernameIssue.taken;
          _savingUsername = false;
        });
        return;
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _usernameIssue = _UsernameIssue.checkFailed;
        _savingUsername = false;
      });
      return;
    }
    final ok = await auth.updateUsername(value);
    if (!mounted) return;
    setState(() => _savingUsername = false);
    await _showResult(ok);
  }

  void _onEmailChanged(String value) {
    setState(() => _emailIssue = null);
  }

  bool get _isEmailSaveDisabled {
    final user = AuthScope.of(context).user;
    if (user == null) return true;
    return _savingEmail || _email.text == (user.email ?? '');
  }

  Future<void> _saveEmail() async {
    if (_isEmailSaveDisabled) return;
    final auth = AuthScope.of(context);
    final value = _email.text;
    if (!RegistrationRules.isEmailValid(value)) {
      setState(() => _emailIssue = _EmailIssue.invalidFormat);
      return;
    }
    setState(() => _savingEmail = true);
    try {
      final available = await auth.checkEmailAvailable(value);
      if (!mounted) return;
      if (!available) {
        setState(() {
          _emailIssue = _EmailIssue.taken;
          _savingEmail = false;
        });
        return;
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _emailIssue = _EmailIssue.checkFailed;
        _savingEmail = false;
      });
      return;
    }
    final ok = await auth.updateEmail(value);
    if (!mounted) return;
    setState(() => _savingEmail = false);
    await _showResult(ok);
  }

  bool get _isAvatarSaveDisabled {
    final pending = _pendingAvatar;
    final user = AuthScope.of(context).user;
    if (pending == null || user == null || _savingAvatar) return true;
    return switch (pending) {
      PredefinedAvatar(:final path) =>
        path == user.avatar && user.customAvatarPath == null,
      CapturedAvatar() => false,
    };
  }

  Future<void> _saveAvatar() async {
    final pending = _pendingAvatar;
    if (pending == null || _isAvatarSaveDisabled) return;
    setState(() => _savingAvatar = true);
    final ok = await AuthScope.of(context).updateAvatar(pending);
    if (!mounted) return;
    setState(() {
      _savingAvatar = false;
      if (ok) _pendingAvatar = null;
    });
    await _showResult(ok);
  }

  bool get _isNewPasswordValid =>
      RegistrationRules.isPasswordValid(_newPassword.text);

  bool get _isPasswordSaveDisabled =>
      _savingPassword ||
      !_isNewPasswordValid ||
      _confirmNewPassword.text != _newPassword.text;

  Future<void> _savePassword() async {
    if (_isPasswordSaveDisabled) return;
    setState(() => _savingPassword = true);
    final ok = await AuthScope.of(context).updatePassword(_newPassword.text);
    if (!mounted) return;
    setState(() {
      _savingPassword = false;
      if (ok) {
        _newPassword.clear();
        _confirmNewPassword.clear();
      }
    });
    await _showResult(ok);
  }

  Future<void> _confirmDeleteAccount() async {
    final confirmed = await showDeleteAccountDialog(context);
    if (!confirmed || !mounted) return;
    setState(() => _isDeleting = true);
    final ok = await AuthScope.of(context).deleteAccount();
    if (!mounted) return;
    setState(() => _isDeleting = false);
    // On success, AuthState has already reset the whole navigation stack
    // back to the welcome page (see AuthState.deleteAccount) - this page is
    // gone by the time we would show anything here. Only a failure is ours
    // to report.
    if (!ok) await _showResult(false);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final auth = AuthScope.of(context);
    return GameSelectionScaffold(
      title: l10n.accountTitle,
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 900),
          child: Column(
            children: [
              _TabStrip(active: _activeTab, onSelected: _selectTab),
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: switch (_activeTab) {
                    AccountTab.profile => _ProfileTab(
                      usernameController: _username,
                      usernameIssue: _usernameIssue,
                      onUsernameChanged: _onUsernameChanged,
                      isUsernameSaveDisabled: _isUsernameSaveDisabled,
                      onSaveUsername: _saveUsername,
                      emailController: _email,
                      emailIssue: _emailIssue,
                      onEmailChanged: _onEmailChanged,
                      isEmailSaveDisabled: _isEmailSaveDisabled,
                      onSaveEmail: _saveEmail,
                      pendingAvatar: _pendingAvatar,
                      onAvatarChanged: (value) =>
                          setState(() => _pendingAvatar = value),
                      isAvatarSaveDisabled: _isAvatarSaveDisabled,
                      onSaveAvatar: _saveAvatar,
                      onShowResult: _showResult,
                    ),
                    AccountTab.statistics => _StatisticsTab(
                      statistics: _statistics,
                      isLoading: _loadingStatistics,
                      loadFailed: _statisticsLoadFailed,
                      onRetry: () => _loadStatistics(force: true),
                    ),
                    AccountTab.security => _SecurityTab(
                      newPasswordController: _newPassword,
                      confirmPasswordController: _confirmNewPassword,
                      showNewPassword: _showNewPassword,
                      showConfirmPassword: _showConfirmNewPassword,
                      onToggleShowNewPassword: () =>
                          setState(() => _showNewPassword = !_showNewPassword),
                      onToggleShowConfirmPassword: () => setState(
                        () =>
                            _showConfirmNewPassword = !_showConfirmNewPassword,
                      ),
                      onChanged: () => setState(() {}),
                      isSaveDisabled: _isPasswordSaveDisabled,
                      onSave: _savePassword,
                    ),
                    AccountTab.preferences => _PreferencesTab(
                      onShowResult: _showResult,
                    ),
                    AccountTab.account => _AccountManagementTab(
                      isDeleting: _isDeleting,
                      onLogout: auth.logout,
                      onDeleteAccount: _confirmDeleteAccount,
                    ),
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TabStrip extends StatelessWidget {
  const _TabStrip({required this.active, required this.onSelected});

  final AccountTab active;
  final ValueChanged<AccountTab> onSelected;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    final tabs = [
      (AccountTab.profile, l10n.accountTabProfile),
      (AccountTab.statistics, l10n.accountTabStatistics),
      (AccountTab.security, l10n.accountTabSecurity),
      (AccountTab.preferences, l10n.accountTabPreferences),
      (AccountTab.account, l10n.accountTabAccount),
    ];
    return LayoutBuilder(
      builder: (context, constraints) {
        const gap = 10.0;
        const minimumTabWidth = 112.0;
        const horizontalPadding = 32.0;
        final availableTabWidth =
            (constraints.maxWidth -
                horizontalPadding -
                gap * (tabs.length - 1)) /
            tabs.length;
        final tabWidth = availableTabWidth < minimumTabWidth
            ? minimumTabWidth
            : availableTabWidth;

        return SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minWidth: constraints.maxWidth - horizontalPadding,
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var index = 0; index < tabs.length; index++) ...[
                  SizedBox(
                    width: tabWidth,
                    child: TutorialTarget(
                      spot: _tutorialSpotOf(tabs[index].$1),
                      child: _TabButton(
                        key: ValueKey('account-tab-${tabs[index].$1.name}'),
                        label: tabs[index].$2,
                        selected: tabs[index].$1 == active,
                        palette: palette,
                        onTap: () => onSelected(tabs[index].$1),
                      ),
                    ),
                  ),
                  if (index < tabs.length - 1) const SizedBox(width: gap),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    super.key,
    required this.label,
    required this.selected,
    required this.palette,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final AppPalette palette;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final shift = selected ? 1.5 : 0.0;
    return Padding(
      padding: EdgeInsets.only(top: shift, left: shift),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: selected
              ? AppPalette.of(context).action
              : palette.panelFill(0.6),
          border: Border.all(color: AppPalette.of(context).outline, width: 3),
          boxShadow: [
            BoxShadow(
              color: Colors.black,
              offset: Offset(3 - shift, 3 - shift),
            ),
          ],
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              child: Text(
                label,
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: selected ? Colors.white : palette.onBackgroundMuted,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Text(
      text,
      style: TextStyle(
        color: AppPalette.of(context).onBackground,
        fontWeight: FontWeight.bold,
        fontSize: 18,
      ),
    ),
  );
}

/// A distinct card for one logical group of fields, mirroring the heavy
/// client's `.account-section`: a glass panel with a soft drop shadow,
/// instead of fields floating directly on the page background.
class _AccountSection extends StatelessWidget {
  const _AccountSection({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: palette.panelFill(),
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: palette.panelStroke(0.4), width: 2),
        boxShadow: const [
          BoxShadow(
            color: Color(0x66000000),
            blurRadius: 20,
            offset: Offset(0, 4),
          ),
        ],
      ),
      child: child,
    );
  }
}

class _ProfileTab extends StatelessWidget {
  const _ProfileTab({
    required this.usernameController,
    required this.usernameIssue,
    required this.onUsernameChanged,
    required this.isUsernameSaveDisabled,
    required this.onSaveUsername,
    required this.emailController,
    required this.emailIssue,
    required this.onEmailChanged,
    required this.isEmailSaveDisabled,
    required this.onSaveEmail,
    required this.pendingAvatar,
    required this.onAvatarChanged,
    required this.isAvatarSaveDisabled,
    required this.onSaveAvatar,
    required this.onShowResult,
  });

  final TextEditingController usernameController;
  final _UsernameIssue? usernameIssue;
  final ValueChanged<String> onUsernameChanged;
  final bool isUsernameSaveDisabled;
  final VoidCallback onSaveUsername;
  final TextEditingController emailController;
  final _EmailIssue? emailIssue;
  final ValueChanged<String> onEmailChanged;
  final bool isEmailSaveDisabled;
  final VoidCallback onSaveEmail;
  final AvatarSelection? pendingAvatar;
  final ValueChanged<AvatarSelection> onAvatarChanged;
  final bool isAvatarSaveDisabled;
  final VoidCallback onSaveAvatar;
  final Future<void> Function(bool success) onShowResult;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final auth = AuthScope.of(context);
    final wallet = WalletScope.maybeOf(context);
    // AuthVisuals.input is hardcoded white, for the auth pages' always-dark
    // card. This page follows the account's own light/dark choice, so its
    // fields need theme-aware text instead (white-on-white in light mode).
    final inputStyle = AuthVisuals.input.copyWith(
      color: AppPalette.of(context).onBackground,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _AccountSection(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SectionLabel(l10n.usernameLabel),
              TextField(
                key: const ValueKey('account-username-field'),
                controller: usernameController,
                style: inputStyle,
                maxLength: 15,
                inputFormatters: RegistrationRules.noWhitespaceInput,
                onChanged: onUsernameChanged,
                onSubmitted: (_) => onSaveUsername(),
                decoration: InputDecoration(
                  filled: true,
                  fillColor: AppPalette.of(context).isOrbital
                      ? AppPalette.of(context).surfaceBright
                      : _fieldFill,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                    borderSide: const BorderSide(color: _fieldBorder, width: 2),
                  ),
                  counterText: '',
                ),
              ),
              // under the field (e.g. "this username is already taken"),
              // not a popup or an icon you have to tap to read. Resolved
              // fresh from l10n right here (not a string stored earlier at
              // check time), so switching the app's language updates an
              // already-shown message immediately, like heavy's own
              // `usernameError | translate`.
              if (usernameIssue != null)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(
                    switch (usernameIssue!) {
                      _UsernameIssue.invalidFormat =>
                        l10n.invalidUsernameFeedback,
                      _UsernameIssue.taken => l10n.usernameTakenFeedback,
                      _UsernameIssue.checkFailed =>
                        l10n.checkUnavailableFeedback,
                    },
                    key: const ValueKey('account-username-availability'),
                    style: const TextStyle(
                      color: AuthVisuals.pink,
                      fontSize: 13,
                    ),
                  ),
                ),
              const SizedBox(height: 12),
              _SaveButton(
                buttonKey: const ValueKey('account-save-username'),
                onPressed: isUsernameSaveDisabled ? null : onSaveUsername,
                label: l10n.saveButton,
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        _AccountSection(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SectionLabel(l10n.emailLabel),
              TextField(
                key: const ValueKey('account-email-field'),
                controller: emailController,
                style: inputStyle,
                maxLength: 254,
                keyboardType: TextInputType.emailAddress,
                inputFormatters: RegistrationRules.noWhitespaceInput,
                onChanged: onEmailChanged,
                onSubmitted: (_) => onSaveEmail(),
                decoration: InputDecoration(
                  filled: true,
                  fillColor: AppPalette.of(context).isOrbital
                      ? AppPalette.of(context).surfaceBright
                      : _fieldFill,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                    borderSide: const BorderSide(color: _fieldBorder, width: 2),
                  ),
                  counterText: '',
                ),
              ),
              if (emailIssue != null)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(
                    switch (emailIssue!) {
                      _EmailIssue.invalidFormat => l10n.invalidEmailFeedback,
                      _EmailIssue.taken => l10n.emailTakenFeedback,
                      _EmailIssue.checkFailed => l10n.checkUnavailableFeedback,
                    },
                    key: const ValueKey('account-email-availability'),
                    style: const TextStyle(
                      color: AuthVisuals.pink,
                      fontSize: 13,
                    ),
                  ),
                ),
              const SizedBox(height: 12),
              _SaveButton(
                buttonKey: const ValueKey('account-save-email'),
                onPressed: isEmailSaveDisabled ? null : onSaveEmail,
                label: l10n.saveButton,
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        _AccountSection(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SectionLabel(l10n.avatarLabel),
              AuthAvatarPicker(
                value: pendingAvatar ?? _currentAvatarSelection(auth.user),
                enabled: true,
                onChanged: onAvatarChanged,
                // The boutique's exclusive avatars, once bought.
                canUse: (path) => wallet?.canUseProfileAvatar(path) ?? true,
              ),
              const SizedBox(height: 12),
              _SaveButton(
                buttonKey: const ValueKey('account-save-avatar'),
                onPressed: isAvatarSaveDisabled ? null : onSaveAvatar,
                label: l10n.saveButton,
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        _nameColorSection(context),
      ],
    );
  }

  // The default color and each color bought in the boutique.
  Widget _nameColorSection(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final auth = AuthScope.of(context);
    final wallet = WalletScope.maybeOf(context);
    final current = auth.user?.nameColor;
    final owned = boutiqueCatalog.where(
      (item) =>
          item.type == BoutiqueItemType.nameColor &&
          (wallet?.isOwned(item.id) ?? false),
    );

    Future<void> select(String? nameColor) async {
      // Same guard as the theme: Enter on the result alert re-taps the tile.
      if (nameColor == current) return;
      final ok = await auth.updateNameColor(nameColor);
      if (context.mounted) await onShowResult(ok);
    }

    return _AccountSection(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _SectionLabel(l10n.nameColorSectionLabel),
          _OptionTile(
            key: const ValueKey('name-color-option-default'),
            label: l10n.nameColorDefault,
            selected: current == null,
            onSelected: () => select(null),
          ),
          for (final item in owned)
            _OptionTile(
              key: ValueKey('name-color-option-${item.id}'),
              label: item.name,
              nameColorId: item.id,
              selected: current == item.id,
              onSelected: () => select(item.id),
            ),
          if (owned.isEmpty)
            Text(
              l10n.nameColorHint,
              style: TextStyle(color: AppPalette.of(context).onBackgroundMuted),
            ),
        ],
      ),
    );
  }

  AvatarSelection? _currentAvatarSelection(UserProfile? user) {
    if (user == null) return null;
    return PredefinedAvatar(user.displayAvatar);
  }
}

class _StatisticsTab extends StatelessWidget {
  const _StatisticsTab({
    required this.statistics,
    required this.isLoading,
    required this.loadFailed,
    required this.onRetry,
  });

  final List<UserGameModeStatistics>? statistics;
  final bool isLoading;
  final bool loadFailed;
  final VoidCallback onRetry;

  UserGameModeStatistics _forMode(String mode) =>
      statistics?.where((entry) => entry.mode == mode).firstOrNull ??
      UserGameModeStatistics(
        mode: mode,
        gamesPlayed: 0,
        gamesWon: 0,
        averageGameLengthSeconds: 0,
      );

  String _formatDuration(int totalSeconds) {
    final safeSeconds = totalSeconds < 0 ? 0 : totalSeconds;
    final hours = safeSeconds ~/ 3600;
    final minutes = (safeSeconds % 3600) ~/ 60;
    final seconds = safeSeconds % 60;
    return [
      hours,
      minutes,
      seconds,
    ].map((part) => part.toString().padLeft(2, '0')).join(':');
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return _AccountSection(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _SectionLabel(l10n.statisticsTitle),
          Text(
            l10n.statisticsDescription,
            style: TextStyle(
              color: AppPalette.of(context).onBackgroundMuted,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 20),
          if (isLoading)
            SizedBox(
              height: 160,
              child: Center(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const SizedBox.square(
                      dimension: 22,
                      child: CircularProgressIndicator(strokeWidth: 3),
                    ),
                    const SizedBox(width: 12),
                    Text(
                      l10n.statisticsLoading,
                      style: TextStyle(
                        color: AppPalette.of(context).onBackgroundMuted,
                      ),
                    ),
                  ],
                ),
              ),
            )
          else if (loadFailed)
            SizedBox(
              height: 160,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    l10n.statisticsError,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppPalette.of(context).onBackgroundMuted,
                    ),
                  ),
                  const SizedBox(height: 16),
                  _SaveButton(
                    buttonKey: const ValueKey('statistics-retry'),
                    onPressed: onRetry,
                    label: l10n.statisticsRetry,
                  ),
                ],
              ),
            )
          else
            LayoutBuilder(
              builder: (context, constraints) {
                final cards = [
                  _StatisticsModeCard(
                    title: l10n.statisticsClassic,
                    statistics: _forMode('classic'),
                    formatDuration: _formatDuration,
                  ),
                  _StatisticsModeCard(
                    title: l10n.statisticsCtf,
                    statistics: _forMode('ctf'),
                    formatDuration: _formatDuration,
                  ),
                ];
                if (constraints.maxWidth < 500) {
                  return Column(
                    children: [
                      cards.first,
                      const SizedBox(height: 16),
                      cards.last,
                    ],
                  );
                }
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: cards.first),
                    const SizedBox(width: 16),
                    Expanded(child: cards.last),
                  ],
                );
              },
            ),
        ],
      ),
    );
  }
}

class _StatisticsModeCard extends StatelessWidget {
  const _StatisticsModeCard({
    required this.title,
    required this.statistics,
    required this.formatDuration,
  });

  final String title;
  final UserGameModeStatistics statistics;
  final String Function(int) formatDuration;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppPalette.of(context).isOrbital
            ? AppPalette.of(context).surfaceBright
            : _fieldFill,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: _fieldBorder, width: 2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            title,
            style: TextStyle(
              color: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).primary
                  : AppTheme.accentCool,
              fontWeight: FontWeight.bold,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 12),
          _StatisticRow(
            label: l10n.statisticsGamesPlayed,
            value: statistics.gamesPlayed.toString(),
          ),
          _StatisticRow(
            label: l10n.statisticsGamesWon,
            value: statistics.gamesWon.toString(),
          ),
          _StatisticRow(
            label: l10n.statisticsAverageDuration,
            value: formatDuration(statistics.averageGameLengthSeconds),
          ),
        ],
      ),
    );
  }
}

class _StatisticRow extends StatelessWidget {
  const _StatisticRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 10),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Color(0x4D636463))),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(color: palette.onBackgroundMuted),
            ),
          ),
          const SizedBox(width: 12),
          Text(
            value,
            textAlign: TextAlign.right,
            style: TextStyle(
              color: palette.onBackground,
              fontWeight: FontWeight.bold,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}

class _SecurityTab extends StatelessWidget {
  const _SecurityTab({
    required this.newPasswordController,
    required this.confirmPasswordController,
    required this.showNewPassword,
    required this.showConfirmPassword,
    required this.onToggleShowNewPassword,
    required this.onToggleShowConfirmPassword,
    required this.onChanged,
    required this.isSaveDisabled,
    required this.onSave,
  });

  final TextEditingController newPasswordController;
  final TextEditingController confirmPasswordController;
  final bool showNewPassword;
  final bool showConfirmPassword;
  final VoidCallback onToggleShowNewPassword;
  final VoidCallback onToggleShowConfirmPassword;
  final VoidCallback onChanged;
  final bool isSaveDisabled;
  final VoidCallback onSave;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final inputStyle = AuthVisuals.input.copyWith(
      color: AppPalette.of(context).onBackground,
    );
    return _AccountSection(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _SectionLabel(l10n.passwordLabel),
          TextField(
            key: const ValueKey('account-new-password-field'),
            controller: newPasswordController,
            inputFormatters: RegistrationRules.noWhitespaceInput,
            onChanged: (_) => onChanged(),
            style: inputStyle,
            obscureText: !showNewPassword,
            maxLength: 72,
            autocorrect: false,
            enableSuggestions: false,
            onSubmitted: (_) => onSave(),
            decoration: InputDecoration(
              filled: true,
              fillColor: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).surfaceBright
                  : _fieldFill,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: _fieldBorder, width: 2),
              ),
              hintText: l10n.newPasswordHint,
              hintStyle: TextStyle(
                color: AppPalette.of(context).isOrbital
                    ? AppPalette.of(context).onBackgroundMuted
                    : Colors.white70,
              ),
              counterText: '',
              suffixIcon: IconButton(
                tooltip: showNewPassword
                    ? l10n.hidePasswordTooltip
                    : l10n.showPasswordTooltip,
                onPressed: onToggleShowNewPassword,
                icon: Icon(
                  showNewPassword ? Icons.visibility_off : Icons.visibility,
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
          AuthPasswordRules(password: newPasswordController.text),
          const SizedBox(height: 20),
          _SectionLabel(l10n.confirmPasswordLabel),
          TextField(
            key: const ValueKey('account-confirm-password-field'),
            controller: confirmPasswordController,
            inputFormatters: RegistrationRules.noWhitespaceInput,
            onChanged: (_) => onChanged(),
            style: inputStyle,
            obscureText: !showConfirmPassword,
            maxLength: 72,
            autocorrect: false,
            enableSuggestions: false,
            onSubmitted: (_) => onSave(),
            decoration: InputDecoration(
              filled: true,
              fillColor: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).surfaceBright
                  : _fieldFill,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: _fieldBorder, width: 2),
              ),
              hintText: l10n.confirmNewPasswordHint,
              hintStyle: TextStyle(
                color: AppPalette.of(context).isOrbital
                    ? AppPalette.of(context).onBackgroundMuted
                    : Colors.white70,
              ),
              counterText: '',
              suffixIcon: IconButton(
                tooltip: showConfirmPassword
                    ? l10n.hideConfirmationTooltip
                    : l10n.showConfirmationTooltip,
                onPressed: onToggleShowConfirmPassword,
                icon: Icon(
                  showConfirmPassword ? Icons.visibility_off : Icons.visibility,
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          _SaveButton(
            buttonKey: const ValueKey('account-save-password'),
            onPressed: isSaveDisabled ? null : onSave,
            label: l10n.saveButton,
          ),
        ],
      ),
    );
  }
}

class _PreferencesTab extends StatelessWidget {
  const _PreferencesTab({required this.onShowResult});

  final Future<void> Function(bool success) onShowResult;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final auth = AuthScope.of(context);
    final appLocale = AppLocaleScope.of(context);
    final currentTheme = AppThemeOption.fromValue(auth.user?.theme);

    Future<void> selectTheme(AppThemeOption option) async {
      // Re-selecting the active theme must stay a no-op, like heavy's guard.
      if (option == currentTheme) return;
      final ok = await auth.updateTheme(option.value);
      if (context.mounted) await onShowResult(ok);
    }

    Future<void> selectLanguage(AppLanguageOption option) async {
      if (option == appLocale.option) return;
      await appLocale.setOption(option);
      final ok = auth.isAuthenticated
          ? await auth.updateLanguage(option.value)
          : true;
      if (context.mounted) await onShowResult(ok);
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _AccountSection(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SectionLabel(l10n.themeSectionLabel),
              for (final option in AppThemeOption.values)
                _OptionTile(
                  key: ValueKey('theme-option-${option.value}'),
                  label: switch (option) {
                    AppThemeOption.dark => l10n.themeDark,
                    AppThemeOption.light => l10n.themeLight,
                  },
                  selected: option == currentTheme,
                  onSelected: () => selectTheme(option),
                ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        _AccountSection(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SectionLabel(l10n.languageSectionLabel),
              for (final option in AppLanguageOption.values)
                _OptionTile(
                  key: ValueKey('language-option-${option.value}'),
                  label: switch (option) {
                    AppLanguageOption.french => l10n.languageFrench,
                    AppLanguageOption.english => l10n.languageEnglish,
                  },
                  selected: option == appLocale.option,
                  onSelected: () => selectLanguage(option),
                ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        const _TutorialSection(),
      ],
    );
  }
}

/// Resume / restart the light client tutorial (SRS 3.10.1.15-16).
class _TutorialSection extends StatelessWidget {
  const _TutorialSection();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final user = AuthScope.of(context).user;
    // An unknown id (a step since removed) resumes at the first step.
    final resumeAt =
        TutorialStep.fromId(user?.tutorialStep) ?? TutorialStep.welcome;

    // The tutorial takes over from here: it leaves this page for the step's
    // own screen.
    void open(TutorialStep step) => TutorialScope.read(context)?.start(step);

    return _AccountSection(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _SectionLabel(l10n.tutorialSectionLabel),
          if (user?.tutorialCompleted != true) ...[
            _RetroButton(
              buttonKey: const ValueKey('tutorial-resume'),
              label: l10n.tutorialResume(
                resumeAt.index + 1,
                TutorialStep.values.length,
              ),
              color: AppPalette.of(context).primary,
              onPressed: () => open(resumeAt),
            ),
            const SizedBox(height: 12),
          ],
          _RetroButton(
            buttonKey: const ValueKey('tutorial-restart'),
            label: l10n.tutorialRestart,
            color: AppPalette.of(context).action,
            spot: TutorialSpot.tutorialRestart,
            onPressed: () => open(TutorialStep.welcome),
          ),
        ],
      ),
    );
  }
}

class _OptionTile extends StatelessWidget {
  const _OptionTile({
    super.key,
    required this.label,
    required this.selected,
    required this.onSelected,
    this.nameColorId,
  });

  final String label;
  final bool selected;
  final VoidCallback onSelected;

  /// Shows a name-color item as itself; null keeps the usual text color.
  final String? nameColorId;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: AppPalette.of(context).isOrbital
            ? (selected
                  ? AppPalette.of(context).surfaceBright
                  : AppPalette.of(context).surface)
            : _fieldFill,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
          side: BorderSide(
            color: selected ? AppPalette.of(context).primary : _fieldBorder,
            width: 2,
          ),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onSelected,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Row(
              children: [
                Icon(
                  selected
                      ? Icons.radio_button_checked
                      : Icons.radio_button_unchecked,
                  color: selected
                      ? AppPalette.of(context).primary
                      : palette.onBackgroundMuted,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: NameEffectText(
                    label,
                    itemId: nameColorId,
                    style: TextStyle(
                      color: palette.onBackground,
                      fontWeight: FontWeight.bold,
                      fontSize: 16,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AccountManagementTab extends StatelessWidget {
  const _AccountManagementTab({
    required this.isDeleting,
    required this.onLogout,
    required this.onDeleteAccount,
  });

  final bool isDeleting;
  final Future<void> Function() onLogout;
  final VoidCallback onDeleteAccount;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Column(
      children: [
        _RetroButton(
          buttonKey: const ValueKey('account-logout-button'),
          onPressed: () => onLogout(),
          label: l10n.logoutTooltip,
          color: AppPalette.of(context).primary,
        ),
        const SizedBox(height: 32),
        // shadow) with everything inside centered.
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            border: Border.all(color: AuthVisuals.pink, width: 3),
            borderRadius: BorderRadius.circular(15),
          ),
          child: Column(
            children: [
              Text(
                l10n.dangerZoneLabel,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AuthVisuals.pink,
                  fontWeight: FontWeight.bold,
                  fontSize: 18,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                l10n.deleteAccountWarningMessage,
                key: const ValueKey('account-delete-warning'),
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppPalette.of(context).isOrbital
                      ? AppPalette.of(context).onBackgroundMuted
                      : Colors.white70,
                ),
              ),
              const SizedBox(height: 16),
              _RetroButton(
                buttonKey: const ValueKey('account-delete-button'),
                onPressed: isDeleting ? null : onDeleteAccount,
                label: l10n.deleteAccountButton,
                color: AuthVisuals.pink,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Mirrors heavy's .logout-button / .delete-button: a flat colored block
/// with a hard offset shadow and sharp corners, centered on its own line
/// (unlike [_SaveButton], which sits left-aligned next to its field).
class _RetroButton extends StatelessWidget {
  const _RetroButton({
    required this.buttonKey,
    required this.onPressed,
    required this.label,
    required this.color,
    this.spot,
  });

  final Key buttonKey;
  final VoidCallback? onPressed;
  final String label;
  final Color color;

  /// What the tutorial calls this button, when it points at it. Inside the
  /// centering, so the spotlight hugs the button and not its whole line.
  final TutorialSpot? spot;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    final button = Opacity(
      opacity: enabled ? 1 : 0.5,
      child: DecoratedBox(
        decoration: BoxDecoration(
          boxShadow: [
            BoxShadow(
              color: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).shadow
                  : Colors.black,
              offset: Offset(3, 3),
            ),
          ],
        ),
        child: ElevatedButton(
          key: buttonKey,
          onPressed: onPressed,
          style: ElevatedButton.styleFrom(
            backgroundColor: color,
            foregroundColor: Colors.white,
            disabledBackgroundColor: color,
            disabledForegroundColor: Colors.white,
            elevation: 0,
            minimumSize: const Size(0, 0),
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
            shape: RoundedRectangleBorder(
              side: BorderSide(color: AppPalette.of(context).outline, width: 3),
            ),
            textStyle: const TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 16,
            ),
          ),
          child: Text(label),
        ),
      ),
    );
    return Center(
      child: switch (spot) {
        final spot? => TutorialTarget(spot: spot, child: button),
        null => button,
      },
    );
  }
}

class _SaveButton extends StatelessWidget {
  const _SaveButton({
    required this.buttonKey,
    required this.onPressed,
    required this.label,
  });

  final Key buttonKey;
  final VoidCallback? onPressed;
  final String label;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    return Align(
      alignment: Alignment.centerLeft,
      child: Opacity(
        opacity: enabled ? 1 : 0.5,
        child: DecoratedBox(
          decoration: BoxDecoration(
            boxShadow: [
              BoxShadow(
                color: AppPalette.of(context).isOrbital
                    ? AppPalette.of(context).shadow
                    : Colors.black,
                offset: Offset(3, 3),
              ),
            ],
          ),
          child: ElevatedButton(
            key: buttonKey,
            onPressed: onPressed,
            style: ElevatedButton.styleFrom(
              backgroundColor: enabled
                  ? AppPalette.of(context).action
                  : const Color(0xFF555555),
              foregroundColor: Colors.white,
              disabledBackgroundColor: const Color(0xFF555555),
              disabledForegroundColor: Colors.white,
              elevation: 0,
              minimumSize: const Size(0, 0),
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
              shape: RoundedRectangleBorder(
                side: BorderSide(
                  color: AppPalette.of(context).outline,
                  width: 3,
                ),
              ),
              textStyle: const TextStyle(
                fontWeight: FontWeight.bold,
                fontSize: 16,
              ),
            ),
            child: Text(label),
          ),
        ),
      ),
    );
  }
}
