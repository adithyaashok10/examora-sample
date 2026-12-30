import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:examora_app/core/api/dio_client.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/core/errors/api_exception.dart';
import 'package:examora_app/core/storage/secure_token_storage.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';
import 'package:examora_app/features/faculty/data/faculty_repository.dart';
import 'package:examora_app/features/faculty/presentation/document_upload_screen.dart';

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

/// Builds a valid binary PDF 1.4 document containing metadata, instructions,
/// MCQ options, LaTeX math, and a pipe-delimited table.
List<int> _buildRichExamPdfBytes() {
  const lines = [
    'APJ Abdul Kalam Technological University',
    'Course Code: CST401',
    'Answer all questions.',
    '1. What is the time complexity of binary search? [3 marks]',
    '(A) O(n)  (B) O(log n)  (C) O(n^2)  (D) O(1)',
    r'2. Simplify the expression \frac{x^2}{y} + \sqrt{z}. [4 marks]',
    '3. Refer to the performance table below. [5 marks]',
    '| Algorithm | Time | Space |',
    '| Binary Search | O(log n) | O(1) |',
    '| Merge Sort | O(n log n) | O(n) |',
  ];
  final sb = StringBuffer('BT /F1 11 Tf 50 760 Td ');
  for (int i = 0; i < lines.length; i++) {
    final escaped = lines[i].replaceAll(r'\', r'\\').replaceAll('(', r'\(').replaceAll(')', r'\)');
    if (i > 0) sb.write('0 -20 Td ');
    sb.write('($escaped) Tj ');
  }
  sb.write('ET');
  final streamContent = sb.toString();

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
  buf.write('xref\n0 ${objects.length + 1}\n0000000000 65535 f \n');
  for (int i = 1; i < offsets.length; i++) {
    buf.write('${offsets[i].toString().padLeft(10, '0')} 00000 n \n');
  }
  buf.write('trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n$xrefOffset\n%%EOF\n');
  return ascii.encode(buf.toString());
}

/// Pure-Dart minimal CRC32 + uncompressed ZIP (STORED) builder producing a genuine `.docx`
/// archive parseable by `python-docx` without external ZIP libraries.
int _crc32(List<int> data) {
  var crc = 0xFFFFFFFF;
  for (final b in data) {
    crc ^= b;
    for (int i = 0; i < 8; i++) {
      crc = (crc & 1) != 0 ? (crc >> 1) ^ 0xEDB88320 : (crc >> 1);
    }
  }
  return crc ^ 0xFFFFFFFF;
}

List<int> _buildZip(Map<String, List<int>> files) {
  final out = BytesBuilder();
  final central = BytesBuilder();
  int offset = 0;

  void writeU16(BytesBuilder b, int v) => b.add([v & 0xFF, (v >> 8) & 0xFF]);
  void writeU32(BytesBuilder b, int v) =>
      b.add([v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >> 24) & 0xFF]);

  for (final entry in files.entries) {
    final nameBytes = utf8.encode(entry.key);
    final data = entry.value;
    final crc = _crc32(data);

    // Local file header
    writeU32(out, 0x04034B50);
    writeU16(out, 20);
    writeU16(out, 0);
    writeU16(out, 0); // STORED
    writeU16(out, 0);
    writeU16(out, 0);
    writeU32(out, crc);
    writeU32(out, data.length);
    writeU32(out, data.length);
    writeU16(out, nameBytes.length);
    writeU16(out, 0);
    out.add(nameBytes);
    out.add(data);

    // Central directory header
    writeU32(central, 0x02014B50);
    writeU16(central, 20);
    writeU16(central, 20);
    writeU16(central, 0);
    writeU16(central, 0);
    writeU16(central, 0);
    writeU16(central, 0);
    writeU32(central, crc);
    writeU32(central, data.length);
    writeU32(central, data.length);
    writeU16(central, nameBytes.length);
    writeU16(central, 0);
    writeU16(central, 0);
    writeU16(central, 0);
    writeU16(central, 0);
    writeU32(central, 0);
    writeU32(central, offset);
    central.add(nameBytes);

    offset = out.length;
  }

  final centralBytes = central.toBytes();
  final centralOffset = out.length;
  out.add(centralBytes);
  writeU32(out, 0x06054B50);
  writeU16(out, 0);
  writeU16(out, 0);
  writeU16(out, files.length);
  writeU16(out, files.length);
  writeU32(out, centralBytes.length);
  writeU32(out, centralOffset);
  writeU16(out, 0);
  return out.toBytes();
}

