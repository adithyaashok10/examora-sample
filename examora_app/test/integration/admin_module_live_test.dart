import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/core/errors/api_exception.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/features/administrator/data/admin_repository.dart';
import 'package:examora_app/features/administrator/presentation/admin_dashboard_screen.dart';
import 'package:examora_app/features/authentication/domain/models/auth_models.dart';
import 'package:examora_app/features/authentication/domain/models/user_model.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';

class _MemStorage extends SecureTokenStorage {
  String? _token;
  String? _role;
  int? _uid;
  String? _userJson;

  @override
  Future<void> saveSession({required String token, required String role, required int userId, String? userJson}) async {
    _token = token;
    _role = role;
    _uid = userId;
    if (userJson != null) _userJson = userJson;
  }

  @override
  Future<String?> getToken() async => _token;
  @override
  Future<String?> getRole() async => _role;
  @override
  Future<int?> getUserId() async => _uid;
  @override
  Future<String?> getUserJson() async => _userJson;
  @override
  Future<void> saveUserJson(String userJson) async => _userJson = userJson;

  @override
  Future<void> clearSession() async {
    _token = null;
    _role = null;
    _uid = null;
    _userJson = null;
  }
}

void main() {
  const liveApiUrl = String.fromEnvironment('EXAMORA_LIVE_API_URL', defaultValue: '');
  const seedAdminEmail = String.fromEnvironment('EXAMORA_TEST_ADMIN_EMAIL', defaultValue: '');
  const seedAdminPassword = String.fromEnvironment('EXAMORA_TEST_ADMIN_PASSWORD', defaultValue: '');
  const seedFacultyEmail = String.fromEnvironment('EXAMORA_TEST_FACULTY_EMAIL', defaultValue: '');
  const seedFacultyPassword = String.fromEnvironment('EXAMORA_TEST_FACULTY_PASSWORD', defaultValue: '');

  final skipLive = (liveApiUrl.isEmpty || seedAdminEmail.isEmpty || seedFacultyEmail.isEmpty)
      ? 'Requires --dart-define=EXAMORA_LIVE_API_URL plus admin and faculty seed flags.'
      : null;

  setUp(() {
    HttpOverrides.global = null;
    SharedPreferences.setMockInitialValues({});
  });

  ProviderContainer makeContainer(SecureTokenStorage storage) {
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

  test('Live Admin RBAC & Full Admin API Workflow against FastAPI', () async {
    // 1. Unauthenticated requests must receive 401
    final anonStorage = _MemStorage();
    final anonContainer = makeContainer(anonStorage);
    addTearDown(() {
      anonContainer.read(dioClientProvider).dio.close(force: true);
      anonContainer.dispose();
    });
    final anonRepo = anonContainer.read(adminRepositoryProvider);
    await expectLater(
      anonRepo.getDashboardStats(),
      throwsA(isA<ApiException>().having((e) => e.isUnauthorized, '401', true)),
    );
    await expectLater(
      anonRepo.getUsers(),
      throwsA(isA<ApiException>().having((e) => e.isUnauthorized, '401', true)),
    );

    // 2. Register Student and assert 403 Forbidden on admin endpoints
    final studentStorage = _MemStorage();
    final studentContainer = makeContainer(studentStorage);
    addTearDown(() {
      studentContainer.read(dioClientProvider).dio.close(force: true);
      studentContainer.dispose();
    });
    final studentEmail = 'admin_rbac_${DateTime.now().millisecondsSinceEpoch}@examora.edu';
    final regOk = await studentContainer.read(authProvider.notifier).register(
          RegisterRequest(
            email: studentEmail,
            password: 'User@123456',
            fullName: 'RBAC Student Target',
            role: 'student',
            academicYear: '2nd Year',
            semester: 'Semester 4',
          ),
        );
    expect(regOk, isTrue);
    final targetStudentId = studentContainer.read(authProvider).user!.id;

    final stuAdminRepo = studentContainer.read(adminRepositoryProvider);
    await expectLater(
      stuAdminRepo.getDashboardStats(),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, '403', true)),
    );
    await expectLater(
      stuAdminRepo.getUsers(),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, '403', true)),
    );
    await expectLater(
      stuAdminRepo.updateUserRole(targetStudentId, 'admin'),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, '403', true)),
    );
    await expectLater(
      stuAdminRepo.getAuditLogs(),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, '403', true)),
    );

    // 3. Faculty login must also receive 403 Forbidden on all /api/admin/* endpoints
    final facultyStorage = _MemStorage();
    final facultyContainer = makeContainer(facultyStorage);
    addTearDown(() {
      facultyContainer.read(dioClientProvider).dio.close(force: true);
      facultyContainer.dispose();
    });
    final facOk = await facultyContainer.read(authProvider.notifier).login(
          email: seedFacultyEmail,
          password: seedFacultyPassword,
        );
    expect(facOk, isTrue);
    final facAdminRepo = facultyContainer.read(adminRepositoryProvider);
    await expectLater(
      facAdminRepo.getDashboardStats(),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, '403', true)),
    );
    await expectLater(
      facAdminRepo.getUsers(),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, '403', true)),
    );
    await expectLater(
      facAdminRepo.getAuditLogs(),
      throwsA(isA<ApiException>().having((e) => e.isForbidden, '403', true)),
    );

    // 4. Admin login & complete end-to-end API checks
    final adminStorage = _MemStorage();
    final adminContainer = makeContainer(adminStorage);
    addTearDown(() {
      adminContainer.read(dioClientProvider).dio.close(force: true);
      adminContainer.dispose();
    });
    final adminOk = await adminContainer.read(authProvider.notifier).login(
          email: seedAdminEmail,
          password: seedAdminPassword,
        );
    expect(adminOk, isTrue);
    expect(adminContainer.read(authProvider).user?.role, UserRole.admin);

    final adminRepo = adminContainer.read(adminRepositoryProvider);
    final stats = await adminRepo.getDashboardStats();
    expect(stats.totalUsers, greaterThanOrEqualTo(3));
    expect(stats.studentCount, greaterThanOrEqualTo(1));
    expect(stats.facultyCount, greaterThanOrEqualTo(1));
    expect(stats.adminCount, greaterThanOrEqualTo(1));
    expect(stats.systemStatus, 'operational');

    final users = await adminRepo.getUsers();
    expect(users.any((u) => u.email == studentEmail), isTrue);
    expect(users.any((u) => u.email == seedAdminEmail), isTrue);

    // Update student -> faculty -> back to student (ensures role PUT works and records audit logs)
    final promoted = await adminRepo.updateUserRole(targetStudentId, 'faculty');
    expect(promoted.role, UserRole.faculty);

    final restored = await adminRepo.updateUserRole(targetStudentId, 'student');
    expect(restored.role, UserRole.student);

    // Update academic profile categorization
    final categorized = await adminRepo.updateUserAcademicProfile(
      targetStudentId,
      enrolledCourses: const ['CST401', 'CS302'],
      academicYear: '3rd Year',
      semester: 'Semester 6',
    );
    expect(categorized.enrolledCourses, containsAll(const ['CST401', 'CS302']));
    expect(categorized.academicYear, '3rd Year');
    expect(categorized.semester, 'Semester 6');

    // Audit logs must record real role & categorization mutations
    final logs = await adminRepo.getAuditLogs();
    expect(logs.any((l) => l.action == 'CHANGE_USER_ROLE' && l.resourceId == '$targetStudentId'), isTrue);
    expect(
      logs.any((l) => l.action == 'UPDATE_STUDENT_CATEGORIZATION' && l.resourceId == '$targetStudentId'),
      isTrue,
    );

    // Analytics accessible to admin role
    final analytics = await adminRepo.getPlatformAnalytics();
    expect(analytics.totalExams, greaterThanOrEqualTo(0));
  }, skip: skipLive);

  testWidgets('AdminDashboardScreen responsive Desktop DataTable, Filters, Profile Modal & Mobile Cards',
      (tester) async {
    final adminStorage = _MemStorage();
    final bootstrap = makeContainer(adminStorage);
    addTearDown(() {
      bootstrap.read(dioClientProvider).dio.close(force: true);
      bootstrap.dispose();
    });

    await tester.runAsync(() async {
      final ok = await bootstrap.read(authProvider.notifier).login(
            email: seedAdminEmail,
            password: seedAdminPassword,
          );
      expect(ok, isTrue);
    });

    // Desktop layout verification (>= 900px)
    tester.view.physicalSize = const Size(1440, 1200);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureTokenStorageProvider.overrideWithValue(adminStorage),
          envConfigProvider.overrideWith(
            (ref) => EnvConfigNotifier(
              localConfigStorage: ref.watch(localConfigStorageProvider),
              initial: EnvConfig(environment: AppEnvironment.dev, apiBaseUrl: liveApiUrl),
            ),
          ),
        ],
        child: const MaterialApp(home: AdminDashboardScreen()),
      ),
    );

    for (int i = 0; i < 30; i++) {
      if (find.byType(DataTable).evaluate().isNotEmpty && find.text('System Administrator').evaluate().isNotEmpty) {
        break;
      }
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }

    expect(find.text('Administrator Governance Console'), findsOneWidget);
    expect(find.byType(DataTable), findsNWidgets(2));
    expect(find.text('System Administrator'), findsWidgets);
    expect(find.textContaining('Security Audit Logs & System Activity'), findsOneWidget);

    // Filter by 'Students' role chip, then 'Admins', then restore 'All'
    await tester.tap(find.widgetWithText(ChoiceChip, 'Students'));
    await tester.pump();
    await tester.tap(find.widgetWithText(ChoiceChip, 'Admins'));
    await tester.pump();
    expect(find.text('System Administrator'), findsWidgets);

    // Open Inspect / Edit modal for Admin user and save via real PUT /api/admin/users/{id}/academic-profile
    final inspectBtn = find.text('Inspect / Edit').first;
    await tester.ensureVisible(inspectBtn);
    await tester.pumpAndSettle();
    await tester.tap(inspectBtn);
    await tester.pumpAndSettle();
    expect(find.textContaining('User Profile • System Administrator'), findsOneWidget);
    await tester.tap(find.byKey(const Key('admin_save_user_btn')));
    for (int i = 0; i < 20; i++) {
      if (find.textContaining('Updated profile for').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.textContaining('Updated profile for System Administrator.'), findsOneWidget);

    await tester.tap(find.widgetWithText(ChoiceChip, 'All'));
    await tester.pump();

    // Switch to Mobile layout (< 900px): DataTable replaced by responsive cards with 'Details' buttons
    tester.view.physicalSize = const Size(420, 820);
    await tester.pumpAndSettle();
    expect(find.byType(DataTable), findsNothing);
    for (int s = 0; s < 6 && find.text('Details').evaluate().isEmpty; s++) {
      await tester.drag(find.byType(ListView).first, const Offset(0, -300));
      await tester.pumpAndSettle();
    }
    expect(find.text('Details'), findsWidgets);

    // Close Dio cleanly and drain FakeAsync timers
    ProviderScope.containerOf(tester.element(find.byType(AdminDashboardScreen)))
        .read(dioClientProvider)
        .dio
        .close(force: true);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 65));
  }, skip: skipLive != null);
}
