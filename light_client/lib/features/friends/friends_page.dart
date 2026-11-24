import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import 'friend_avatar.dart';
import 'friends_api.dart';
import 'friends_models.dart';
import 'friends_scope.dart';
import 'friends_state.dart';
import '../boutique/name_effect_text.dart';

enum FriendsSection { friends, requests, search, blocked }

const _warningPink = Color(0xFFF72585);
const _lightGray = Color(0xFFADADAD);

ButtonStyle _primaryActionStyle(BuildContext context) =>
    OutlinedButton.styleFrom(
      foregroundColor: AppTheme.white,
      disabledForegroundColor: AppTheme.white.withValues(alpha: 0.45),
      backgroundColor: AppPalette.of(context).action,
      disabledBackgroundColor: AppPalette.of(context).action
          .withValues(alpha: 0.45),
      side: BorderSide(color: AppPalette.of(context).primary, width: 2),
      minimumSize: const Size(0, 44),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
    );

ButtonStyle _secondaryActionStyle(BuildContext context) =>
    OutlinedButton.styleFrom(
      foregroundColor: AppPalette.of(context).onBackground,
      disabledForegroundColor: AppPalette.of(context).onBackground
          .withValues(alpha: 0.45),
      backgroundColor: AppPalette.of(context).onBackground
          .withValues(alpha: 0.08),
      side: const BorderSide(color: _lightGray, width: 2),
      minimumSize: const Size(0, 44),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
    );

ButtonStyle _dangerActionStyle(BuildContext context) =>
    OutlinedButton.styleFrom(
      foregroundColor: _warningPink,
      disabledForegroundColor: _warningPink.withValues(alpha: 0.45),
      backgroundColor: AppPalette.of(context).onBackground
          .withValues(alpha: 0.08),
      side: const BorderSide(color: _warningPink, width: 2),
      minimumSize: const Size(0, 44),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
    );

class FriendsPage extends StatefulWidget {
  const FriendsPage({super.key});

  @override
  State<FriendsPage> createState() => _FriendsPageState();
}

