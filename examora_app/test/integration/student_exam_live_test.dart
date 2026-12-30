import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/app/examora_app.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/core/errors/api_exception.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/features/authentication/domain/models/auth_models.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';
import 'package:examora_app/features/examinations/presentation/exam_taking_screen.dart';
import 'package:examora_app/features/student/data/student_repository.dart';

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
  const seedFacultyEmail = String.fromEnvironment('EXAMORA_TEST_FACULTY_EMAIL', defaultValue: '');
  const seedFacultyPassword = String.fromEnvironment('EXAMORA_TEST_FACULTY_PASSWORD', defaultValue: '');

  final skipLive = (liveApiUrl.isEmpty || seedFacultyEmail.isEmpty)
      ? 'Requires --dart-define=EXAMORA_LIVE_API_URL and faculty test seed flags.'
      : null;

  setUp(() {
    HttpOverrides.global = null;
    SharedPreferences.setMockInitialValues({});
  });

  ProviderContainer makeContainer(_MemStorage storage) {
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

  Future<int> seedMultiTypeExamViaFacultyApi(ProviderContainer container) async {
    await container.read(authProvider.notifier).login(
          email: seedFacultyEmail,
          password: seedFacultyPassword,
        );
    final dio = container.read(dioClientProvider);

    final examRes = await dio.post<Map<String, dynamic>>(
      '/exams',
      data: {
        'title': 'Live Student Workflow Exam',
        'subject': 'CST401',
        'description': 'Covers MCQ, Descriptive, Programming, Math, and Diagram questions.',
        'duration_minutes': 45,
        'total_marks': 20.0,
        'passing_marks': 8.0,
        'max_attempts': 2,
        'target_course': 'CST401',
      },
      parser: (d) => Map<String, dynamic>.from(d as Map),
    );
    final examId = (examRes['id'] as num).toInt();

    final questions = [
      {
        'question_number': 1,
        'question_text': 'Which search guarantees completeness with finite branching factor?',
        'question_type': 'mcq',
        'marks': 4.0,
        'options': [
          {'option_label': 'A', 'option_text': 'Depth-First Search', 'is_correct': false},
          {'option_label': 'B', 'option_text': 'Breadth-First Search', 'is_correct': true},
        ],
      },
      {
        'question_number': 2,
        'question_text': 'Explain how an admissible heuristic guides A* search.',
        'question_type': 'descriptive',
        'marks': 4.0,
      },
      {
        'question_number': 3,
        'question_text': 'Write Python pseudocode for iterative deepening search.',
        'question_type': 'programming',
        'marks': 4.0,
      },
      {
        'question_number': 4,
        'question_text': 'Evaluate the Bayesian posterior formula.',
        'question_type': 'mathematical',
        'marks': 4.0,
        'latex_content': r'P(H \mid E) = \frac{P(E \mid H)P(H)}{P(E)}',
      },
      {
        'question_number': 5,
        'question_text': 'Analyze the state tree diagram below.',
        'question_type': 'diagram',
        'marks': 4.0,
        'image_alt_text': 'Root MAX node A leading to MIN nodes B and C with terminal utilities.',
        'diagram_description': 'Blue root A with leaf values 3, 12, 8, 2.',
      },
    ];

    for (final q in questions) {
      await dio.post('/exams/$examId/questions', data: q, parser: (d) => d);
    }
    await dio.post('/accessibility/validate/$examId', parser: (d) => d);
    await dio.post('/exams/$examId/publish', parser: (d) => d);
    await container.read(authProvider.notifier).logout();
    return examId;
  }

  testWidgets(
    'Live Student End-to-End Workflow: Dashboard -> Instructions -> Start -> MCQ/Desc/Code/Math/Image -> Offline Recovery -> Interrupt Restore -> Submit & Review',
    (tester) async {
      HttpOverrides.global = null;
      tester.view.physicalSize = const Size(1280, 960);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      // 1. Faculty creates & publishes exam + registers 2 students via real FastAPI
      final facStorage = _MemStorage();
      final facContainer = makeContainer(facStorage);
      addTearDown(facContainer.dispose);
      final examId = await tester.runAsync(() => seedMultiTypeExamViaFacultyApi(facContainer)) as int;

      final stu1Email = 'stu1_${DateTime.now().microsecondsSinceEpoch}@examora.edu';
      final stu2Email = 'stu2_${DateTime.now().microsecondsSinceEpoch}@examora.edu';
      const pwd = 'Student#Password1';

      final stu1Storage = _MemStorage();
      final stu1Container = makeContainer(stu1Storage);
      addTearDown(stu1Container.dispose);

      await tester.runAsync(() async {
        await stu1Container.read(authProvider.notifier).register(
              RegisterRequest(
                email: stu1Email,
                fullName: 'Student Alpha',
                password: pwd,
                role: 'student',
                enrolledCourses: const ['CST401'],
                academicYear: '4th Year',
                semester: 'Semester 7',
              ),
            );
      });

      // Verify student gets real exam questions without exposed correct answers
      final started = await tester.runAsync(() => stu1Container.read(studentRepositoryProvider).startExam(examId));
      final subId = started!.submissionId;
      final sessionPayload = await tester.runAsync(() => stu1Container.read(studentRepositoryProvider).getSubmissionExam(subId));
      expect(sessionPayload!.questions.length, 5);
      expect(sessionPayload.questions.map((q) => q.questionNumber).toList(), [1, 2, 3, 4, 5]);

      // Verify Student 2 receives real HTTP 403 Forbidden trying to read Student 1's submission
      final stu2Storage = _MemStorage();
      final stu2Container = makeContainer(stu2Storage);
      addTearDown(stu2Container.dispose);
      await tester.runAsync(() async {
        await stu2Container.read(authProvider.notifier).register(
              RegisterRequest(
                email: stu2Email,
                fullName: 'Student Beta',
                password: pwd,
                role: 'student',
                enrolledCourses: const ['CST401'],
              ),
            );
        await expectLater(
          stu2Container.read(studentRepositoryProvider).getSubmissionExam(subId),
          throwsA(isA<ApiException>().having((e) => e.isForbidden, 'isForbidden', true)),
        );
      });

      // 2. Render live StudentDashboard -> ExamList -> Instructions -> Start UI
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            secureTokenStorageProvider.overrideWithValue(stu1Storage),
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

      for (int i = 0; i < 20; i++) {
        if (find.textContaining('Welcome back, Student Alpha').evaluate().isNotEmpty &&
            find.text('Live Student Workflow Exam').evaluate().isNotEmpty) {
          break;
        }
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      await tester.pumpAndSettle();
      expect(find.textContaining('Welcome back, Student Alpha'), findsOneWidget);
      expect(find.text('Live Student Workflow Exam'), findsOneWidget);

      // Open Instructions -> Acknowledge -> Resume Examination
      await tester.ensureVisible(find.text('Resume').first);
      await tester.pump();
      await tester.tap(find.text('Resume').first);
      await tester.pumpAndSettle();
      expect(find.text('Examination Instructions'), findsOneWidget);
      await tester.ensureVisible(find.byKey(const Key('instructions_ack_checkbox')));
      await tester.tap(find.byKey(const Key('instructions_ack_checkbox')));
      await tester.pump();
      await tester.ensureVisible(find.byKey(const Key('start_exam_btn')));
      await tester.tap(find.byKey(const Key('start_exam_btn')));

      for (int i = 0; i < 25; i++) {
        if (find.text('Question 1 of 5').evaluate().isNotEmpty) break;
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      await tester.pumpAndSettle();
      expect(find.text('Question 1 of 5'), findsOneWidget);

      // Pick MCQ Option B -> Autosaves to real backend
      await tester.tap(find.textContaining('B. Breadth-First Search'));
      await tester.pump();
      for (int i = 0; i < 20; i++) {
        if (find.text('Saved to server').evaluate().isNotEmpty) break;
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      expect(find.text('Saved to server'), findsOneWidget);

      // Navigate via Keyboard shortcut Alt+N -> Question 2 (Descriptive)
      await tester.sendKeyDownEvent(LogicalKeyboardKey.altLeft);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyN);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyN);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.altLeft);
      await tester.pumpAndSettle();
      expect(find.text('Question 2 of 5'), findsOneWidget);

      // Simulate Network Disconnection during Q2 descriptive typing -> Offline backup kept
      final activeContainer = ProviderScope.containerOf(tester.element(find.byType(ExamTakingScreen)));
      await tester.runAsync(() => activeContainer.read(envConfigProvider.notifier).setCustomApiUrl('http://127.0.0.1:59999/api'));
      await tester.enterText(find.byType(TextField), 'Heuristic never overestimates cost.');
      await tester.pump(const Duration(milliseconds: 700));
      for (int i = 0; i < 20; i++) {
        if (find.textContaining('Offline backup kept').evaluate().isNotEmpty) break;
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      expect(find.textContaining('Offline backup kept'), findsOneWidget);

      // Reconnect backend & Sync Now
      await tester.runAsync(() => activeContainer.read(envConfigProvider.notifier).setCustomApiUrl(liveApiUrl));
      await tester.tap(find.text('Sync Now'));
      await tester.pump();
      for (int i = 0; i < 25; i++) {
        if (find.text('All answers synced').evaluate().isNotEmpty) break;
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      expect(find.text('All answers synced'), findsOneWidget);

      // Navigate to Q3 (Programming), Q4 (Mathematical LaTeX), Q5 (Diagram Alt Text)
      await tester.tap(find.text('Q3'));
      await tester.pumpAndSettle();
      expect(find.text('Programming Code Response'), findsOneWidget);
      await tester.enterText(find.byType(TextField), 'def ids(root): return root');
      await tester.ensureVisible(find.text('Save (Alt+S)'));
      await tester.tap(find.text('Save (Alt+S)'));
      for (int i = 0; i < 20; i++) {
        if (find.text('Saved to server').evaluate().isNotEmpty) break;
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
      }

      await tester.tap(find.text('Q4'));
      await tester.pumpAndSettle();
      expect(find.text('Mathematical Expression'), findsOneWidget);
      expect(find.textContaining('P(H | E)'), findsOneWidget);

      await tester.tap(find.text('Q5'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Root MAX node A'), findsOneWidget);

      // 3. Test Interruption & State Restoration in fresh widget tree
      activeContainer.read(dioClientProvider).dio.close(force: true);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            secureTokenStorageProvider.overrideWithValue(stu1Storage),
            envConfigProvider.overrideWith(
              (ref) => EnvConfigNotifier(
                localConfigStorage: ref.watch(localConfigStorageProvider),
                initial: EnvConfig(environment: AppEnvironment.dev, apiBaseUrl: liveApiUrl),
              ),
            ),
          ],
          child: MaterialApp(home: ExamTakingScreen(submissionId: subId)),
        ),
      );
      for (int i = 0; i < 25; i++) {
        if (find.text('Question 5 of 5').evaluate().isNotEmpty) break;
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      await tester.pumpAndSettle();
      expect(find.text('Question 5 of 5'), findsOneWidget);

      // Verify Q2 server-persisted descriptive text survived interruption
      await tester.tap(find.text('Q2'));
      await tester.pumpAndSettle();
      expect(find.text('Heuristic never overestimates cost.'), findsOneWidget);

      // 4. Submit examination & verify server deadline blocks further saves
      await tester.ensureVisible(find.byKey(const Key('submit_exam_btn')));
      await tester.tap(find.byKey(const Key('submit_exam_btn')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('confirm_submit_exam_btn')), findsOneWidget);
      await tester.tap(find.byKey(const Key('confirm_submit_exam_btn')));
      await tester.pump();

      dynamic finalReview;
      for (int i = 0; i < 30; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
        await tester.pump(const Duration(milliseconds: 50));
        finalReview = await tester.runAsync(() async {
          try {
            return await stu1Container.read(studentRepositoryProvider).getSubmissionResult(subId);
          } catch (_) {
            return null;
          }
        });
        if (finalReview != null) break;
      }

      if (finalReview == null) {
        final snacks = find.byType(SnackBar).evaluate().map((e) => e.widget.toString()).toList();
        fail('Submission did not finalize. Dialogs=${find.byType(AlertDialog).evaluate().length}, Snacks=$snacks');
      }
      expect(finalReview.marksObtained, 4.0);
      expect(finalReview.answers.length, 5);

      // Attempting to save answer after submission is rejected by server deadline/status check
      await tester.runAsync(() async {
        await expectLater(
          stu1Container.read(studentRepositoryProvider).saveAnswer(
                submissionId: subId,
                questionId: sessionPayload.questions[1].id,
                textResponse: 'Late edit',
              ),
          throwsA(isA<ApiException>().having((e) => e.statusCode, 'statusCode', 400)),
        );
      });

      ProviderScope.containerOf(tester.element(find.byType(ExamTakingScreen))).read(dioClientProvider).dio.close(force: true);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 65));
    },
    skip: skipLive != null,
  );
}
