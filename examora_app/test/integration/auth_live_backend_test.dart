import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/app/examora_app.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/core/errors/api_exception.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/features/authentication/domain/models/auth_models.dart';
import 'package:examora_app/features/authentication/domain/models/user_model.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';

/// In-memory SecureTokenStorage backend strictly for headless Flutter test VMs
/// where Android Keystore / Windows DPAPI platform channels do not execute.
class InMemoryTokenStorage extends SecureTokenStorage {
  String? _token;
  String? _role;
  int? _userId;
  String? _userJson;

  @override
  Future<void> saveSession({
    required String token,
    required String role,
    required int userId,
    String? userJson,
  }) async {
    _token = token;
    _role = role;
    _userId = userId;
    if (userJson != null) _userJson = userJson;
  }

  @override
  Future<String?> getToken() async => _token;
  @override
  Future<String?> getRole() async => _role;
  @override
  Future<int?> getUserId() async => _userId;
  @override
  Future<String?> getUserJson() async => _userJson;
  @override
  Future<void> saveUserJson(String userJson) async => _userJson = userJson;

  @override
  Future<void> clearSession() async {
    _token = null;
    _role = null;
    _userId = null;
    _userJson = null;
  }
}

/// Real end-to-end integration tests hitting a live FastAPI server (no HTTP mocks).
/// Requires `--dart-define=EXAMORA_LIVE_API_URL=http://127.0.0.1:<port>/api`.
void main() {
  const liveApiUrl = String.fromEnvironment('EXAMORA_LIVE_API_URL', defaultValue: '');
  const expiredJwt = String.fromEnvironment('EXAMORA_TEST_EXPIRED_JWT', defaultValue: '');
  const seedFacultyEmail = String.fromEnvironment('EXAMORA_TEST_FACULTY_EMAIL', defaultValue: '');
  const seedFacultyPassword = String.fromEnvironment('EXAMORA_TEST_FACULTY_PASSWORD', defaultValue: '');
  const seedAdminEmail = String.fromEnvironment('EXAMORA_TEST_ADMIN_EMAIL', defaultValue: '');
  const seedAdminPassword = String.fromEnvironment('EXAMORA_TEST_ADMIN_PASSWORD', defaultValue: '');

  final skipLive = liveApiUrl.isEmpty
      ? 'Pass --dart-define=EXAMORA_LIVE_API_URL=http://127.0.0.1:<port>/api to run live FastAPI tests.'
      : null;

  setUp(() {
    HttpOverrides.global = null;
    SharedPreferences.setMockInitialValues({});
  });

  ProviderContainer makeLiveContainer(InMemoryTokenStorage storage) {
    return ProviderContainer(
      overrides: [
        secureTokenStorageProvider.overrideWithValue(storage),
        envConfigProvider.overrideWith(
          (ref) => EnvConfigNotifier(
            localConfigStorage: ref.watch(localConfigStorageProvider),
            initial: EnvConfig(environment: AppEnvironment.dev, apiBaseUrl: liveApiUrl),
          ),
        ),
      ],
    );
  }

  test('Live Backend: Register -> Login -> Attach JWT -> Session Restoration -> Unauthorized -> Logout', () async {
    final storage = InMemoryTokenStorage();
    final container = makeLiveContainer(storage);
    addTearDown(container.dispose);

    final email = 'flutter_stu_${DateTime.now().microsecondsSinceEpoch}@examora.edu';
    const password = 'Password#123';

    // 1. Verify Registration + Auto-login
    final registered = await container.read(authProvider.notifier).register(
          RegisterRequest(
            email: email,
            fullName: 'Live Flutter Student',
            password: password,
            role: 'student',
            enrolledCourses: const ['CST401'],
            academicYear: '4th Year',
            semester: 'Semester 7',
          ),
        );
    expect(registered, isTrue);
    expect(container.read(authProvider).isAuthenticated, isTrue);
    expect(container.read(authProvider).role, UserRole.student);
    expect(await storage.getToken(), isNotNull);

    // 2. Self-assigning admin must be rejected with real HTTP 403 by FastAPI
    final adminRegDenied = await container.read(authProvider.notifier).register(
          RegisterRequest(
            email: 'badadmin_${DateTime.now().microsecondsSinceEpoch}@examora.edu',
            fullName: 'Bad Admin',
            password: password,
            role: 'admin',
          ),
          autoLogin: false,
        );
    expect(adminRegDenied, isFalse);
    expect(container.read(authProvider).error, contains('Administrator'));

    // 3. Duplicate registration rejected with real HTTP 400
    final dupDenied = await container.read(authProvider.notifier).register(
          RegisterRequest(
            email: email,
            fullName: 'Duplicate',
            password: password,
            role: 'student',
          ),
          autoLogin: false,
        );
    expect(dupDenied, isFalse);
    expect(container.read(authProvider).error, contains('already exists'));

    // 4. Logout clears JWT storage and AuthState
    await container.read(authProvider.notifier).logout();
    expect(container.read(authProvider).isAuthenticated, isFalse);
    expect(await storage.getToken(), isNull);

    // 5. Unauthenticated protected call returns real HTTP 401
    final dio = container.read(dioClientProvider);
    await expectLater(
      dio.get('/auth/me', parser: (d) => d),
      throwsA(isA<ApiException>().having((e) => e.statusCode, 'statusCode', 401)),
    );

    // 6. Invalid credentials rejected with real HTTP 401
    final badLogin = await container.read(authProvider.notifier).login(
          email: email,
          password: 'WrongPassword!',
        );
    expect(badLogin, isFalse);
    expect(container.read(authProvider).error, contains('Incorrect email or password'));

    // 7. Successful Login -> persist token -> Session Restoration in fresh container
    final okLogin = await container.read(authProvider.notifier).login(email: email, password: password);
    expect(okLogin, isTrue);
    final savedToken = await storage.getToken();
    expect(savedToken, isNotEmpty);

    final restoredContainer = makeLiveContainer(storage);
    addTearDown(restoredContainer.dispose);
    await restoredContainer.read(authProvider.notifier).restoreSession();
    expect(restoredContainer.read(authProvider).isAuthenticated, isTrue);
    expect(restoredContainer.read(authProvider).user?.email, email);

    // 8. Student role calling Faculty/Admin endpoint receives real HTTP 403 Forbidden
    final restoredDio = restoredContainer.read(dioClientProvider);
    await expectLater(
      restoredDio.get('/admin/dashboard', parser: (d) => d),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, 'isForbidden', isTrue)),
    );
  }, skip: skipLive);

  test('Live Backend: Expired JWT triggers 401 handling and clears session', () async {
    expect(expiredJwt, isNotEmpty);
    final storage = InMemoryTokenStorage();
    await storage.saveSession(token: expiredJwt, role: 'student', userId: 1);

    final container = makeLiveContainer(storage);
    addTearDown(container.dispose);

    // Direct call to protected endpoint with expired JWT triggers interceptor 401 -> clears storage
    final dio = container.read(dioClientProvider);
    // Ensure AuthNotifier is initialized so `onSessionExpired` handler is wired
    container.read(authProvider);

    await expectLater(
      dio.get('/auth/me', parser: (d) => d),
      throwsA(isA<ApiException>().having((e) => e.statusCode, 'statusCode', 401)),
    );

    expect(await storage.getToken(), isNull);
    expect(container.read(authProvider).isAuthenticated, isFalse);
    expect(container.read(authProvider).sessionExpiredMessage, contains('expired'));
  }, skip: skipLive);

  testWidgets('Live Backend Widget: Faculty & Admin login and role-based UI navigation', (tester) async {
    HttpOverrides.global = null;

    tester.view.physicalSize = const Size(1280, 960);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final storage = InMemoryTokenStorage();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureTokenStorageProvider.overrideWithValue(storage),
          envConfigProvider.overrideWith(
            (ref) => EnvConfigNotifier(
              localConfigStorage: ref.watch(localConfigStorageProvider),
              initial: EnvConfig(environment: AppEnvironment.dev, apiBaseUrl: liveApiUrl),
            ),
          ),
        ],
        child: const ExamoraApp(),
      ),
    );

    // Wait for real SharedPreferences / session restoration on Splash -> auto-redirects to Login
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 250)));
    await tester.pumpAndSettle();
    expect(find.text('Sign In to Examora'), findsOneWidget);

    // Login as Faculty via Login UI Form against real FastAPI backend
    await tester.enterText(find.byType(TextFormField).first, seedFacultyEmail);
    await tester.enterText(find.byType(TextFormField).last, seedFacultyPassword);
    await tester.ensureVisible(find.byKey(const Key('login_submit_btn')));
    await tester.tap(find.byKey(const Key('login_submit_btn')));
    await tester.pump();

    for (int i = 0; i < 30; i++) {
      if (find.text('Faculty Courseware Dashboard').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    await tester.pumpAndSettle();
    expect(find.text('Faculty Courseware Dashboard'), findsOneWidget);

    // Logout from AppBar -> returns to Login screen
    await tester.tap(find.byTooltip('Sign Out'));
    await tester.pump();
    for (int i = 0; i < 20; i++) {
      if (find.text('Sign In to Examora').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    await tester.pumpAndSettle();
    expect(find.text('Sign In to Examora'), findsOneWidget);

    // Login as Administrator -> routes directly to Admin Governance Console
    await tester.enterText(find.byType(TextFormField).first, seedAdminEmail);
    await tester.enterText(find.byType(TextFormField).last, seedAdminPassword);
    await tester.ensureVisible(find.byKey(const Key('login_submit_btn')));
    await tester.tap(find.byKey(const Key('login_submit_btn')));
    await tester.pump();

    for (int i = 0; i < 30; i++) {
      if (find.text('Administrator Governance Console').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    await tester.pumpAndSettle();
    expect(find.text('Administrator Governance Console'), findsOneWidget);

    // Close Dio keep-alive HTTP connections & settle keep-alive timers cleanly.
    final container = ProviderScope.containerOf(tester.element(find.byType(ExamoraApp)));
    container.read(dioClientProvider).dio.close(force: true);
    await tester.pump(const Duration(seconds: 4));
  }, skip: liveApiUrl.isEmpty || seedFacultyEmail.isEmpty || seedAdminEmail.isEmpty);
}
