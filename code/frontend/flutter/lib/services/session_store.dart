class SessionStore {
  static String? _accessToken;

  static String? get accessToken => _accessToken;

  static bool get isLoggedIn => _accessToken != null && _accessToken!.isNotEmpty;

  static void setAccessToken(String token) {
    _accessToken = token;
  }

  static void clear() {
    _accessToken = null;
  }
}
