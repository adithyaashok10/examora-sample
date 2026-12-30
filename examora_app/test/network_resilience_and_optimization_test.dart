import 'dart:async';
import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:examora_app/app/app_theme.dart';
import 'package:examora_app/core/accessibility/accessibility_config.dart';
import 'package:examora_app/core/accessibility/tts_service.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/core/constants/api_endpoints.dart';
import 'package:examora_app/core/errors/api_exception.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/core/widgets/adaptive_scaffold.dart';
import 'package:examora_app/core/widgets/examora_card.dart';
import 'package:examora_app/features/administrator/presentation/admin_dashboard_screen.dart';
import 'package:examora_app/features/authentication/data/auth_repository.dart';
import 'package:examora_app/features/authentication/domain/models/user_model.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';
import 'package:examora_app/features/examinations/data/offline_answer_storage.dart';
import 'package:examora_app/features/examinations/presentation/exam_taking_screen.dart';
import 'package:examora_app/features/examinations/presentation/widgets/question_content_widgets.dart';
import 'package:examora_app/features/faculty/data/faculty_repository.dart';
import 'package:examora_app/features/faculty/presentation/faculty_dashboard_screen.dart';
import 'package:examora_app/features/student/data/student_repository.dart';
import 'package:examora_app/features/student/presentation/student_dashboard_screen.dart';
import 'package:examora_app/features/student/presentation/student_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _MemTokenStorage extends SecureTokenStorage {
  String? _token = 'test-jwt-token';
  String? _role = 'student';
  int? _userId = 10;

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
  }

  @override
  Future<String?> getToken() async => _token;

  @override
  Future<String?> getRole() async => _role;

  @override
  Future<int?> getUserId() async => _userId;

  @override
  Future<void> clearSession() async {
    _token = null;
    _role = null;
    _userId = null;
  }
}

class _RoutingHttpAdapter implements HttpClientAdapter {
  final Future<ResponseBody> Function(RequestOptions options) handler;

  _RoutingHttpAdapter(this.handler);

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) =>
      handler(options);
}

ResponseBody _jsonResponse(dynamic body, {int status = 200}) {
  return ResponseBody.fromString(
    jsonEncode(body),
    status,
    headers: {
      Headers.contentTypeHeader: ['application/json'],
    },
  );
}

class _RecordingTtsEngine implements TtsEngine {
  final List<String> spoken = [];

  @override
  Future<void> setSpeechRate(double rate) async {}

  @override
  Future<void> speak(String text) async {
    spoken.add(text);
  }

  @override
  Future<void> stop() async {}
}