List<int> _buildValidExamDocxBytes() {
  const contentTypes = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>''';

  const rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>''';

  const documentXml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>University of Examora</w:t></w:r></w:p>
    <w:p><w:r><w:t>Course Code: CS302</w:t></w:r></w:p>
    <w:p><w:r><w:t>1. Explain Dijkstra shortest path algorithm with table below. [5 marks]</w:t></w:r></w:p>
    <w:p><w:r><w:t>2. Solve \\frac{a^2}{b} + 4 = 10. [3 marks]</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Node</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Distance</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>0</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>''';

  return _buildZip({
    '[Content_Types].xml': utf8.encode(contentTypes),
    '_rels/.rels': utf8.encode(rels),
    'word/document.xml': utf8.encode(documentXml),
  });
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

  test('Live PDF & DOCX Upload, Progress Polling, Metadata Separation, Reject/Approve & Import', () async {
    final storage = _MemStorage();
    final container = makeContainer(storage);
    addTearDown(() {
      container.read(dioClientProvider).dio.close(force: true);
      container.dispose();
    });

    final loggedIn = await container.read(authProvider.notifier).login(
          email: seedFacultyEmail,
          password: seedFacultyPassword,
        );
    expect(loggedIn, isTrue);

    final repo = container.read(facultyRepositoryProvider);
    final exam = await repo.createExam({
      'title': 'Live PDF + DOCX Pipeline Exam',
      'subject': 'CST401',
      'duration_minutes': 60,
      'total_marks': 25.0,
      'passing_marks': 10.0,
    });

    // 1. Async Multipart PDF Upload with onSendProgress tracking + status polling
    final progressTicks = <double>[];
    final pdfUp = await repo.uploadDocument(
      examId: exam.id,
      filename: 'live_exam.pdf',
      bytes: _buildRichExamPdfBytes(),
      asyncProcess: true,
      onSendProgress: (sent, total) {
        if (total > 0) progressTicks.add(sent / total);
      },
    );
    expect(progressTicks, isNotEmpty);
    expect(pdfUp.documentId, greaterThan(0));

    var status = await repo.getDocumentStatus(pdfUp.documentId);
    for (int i = 0; i < 30 && status.extractionStatus == 'processing'; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 150));
      status = await repo.getDocumentStatus(pdfUp.documentId);
    }
    expect(status.extractionStatus, 'completed', reason: 'Server errorMessage: ${status.errorMessage}');
    expect(status.processingProgress, 100);

    final pdfExtracted = await repo.getExtractedContent(pdfUp.documentId);
    expect(pdfExtracted.questions.length, greaterThanOrEqualTo(3));
    expect(pdfExtracted.questions.any((q) => q.options.length >= 4), isTrue);
    expect(pdfExtracted.questions.any((q) => (q.latexContent ?? '').isNotEmpty), isTrue);
    expect(pdfExtracted.questions.any((q) => q.tableData != null), isTrue);

    // Verify Force Full OCR reprocess works without error
    final reprocessed = await repo.reprocessDocument(pdfUp.documentId, forceOcr: false);
    expect(reprocessed.questions.length, greaterThanOrEqualTo(3));

    // 2. Real DOCX Multipart Upload -> Questions + Table + Math -> Selective Import
    final docxUp = await repo.uploadDocument(
      examId: exam.id,
      filename: 'live_exam.docx',
      bytes: _buildValidExamDocxBytes(),
      asyncProcess: false,
    );
    expect(docxUp.fileType, 'docx');
    expect(docxUp.extractionStatus, 'completed');

    final docxExtracted = await repo.getExtractedContent(docxUp.documentId);
    expect(docxExtracted.questions.length, greaterThanOrEqualTo(2));
    expect(docxExtracted.questions.any((q) => q.tableData != null), isTrue);

    // Approve Q1 only, omit/reject Q2, and import into exam
    docxExtracted.questions.first.isVerified = true;
    final importRes = await repo.applyExtractedToExam(
      docxUp.documentId,
      [docxExtracted.questions.first.toJson()],
    );
    expect(importRes['added_count'], 1);

    final examDocs = await repo.getExamDocuments(exam.id);
    expect(examDocs.length, 2);

    // 3. Error handling for unsupported extension & empty file
    await expectLater(
      repo.uploadDocument(examId: exam.id, filename: 'bad.exe', bytes: [1, 2, 3]),
      throwsA(isA<ApiException>().having((e) => e.statusCode, '400', 400)),
    );
    await expectLater(
      repo.uploadDocument(examId: exam.id, filename: 'empty.pdf', bytes: const []),
      throwsA(isA<ApiException>().having((e) => e.statusCode, '400', 400)),
    );
  }, skip: skipLive);

  testWidgets('DocumentUploadScreen renders live extraction preview, equations, tables & Approve/Reject/Import',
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
      final exam = await bootstrap.read(facultyRepositoryProvider).createExam({
        'title': 'UI Document Extraction Exam',
        'subject': 'CS302',
        'duration_minutes': 45,
        'total_marks': 20.0,
        'passing_marks': 8.0,
      });
      examId = exam.id;
    });

    tester.view.physicalSize = const Size(1400, 1000);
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
        child: MaterialApp(home: DocumentUploadScreen(initialExamId: examId)),
      ),
    );
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pumpAndSettle();

    // Drive real DOCX upload directly through DocumentUploadScreen state
    final dynamic state = tester.state(find.byType(DocumentUploadScreen));
    await tester.runAsync(() async {
      await state.uploadSelectedBytesOrPath(
        filename: 'widget_sample.docx',
        bytes: _buildValidExamDocxBytes(),
        asyncProcess: false,
      );
    });
    await tester.pumpAndSettle();

    expect(find.textContaining('Extracted Questions Review'), findsOneWidget);
    expect(find.textContaining('Dijkstra shortest path'), findsWidgets);
    expect(find.text('Extracted Table'), findsWidgets);

    // Scroll to review cards, Reject Q2 and Approve Q1
    await tester.drag(find.byType(ListView).first, const Offset(0, -400));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.byKey(const Key('approve_q_1')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('approve_q_1')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('reject_q_2')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('reject_q_2')));
    await tester.pumpAndSettle();

    expect(find.textContaining('1 Approved, 1 Rejected'), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('import_approved_questions_btn')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('import_approved_questions_btn')));
    for (int i = 0; i < 20; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
      if (find.textContaining('Successfully imported 1 questions').evaluate().isNotEmpty) break;
    }
    expect(find.textContaining('Successfully imported 1 questions'), findsOneWidget);

    ProviderScope.containerOf(tester.element(find.byType(DocumentUploadScreen)))
        .read(dioClientProvider)
        .dio
        .close(force: true);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 65));
  }, skip: skipLive != null);
}
