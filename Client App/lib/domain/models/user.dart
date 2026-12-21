/// Authenticated user account aligned with `AuthenticatedUser` in Backend.
class User {
  const User({
    required this.id,
    required this.email,
    required this.fullName,
    required this.roles,
    required this.status,
  });

  final String id;
  final String email;
  final String fullName;
  final List<String> roles;
  final String status;

  factory User.fromJson(Map<String, dynamic> json) {
    final rawRoles = json['roles'];
    return User(
      id: json['id'] as String,
      email: json['email'] as String,
      fullName: (json['fullName'] as String?) ?? '',
      roles: rawRoles is List
          ? rawRoles.map((e) => e.toString()).toList(growable: false)
          : const <String>[],
      status: (json['status'] as String?) ?? 'active',
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'email': email,
        'fullName': fullName,
        'roles': roles,
        'status': status,
      };
}

/// Login / Refresh response payload from `/api/v1/auth/login` & `/refresh`.
class AuthTokenResponse {
  const AuthTokenResponse({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresIn,
    required this.user,
  });

  final String accessToken;
  final String refreshToken;
  final int expiresIn;
  final User user;

  factory AuthTokenResponse.fromJson(Map<String, dynamic> json) {
    return AuthTokenResponse(
      accessToken: json['accessToken'] as String,
      refreshToken: json['refreshToken'] as String,
      expiresIn: (json['expiresIn'] as num?)?.toInt() ?? 900,
      user: User.fromJson(json['user'] as Map<String, dynamic>),
    );
  }
}

