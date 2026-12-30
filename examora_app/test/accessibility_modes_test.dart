import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/app/app_theme.dart';
import 'package:examora_app/app/design_tokens.dart';
import 'package:examora_app/app/examora_app.dart';
import 'package:examora_app/core/accessibility/accessibility_config.dart';
import 'package:examora_app/core/accessibility/cvd_palette.dart';
import 'package:examora_app/core/accessibility/magnification_lens.dart';
import 'package:examora_app/core/accessibility/math_speech_formatter.dart';
import 'package:examora_app/core/accessibility/tts_service.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/features/accessibility/presentation/accessibility_module_screen.dart';
import 'package:examora_app/features/examinations/data/offline_answer_storage.dart';
import 'package:examora_app/features/examinations/domain/models/examination_models.dart';
import 'package:examora_app/features/examinations/presentation/exam_taking_screen.dart';
import 'package:examora_app/features/student/data/student_repository.dart';
import 'package:examora_app/features/student/presentation/student_dashboard_screen.dart';
import 'package:examora_app/shared/widgets/analytics_bar_chart.dart';
import 'package:examora_app/shared/widgets/examora_status_chip.dart';

class _RecordingTtsEngine implements TtsEngine {
  final List<String> spokenUtterances = [];
  double lastSpeechRate = 1.0;
  int stopCalls = 0;

  @override
  Future<void> setSpeechRate(double rate) async {
    lastSpeechRate = rate;
  }

  @override
  Future<void> speak(String text) async {
    spokenUtterances.add(text);
  }

  @override
  Future<void> stop() async {
    stopCalls++;
  }
}

class _StubExamStudentRepository extends StudentRepository {
  final List<Map<String, dynamic>> savedCalls = [];

  _StubExamStudentRepository(super.client);

  @override
  Future<SubmissionExamPayload> getSubmissionExam(int submissionId) async {
    return SubmissionExamPayload(
      submissionId: submissionId,
      examId: 10,
      title: 'Accessible Discrete Mathematics Exam',
      subject: 'CST201',
      durationMinutes: 60,
      remainingSeconds: 302,
      endTimeDeadline: '2026-12-30T12:00:00Z',
      questions: const [
        StudentQuestionItem(
          id: 101,
          questionNumber: 1,
          questionText: 'Evaluate the expression below:',
          questionType: 'mcq',
          marks: 4,
          pageNumber: 1,
          latexContent: r'\frac{x^2}{y} + \sqrt{z}',
          diagramDescription: 'High contrast coordinate graph with blue solid line.',
          options: [
            StudentQuestionOptionItem(id: 1, optionLabel: 'A', optionText: 'O(log n)'),
            StudentQuestionOptionItem(id: 2, optionLabel: 'B', optionText: 'O(n^2)'),
          ],
        ),
        StudentQuestionItem(
          id: 102,
          questionNumber: 2,
          questionText: 'Explain De Morgan law in First-Order Logic.',
          questionType: 'descriptive',
          marks: 6,
          pageNumber: 2,
          latexContent: r'\neg \forall x P(x) \Leftrightarrow \exists x \neg P(x)',
          options: [],
        ),
      ],
    );
  }

  @override
  Future<Map<String, dynamic>> saveAnswer({
    required int submissionId,
    required int questionId,
    int? selectedOptionId,
    String? textResponse,
    String? codeResponse,
  }) async {
    savedCalls.add({
      'submission_id': submissionId,
      'question_id': questionId,
      'selected_option_id': selectedOptionId,
      'text_response': textResponse,
    });
    return {'status': 'saved'};
  }

  @override
  Future<SubmitExamOutcome> submitExam(int submissionId) async {
    return const SubmitExamOutcome(
      message: 'Examination submitted successfully.',
      submissionId: 77,
      marksObtained: 10,
      totalMarks: 10,
      percentage: 100,
      isPassed: true,
    );
  }
}

