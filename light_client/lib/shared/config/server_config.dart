import 'package:flutter/foundation.dart';

const _productionServerUrl =
    'http://ec2-54-87-25-166.compute-1.amazonaws.com:3000';

String get serverUrl {
  const configuredUrl = String.fromEnvironment('SERVER_URL');
  if (configuredUrl.isNotEmpty) {
    return configuredUrl.replaceFirst(RegExp(r'/+$'), '');
  }
  if (kReleaseMode) return _productionServerUrl;
  if (kIsWeb) return 'http://localhost:3000';
  return defaultTargetPlatform == TargetPlatform.android
      ? 'http://10.0.2.2:3000'
      : 'http://localhost:3000';
}
