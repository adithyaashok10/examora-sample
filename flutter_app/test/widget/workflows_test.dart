import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/app/app.dart';
import 'package:examora_app/app/config/app_config.dart';
import 'package:examora_app/app/providers.dart';
import 'package:examora_app/core/accessibility/speech_service.dart';
import 'package:examora_app/core/accessibility/voice_command_service.dart';
import 'package:examora_app/core/api/api_client.dart';
import 'package:examora_app/core/storage/local_prefs_service.dart';
import 'package:examora_app/core/storage/secure_storage_service.dart';
import 'package:examora_app/features/administrator/presentation/admin_dashboard_screen.dart';
import 'package:examora_app/features/faculty/presentation/faculty_exam_editor_screen.dart';
import 'package:examora_app/features/student/presentation/student_exam_taking_screen.dart';
import 'package:examora_app/shared/models/user.dart';

class _MemSecure extends SecureStorageService {
  String? _tok;
  String? _role;
  int? _uid;
  String? _userJson;

  @override
  Future<void> saveSession({required String token, required String role, required int userId, String? userJson}) async {
    _tok = token;
    _role = role;
    _uid = userId;
    _userJson = userJson;
  }

  @override
  Future<String?> getToken() async => _tok;
  @override
  Future<String?> getRole() async => _role;
  @override
  Future<int?> getUserId() async => _uid;
  @override
  Future<String?> getUserJson() async => _userJson;
  @override
  Future<void> updateUserJson(String userJson) async => _userJson = userJson;
  @override
  Future<void> clearSession() async {
    _tok = null;
    _role = null;
    _uid = null;
    _userJson = null;
  }
}

class _MemPrefs extends LocalPrefsService {
  String _url = AppConfig.defaultApiBaseUrl;
  Map<String, dynamic>? _a11y;
  final Map<int, Map<int, Map<String, dynamic>>> _pending = {};

  @override
  Future<String> getApiBaseUrl() async => _url;

  @override
  Future<void> setApiBaseUrl(String url) async => _url = AppConfig.normalizeApiUrl(url);

  @override
  Future<Map<String, dynamic>?> getAccessibilitySettings() async => _a11y;

  @override
  Future<void> saveAccessibilitySettings(Map<String, dynamic> settings) async =>
      _a11y = Map<String, dynamic>.from(settings);

  @override
  Future<void> savePendingAnswers(int submissionId, Map<int, Map<String, dynamic>> pendingByQuestionId) async {
    _pending[submissionId] = Map.from(pendingByQuestionId);
  }

  @override
  Future<Map<int, Map<String, dynamic>>> loadPendingAnswers(int submissionId) async =>
      Map.from(_pending[submissionId] ?? {});

  @override
  Future<void> clearPendingAnswers(int submissionId) async => _pending.remove(submissionId);
}

class _CallbackAdapter implements HttpClientAdapter {
  final Future<ResponseBody> Function(RequestOptions options) onRequest;
  _CallbackAdapter(this.onRequest);

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStream, Future<void>? cancelFuture) =>
      onRequest(options);

  @override
  void close({bool force = false}) {}
}

class _SeededAuthNotifier extends AuthNotifier {
  _SeededAuthNotifier({
    required super.api,
    required super.apiClient,
    required super.secureStorage,
    required super.ref,
    required AuthState initial,
  }) {
    state = initial;
  }

  @override
  Future<void> initialize() async {}
}

