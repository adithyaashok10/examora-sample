import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/features/authentication/domain/models/auth_models.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';
import 'package:examora_app/features/faculty/data/faculty_repository.dart';
import 'package:examora_app/features/faculty/presentation/faculty_accessibility_review_screen.dart';
import 'package:examora_app/features/faculty/presentation/faculty_dashboard_screen.dart';
import 'package:examora_app/features/faculty/presentation/faculty_submissions_screen.dart';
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

/// Builds a valid binary PDF 1.4 document with parseable PyMuPDF text objects
/// so FastAPI's real `DocumentProcessingEngine` extracts genuine questions without mocks.
List<int> _buildMinimalValidExamPdfBytes() {
  const streamContent =
      'BT /F1 12 Tf 50 750 Td (1. Define heuristic search in Artificial Intelligence. [3 marks]) Tj '
      '0 -24 Td (2. Compare BFS and DFS traversal strategies. [5 marks]) Tj ET';
  final objects = <String>[
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Length ${streamContent.length} >>\nstream\n$streamContent\nendstream\nendobj\n',
  ];

  final buf = StringBuffer('%PDF-1.4\n');
  final offsets = <int>[0];
  for (final obj in objects) {
    offsets.add(buf.length);
    buf.write(obj);
  }
  final xrefOffset = buf.length;
  buf.write('xref\n0 ${objects.length + 1}\n');
  buf.write('0000000000 65535 f \n');
  for (int i = 1; i < offsets.length; i++) {
    buf.write('${offsets[i].toString().padLeft(10, '0')} 00000 n \n');
  }
  buf.write('trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n$xrefOffset\n%%EOF\n');
  return ascii.encode(buf.toString());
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

  test('Live Faculty API Lifecycle: Exam CRUD -> Questions Reorder -> PDF Extraction Import -> WCAG + AI -> Report PDF -> Grade', () async {
    final facStorage = _MemStorage();
    final facContainer = makeContainer(facStorage);
    addTearDown(facContainer.dispose);

    await facContainer.read(authProvider.notifier).login(
          email: seedFacultyEmail,
          password: seedFacultyPassword,
        );
    final repo = facContainer.read(facultyRepositoryProvider);

    // 1. Create & Update Exam
    final created = await repo.createExam({
      'title': 'Live Faculty Exam Lifecycle',
      'subject': 'CST401',
      'description': 'Midterm covering all modules',
      'duration_minutes': 90,
      'total_marks': 20.0,
      'passing_marks': 8.0,
      'max_attempts': 1,
      'target_course': 'CST401',
    });
    expect(created.id, greaterThan(0));
    expect(created.status, 'draft');

    final updated = await repo.updateExam(created.id, {'duration_minutes': 120});
    expect(updated.durationMinutes, 120);

    // 2. Add Questions (MCQ, Mathematical, Diagram missing alt-text for WCAG check), Reorder & Edit
    final q1 = await repo.addQuestion(created.id, {
      'question_number': 1,
      'question_text': 'Identify the informed search algorithm.',
      'question_type': 'mcq',
      'marks': 4.0,
      'options': [
        {'option_label': 'A', 'option_text': 'A* Search', 'is_correct': true},
        {'option_label': 'B', 'option_text': 'Breadth-First', 'is_correct': false},
      ],
    });
    final q2 = await repo.addQuestion(created.id, {
      'question_number': 2,
      'question_text': 'Inspect the search graph diagram shown below.',
      'question_type': 'diagram',
      'marks': 6.0,
      'image_url': '/uploads/sample_graph.png',
    });

    // Swap q1 and q2 contents cleanly across slots 1 and 2
    await repo.updateQuestion(q1.id, {
      'question_text': q2.questionText,
      'question_type': q2.questionType,
      'marks': q2.marks,
      'image_url': q2.imageUrl,
      'options': const [],
    });
    await repo.updateQuestion(q2.id, {
      'question_text': q1.questionText,
      'question_type': q1.questionType,
      'marks': q1.marks,
      'image_url': null,
      'options': [for (final o in q1.options) o.toJson()],
    });
    final qsAfterReorder = await repo.getExamQuestions(created.id);
    expect(qsAfterReorder.first.questionText, 'Inspect the search graph diagram shown below.');
    expect(qsAfterReorder[1].questionText, 'Identify the informed search algorithm.');

    // 3. Real PDF Upload -> PyMuPDF Extraction -> Edit -> Apply to Exam
    final uploadRes = await repo.uploadDocument(
      examId: created.id,
      filename: 'faculty_live_sample.pdf',
      bytes: _buildMinimalValidExamPdfBytes(),
    );
    expect(uploadRes.documentId, greaterThan(0));
    expect(uploadRes.extractionStatus, 'completed');

    final extracted = await repo.getExtractedContent(uploadRes.documentId);
    expect(extracted.questions, isNotEmpty);
    extracted.questions.first.questionText = '${extracted.questions.first.questionText} (Verified)';
    extracted.questions.first.isVerified = true;
    final editedExtract = await repo.updateExtractedContent(
      uploadRes.documentId,
      extracted.questions.map((q) => q.toJson()).toList(),
    );
    expect(editedExtract.questions.first.isVerified, isTrue);

    final importRes = await repo.applyExtractedToExam(
      uploadRes.documentId,
      editedExtract.questions.where((q) => q.isVerified).map((q) => q.toJson()).toList(),
    );
    expect((importRes['added_count'] as num).toInt(), greaterThanOrEqualTo(1));

    // 4. Accessibility Validation -> Issues -> Generate AI Suggestion -> Accept -> Export PDF -> Publish
    final valRun = await repo.validateExam(created.id);
    expect(valRun.overallScore, greaterThanOrEqualTo(0));
    expect(valRun.issues, isNotEmpty); // q2 intentionally lacked alt-text!

    final imageIssue = valRun.issues.firstWhere((i) => i.category == 'images', orElse: () => valRun.issues.first);
    final aiSugg = await repo.generateAiSuggestion(imageIssue.id);
    expect(aiSugg.suggestedContent, isNotEmpty);

    final decided = await repo.decideAiSuggestion(aiSugg.id, decision: 'accepted');
    expect(decided.facultyDecision, 'accepted');

    await repo.remediateExam(created.id);
    final valAfterRemediate = await repo.validateExam(created.id);
    expect(valAfterRemediate.overallScore, greaterThan(valRun.overallScore));

    final pdfBytes = await repo.downloadAuditPdfBytes(created.id);
    expect(pdfBytes.length, greaterThan(200));
    expect(ascii.decode(pdfBytes.take(5).toList()), '%PDF-');

    final published = await repo.publishExam(created.id);
    expect(published.status, 'published');

    // 5. Student attempts & submits -> Faculty inspects & grades submission
    final stuStorage = _MemStorage();
    final stuContainer = makeContainer(stuStorage);
    addTearDown(stuContainer.dispose);
    await stuContainer.read(authProvider.notifier).register(
          RegisterRequest(
            email: 'fac_grade_stu_${DateTime.now().microsecondsSinceEpoch}@examora.edu',
            fullName: 'Graded Student',
            password: 'Password#99',
            role: 'student',
            enrolledCourses: const ['CST401'],
          ),
        );
    final stuRepo = stuContainer.read(studentRepositoryProvider);
    final start = await stuRepo.startExam(created.id);
    final examSession = await stuRepo.getSubmissionExam(start.submissionId);
    final subQ = examSession.questions.firstWhere((q) => q.questionType != 'mcq');
    await stuRepo.saveAnswer(
      submissionId: start.submissionId,
      questionId: subQ.id,
      textResponse: 'Detailed student response on state graph.',
    );
    await stuRepo.submitExam(start.submissionId);

    final overview = await repo.getExamSubmissions(created.id);
    expect(overview.totalSubmissions, 1);
    final detail = await repo.getSubmissionDetail(created.id, start.submissionId);
    expect(detail.answers.length, examSession.questions.length);

    final graded = await repo.gradeSubmission(
      submissionId: start.submissionId,
      grades: [
        {'question_id': subQ.id, 'marks_awarded': 5.0, 'evaluator_comments': 'Clear analysis'},
      ],
      facultyFeedback: 'Good attempt overall.',
    );
    expect((graded['total_score'] as num).toDouble(), greaterThanOrEqualTo(5.0));

    // Verify cleanup via Delete Exam API on a disposable exam
    final tempExam = await repo.createExam({
      'title': 'Disposable Exam',
      'subject': 'TMP101',
      'duration_minutes': 30,
      'total_marks': 10.0,
      'passing_marks': 4.0,
    });
    await repo.deleteExam(tempExam.id);
  }, skip: skipLive);

  testWidgets('Live Faculty Widget Screens: Dashboard, Accessibility Review & Submissions Grading render live backend data', (tester) async {
    HttpOverrides.global = null;
    tester.view.physicalSize = const Size(1280, 960);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final facStorage = _MemStorage();
    final facContainer = makeContainer(facStorage);
    addTearDown(facContainer.dispose);

    late int examId;
    await tester.runAsync(() async {
      await facContainer.read(authProvider.notifier).login(
            email: seedFacultyEmail,
            password: seedFacultyPassword,
          );
      final repo = facContainer.read(facultyRepositoryProvider);
      final ex = await repo.createExam({
        'title': 'UI Widget Live Exam',
        'subject': 'CS410',
        'duration_minutes': 60,
        'total_marks': 10.0,
        'passing_marks': 4.0,
      });
      examId = ex.id;
      await repo.addQuestion(examId, {
        'question_number': 1,
        'question_text': 'Describe accessible math formatting.',
        'question_type': 'descriptive',
        'marks': 10.0,
      });
      await repo.validateExam(examId);
    });

    // Mount FacultyDashboardScreen with seeded live auth token
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureTokenStorageProvider.overrideWithValue(facStorage),
          envConfigProvider.overrideWith(
            (ref) => EnvConfigNotifier(
              localConfigStorage: ref.watch(localConfigStorageProvider),
              initial: EnvConfig(environment: AppEnvironment.dev, apiBaseUrl: liveApiUrl),
            ),
          ),
        ],
        child: const MaterialApp(home: FacultyDashboardScreen()),
      ),
    );
    for (int i = 0; i < 25; i++) {
      if (find.text('UI Widget Live Exam').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.text('UI Widget Live Exam'), findsWidgets);

    // Mount FacultyAccessibilityReviewScreen
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureTokenStorageProvider.overrideWithValue(facStorage),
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
    for (int i = 0; i < 25; i++) {
      if (find.textContaining('Accessibility Score').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.textContaining('Accessibility Score'), findsOneWidget);

    // Mount FacultySubmissionsScreen
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureTokenStorageProvider.overrideWithValue(facStorage),
          envConfigProvider.overrideWith(
            (ref) => EnvConfigNotifier(
              localConfigStorage: ref.watch(localConfigStorageProvider),
              initial: EnvConfig(environment: AppEnvironment.dev, apiBaseUrl: liveApiUrl),
            ),
          ),
        ],
        child: MaterialApp(home: FacultySubmissionsScreen(examId: examId)),
      ),
    );
    for (int i = 0; i < 25; i++) {
      if (find.textContaining('Total Submissions').evaluate().isNotEmpty) break;
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.textContaining('Total Submissions'), findsOneWidget);

    ProviderScope.containerOf(tester.element(find.byType(FacultySubmissionsScreen))).read(dioClientProvider).dio.close(force: true);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 65));
  }, skip: liveApiUrl.isEmpty || seedFacultyEmail.isEmpty);
}