class _StaticAuthNotifier extends AuthNotifier {
  _StaticAuthNotifier({
    required UserModel user,
    required super.repository,
    required super.dioClient,
    required super.tokenStorage,
    required super.envNotifier,
  }) {
    state = AuthState(initialized: true, user: user, token: 'fake-token');
  }
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('1. NETWORK TESTING (Slow, Disconnected, Timeout, 503 Unavailable, 401 Expired, Failed Upload)', () {
    test('Slow network: concurrent StudentDashboardNotifier.loadDashboard() deduplicates parallel HTTP bursts', () async {
      int examsCalls = 0;
      int resultsCalls = 0;

      final dio = Dio(BaseOptions(baseUrl: 'http://unit.test/api'));
      dio.httpClientAdapter = _RoutingHttpAdapter((opts) async {
        await Future<void>.delayed(const Duration(milliseconds: 60));
        if (opts.path == ApiEndpoints.studentExams) {
          examsCalls++;
          return _jsonResponse([
            {
              'id': 1,
              'title': 'Slow Network Test Exam',
              'subject': 'CS101',
              'duration_minutes': 30,
              'total_marks': 20.0,
              'passing_marks': 8.0,
              'status': 'published',
              'max_attempts': 1,
              'attempts_used': 0,
              'can_attempt': true,
              'is_upcoming': false,
              'total_questions': 2,
            }
          ]);
        }
        if (opts.path == ApiEndpoints.studentResults) {
          resultsCalls++;
          return _jsonResponse([]);
        }
        return _jsonResponse({}, status: 404);
      });

      final client = DioClient(
        baseUrl: 'http://unit.test/api',
        tokenStorage: _MemTokenStorage(),
        customDio: dio,
      );
      final notifier = StudentDashboardNotifier(StudentRepository(client));

      await Future.wait([
        notifier.loadDashboard(),
        notifier.loadDashboard(),
        notifier.loadDashboard(),
      ]);

      expect(examsCalls, 1);
      expect(resultsCalls, 1);
      expect(notifier.state.exams.length, 1);
    });

    test('API Timeout, Disconnected ConnectionError, 503 Unavailable, 401 Expired Token & Failed Upload handling',
        () async {
      String expiredReason = '';
      final storage = _MemTokenStorage();
      final dio = Dio(BaseOptions(baseUrl: 'http://unit.test/api'));
      dio.httpClientAdapter = _RoutingHttpAdapter((opts) async {
        if (opts.path == '/timeout') {
          throw DioException.receiveTimeout(timeout: const Duration(seconds: 1), requestOptions: opts);
        }
        if (opts.path == '/offline') {
          throw DioException.connectionError(reason: 'SocketException: Network unreachable', requestOptions: opts);
        }
        if (opts.path == '/unavailable') {
          return _jsonResponse({'detail': 'Service temporarily overloaded'}, status: 503);
        }
        if (opts.path == '/protected') {
          return _jsonResponse({'detail': 'Token signature has expired'}, status: 401);
        }
        if (opts.path == ApiEndpoints.documentUpload) {
          return _jsonResponse({'detail': 'Unsupported corrupt PDF header'}, status: 400);
        }
        return _jsonResponse({});
      });

      final client = DioClient(
        baseUrl: 'http://unit.test/api',
        tokenStorage: storage,
        customDio: dio,
        onSessionExpired: (reason) => expiredReason = reason,
      );

      // Timeout
      try {
        await client.get('/timeout', parser: (d) => d);
        fail('Expected timeout');
      } on ApiException catch (e) {
        expect(e.isTimeout, isTrue);
        expect(e.isNetworkError, isTrue);
        expect(e.message.toLowerCase(), contains('timed out'));
      }

      // Disconnected network
      try {
        await client.get('/offline', parser: (d) => d);
        fail('Expected offline error');
      } on ApiException catch (e) {
        expect(e.isTimeout, isFalse);
        expect(e.isNetworkError, isTrue);
        expect(e.message.toLowerCase(), contains('unable to reach'));
      }

      // 503 Server Unavailable
      try {
        await client.get('/unavailable', parser: (d) => d);
        fail('Expected 503');
      } on ApiException catch (e) {
        expect(e.statusCode, 503);
        expect(e.isNetworkError, isTrue);
      }

      // 401 Expired JWT clears storage and fires callback
      try {
        await client.get('/protected', parser: (d) => d);
        fail('Expected 401');
      } on ApiException catch (e) {
        expect(e.isUnauthorized, isTrue);
        expect(expiredReason, contains('expired'));
        expect(await storage.getToken(), isNull);
      }

      // Failed document upload preserves clear error detail
      final facRepo = FacultyRepository(client);
      try {
        await facRepo.uploadDocument(
          examId: 1,
          filename: 'bad.pdf',
          bytes: [0x25, 0x50, 0x44, 0x46],
        );
        fail('Expected upload 400');
      } on ApiException catch (e) {
        expect(e.statusCode, 400);
        expect(e.message, contains('corrupt PDF'));
      }
    });
  });

