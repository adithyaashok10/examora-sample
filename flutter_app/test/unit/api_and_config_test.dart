import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:examora_app/app/config/app_config.dart';
import 'package:examora_app/core/accessibility/math_speech_converter.dart';
import 'package:examora_app/core/accessibility/voice_command_service.dart';
import 'package:examora_app/core/api/api_client.dart';
import 'package:examora_app/core/api/examora_api.dart';
import 'package:examora_app/core/errors/app_exception.dart';
import 'package:examora_app/core/storage/local_prefs_service.dart';
import 'package:examora_app/core/storage/secure_storage_service.dart';

class _InMemorySecureStorage extends SecureStorageService {
  String? _token;
  String? _role;
  int? _uid;
  String? _ujson;

  @override
  Future<void> saveSession({
    required String token,
    required String role,
    required int userId,
    String? userJson,
  }) async {
    _token = token;
    _role = role;
    _uid = userId;
    _ujson = userJson;
  }

  @override
  Future<String?> getToken() async => _token;

  @override
  Future<String?> getRole() async => _role;

  @override
  Future<int?> getUserId() async => _uid;

  @override
  Future<String?> getUserJson() async => _ujson;

  @override
  Future<void> updateUserJson(String userJson) async => _ujson = userJson;

  @override
  Future<void> clearSession() async {
    _token = null;
    _role = null;
    _uid = null;
    _ujson = null;
  }
}

class _FakeHttpAdapter implements HttpClientAdapter {
  final Future<ResponseBody> Function(RequestOptions options) handler;

  _FakeHttpAdapter(this.handler);

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) =>
      handler(options);

  @override
  void close({bool force = false}) {}
}

void main() {
  group('AppConfig URL resolution', () {
    test('normalizes URLs and appends /api suffix cleanly', () {
      expect(AppConfig.normalizeApiUrl('http://192.168.1.50:8000/'), 'http://192.168.1.50:8000/api');
      expect(AppConfig.normalizeApiUrl('https://examora.edu/api/'), 'https://examora.edu/api');
      expect(AppConfig.originFromApiBaseUrl('http://10.0.2.2:8000/api'), 'http://10.0.2.2:8000');
    });

    test('resolves relative /uploads and /api paths with optional token', () {
      expect(
        AppConfig.resolveResourceUrl('/uploads/extracted_images/fig1.png', 'http://10.0.2.2:8000/api'),
        'http://10.0.2.2:8000/uploads/extracted_images/fig1.png',
      );
      expect(
        AppConfig.resolveResourceUrl(
          '/api/documents/5/pages/1/preview',
          'http://192.168.1.8:8000/api',
          authToken: 'jwt123',
        ),
        'http://192.168.1.8:8000/api/documents/5/pages/1/preview?token=jwt123',
      );
    });
  });

  group('Accessibility Math Speech & Voice Command Parsing', () {
    test('converts LaTeX expressions into natural spoken English', () {
      expect(
        MathSpeechConverter.toSpeech(r'\frac{x^2}{y}'),
        'fraction x squared over y',
      );
      expect(
        MathSpeechConverter.toSpeech(r'\forall x \exists y (P(x) \Rightarrow Q(y))'),
        'for all x there exists y (P(x) implies Q(y))',
      );
    });

    test('parses voice commands and dictation punctuation', () {
      expect(parseSpokenExamInput('read my answer', isMcq: false).type, SpokenCommandType.readAnswer);
      expect(parseSpokenExamInput('next question', isMcq: true).type, SpokenCommandType.nextQuestion);

      final mcqOpt = parseSpokenExamInput('select option b', isMcq: true);
      expect(mcqOpt.type, SpokenCommandType.selectOption);
      expect(mcqOpt.value, 'B');

      final textRes = parseSpokenExamInput('Binary search takes O(log n) time full stop', isMcq: false);
      expect(textRes.type, SpokenCommandType.dictationText);
      expect(textRes.value, 'Binary search takes O(log n) time.');
    });
  });

  group('ApiClient & ExamoraApi Integration', () {
    test('attaches JWT Bearer header and clears session on 401', () async {
      final secure = _InMemorySecureStorage();
      await secure.saveSession(token: 'secret-jwt', role: 'student', userId: 7);
      var unauthorizedTriggered = false;

      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:8000/api'));
      dio.httpClientAdapter = _FakeHttpAdapter((options) async {
        expect(options.headers['Authorization'], 'Bearer secret-jwt');
        if (options.path == '/student/exams') {
          return ResponseBody.fromString(
            jsonEncode([
              {
                'id': 1,
                'title': 'AI Midterm',
                'subject': 'CST401',
                'description': 'Test exam',
                'faculty_id': 2,
                'duration_minutes': 90,
                'total_marks': 100.0,
                'passing_marks': 40.0,
                'max_attempts': 2,
                'status': 'published',
                'accessibility_score': 94.0,
                'questions_count': 5,
                'attempts_used': 0,
                'can_attempt': true,
                'created_at': '2026-01-01T00:00:00Z',
                'updated_at': '2026-01-01T00:00:00Z',
              }
            ]),
            200,
            headers: {'content-type': ['application/json']},
          );
        }
        return ResponseBody.fromString(
          jsonEncode({'detail': 'Expired'}),
          401,
          headers: {'content-type': ['application/json']},
        );
      });

      final client = ApiClient(
        secureStorage: secure,
        localPrefs: LocalPrefsService(),
        dio: dio,
        onUnauthorized: () => unauthorizedTriggered = true,
      );
      final api = ExamoraApi(client);

      final exams = await api.getStudentAvailableExams();
      expect(exams.length, 1);
      expect(exams.first.title, 'AI Midterm');
      expect(exams.first.maxAttempts, 2);

      await expectLater(api.getMe(), throwsA(isA<AppException>()));
      expect(unauthorizedTriggered, isTrue);
      expect(await secure.getToken(), isNull);
    });
  });
}
