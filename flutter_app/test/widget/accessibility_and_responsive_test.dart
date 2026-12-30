import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/app/app.dart';
import 'package:examora_app/app/providers.dart';
import 'package:examora_app/core/accessibility/speech_service.dart';
import 'package:examora_app/core/accessibility/voice_command_service.dart';
import 'package:examora_app/core/api/api_client.dart';
import 'package:examora_app/core/storage/local_prefs_service.dart';
import 'package:examora_app/core/storage/secure_storage_service.dart';
import 'package:examora_app/shared/models/user.dart';
import 'package:examora_app/shared/widgets/examora_shell.dart';
import 'package:examora_app/shared/widgets/reading_ruler_overlay.dart';
import 'package:examora_app/shared/widgets/status_badge.dart';

class _EmptyAdapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStream, Future<void>? cancelFuture) async =>
      ResponseBody.fromString(
        jsonEncode([]),
        200,
        headers: {'content-type': ['application/json']},
      );

  @override
  void close({bool force = false}) {}
}

class _TestAuthNotifier extends AuthNotifier {
  _TestAuthNotifier({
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

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('Accessibility modes update themes, text scaling, CVD filter, and Reading Ruler', (tester) async {
    final secure = SecureStorageService();
    final prefs = LocalPrefsService();
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:8000/api'))..httpClientAdapter = _EmptyAdapter();
    final client = ApiClient(secureStorage: secure, localPrefs: prefs, dio: dio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          secureStorageProvider.overrideWithValue(secure),
          localPrefsProvider.overrideWithValue(prefs),
          apiClientProvider.overrideWithValue(client),
          speechServiceProvider.overrideWithValue(ExamoraSpeechService(enablePlatformPlugin: false)),
          voiceCommandServiceProvider.overrideWithValue(VoiceCommandService(enablePlatformPlugin: false)),
          authProvider.overrideWith((ref) => _TestAuthNotifier(
                api: ref.read(examoraApiProvider),
                apiClient: client,
                secureStorage: secure,
                ref: ref,
                initial: const AuthState(
                  initialized: true,
                  token: 'tok',
                  user: AppUser(id: 1, email: 'stu@test.edu', fullName: 'Aarav', role: 'student'),
                ),
              )),
        ],
        child: const ExamoraApp(autoInitializeAuth: false),
      ),
    );
    for (int i = 0; i < 8; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }

    final container = ProviderScope.containerOf(tester.element(find.byType(ExamoraApp)));

    // Enable Blind Mode -> high contrast + TTS + Voice-to-Text
    await container.read(accessibilityProvider.notifier).applyPresetCategory('blind');
    for (int i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(container.read(accessibilityProvider).ttsEnabled, isTrue);
    expect(container.read(accessibilityProvider).voiceToTextEnabled, isTrue);
    expect(container.read(accessibilityProvider).theme, 'high-contrast');

    // Enable Low Vision Mode -> xx-large font scale + yellow-black + Reading Ruler
    await container.read(accessibilityProvider.notifier).applyPresetCategory('low_vision');
    for (int i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(container.read(accessibilityProvider).readingRuler, isTrue);
    expect(find.byType(ReadingRulerOverlay), findsOneWidget);

    // Enable Color Blind Mode -> ColorFiltered wraps shell
    await container.read(accessibilityProvider.notifier).applyPresetCategory('color_blind');
    for (int i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.byType(ColorFiltered), findsWidgets);
  });

  testWidgets('Responsive ExamoraShell switches between Mobile NavigationBar and Desktop NavigationRail', (tester) async {
    // Mobile viewport (< 900)
    tester.view.physicalSize = const Size(400, 820);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          speechServiceProvider.overrideWithValue(ExamoraSpeechService(enablePlatformPlugin: false)),
          authProvider.overrideWith((ref) => _TestAuthNotifier(
                api: ref.read(examoraApiProvider),
                apiClient: ref.read(apiClientProvider),
                secureStorage: ref.read(secureStorageProvider),
                ref: ref,
                initial: const AuthState(
                  initialized: true,
                  token: 'tok',
                  user: AppUser(id: 1, email: 'stu@test.edu', fullName: 'Student One', role: 'student'),
                ),
              )),
        ],
        child: const MaterialApp(
          home: ExamoraShell(
            title: 'Test Student Screen',
            currentRoute: '/student/dashboard',
            child: Center(child: Text('Body')),
          ),
        ),
      ),
    );
    await tester.pump();
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.byType(NavigationRail), findsNothing);

    // Desktop viewport (>= 900)
    tester.view.physicalSize = const Size(1280, 800);
    await tester.pump();
    expect(find.byType(NavigationRail), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
  });

  testWidgets('StatusBadge communicates status via icon + explicit text label', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              StatusBadge.passFail(true),
              StatusBadge.severity('critical'),
              StatusBadge.examStatus('published'),
            ],
          ),
        ),
      ),
    );

    expect(find.text('PASSED'), findsOneWidget);
    expect(find.text('CRITICAL'), findsOneWidget);
    expect(find.text('Published'), findsOneWidget);
    expect(find.byIcon(Icons.error_outline), findsOneWidget);
  });
}