class _FriendsPageState extends State<FriendsPage> {
  FriendsSection _section = FriendsSection.friends;
  FriendsState? _store;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _store ??= FriendsScope.of(context);
  }

  @override
  void dispose() {
    _store?.deactivateSearch();
    super.dispose();
  }

  void _select(FriendsSection section) {
    final store = _store!;
    if (_section == section) {
      if (section == FriendsSection.search) store.activateSearch();
      if (section == FriendsSection.blocked) store.loadBlockedUsers();
      return;
    }
    if (_section == FriendsSection.search) store.deactivateSearch();
    store.clearMessages();
    setState(() => _section = section);
    if (section == FriendsSection.search) store.activateSearch();
    if (section == FriendsSection.blocked) store.loadBlockedUsers();
  }

  @override
  Widget build(BuildContext context) {
    final store = FriendsScope.of(context);
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    return GameSelectionScaffold(
      title: l10n.friendsTitle,
      showAccountBadge: true,
      // Mirrors heavy: the box's height follows its content (a short friends
      // list leaves empty space below it instead of stretching the box to
      // fill the screen), and the whole page scrolls as one unit when the
      // content is long enough to need it.
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 24, 16, 16),
        child: Center(
          child: Container(
            constraints: const BoxConstraints(maxWidth: 920),
            decoration: BoxDecoration(
              color: palette.panelFill(0.88),
              border: Border.all(color: palette.panelStroke(0.7), width: 2),
              borderRadius: BorderRadius.circular(14),
            ),
            child: AnimatedBuilder(
              animation: store,
              builder: (context, _) => Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _SectionTabs(
                    selected: _section,
                    pendingCount: store.pendingIncomingCount,
                    onSelected: _select,
                  ),
                  if (store.changeNotice != null)
                    _StatusMessage(
                      message: _noticeText(
                        l10n,
                        store.changeNotice!,
                        store.changeNoticeUsername,
                      ),
                      error: false,
                      onClose: store.clearMessages,
                    ),
                  if (store.mutationError != null)
                    _StatusMessage(
                      message: _errorText(l10n, store.mutationError!),
                      error: true,
                      onClose: store.clearMessages,
                    ),
                  _content(context, store),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _content(BuildContext context, FriendsState store) {
    final l10n = AppLocalizations.of(context);
    if (store.snapshot == null && store.snapshotLoading) {
      return _CenteredState(
        key: const ValueKey('friends-loading'),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const CircularProgressIndicator(),
            const SizedBox(height: 12),
            Text(l10n.friendsLoading),
          ],
        ),
      );
    }
    if (store.snapshot == null && store.snapshotError) {
      return _CenteredState(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(l10n.friendsLoadError),
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: store.retrySnapshot,
              style: _primaryActionStyle(context),
              child: Text(l10n.retryButton),
            ),
          ],
        ),
      );
    }
    final snapshot = store.snapshot;
    if (snapshot == null) return const SizedBox.shrink();
    final refreshWarning = store.snapshotError
        ? Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
            child: Row(
              children: [
                Expanded(child: Text(l10n.friendsRefreshError)),
                TextButton(
                  onPressed: store.retrySnapshot,
                  child: Text(l10n.retryButton),
                ),
              ],
            ),
          )
        : null;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        ?refreshWarning,
        switch (_section) {
          FriendsSection.friends => _FriendsList(
            friends: snapshot.friends,
            store: store,
          ),
          FriendsSection.requests => _RequestsList(
            incoming: snapshot.incomingRequests,
            outgoing: snapshot.outgoingRequests,
            store: store,
          ),
          FriendsSection.blocked => _BlockedList(store: store),
          FriendsSection.search => _SearchView(
            store: store,
            onOpenRequests: () => _select(FriendsSection.requests),
          ),
        },
      ],
    );
  }

  String _noticeText(
    AppLocalizations l10n,
    FriendsChangeKind kind,
    String? username,
  ) => switch (kind) {
    FriendsChangeKind.requestReceived => l10n.friendsNoticeRequestReceived,
    FriendsChangeKind.requestAccepted => l10n.friendsNoticeRequestAccepted,
    FriendsChangeKind.requestRejected =>
      username == null
          ? l10n.friendsNoticeRequestRejected
          : l10n.friendsNoticeRequestRejectedBy(username),
    FriendsChangeKind.requestCancelled => l10n.friendsNoticeRequestCancelled,
    FriendsChangeKind.friendRemoved => l10n.friendsNoticeFriendRemoved,
    FriendsChangeKind.blockingChanged => l10n.friendsBlockingChanged,
  };

  String _errorText(AppLocalizations l10n, FriendsErrorCode code) =>
      switch (code) {
        FriendsErrorCode.requestAlreadySent =>
          l10n.friendsErrorRequestAlreadySent,
        FriendsErrorCode.requestAlreadyReceived =>
          l10n.friendsErrorRequestAlreadyReceived,
        FriendsErrorCode.alreadyFriends => l10n.friendsErrorAlreadyFriends,
        _ => l10n.friendsErrorActionFailed,
      };
}

class _SectionTabs extends StatelessWidget {
  const _SectionTabs({
    required this.selected,
    required this.pendingCount,
    required this.onSelected,
  });