/// Computes WCAG 2.x contrast ratio between two opaque colors.
double _contrastRatio(Color a, Color b) {
  double luminance(Color c) {
    double channel(double v) => v <= 0.03928 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
    return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  }

  final l1 = luminance(a);
  final l2 = luminance(b);
  final lighter = math.max(l1, l2);
  final darker = math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('1. BLIND MODE (TTS, Math Speech, Navigation, Keyboard Shortcuts & Announcements)', () {
    test('formatMathForSpeech converts LaTeX, logic operators, roots, fractions & Big-O accurately', () {
      expect(formatMathForSpeech(r'\frac{x^2}{y}'), 'x squared over y');
      expect(formatMathForSpeech(r'\sqrt{16} + x^3'), 'square root of 16 plus x cubed');
      expect(
        formatMathForSpeech(r'\forall x \exists y (P(x) \land \neg Q(y) \Rightarrow R(x,y))'),
        contains('for all x there exists y'),
      );
      expect(
        formatMathForSpeech(r'\forall x \exists y (P(x) \land \neg Q(y) \Rightarrow R(x,y))'),
        contains('implies'),
      );
      expect(formatMathForSpeech('O(n^2)'), contains('big O of'));
    });

    test('ExamoraTtsController speaks across navigation, dashboard, questions, options, timer, save, error & submit',
        () async {
      final ttsEngine = _RecordingTtsEngine();
      final container = ProviderContainer(
        overrides: [ttsEngineProvider.overrideWithValue(ttsEngine)],
      );
      addTearDown(container.dispose);

      container.read(accessibilityConfigProvider.notifier).applyMode(AccessibilityMode.blind);
      container.read(accessibilityConfigProvider.notifier).setSpeechRate(1.5);
      final tts = container.read(ttsControllerProvider.notifier);

      await tts.announceNavigation('/student', 'Student Dashboard');
      await tts.announceDashboardSummary(
        userName: 'Adithya',
        availableCount: 2,
        upcomingCount: 1,
        completedCount: 4,
        averagePct: 86.5,
      );
      await tts.announceQuestion(
        questionNumber: '1',
        position: 1,
        total: 5,
        questionType: 'mcq',
        marks: 4,
        questionText: r'Simplify \frac{x^2}{y}',
        optionLabelsAndText: const ['Option A: x', 'Option B: y'],
      );
      await tts.announceOptionSelection('A', 'O(log n)');
      await tts.announceWrittenAnswer('Binary search halves the interval each step.');
      await tts.announceTimerRemaining(300);
      await tts.announceSaved('Answer saved for question 1.');
      await tts.announceError('Network disconnected.');
      await tts.announceSubmission('Examination submitted successfully.');
      await tts.stop();

      expect(ttsEngine.lastSpeechRate, 1.5);
      expect(ttsEngine.stopCalls, greaterThanOrEqualTo(1));
      expect(ttsEngine.spokenUtterances.length, 9);
      expect(ttsEngine.spokenUtterances[0], contains('Navigated to Student Dashboard'));
      expect(ttsEngine.spokenUtterances[1], contains('2 examinations available now'));
      expect(ttsEngine.spokenUtterances[2], contains('x squared over y'));
      expect(ttsEngine.spokenUtterances[3], contains('Selected Option A'));
      expect(ttsEngine.spokenUtterances[4], contains('Your written answer is: Binary search'));
      expect(ttsEngine.spokenUtterances[5], '5 minutes remaining.');
      expect(ttsEngine.spokenUtterances[6], 'Answer saved for question 1.');
      expect(ttsEngine.spokenUtterances[7], 'Error: Network disconnected.');
      expect(ttsEngine.spokenUtterances[8], 'Examination submitted successfully.');
    });

    testWidgets('Blind Mode keyboard navigation, question/answer readback, timer & MCQ selection inside ExamTakingScreen',
        (tester) async {
      final ttsEngine = _RecordingTtsEngine();
      final storage = SecureTokenStorage();
      final dioClient = DioClient(
        baseUrl: 'http://127.0.0.1:8000/api',
        tokenStorage: storage,
      );
      addTearDown(() => dioClient.dio.close(force: true));
      final stubRepo = _StubExamStudentRepository(dioClient);

      tester.view.physicalSize = const Size(1280, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            ttsEngineProvider.overrideWithValue(ttsEngine),
            studentRepositoryProvider.overrideWithValue(stubRepo),
            offlineAnswerStorageProvider.overrideWithValue(OfflineAnswerStorage()),
          ],
          child: const MaterialApp(home: ExamTakingScreen(submissionId: 77)),
        ),
      );
      await tester.pumpAndSettle();

      // Enable Blind Mode and verify persistent audio strip & auto/manual speech
      final container = ProviderScope.containerOf(tester.element(find.byType(ExamTakingScreen)));
      container.read(accessibilityConfigProvider.notifier).applyMode(AccessibilityMode.blind);
      await tester.pump();

      // Alt+R reads question + LaTeX math aloud
      await tester.sendKeyDownEvent(LogicalKeyboardKey.altLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.keyR);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.altLeft);
      await tester.pump();
      expect(ttsEngine.spokenUtterances.any((u) => u.contains('x squared over y')), isTrue);

      // Alt+1 selects Option A and announces selection + saves to server
      await tester.sendKeyDownEvent(LogicalKeyboardKey.altLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.digit1);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.altLeft);
      await tester.pump();
      expect(ttsEngine.spokenUtterances.any((u) => u.contains('Selected Option A')), isTrue);
      expect(ttsEngine.spokenUtterances.any((u) => u.contains('Answer saved for question 1')), isTrue);
      expect(stubRepo.savedCalls.last['selected_option_id'], 1);

      // Alt+T announces remaining timer
      await tester.sendKeyDownEvent(LogicalKeyboardKey.altLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.keyT);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.altLeft);
      await tester.pump();
      expect(ttsEngine.spokenUtterances.any((u) => u.contains('minutes remaining')), isTrue);

      // Alt+N navigates to Question 2 (descriptive), enter text & read written answer via Alt+W
      await tester.sendKeyDownEvent(LogicalKeyboardKey.altLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.keyN);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.altLeft);
      await tester.pumpAndSettle();
      expect(find.textContaining('Question 2 of 2'), findsOneWidget);

      await tester.enterText(find.byType(TextField), 'Negation pushes inward and flips quantifier.');
      await tester.pump(const Duration(milliseconds: 700));
      await tester.sendKeyDownEvent(LogicalKeyboardKey.altLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.keyW);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.altLeft);
      await tester.pump();
      expect(
        ttsEngine.spokenUtterances.any((u) => u.contains('Your written answer is: Negation pushes inward')),
        isTrue,
      );

      // Stop countdown & debounce timers cleanly before widget teardown
      await tester.pumpWidget(const SizedBox.shrink());
    });
  });

  group('2. LOW-VISION MODE (Themes, 200% Scaling, Spacing, Large Touch Targets, Reading Ruler, Magnification)', () {
    test('All 5 themes maintain WCAG AA/AAA text contrast & Low-Vision configures 58dp+ targets', () {
      const cfg = AccessibilityConfig(
        mode: AccessibilityMode.lowVision,
        textScaleFactor: 2.0,
        spacingScale: 1.5,
        largeTouchTargets: true,
        highVisibilityFocus: true,
      );

      for (final variant in AdaptiveThemeVariant.values) {
        final theme = AppTheme.buildTheme(variant, config: cfg);
        final surfaceContrast = _contrastRatio(theme.colorScheme.onSurface, theme.scaffoldBackgroundColor);
        final primaryContrast = _contrastRatio(theme.colorScheme.onPrimary, theme.colorScheme.primary);
        expect(surfaceContrast, greaterThanOrEqualTo(7.0), reason: '${variant.name} surface contrast');
        expect(primaryContrast, greaterThanOrEqualTo(4.5), reason: '${variant.name} primary contrast');
        final minBtn = theme.filledButtonTheme.style?.minimumSize?.resolve({})?.height;
        expect(minBtn, 58.0);
      }

      final yellowBlack = AppTheme.buildTheme(AdaptiveThemeVariant.yellowBlack, config: cfg);
      expect(yellowBlack.scaffoldBackgroundColor, Colors.black);
      expect(yellowBlack.colorScheme.onSurface, const Color(0xFFFDE047));

      final blackYellow = AppTheme.buildTheme(AdaptiveThemeVariant.blackYellow, config: cfg);
      expect(blackYellow.scaffoldBackgroundColor, const Color(0xFFFEF08A));
      expect(blackYellow.colorScheme.onSurface, Colors.black);
    });

    testWidgets('ReadingRulerOverlay and AccessibleMagnifierArea render & respond interactively', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          child: ExamoraApp(autoRestoreSession: false),
        ),
      );
      final container = ProviderScope.containerOf(tester.element(find.byType(ExamoraApp)));
      container.read(accessibilityConfigProvider.notifier).applyMode(AccessibilityMode.lowVision);
      container.read(accessibilityConfigProvider.notifier).setTextScale(2.0);
      await tester.pump();

      // Reading ruler handle visible and responds to Up/Down controls
      expect(find.byKey(const Key('reading_ruler_handle')), findsOneWidget);
      await tester.tap(find.byKey(const Key('reading_ruler_down_btn')));
      await tester.pump();
      expect(find.bySemanticsLabel(RegExp(r'Reading ruler active at 50 percent')), findsOneWidget);
      await tester.tap(find.byKey(const Key('reading_ruler_up_btn')));
      await tester.pump();
      expect(find.bySemanticsLabel(RegExp(r'Reading ruler active at 42 percent')), findsOneWidget);

      // AccessibleMagnifierArea zoom controls work cleanly
      await tester.pumpWidget(
        ProviderScope(
          key: UniqueKey(),
          overrides: [
            accessibilityConfigProvider.overrideWith(
              (ref) => AccessibilityConfigNotifier()
                ..applyMode(AccessibilityMode.lowVision),
            ),
          ],
          child: const MaterialApp(
            home: Scaffold(
              body: AccessibleMagnifierArea(
                label: 'Circuit Diagram',
                child: SizedBox(width: 200, height: 120, child: Text('Logic Gate Diagram')),
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.text('Circuit Diagram (135%)'), findsOneWidget);
      await tester.tap(find.byKey(const Key('magnifier_zoom_in_btn')));
      await tester.pump();
      expect(find.text('Circuit Diagram (160%)'), findsOneWidget);
      await tester.tap(find.byKey(const Key('magnifier_zoom_out_btn')));
      await tester.pump();
      expect(find.text('Circuit Diagram (135%)'), findsOneWidget);
    });
  });

  group('3. COLOR-BLIND MODE (Protanopia, Deuteranopia, Tritanopia, Achromatopsia & Non-Color Coding)', () {
    test('All 4 CVD profiles resolve distinct semantic icons, tags, hatch patterns & distinguishable colors', () {
      const profiles = [
        ColorBlindnessProfile.protanopia,
        ColorBlindnessProfile.deuteranopia,
        ColorBlindnessProfile.tritanopia,
        ColorBlindnessProfile.achromatopsia,
      ];

      for (final profile in profiles) {
        final ok = CvdPalette.resolve(
          tone: SemanticTone.success,
          profile: profile,
          themeVariant: AdaptiveThemeVariant.light,
        );
        final warn = CvdPalette.resolve(
          tone: SemanticTone.warning,
          profile: profile,
          themeVariant: AdaptiveThemeVariant.light,
        );
        final danger = CvdPalette.resolve(
          tone: SemanticTone.danger,
          profile: profile,
          themeVariant: AdaptiveThemeVariant.light,
        );
        final info = CvdPalette.resolve(
          tone: SemanticTone.info,
          profile: profile,
          themeVariant: AdaptiveThemeVariant.light,
        );

        expect({ok.icon, warn.icon, danger.icon, info.icon}.length, 4);
        expect({ok.tag, warn.tag, danger.tag, info.tag}.length, 4);
        expect({ok.pattern, warn.pattern, danger.pattern, info.pattern}.length, 4);
        expect(ok.pattern, isNot(CvdPatternType.none));
      }
    });

    testWidgets('ExamoraStatusChip and AnalyticsBarChart expose dual-coded badges, patterns & percentages',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            accessibilityConfigProvider.overrideWith(
              (ref) => AccessibilityConfigNotifier()
                ..applyMode(AccessibilityMode.colorBlind)
                ..setCvdProfile(ColorBlindnessProfile.achromatopsia),
            ),
          ],
          child: MaterialApp(
            home: Scaffold(
              body: Column(
                children: [
                  ExamoraStatusChip.passed('PASSED'),
                  ExamoraStatusChip.warning('REVIEW'),
                  ExamoraStatusChip.danger('FAILED'),
                  const AnalyticsBarChart(
                    items: [
                      AnalyticsBarDatum(
                        label: 'Accessibility Compliance',
                        value: 92,
                        color: DesignTokens.emeraldPass,
                        tone: SemanticTone.success,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('[OK]'), findsOneWidget);
      expect(find.text('[WARN]'), findsOneWidget);
      expect(find.text('[ALERT]'), findsOneWidget);
      expect(find.text('92%'), findsOneWidget);
      expect(find.byType(CustomPaint), findsWidgets);
    });
  });

  group('4. PREFERENCE PERSISTENCE & STUDENT DASHBOARD MODE SELECTION', () {
    test('AccessibilityConfig persists across restarts via SharedPreferences and restores exact fields', () async {
      final storage = AccessibilityPreferenceStorage();
      final container1 = ProviderContainer(
        overrides: [accessibilityStorageProvider.overrideWithValue(storage)],
      );
      final n1 = container1.read(accessibilityConfigProvider.notifier);
      n1.applyMode(AccessibilityMode.lowVision);
      n1.setThemeVariant(AdaptiveThemeVariant.blackYellow);
      n1.setTextScale(1.8);
      n1.setSpacingScale(1.4);
      n1.setCvdProfile(ColorBlindnessProfile.tritanopia);
      n1.setTtsEnabled(true);
      await storage.flush();
      container1.dispose();

      // Simulate cold app relaunch with a fresh ProviderContainer
      final container2 = ProviderContainer(
        overrides: [accessibilityStorageProvider.overrideWithValue(AccessibilityPreferenceStorage())],
      );
      addTearDown(container2.dispose);
      await container2.read(accessibilityConfigProvider.notifier).restorePreferences();

      final restored = container2.read(accessibilityConfigProvider);
      expect(restored.mode, AccessibilityMode.lowVision);
      expect(restored.themeVariant, AdaptiveThemeVariant.blackYellow);
      expect(restored.textScaleFactor, 1.8);
      expect(restored.spacingScale, 1.4);
      expect(restored.cvdProfile, ColorBlindnessProfile.tritanopia);
      expect(restored.ttsEnabled, isTrue);
      expect(restored.readingRulerEnabled, isTrue);
    });

    testWidgets('StudentDashboardScreen switches Blind, Low-Vision & Color-Blind modes directly and announces via TTS',
        (tester) async {
      final ttsEngine = _RecordingTtsEngine();
      tester.view.physicalSize = const Size(1280, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [ttsEngineProvider.overrideWithValue(ttsEngine)],
          child: const MaterialApp(home: StudentDashboardScreen(autoLoad: false)),
        ),
      );
      await tester.pump();

      final container = ProviderScope.containerOf(tester.element(find.byType(StudentDashboardScreen)));

      await tester.tap(find.byKey(const Key('student_mode_blind')));
      await tester.pump();
      expect(container.read(accessibilityConfigProvider).mode, AccessibilityMode.blind);
      expect(container.read(accessibilityConfigProvider).ttsEnabled, isTrue);
      expect(ttsEngine.spokenUtterances.any((u) => u.contains('Blind mode activated')), isTrue);

      await tester.tap(find.byKey(const Key('student_mode_low_vision')));
      await tester.pump();
      expect(container.read(accessibilityConfigProvider).mode, AccessibilityMode.lowVision);
      expect(container.read(accessibilityConfigProvider).readingRulerEnabled, isTrue);

      await tester.tap(find.byKey(const Key('student_mode_color_blind')));
      await tester.pump();
      expect(container.read(accessibilityConfigProvider).mode, AccessibilityMode.colorBlind);
      expect(container.read(accessibilityConfigProvider).cvdProfile, ColorBlindnessProfile.deuteranopia);

      await tester.tap(find.byKey(const Key('student_read_dashboard_btn')));
      await tester.pump();
      expect(ttsEngine.spokenUtterances.any((u) => u.contains('Student dashboard for')), isTrue);
    });

    testWidgets('AccessibilityModuleScreen switches themes, sliders, CVD preview and Reset cleanly', (tester) async {
      final ttsEngine = _RecordingTtsEngine();
      tester.view.physicalSize = const Size(1280, 960);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [ttsEngineProvider.overrideWithValue(ttsEngine)],
          child: const MaterialApp(home: AccessibilityModuleScreen()),
        ),
      );
      await tester.pump();

      final container = ProviderScope.containerOf(tester.element(find.byType(AccessibilityModuleScreen)));

      await tester.tap(find.byKey(const Key('a11y_mode_low_vision')));
      await tester.pump();
      expect(container.read(accessibilityConfigProvider).mode, AccessibilityMode.lowVision);

      await tester.tap(find.byKey(const Key('theme_variant_blackYellow')));
      await tester.pump();
      expect(container.read(accessibilityConfigProvider).themeVariant, AdaptiveThemeVariant.blackYellow);

      final ttsBtn = find.byKey(const Key('a11y_test_tts_math_btn'));
      await tester.ensureVisible(ttsBtn);
      await tester.pump();
      await tester.tap(ttsBtn);
      await tester.pump();
      expect(ttsEngine.spokenUtterances.any((u) => u.contains('x squared over y')), isTrue);

      await tester.drag(find.byType(ListView).first, const Offset(0, 600));
      await tester.pumpAndSettle();
      final resetBtn = find.byKey(const Key('a11y_reset_defaults_btn'));
      await tester.ensureVisible(resetBtn);
      await tester.pump();
      await tester.tap(resetBtn);
      await tester.pump();
      expect(container.read(accessibilityConfigProvider).mode, AccessibilityMode.none);
      expect(container.read(accessibilityConfigProvider).textScaleFactor, 1.0);
    });
  });
}
