# Examora: Cross-Platform Flutter Migration Plan & Feature Mapping

## 1. Architecture Strategy (Zero Backend Duplication)

- **Backend Preserved:** The existing FastAPI (`backend/app/main.py`), SQLAlchemy models (`examora.db`), PyMuPDF/Tesseract OCR extraction pipeline (`document_processing/`), deterministic WCAG 2.2 AA rule-based validator (`validators/`), and AI accessibility services (`ai/`) remain unchanged and authoritative.
- **Flutter Application Location:** `flutter_app/` targeting a single Dart/Flutter codebase supporting **Android, iOS, Windows, macOS, and Linux**.
- **Configurable Network Hosts:**
  - Never hardcode `localhost` on mobile targets.
  - Default runtime presets + persistent runtime override dialog on Login & Settings:
    - Android Emulator: `http://10.0.2.2:8000/api`
    - Desktop (Windows / macOS / Linux) & iOS Simulator: `http://localhost:8000/api`
    - Physical Devices: Configurable LAN IP (e.g., `http://192.168.1.8:8000/api`) or Production `https://...`

## 2. Verified Backend API Endpoint Map

| Domain | Method & Endpoint | Flutter Consumer |
|---|---|---|
| Health | `GET /api/health` | Connection Tester / Settings |
| Auth | `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`, `GET /api/auth/me` | AuthNotifier, Login, Register |
| Student | `GET/PUT /api/student/profile`, `GET /api/student/exams`, `GET /api/student/results` | Student Dashboard, Exams, Profile, Results |
| Exam Session | `POST /api/exams/{id}/start`, `GET /api/submissions/{id}/exam`, `PUT /api/submissions/{id}/answers`, `POST /api/submissions/{id}/submit`, `GET /api/submissions/{id}/result` | Student Exam Taking, Auto-save Sync Queue, Result Review |
| Faculty Exams | `GET/POST /api/exams`, `GET/PUT/DELETE /api/exams/{id}`, `POST /api/exams/{id}/publish`, `POST /api/exams/bulk-delete`, `POST /api/exams/bulk-publish`, `GET /api/exams/students/directory`, `PUT /api/exams/students/{id}/categorization` | Faculty Dashboard, Bulk Actions, Exam Editor, Student Directory |
| Questions | `GET/POST /api/exams/{id}/questions`, `PUT/DELETE /api/questions/{id}` | Faculty Exam Editor |
| Documents & OCR | `POST /api/documents/upload`, `GET/PUT /api/documents/{id}/extracted-content`, `POST /api/documents/{id}/reprocess`, `GET /api/documents/{id}/pages/{page}/preview`, `GET /api/documents/images/{file}`, `POST /api/documents/{id}/apply-to-exam` | Document Upload, Split-View Extraction Review, Verify & Import |
| Accessibility | `POST /api/accessibility/validate/{id}`, `GET /api/accessibility/issues/{id}`, `POST /api/accessibility/issues/{id}/resolve`, `GET /api/accessibility/report/{id}`, `GET /api/accessibility/analytics`, `GET /api/accessibility/download-report/{id}`, `POST /api/accessibility/remediate/{id}`, `POST /api/accessibility/remediate-all`, `GET /api/accessibility/scoring-methodology` | Faculty Review, Analytics Charts, Report PDF Download |
| AI Assistant | `POST /api/ai/image-description`, `POST /api/ai/diagram-description`, `POST /api/ai/readability`, `POST /api/ai/color-dependency`, `POST /api/ai/suggestions/{id}/generate`, `POST /api/ai/suggestions/{id}/decision` | Extraction Image Description + Issue Remediation |
| Grading | `GET /api/exams/{id}/submissions`, `GET /api/exams/{id}/submissions/{subId}`, `PUT /api/submissions/{id}/grade`, `GET /api/results/{id}` | Faculty Submissions & Grading |
| Admin | `GET /api/admin/dashboard`, `GET /api/admin/users`, `PUT /api/admin/users/{id}/role`, `PUT /api/admin/users/{id}/academic-profile`, `GET /api/admin/audit-logs` | Admin Dashboard, User & Role Management, Audit Logs |