  final FriendsSection selected;
  final int pendingCount;
  final ValueChanged<FriendsSection> onSelected;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Semantics(
      label: l10n.friendsNavigationLabel,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: TutorialTarget(
          spot: TutorialSpot.friendsTabs,
          child: Row(
            children: [
              _TabButton(
                label: l10n.friendsTabFriends,
                selected: selected == FriendsSection.friends,
                onPressed: () => onSelected(FriendsSection.friends),
              ),
              const SizedBox(width: 10),
              _TabButton(
                label: l10n.friendsTabRequests,
                selected: selected == FriendsSection.requests,
                badge: pendingCount,
                onPressed: () => onSelected(FriendsSection.requests),
              ),
              const SizedBox(width: 10),
              _TabButton(
                label: l10n.friendsTabSearch,
                selected: selected == FriendsSection.search,
                onPressed: () => onSelected(FriendsSection.search),
              ),
              const SizedBox(width: 10),
              _TabButton(
                label: l10n.friendsTabBlocked,
                selected: selected == FriendsSection.blocked,
                onPressed: () => onSelected(FriendsSection.blocked),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.label,
    required this.selected,
    required this.onPressed,
    this.badge = 0,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;
  final int badge;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: SizedBox(
        height: 48,
        child: OutlinedButton(
          onPressed: onPressed,
          style: OutlinedButton.styleFrom(
            foregroundColor: selected
                ? AppTheme.white
                : AppPalette.of(context).onBackground,
            backgroundColor: selected
                ? AppPalette.of(context).action
                : Colors.transparent,
            side: BorderSide(color: AppPalette.of(context).primary, width: 2),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            mainAxisSize: MainAxisSize.min,
            children: [
              Flexible(child: Text(label, overflow: TextOverflow.ellipsis)),
              if (badge > 0) ...[
                const SizedBox(width: 8),
                _CountBadge(count: badge),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _CountBadge extends StatelessWidget {
  const _CountBadge({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) => Semantics(
    label: AppLocalizations.of(context).friendsPendingCount(count),
    child: Container(
      constraints: const BoxConstraints(minWidth: 23, minHeight: 23),
      padding: const EdgeInsets.symmetric(horizontal: 5),
      alignment: Alignment.center,
      decoration: const BoxDecoration(
        color: _warningPink,
        shape: BoxShape.circle,
      ),
      child: Text(
        '$count',
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.bold,
        ),
      ),
    ),
  );
}

class _StatusMessage extends StatelessWidget {
  const _StatusMessage({
    required this.message,
    required this.error,
    required this.onClose,
  });

  final String message;
  final bool error;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 10),
      padding: const EdgeInsets.only(left: 14),
      decoration: BoxDecoration(
        border: Border.all(color: error ? _warningPink : AppTheme.accentCool),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        children: [
          Expanded(child: Text(message)),
          IconButton(
            tooltip: AppLocalizations.of(context).closeButton,
            onPressed: onClose,
            icon: const Icon(Icons.close),
          ),
        ],
      ),
    ),
  );
}

class _FriendsList extends StatelessWidget {
  const _FriendsList({required this.friends, required this.store});

  final List<FriendProfile> friends;
  final FriendsState store;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return _SectionScroll(
      title: l10n.friendsHeading,
      emptyMessage: friends.isEmpty ? l10n.friendsNoFriends : null,
      children: friends
          .map(
            (friend) => _ProfileCard(
              profile: friend,
              trailing: _FriendActionsMenu(friend: friend, store: store),
            ),
          )
          .toList(),
    );
  }
}

class _RequestsList extends StatelessWidget {
  const _RequestsList({
    required this.incoming,
    required this.outgoing,
    required this.store,
  });

  final List<FriendRequest> incoming;
  final List<FriendRequest> outgoing;
  final FriendsState store;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return ListView(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
      children: [
        _SectionHeading(l10n.friendsIncomingHeading),
        if (incoming.isEmpty)
          _EmptyText(l10n.friendsNoIncoming)
        else
          ...incoming.map((request) => _incomingCard(context, request)),
        _SectionHeading(l10n.friendsOutgoingHeading),
        if (outgoing.isEmpty)
          _EmptyText(l10n.friendsNoOutgoing)
        else
          ...outgoing.map(
            (request) => _ProfileCard(
              profile: request.profile,
              showPresence: false,
              trailing: Semantics(
                button: true,
                label: l10n.friendsCancelSemantic(request.profile.username),
                child: ExcludeSemantics(
                  child: OutlinedButton(
                    onPressed: store.isMutationPending('cancel', request.id)
                        ? null
                        : () => store.cancelRequest(request.id),
                    style: _secondaryActionStyle(context),
                    child: Text(l10n.friendsCancelRequest),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _incomingCard(BuildContext context, FriendRequest request) {
    final l10n = AppLocalizations.of(context);
    final pending =
        store.isMutationPending('accept', request.id) ||
        store.isMutationPending('reject', request.id);
    return _ProfileCard(
      profile: request.profile,
      showPresence: false,
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Semantics(
            button: true,
            label: l10n.friendsAcceptSemantic(request.profile.username),
            child: ExcludeSemantics(
              child: OutlinedButton(
                onPressed: pending
                    ? null
                    : () => store.acceptRequest(request.id),
                style: _primaryActionStyle(context),
                child: Text(l10n.friendsAccept),
              ),
            ),
          ),
          const SizedBox(width: 8),
          Semantics(
            button: true,
            label: l10n.friendsRejectSemantic(request.profile.username),
            child: ExcludeSemantics(
              child: OutlinedButton(
                onPressed: pending
                    ? null
                    : () => store.rejectRequest(request.id),
                style: _secondaryActionStyle(context),
                child: Text(l10n.friendsReject),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SearchView extends StatefulWidget {
  const _SearchView({required this.store, required this.onOpenRequests});

  final FriendsState store;
  final VoidCallback onOpenRequests;

  @override
  State<_SearchView> createState() => _SearchViewState();
}

class _SearchViewState extends State<_SearchView> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.store.searchTerm)
      ..addListener(_onTextChanged);
  }

  // The clear cross shows only while there is text.
  void _onTextChanged() => setState(() {});

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final store = widget.store;
    final l10n = AppLocalizations.of(context);
    return ListView(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
      children: [
        _SectionHeading(l10n.friendsSearchHeading),
        Text(l10n.friendsSearchLabel),
        const SizedBox(height: 8),
        TextField(
          key: const ValueKey('friend-search-field'),
          controller: _controller,
          onChanged: store.setSearchTerm,
          autocorrect: false,
          enableSuggestions: false,
          decoration: InputDecoration(
            hintText: l10n.friendsSearchPlaceholder,
            // The clear cross of the heavy client's search field.
            suffixIcon: _controller.text.isEmpty
                ? null
                : IconButton(
                    key: const ValueKey('friend-search-clear'),
                    icon: const Icon(Icons.close),
                    tooltip: MaterialLocalizations.of(context).deleteButtonTooltip,
                    onPressed: () {
                      _controller.clear();
                      store.setSearchTerm('');
                    },
                  ),
            filled: true,
            fillColor:
                (Theme.of(context).brightness == Brightness.dark
                        ? AppTheme.white
                        : const Color(0xFF121726))
                    .withValues(alpha: 0.12),
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 14,
              vertical: 12,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(8),
              borderSide: BorderSide(
                color: AppPalette.of(context).primary,
                width: 2,
              ),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(8),
              borderSide: BorderSide(
                color: AppPalette.of(context).primary,
                width: 2,
              ),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(8),
              borderSide: BorderSide(
                color: AppPalette.of(context).primary,
                width: 2,
              ),
            ),
          ),
        ),
        // Same gap as between the result cards (their bottom margin).
        const SizedBox(height: 12),
        if (store.searchTerm.trim().length < 2)
          _EmptyText(l10n.friendsSearchHint)
        else if (store.searchLoading)
          _EmptyText(l10n.friendsSearching)
        else if (store.searchError)
          Column(
            children: [
              _EmptyText(l10n.friendsSearchError),
              OutlinedButton(
                onPressed: store.activateSearch,
                style: _primaryActionStyle(context),
                child: Text(l10n.retryButton),
              ),
            ],
          )
        else if (store.searchResults.isEmpty)
          _EmptyText(l10n.friendsNoResults)
        else
          ...store.searchResults.map((result) => _resultCard(context, result)),
      ],
    );
  }

  Widget _resultCard(BuildContext context, FriendSearchResult result) {
    final store = widget.store;
    final l10n = AppLocalizations.of(context);
    if (result.isBlocked) {
      return _ProfileCard(
        profile: result,
        trailing: OutlinedButton(
          style: _secondaryActionStyle(context),
          onPressed: store.isMutationPending('unblock', result.id)
              ? null
              : () => store.unblockUser(result.id),
          child: Text(l10n.friendsUnblock),
        ),
      );
    }
    if (result.isFriend) {
      return _ProfileCard(
        profile: result,
        trailing: _FriendActionsMenu(friend: result, store: store),
      );
    }
    final trailing = switch (result.pendingRelationship) {
      PendingRelationship.incoming => OutlinedButton(
        onPressed: widget.onOpenRequests,
        style: _secondaryActionStyle(context),
        child: Text(l10n.friendsRespondInRequests),
      ),
      // Opens the requests tab, where the sent request can be seen or cancelled.
      PendingRelationship.outgoing => OutlinedButton(
        key: ValueKey('friend-pending-${result.id}'),
        onPressed: widget.onOpenRequests,
        style: _secondaryActionStyle(context),
        child: Text(l10n.friendsPending),
      ),
      PendingRelationship.none => Semantics(
        button: true,
        label: l10n.friendsAddSemantic(result.username),
        child: ExcludeSemantics(
          child: OutlinedButton(
            onPressed: store.isMutationPending('send', result.id)
                ? null
                : () => store.sendRequest(result.id),
            style: _primaryActionStyle(context),
            child: Text(
              store.isMutationPending('send', result.id)
                  ? l10n.friendsSending
                  : l10n.friendsAdd,
            ),
          ),
        ),
      ),
    };
    return _ProfileCard(
      profile: result,
      trailing: Wrap(
        spacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        // Same order as the heavy client: block, then add / pending.
        children: [
          OutlinedButton(
            style: _dangerActionStyle(context),
            onPressed: store.isMutationPending('block', result.id)
                ? null
                : () => _confirmBlock(context, store, result),
            child: Text(l10n.friendsBlock),
          ),
          trailing,
        ],
      ),
    );
  }
}

class _SectionScroll extends StatelessWidget {
  const _SectionScroll({
    required this.title,
    required this.children,
    this.emptyMessage,
  });

  final String title;
  final String? emptyMessage;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => ListView(
    shrinkWrap: true,
    physics: const NeverScrollableScrollPhysics(),
    padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
    children: [
      _SectionHeading(title),
      if (emptyMessage case final String message) _EmptyText(message),
      ...children,
    ],
  );
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 10, bottom: 12),
    child: Text(
      text,
      style: const TextStyle(
        color: AppTheme.lightBlue,
        fontWeight: FontWeight.bold,
        fontSize: 18,
      ),
    ),
  );
}

class _EmptyText extends StatelessWidget {
  const _EmptyText(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 22),
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: TextStyle(color: AppPalette.of(context).onBackgroundMuted),
    ),
  );
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({
    required this.profile,
    required this.trailing,
    this.showPresence = true,
  });

  final FriendProfile profile;
  final Widget trailing;
  final bool showPresence;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final l10n = AppLocalizations.of(context);
    return Container(
      constraints: const BoxConstraints(minHeight: 76),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: palette.onBackground.withValues(alpha: 0.06),
        border: Border.all(color: palette.panelStroke(0.7)),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        children: [
          FriendAvatar(profile: profile),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                NameEffectText(
                  profile.username,
                  itemId: profile.nameColor,
                  overflow: TextOverflow.ellipsis,
                  style: DefaultTextStyle.of(context).style
                      .copyWith(fontWeight: FontWeight.bold),
                ),
                if (showPresence) ...[
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      Container(
                        width: 9,
                        height: 9,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: profile.isOnline
                              ? AppTheme.accentCool
                              : AppTheme.textMuted,
                          boxShadow: profile.isOnline
                              ? const [
                                  BoxShadow(
                                    color: AppTheme.accentCool,
                                    blurRadius: 7,
                                  ),
                                ]
                              : null,
                        ),
                      ),
                      const SizedBox(width: 5),
                      Text(
                        profile.isOnline
                            ? l10n.friendsOnline
                            : l10n.friendsOffline,
                        style: TextStyle(
                          color: palette.onBackgroundMuted,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: 12),
          trailing,
        ],
      ),
    );
  }
}

class _CenteredState extends StatelessWidget {
  const _CenteredState({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => Center(child: child);
}

Future<void> _confirmBlock(
  BuildContext context,
  FriendsState store,
  FriendProfile user,
) async {
  final l10n = AppLocalizations.of(context);
  final confirmed = await showPixelConfirmation(
    context,
    message: l10n.friendsConfirmBlock(user.username),
    confirmLabel: l10n.friendsBlock,
  );
  if (confirmed) await store.blockUser(user.id);
}

class _BlockedList extends StatelessWidget {
  const _BlockedList({required this.store});
  final FriendsState store;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    if (store.blocksLoading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (store.blocksError) {
      return Column(
        children: [
          Text(l10n.friendsLoadError),
          TextButton(
            onPressed: store.loadBlockedUsers,
            child: Text(l10n.retryButton),
          ),
        ],
      );
    }
    return _SectionScroll(
      title: l10n.friendsTabBlocked,
      emptyMessage: store.blockedUsers.isEmpty ? l10n.friendsNoBlocked : null,
      children: store.blockedUsers
          .map(
            (user) => _ProfileCard(
              profile: user,
              showPresence: false,
              trailing: OutlinedButton(
                onPressed: store.isMutationPending('unblock', user.id)
                    ? null
                    : () => store.unblockUser(user.id),
                child: Text(l10n.friendsUnblock),
              ),
            ),
          )
          .toList(),
    );
  }
}

class _FriendActionsMenu extends StatelessWidget {
  const _FriendActionsMenu({required this.friend, required this.store});
  final FriendProfile friend;
  final FriendsState store;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return PopupMenuButton<String>(
      tooltip: l10n.friendsActionsSemantic(friend.username),
      enabled:
          !store.isMutationPending('remove', friend.id) &&
          !store.isMutationPending('block', friend.id),
      icon: Icon(
        Icons.more_horiz,
        size: 18,
        color: AppPalette.of(context).onBackground,
      ),
      color: AppPalette.of(context).panelFill(0.96),
      surfaceTintColor: Colors.transparent,
      elevation: 8,
      position: PopupMenuPosition.under,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: BorderSide(color: AppPalette.of(context).primary, width: 2),
      ),
      style: IconButton.styleFrom(
        minimumSize: const Size(36, 36),
        padding: const EdgeInsets.all(6),
        backgroundColor: Colors.transparent,
        side: BorderSide.none,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      onSelected: (action) {
        if (action == 'remove') {
          _confirmRemoval(context, friend);
        } else {
          _confirmBlock(context, store, friend);
        }
      },
      itemBuilder: (_) => [
        PopupMenuItem(
          value: 'remove',
          child: Text(
            l10n.friendsRemove,
            style: TextStyle(
              color: AppPalette.of(context).onBackground,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
        ),
        PopupMenuItem(
          value: 'block',
          child: Text(
            l10n.friendsBlock,
            style: const TextStyle(
              color: _warningPink,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
        ),
      ],
    );
  }

  Future<void> _confirmRemoval(
    BuildContext context,
    FriendProfile friend,
  ) async {
    final l10n = AppLocalizations.of(context);
    final confirmed = await showPixelConfirmation(
      context,
      message: l10n.friendsConfirmRemove,
    );
    if (confirmed) await store.removeFriend(friend.id);
  }
}