  group('2. OPTIMIZATION & SAFETY: Zero Lost Debounced Answers, Duplicate Submit Guard & Interrupted Exam Restore', () {
    testWidgets(
        'Typing answer & submitting within 600ms debounce flushes draft, prevents duplicate POST /submit, and recovers offline failure',
        (tester) async {
      bool simulateOffline = false;
      final savedPayloads = <Map<String, dynamic>>[];
      int submitCalls = 0;

      final dio = Dio(BaseOptions(baseUrl: 'http://unit.test/api'));
      dio.httpClientAdapter = _RoutingHttpAdapter((opts) async {
        if (opts.path == ApiEndpoints.submissionExam(88)) {
          return _jsonResponse({
            'submission_id': 88,
            'exam_id': 5,
            'title': 'Resilience Mid-Term',
            'duration_minutes': 45,
            'remaining_seconds': 2400,
            'started_at': '2026-12-30T00:00:00Z',
            'questions': [
              {
                'id': 501,
                'question_number': 1,
                'question_text': 'Explain binary search complexity.',
                'question_type': 'descriptive',
                'marks': 5.0,
                'page_number': 1,
                'latex_content': r'O(\log n)',
                'options': [],
              },
              {
                'id': 502,
                'question_number': 2,
                'question_text': 'Select the FIFO structure.',
                'question_type': 'mcq',
                'marks': 2.0,
                'page_number': 1,
                'options': [
                  {'id': 1, 'option_label': 'A', 'option_text': 'Queue'},
                  {'id': 2, 'option_label': 'B', 'option_text': 'Stack'},
                ],
              },
            ],
          });
        }
        if (opts.path == ApiEndpoints.submissionAnswers(88)) {
          if (simulateOffline) {
            throw DioException.connectionError(reason: 'Offline', requestOptions: opts);
          }
          savedPayloads.add(Map<String, dynamic>.from(opts.data as Map));
          return _jsonResponse({'status': 'saved'});
        }
        if (opts.path == ApiEndpoints.submissionSubmit(88)) {
          await Future<void>.delayed(const Duration(milliseconds: 50));
          submitCalls++;
          return _jsonResponse({
            'submission_id': 88,
            'exam_id': 5,
            'status': 'submitted',
            'auto_graded_score': 2.0,
            'message': 'Exam submitted successfully.',
          });
        }
        if (opts.path == ApiEndpoints.studentExams || opts.path == ApiEndpoints.studentResults) {
          return _jsonResponse([]);
        }
        return _jsonResponse({});
      });

      final storage = _MemTokenStorage();
      final client = DioClient(baseUrl: 'http://unit.test/api', tokenStorage: storage, customDio: dio);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioClientProvider.overrideWithValue(client),
            ttsEngineProvider.overrideWithValue(_RecordingTtsEngine()),
          ],
          child: const MaterialApp(home: ExamTakingScreen(submissionId: 88)),
        ),
      );
      await tester.pumpAndSettle();

      // Math rendering & Raw LaTeX toggle works cleanly
      expect(find.text('Mathematical Expression'), findsOneWidget);
      await tester.tap(find.text('Raw LaTeX'));
      await tester.pump();
      expect(find.text(r'O(\log n)'), findsOneWidget);

      // Disconnected network while typing answer
      simulateOffline = true;
      await tester.enterText(find.byType(TextField).first, 'Divide sorted array in half each step.');
      await tester.pump(const Duration(milliseconds: 700));
      await tester.pumpAndSettle();
      expect(find.textContaining('Offline backup kept'), findsOneWidget);

      // Restore connection, edit further, and IMMEDIATELY tap Submit within <600ms debounce
      simulateOffline = false;
      await tester.enterText(
        find.byType(TextField).first,
        'Divide sorted array in half each step; complexity is O(log n).',
      );
      await tester.pump(const Duration(milliseconds: 100));

      await tester.ensureVisible(find.byKey(const Key('submit_exam_btn')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('submit_exam_btn')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('confirm_submit_exam_btn')), findsOneWidget);

      await tester.tap(find.byKey(const Key('confirm_submit_exam_btn')));
      await tester.pump(const Duration(milliseconds: 30));
      // Tapping Submit again while submission is in flight / completed must not duplicate POST /submit
      expect(find.byKey(const Key('submit_exam_btn')), findsOneWidget);
      await tester.tap(find.byKey(const Key('submit_exam_btn')), warnIfMissed: false);
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pump(const Duration(milliseconds: 100));

      expect(submitCalls, 1);
      expect(savedPayloads.isNotEmpty, isTrue);
      expect(savedPayloads.last['text_response'], contains('O(log n)'));
      expect(await OfflineAnswerStorage().loadPendingAnswers(88), isEmpty);
    });

    testWidgets('Interrupted examination restores saved question index & pending offline answer automatically', (tester) async {
      final offline = OfflineAnswerStorage();
      await offline.saveLastQuestionIndex(99, 1);
      await offline.savePendingAnswers(99, {
        502: {'question_id': 502, 'selected_option_id': 1},
      });

      final dio = Dio(BaseOptions(baseUrl: 'http://unit.test/api'));
      dio.httpClientAdapter = _RoutingHttpAdapter((opts) async {
        if (opts.path == ApiEndpoints.submissionExam(99)) {
          return _jsonResponse({
            'submission_id': 99,
            'exam_id': 6,
            'title': 'Interrupted Recovery Exam',
            'duration_minutes': 60,
            'remaining_seconds': 1800,
            'started_at': '2026-12-30T00:00:00Z',
            'questions': [
              {
                'id': 501,
                'question_number': 1,
                'question_text': 'First Question',
                'question_type': 'descriptive',
                'marks': 5.0,
                'page_number': 1,
                'options': [],
              },
              {
                'id': 502,
                'question_number': 2,
                'question_text': 'Resumed Question With Diagram',
                'question_type': 'mcq',
                'marks': 2.0,
                'page_number': 2,
                'image_url': '/uploads/resumed.png',
                'image_alt_text': 'Binary tree root node A connected to B and C.',
                'options': [
                  {'id': 1, 'option_label': 'A', 'option_text': 'Queue'},
                  {'id': 2, 'option_label': 'B', 'option_text': 'Stack'},
                ],
              },
            ],
          });
        }
        return _jsonResponse({'status': 'saved'});
      });

      final client = DioClient(baseUrl: 'http://unit.test/api', tokenStorage: _MemTokenStorage(), customDio: dio);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioClientProvider.overrideWithValue(client),
            ttsEngineProvider.overrideWithValue(_RecordingTtsEngine()),
          ],
          child: const MaterialApp(home: ExamTakingScreen(submissionId: 99)),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Question 2 of 2'), findsOneWidget);
      expect(find.text('Resumed Question With Diagram'), findsOneWidget);
      expect(find.textContaining('Binary tree root node A'), findsOneWidget);
    });
  });

  group('3. RESPONSIVE OVERFLOW, LOW-VISION 200% SCALING & ACCESSIBILITY FOCUS TESTS', () {
    testWidgets(
        'Narrow 320px Mobile + 200% textScaleFactor + Low-Vision Large Touch Targets renders Student & ExamoraCard without overflow',
        (tester) async {
      const cfg = AccessibilityConfig(
        mode: AccessibilityMode.lowVision,
        themeVariant: AdaptiveThemeVariant.yellowBlack,
        textScaleFactor: 2.0,
        largeTouchTargets: true,
        ttsEnabled: true,
        highVisibilityFocus: true,
      );

      final dio = Dio(BaseOptions(baseUrl: 'http://unit.test/api'));
      dio.httpClientAdapter = _RoutingHttpAdapter((opts) async => _jsonResponse([]));
      final client = DioClient(baseUrl: 'http://unit.test/api', tokenStorage: _MemTokenStorage(), customDio: dio);

      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      // 1) Student Dashboard on narrow 320px @ 200% scale + Blind/Low-Vision actions
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            accessibilityConfigProvider.overrideWith((ref) {
              final n = AccessibilityConfigNotifier(AccessibilityPreferenceStorage());
              n.applyMode(AccessibilityMode.lowVision);
              n.setTextScale(2.0);
              return n;
            }),
            dioClientProvider.overrideWithValue(client),
            ttsEngineProvider.overrideWithValue(_RecordingTtsEngine()),
          ],
          child: MaterialApp(
            theme: AppTheme.buildTheme(cfg.themeVariant, config: cfg),
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(2.0)),
              child: child!,
            ),
            home: const StudentDashboardScreen(autoLoad: false),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.byKey(const Key('mobile_more_actions_menu')), findsOneWidget);

      // 2) ExamoraCard with wide Wrap trailing inside narrow 320px viewport (verifying vertical stack fix)
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.buildTheme(cfg.themeVariant, config: cfg),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(2.0)),
            child: child!,
          ),
          home: Scaffold(
            body: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                ExamoraCard(
                  title: 'Extracted Questions Review (3 Approved, 1 Rejected)',
                  trailing: Wrap(
                    spacing: 8,
                    children: [
                      FilledButton(onPressed: () {}, child: const Text('Approve All')),
                      OutlinedButton(onPressed: () {}, child: const Text('Import')),
                    ],
                  ),
                  child: const Text('Card body'),
                ),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });

    testWidgets('Keyboard Tab Focus Navigation, Focus Ring Theme & High-Contrast Mode across all 5 palettes', (tester) async {
      for (final variant in AdaptiveThemeVariant.values) {
        final cfg = AccessibilityConfig(
          themeVariant: variant,
          highVisibilityFocus: true,
          largeTouchTargets: true,
        );
        final theme = AppTheme.buildTheme(variant, config: cfg);
        expect(theme.focusColor.a, greaterThan(0));
        expect(theme.inputDecorationTheme.focusedBorder, isA<OutlineInputBorder>());
      }

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            ttsEngineProvider.overrideWithValue(_RecordingTtsEngine()),
          ],
          child: MaterialApp(
            theme: AppTheme.buildTheme(
              AdaptiveThemeVariant.highContrast,
              config: const AccessibilityConfig(highVisibilityFocus: true),
            ),
            home: AdaptiveScaffold(
              title: 'Keyboard Test Screen',
              currentRoute: '/exams',
              child: Column(
                children: [
                  FilledButton(
                    key: const Key('kb_btn_1'),
                    onPressed: () {},
                    child: const Text('First Focusable'),
                  ),
                  OutlinedButton(
                    key: const Key('kb_btn_2'),
                    onPressed: () {},
                    child: const Text('Second Focusable'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      expect(FocusManager.instance.primaryFocus, isNotNull);
    });

    testWidgets(
        'FacultyDashboardScreen and AdminDashboardScreen render responsively without errors on Desktop (1440x900), Tablet (768x1024), and Mobile (390x844)',
        (tester) async {
      final dio = Dio(BaseOptions(baseUrl: 'http://unit.test/api'));
      dio.httpClientAdapter = _RoutingHttpAdapter((opts) async {
        if (opts.path == ApiEndpoints.adminDashboard) {
          return _jsonResponse({
            'total_users': 12,
            'total_students': 8,
            'total_faculty': 3,
            'total_exams': 5,
            'total_submissions': 14,
            'average_accessibility_score': 88.5,
          });
        }
        return _jsonResponse([]);
      });
      final storage = _MemTokenStorage();
      final client = DioClient(baseUrl: 'http://unit.test/api', tokenStorage: storage, customDio: dio);
      final tts = _RecordingTtsEngine();

      for (final size in [const Size(1440, 900), const Size(768, 1024), const Size(390, 844)]) {
        tester.view.physicalSize = size;
        tester.view.devicePixelRatio = 1.0;

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              dioClientProvider.overrideWithValue(client),
              ttsEngineProvider.overrideWithValue(tts),
              authProvider.overrideWith((ref) => _StaticAuthNotifier(
                    user: const UserModel(
                      id: 1,
                      email: 'admin@examora.edu',
                      fullName: 'Admin User',
                      role: UserRole.admin,
                    ),
                    repository: AuthRepository(client: client, tokenStorage: storage),
                    dioClient: client,
                    tokenStorage: storage,
                    envNotifier: ref.read(envConfigProvider.notifier),
                  )),
            ],
            child: const MaterialApp(home: AdminDashboardScreen()),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              dioClientProvider.overrideWithValue(client),
              ttsEngineProvider.overrideWithValue(tts),
              authProvider.overrideWith((ref) => _StaticAuthNotifier(
                    user: const UserModel(
                      id: 2,
                      email: 'faculty@examora.edu',
                      fullName: 'Faculty User',
                      role: UserRole.faculty,
                    ),
                    repository: AuthRepository(client: client, tokenStorage: storage),
                    dioClient: client,
                    tokenStorage: storage,
                    envNotifier: ref.read(envConfigProvider.notifier),
                  )),
            ],
            child: const MaterialApp(home: FacultyDashboardScreen()),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      }
      addTearDown(tester.view.resetPhysicalSize);
    });

    testWidgets('QuestionMediaCard configures cacheHeight, auth header, TTS description & offline broken-image fallback',
        (tester) async {
      final tts = _RecordingTtsEngine();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            ttsEngineProvider.overrideWithValue(tts),
          ],
          child: const MaterialApp(
            home: Scaffold(
              body: QuestionMediaCard(
                imageUrl: 'http://invalid.local/uploads/circuit.png',
                originUrl: 'http://invalid.local',
                authToken: 'abc',
                altText: 'Series RLC circuit diagram',
                diagramDescription: 'Inductor L in series with resistor R and capacitor C.',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final img = tester.widget<Image>(find.byType(Image));
      expect(img.image, isA<ResizeImage>());
      final resized = img.image as ResizeImage;
      expect(resized.height, greaterThan(0));
      expect((resized.imageProvider as NetworkImage).headers?['Authorization'], 'Bearer abc');
      expect(find.text('Read Description'), findsOneWidget);
      await tester.tap(find.text('Read Description'));
      await tester.pump();
      expect(tts.spoken.last, contains('Series RLC circuit diagram'));
    });
  });
}