Future<void> _pumpFrames(WidgetTester tester, {int count = 8, Duration step = const Duration(milliseconds: 50)}) async {
  for (int i = 0; i < count; i++) {
    await tester.pump(step);
  }
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('Authentication Login flow stores JWT and routes student to dashboard', (tester) async {
    tester.view.physicalSize = const Size(1280, 960);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final secure = _MemSecure();
    final prefs = _MemPrefs();
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:8000/api'));

    dio.httpClientAdapter = _CallbackAdapter((opts) async {
      if (opts.path == '/auth/login') {
        return ResponseBody.fromString(
          jsonEncode({
            'access_token': 'jwt-token-abc',
            'token_type': 'bearer',
            'role': 'student',
            'user_id': 11,
            'full_name': 'Maya Student',
          }),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      if (opts.path == '/auth/me') {
        return ResponseBody.fromString(
          jsonEncode({
            'id': 11,
            'email': 'maya@uni.edu',
            'full_name': 'Maya Student',
            'role': 'student',
            'is_active': true,
            'enrolled_courses': ['CST401'],
            'created_at': '2026-01-01T00:00:00Z',
          }),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      if (opts.path == '/student/profile') {
        return ResponseBody.fromString(
          jsonEncode({
            'id': 1,
            'user_id': 11,
            'category': 'none',
            'font_size': 'normal',
            'font_spacing': 'normal',
            'theme': 'light',
            'zoom_level': 1.0,
            'high_contrast': false,
            'screen_reader_opt': false,
            'keyboard_nav_opt': false,
            'tts_opt': false,
            'reading_ruler': false,
            'timer_announcement': true,
            'timer_interval_minutes': 5,
            'color_blindness_type': 'none',
            'custom_preferences': {},
            'updated_at': '2026-01-01T00:00:00Z',
          }),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      return ResponseBody.fromString('[]', 200, headers: {'content-type': ['application/json']});
    });

    final client = ApiClient(secureStorage: secure, localPrefs: prefs, dio: dio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureStorageProvider.overrideWithValue(secure),
          localPrefsProvider.overrideWithValue(prefs),
          apiClientProvider.overrideWithValue(client),
          speechServiceProvider.overrideWithValue(ExamoraSpeechService(enablePlatformPlugin: false)),
          voiceCommandServiceProvider.overrideWithValue(VoiceCommandService(enablePlatformPlugin: false)),
        ],
        child: const ExamoraApp(),
      ),
    );
    await _pumpFrames(tester);

    // Navigate from Landing -> Login
    await tester.ensureVisible(find.text('Sign In to Portal'));
    await tester.tap(find.text('Sign In to Portal'));
    await _pumpFrames(tester);

    await tester.enterText(find.byType(TextFormField).first, 'maya@uni.edu');
    await tester.enterText(find.byType(TextFormField).last, 'password123');
    await tester.ensureVisible(find.byKey(const Key('login_submit_btn')));
    await tester.tap(find.byKey(const Key('login_submit_btn')));
    await _pumpFrames(tester, count: 16);

    expect(await secure.getToken(), 'jwt-token-abc');
    expect(find.textContaining('Welcome back, Maya Student'), findsOneWidget);
  });

  testWidgets('Student Exam Taking supports MCQ, LaTeX, autosave, and offline error recovery', (tester) async {
    tester.view.physicalSize = const Size(1280, 1080);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final secure = _MemSecure();
    final prefs = _MemPrefs();
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:8000/api'));
    var failNetworkSaves = true;

    dio.httpClientAdapter = _CallbackAdapter((opts) async {
      if (opts.path == '/submissions/55/exam') {
        return ResponseBody.fromString(
          jsonEncode({
            'submission_id': 55,
            'exam_id': 9,
            'title': 'Algorithms Final',
            'subject': 'CS204',
            'duration_minutes': 60,
            'remaining_seconds': 3500,
            'end_time_deadline': '2026-12-30T12:00:00Z',
            'questions': [
              {
                'id': 101,
                'question_number': 1,
                'question_text': 'What is the time complexity of binary search?',
                'question_type': 'mcq',
                'marks': 2.0,
                'page_number': 1,
                'latex_content': r'\log_2 n',
                'options': [
                  {'id': 1001, 'option_label': 'A', 'option_text': 'O(n)'},
                  {'id': 1002, 'option_label': 'B', 'option_text': 'O(log n)'},
                ],
              }
            ],
          }),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      if (opts.path == '/submissions/55/answers') {
        if (failNetworkSaves) {
          throw DioException(
            requestOptions: opts,
            type: DioExceptionType.connectionError,
          );
        }
        return ResponseBody.fromString(
          jsonEncode({'status': 'saved', 'question_id': 101, 'saved_at': '2026-12-29T12:00:00Z', 'message': 'Saved'}),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      return ResponseBody.fromString('{}', 200, headers: {'content-type': ['application/json']});
    });

    final client = ApiClient(secureStorage: secure, localPrefs: prefs, dio: dio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureStorageProvider.overrideWithValue(secure),
          localPrefsProvider.overrideWithValue(prefs),
          apiClientProvider.overrideWithValue(client),
          speechServiceProvider.overrideWithValue(ExamoraSpeechService(enablePlatformPlugin: false)),
          voiceCommandServiceProvider.overrideWithValue(VoiceCommandService(enablePlatformPlugin: false)),
          authProvider.overrideWith((ref) => _SeededAuthNotifier(
                api: ref.read(examoraApiProvider),
                apiClient: client,
                secureStorage: secure,
                ref: ref,
                initial: const AuthState(
                  initialized: true,
                  token: 'tok',
                  user: AppUser(id: 11, email: 'maya@uni.edu', fullName: 'Maya Student', role: 'student'),
                ),
              )),
        ],
        child: const MaterialApp(home: StudentExamTakingScreen(submissionId: 55)),
      ),
    );
    await _pumpFrames(tester);

    expect(find.textContaining('What is the time complexity of binary search?'), findsOneWidget);

    // Pick option B while offline
    await tester.ensureVisible(find.text('B. O(log n)'));
    await tester.tap(find.text('B. O(log n)'));
    await tester.pump(const Duration(milliseconds: 700));
    await _pumpFrames(tester);

    expect(find.textContaining('Offline backup kept'), findsOneWidget);
    final pending = await prefs.loadPendingAnswers(55);
    expect(pending[101]?['selected_option_id'], 1002);

    // Recover network and trigger manual save
    failNetworkSaves = false;
    await tester.ensureVisible(find.text('Save (Alt+S)'));
    await tester.tap(find.text('Save (Alt+S)'));
    await _pumpFrames(tester);
    expect(find.text('Saved to server'), findsOneWidget);
  });

  testWidgets('Faculty Exam Editor loads metadata and questions from backend', (tester) async {
    tester.view.physicalSize = const Size(1280, 1200);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final secure = _MemSecure();
    final prefs = _MemPrefs();
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:8000/api'));
    dio.httpClientAdapter = _CallbackAdapter((opts) async {
      if (opts.path == '/exams/12') {
        return ResponseBody.fromString(
          jsonEncode({
            'id': 12,
            'title': 'CST401 Artificial Intelligence',
            'subject': 'CST401',
            'description': 'University Paper',
            'faculty_id': 3,
            'duration_minutes': 180,
            'total_marks': 100.0,
            'passing_marks': 40.0,
            'max_attempts': 1,
            'status': 'draft',
            'accessibility_score': 82.0,
            'created_at': '2026-01-01T00:00:00Z',
            'updated_at': '2026-01-01T00:00:00Z',
          }),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      if (opts.path == '/exams/12/questions') {
        return ResponseBody.fromString(
          jsonEncode([
            {
              'id': 201,
              'exam_id': 12,
              'question_number': 1,
              'question_text': 'Define heuristic search.',
              'question_type': 'descriptive',
              'marks': 3.0,
              'page_number': 1,
              'options': [],
              'created_at': '2026-01-01T00:00:00Z',
            }
          ]),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      return ResponseBody.fromString('{}', 200, headers: {'content-type': ['application/json']});
    });

    final client = ApiClient(
      secureStorage: secure,
      localPrefs: prefs,
      dio: dio,
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureStorageProvider.overrideWithValue(secure),
          localPrefsProvider.overrideWithValue(prefs),
          apiClientProvider.overrideWithValue(client),
          speechServiceProvider.overrideWithValue(ExamoraSpeechService(enablePlatformPlugin: false)),
          authProvider.overrideWith((ref) => _SeededAuthNotifier(
                api: ref.read(examoraApiProvider),
                apiClient: client,
                secureStorage: secure,
                ref: ref,
                initial: const AuthState(
                  initialized: true,
                  token: 'ftok',
                  user: AppUser(id: 3, email: 'fac@uni.edu', fullName: 'Dr. Sarah', role: 'faculty'),
                ),
              )),
        ],
        child: const MaterialApp(home: FacultyExamEditorScreen(examId: 12)),
      ),
    );
    await _pumpFrames(tester);

    expect(find.text('CST401 Artificial Intelligence'), findsWidgets);
    await tester.scrollUntilVisible(
      find.textContaining('Define heuristic search.'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.textContaining('Define heuristic search.'), findsOneWidget);
  });

  testWidgets('Admin Dashboard loads KPI metrics, users, and audit logs', (tester) async {
    tester.view.physicalSize = const Size(1280, 1080);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final secure = _MemSecure();
    final prefs = _MemPrefs();
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:8000/api'));
    dio.httpClientAdapter = _CallbackAdapter((opts) async {
      if (opts.path == '/admin/dashboard') {
        return ResponseBody.fromString(
          jsonEncode({
            'total_users': 42,
            'student_count': 35,
            'faculty_count': 6,
            'admin_count': 1,
            'total_exams': 12,
            'published_exams': 8,
            'draft_exams': 4,
            'total_submissions': 110,
            'avg_accessibility_score': 91.5,
            'system_status': 'operational',
          }),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      if (opts.path == '/admin/users') {
        return ResponseBody.fromString(
          jsonEncode([
            {
              'id': 11,
              'email': 'maya@uni.edu',
              'full_name': 'Maya Student',
              'role': 'student',
              'is_active': true,
              'enrolled_courses': ['CST401'],
              'created_at': '2026-01-01T00:00:00Z',
            }
          ]),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      if (opts.path == '/admin/audit-logs') {
        return ResponseBody.fromString(
          jsonEncode([
            {
              'id': 1,
              'user_id': 3,
              'action': 'publish_exam',
              'resource_type': 'exam',
              'resource_id': '12',
              'details': {'msg': 'Published CST401'},
              'created_at': '2026-01-01T00:00:00Z',
            }
          ]),
          200,
          headers: {'content-type': ['application/json']},
        );
      }
      return ResponseBody.fromString('[]', 200, headers: {'content-type': ['application/json']});
    });

    final client = ApiClient(secureStorage: secure, localPrefs: prefs, dio: dio);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureStorageProvider.overrideWithValue(secure),
          localPrefsProvider.overrideWithValue(prefs),
          apiClientProvider.overrideWithValue(client),
          speechServiceProvider.overrideWithValue(ExamoraSpeechService(enablePlatformPlugin: false)),
          authProvider.overrideWith((ref) => _SeededAuthNotifier(
                api: ref.read(examoraApiProvider),
                apiClient: client,
                secureStorage: secure,
                ref: ref,
                initial: const AuthState(
                  initialized: true,
                  token: 'atok',
                  user: AppUser(id: 1, email: 'admin@uni.edu', fullName: 'Platform Admin', role: 'admin'),
                ),
              )),
        ],
        child: const MaterialApp(home: AdminDashboardScreen()),
      ),
    );
    await _pumpFrames(tester);

    expect(find.textContaining('35S'), findsOneWidget);
    expect(find.text('Maya Student'), findsOneWidget);
    expect(find.textContaining('publish_exam'), findsOneWidget);
  });
}
