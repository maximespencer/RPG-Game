enum GameAccess {
  publicGame('public'),
  friendsOnly('friendsOnly');

  const GameAccess(this.wire);

  final String wire;
}
