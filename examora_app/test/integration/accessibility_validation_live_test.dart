import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';
import 'package:examora_app/features/faculty/data/faculty_repository.dart';
import 'package:examora_app/features/faculty/presentation/faculty_accessibility_review_screen.dart';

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
      ? 'Requires --dart-define=EXAMORA_LIVE_API_URL and faculty seed flags.'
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

  test('Live Accessibility Validation, AI Accept/Edit/Reject, Revalidation History & Methodology API', () async {
    final storage = _MemStorage();
    final container = makeContainer(storage);
    addTearDown(() {
      container.read(dioClientProvider).dio.close(force: true);
      container.dispose();
    });

    final ok = await container.read(authProvider.notifier).login(
          email: seedFacultyEmail,
          password: seedFacultyPassword,
        );
    expect(ok, isTrue);

    final repo = container.read(facultyRepositoryProvider);
    final exam = await repo.createExam({
      'title': 'WCAG Audit & AI Live Exam',
      'subject': 'CST402',
      'duration_minutes': 60,
      'total_marks': 20.0,
      'passing_marks': 8.0,
    });

    // Add real questions triggering distinct rule-based validator checks
    await repo.addQuestion(exam.id, {
      'question_number': 1,
      'question_text': 'Examine the binary search tree diagram below.',
      'question_type': 'diagram',
      'marks': 5.0,
      'image_url': '/uploads/bst_diagram.png',
    });
    await repo.addQuestion(exam.id, {
      'question_number': 2,
      'question_text': 'Select the red circle node to continue.',
      'question_type': 'descriptive',
      'marks': 5.0,
    });
    await repo.addQuestion(exam.id, {
      'question_number': 3,
      'question_text': r'Evaluate \frac{x^2}{y} + \sqrt{z} for x=4.',
      'question_type': 'mathematical',
      'marks': 5.0,
    });
    await repo.addQuestion(exam.id, {
      'question_number': 4,
      'question_text': 'Pick the sole option below.',
      'question_type': 'mcq',
      'marks': 5.0,
      'options': [
        {'option_label': 'A', 'option_text': 'Only choice', 'is_correct': true},
      ],
    });

    // 1. Baseline Validation Run #1
    final run1 = await repo.validateExam(exam.id);
    expect(run1.overallScore, lessThan(100.0));
    expect(run1.criticalIssues, greaterThanOrEqualTo(1));
    expect(run1.highIssues, greaterThanOrEqualTo(2));
    expect(run1.categoryScores.containsKey('images'), isTrue);
    expect(run1.categoryScores.containsKey('color_contrast'), isTrue);
    expect(run1.categoryScores.containsKey('mathematics'), isTrue);
    expect(run1.categoryScores.containsKey('keyboard'), isTrue);

    final imgIssue = run1.issues.firstWhere((i) => i.category == 'images');
    final colorIssue = run1.issues.firstWhere((i) => i.category == 'color_contrast');
    final mathIssue = run1.issues.firstWhere((i) => i.category == 'mathematics');

    // 2. Generate AI Suggestions and test Accept, Edit, and Reject decisions
    final sImg = await repo.generateAiSuggestion(imgIssue.id);
    final acceptedImg = await repo.decideAiSuggestion(sImg.id, decision: 'accepted');
    expect(acceptedImg.facultyDecision, 'accepted');

    final sColor = await repo.generateAiSuggestion(colorIssue.id);
    final editedColor = await repo.decideAiSuggestion(
      sColor.id,
      decision: 'edited',
      editedContent: 'Select node Option A (marked with a dashed border and star icon) to continue.',
    );
    expect(editedColor.facultyDecision, 'edited');

    final sMath = await repo.generateAiSuggestion(mathIssue.id);
    final rejectedMath = await repo.decideAiSuggestion(sMath.id, decision: 'rejected');
    expect(rejectedMath.facultyDecision, 'rejected');

    // 3. Revalidate after faculty corrections -> Verify Before/After history delta
    final run2 = await repo.validateExam(exam.id);
    expect(run2.overallScore, greaterThan(run1.overallScore));

    final structuredReport = await repo.getStructuredAccessibilityReport(exam.id);
    expect(structuredReport.validationHistory.length, 2);
    expect(structuredReport.validationHistory.first.overallScore, run1.overallScore);
    expect(structuredReport.validationHistory.last.overallScore, run2.overallScore);
    expect(structuredReport.examTitle, 'WCAG Audit & AI Live Exam');

    final methodology = await repo.getScoringMethodology();
    expect(methodology.disclaimer.toLowerCase(), contains('certification'));
    expect(methodology.weights['images'], greaterThan(0));
  }, skip: skipLive);

  testWidgets(
      'FacultyAccessibilityReviewScreen renders score/severity charts, Edit AI dialog, Before/After & Report',
      (tester) async {
    final storage = _MemStorage();
    final bootstrap = makeContainer(storage);
    addTearDown(() {
      bootstrap.read(dioClientProvider).dio.close(force: true);
      bootstrap.dispose();
    });

    late int examId;
    await tester.runAsync(() async {
      await bootstrap.read(authProvider.notifier).login(
            email: seedFacultyEmail,
            password: seedFacultyPassword,
          );
      final repo = bootstrap.read(facultyRepositoryProvider);
      final exam = await repo.createExam({
        'title': 'UI Accessibility Audit Screen Exam',
        'subject': 'CS409',
        'duration_minutes': 60,
        'total_marks': 10.0,
        'passing_marks': 4.0,
      });
      examId = exam.id;
      await repo.addQuestion(examId, {
        'question_number': 1,
        'question_text': 'Identify the green box component.',
        'question_type': 'diagram',
        'marks': 10.0,
        'image_url': '/uploads/ui_diag.png',
      });
      final run = await repo.validateExam(examId);
      await repo.generateAiSuggestion(run.issues.first.id);
    });

    tester.view.physicalSize = const Size(1400, 1100);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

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
        child: MaterialApp(home: FacultyAccessibilityReviewScreen(examId: examId)),
      ),
    );

    for (int i = 0; i < 30; i++) {
      if (find.text('Accessibility Category Scores').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    await tester.pumpAndSettle();

    expect(find.text('Accessibility Category Scores'), findsOneWidget);
    expect(find.text('Issue Severity Visualization'), findsOneWidget);
    expect(find.textContaining('Validation History & Before/After Comparison (1 Runs)'), findsOneWidget);

    // Filter issues by category 'Alt Text & Images'
    await tester.drag(find.byType(ListView).first, const Offset(0, -450));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('issue_cat_filter_images')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('issue_cat_filter_images')));
    await tester.pump();
    expect(find.textContaining('IMAGE_MISSING_ALT_TEXT'), findsWidgets);

    // Edit & Apply AI Suggestion via Dialog
    await tester.drag(find.byType(ListView).first, const Offset(0, -500));
    await tester.pumpAndSettle();
    final editButtons = find.text('Edit & Apply');
    expect(editButtons, findsWidgets);
    await tester.ensureVisible(editButtons.first);
    await tester.pumpAndSettle();
    await tester.tap(editButtons.first);
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('edit_ai_suggestion_input')), findsOneWidget);
    await tester.enterText(
      find.byKey(const Key('edit_ai_suggestion_input')),
      'Diagram depicting binary tree components with labeled nodes A, B, and dashed links.',
    );
    await tester.tap(find.byKey(const Key('save_edited_ai_suggestion_btn')));
    for (int i = 0; i < 20; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
      if (find.text('EDITED').evaluate().isNotEmpty) break;
    }
    expect(find.text('EDITED'), findsWidgets);

    // Revalidate Exam -> Scroll up & verify Before vs After Comparison card shows 2 runs!
    await tester.ensureVisible(find.byKey(const Key('revalidate_after_ai_btn')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('revalidate_after_ai_btn')));
    for (int i = 0; i < 30; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
      if (find.textContaining('Validation completed:').evaluate().isNotEmpty) break;
    }

    // Scroll back up to Validation History & Before/After Comparison card
    for (int s = 0;
        s < 6 && find.textContaining('Validation History & Before/After Comparison').evaluate().isEmpty;
        s++) {
      await tester.drag(find.byType(ListView).first, const Offset(0, 400));
      await tester.pumpAndSettle();
    }
    expect(find.textContaining('Validation History & Before/After Comparison (2 Runs)'), findsOneWidget);
    expect(find.text('Before vs. After Corrections Comparison'), findsOneWidget);

    for (int s = 0; s < 5 && find.text('Accessibility Audit Report Summary').evaluate().isEmpty; s++) {
      await tester.drag(find.byType(ListView).first, const Offset(0, -350));
      await tester.pumpAndSettle();
    }
    expect(find.text('Accessibility Audit Report Summary'), findsOneWidget);

    ProviderScope.containerOf(tester.element(find.byType(FacultyAccessibilityReviewScreen)))
        .read(dioClientProvider)
        .dio
        .close(force: true);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 65));
  }, skip: skipLive != null);
}