## 3. React-to-Flutter Feature Mapping

| React Page | Flutter Route (`GoRouter`) | Responsive Presentation |
|---|---|---|
| `LandingPage` | `/` | Hero showcase + feature overview + sign in/register entry |
| `LoginPage` | `/login` | Split showcase + Sign In card on Desktop; focused Sign In + Server URL Config on Mobile |
| `RegisterPage` | `/register` | Role selector (`student`/`faculty`), Academic Categorization (`1st-4th Year`, `Semester 1-8`, courses) |
| `StudentDashboardPage` | `/student/dashboard` | Active accommodation chips, 4 KPI cards, Quick Exams, Recent Results |
| `StudentExamsPage` | `/student/exams` | Searchable cards, attempt limits (`used/max`), Instructions & Policy acknowledgment dialog |
| `StudentExamTakingPage` | `/student/exam/:submissionId` | Live server timer + 5m/1m audio announcements, Voice-to-Text (`Alt+V`), Read Answer (`Alt+W`), LaTeX/MathML/Image+Alt/Table support, Debounced Auto-save + Offline Retry Queue, Question Navigator sidebar/bottom-sheet |
| `StudentResultsPage` | `/student/results` | Attempt metrics, Pass/Retake cards, Official Scorecard detail modal |
| `StudentProfilePage` | `/student/profile` | Presets (Standard/Blind/Low Vision/Color Blind), Font scaling up to 200%, Spacing, 5 Themes, Reading Ruler, Global TTS controls, Voice-to-Text toggle, Live Math Preview |
| `FacultyDashboardPage` | `/faculty/dashboard` | Two-Dimension compliance summary, FL Chart Bento Analytics, Bulk Publish/Delete selection, Student Course/Year/Semester Categorization drawer |
| `FacultyExamEditorPage` | `/faculty/exams/new` & `/faculty/exams/:examId/edit` | Metadata/Pass Grade/Attempts/Target Restriction form, PDF/DOCX Multipart Upload, Split-View Page Preview + Extracted Question Verification & Color Description editor, Manual Question Builder |
| `FacultyAccessibilityReviewPage` | `/faculty/exams/:examId/review` | WCAG Score card, Category bar chart, Filterable Issue list, AI Suggestion Generate/Accept/Edit/Reject, Remediate, PDF Audit Report Download |
| `FacultyExamPreviewPage` | `/faculty/exams/:examId/preview` | Blind (TTS + Voice-to-Text), Low Vision (Font scale + Themes + Reading Ruler), Color Blind (CVD Matrix simulation filters) |
| `FacultySubmissionsPage` | `/faculty/exams/:examId/submissions` | Submission overview stats, student answer review + TTS readout, manual marks & feedback grading |
| `AdminDashboardPage` | `/admin/dashboard` | Institutional stats, User Role & Academic Categorization table/cards, Immutable Audit Log inspector |

## 4. Adaptive Accessibility Architecture

1. **Global App Shell (`ExamoraShell`):**
   - Responsive `NavigationRail` + top bar on Desktop (`width >= 900`), `NavigationBar` on Mobile (`width < 900`).
   - Persistent `Semantics` live announcements, configurable `MediaQuery.textScalerOf` up to `2.0x`, global Reading Ruler overlay, global Color Vision Deficiency `ColorFiltered` matrices (`deuteranopia`, `protanopia`, `tritanopia`, `achromatopsia` simulation / dual-coded status badges with icons + patterns + text labels), and global `ShortcutGuideDialog` (`Alt+K`).
   - Screen-reader-safe theme switcher supporting Light, Dark, Pure High Contrast, Yellow-on-Black, and Black-on-Yellow.
