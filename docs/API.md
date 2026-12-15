# Examora REST API Documentation

The Examora backend is powered by FastAPI and features interactive OpenAPI/Swagger documentation accessible at `http://localhost:8000/api/docs` and Redoc at `http://localhost:8000/api/redoc`.

---

## 1. Authentication Endpoints (`/api/auth`)

### `POST /api/auth/register`
Registers a new user account (role can be `student` or `faculty`; admin self-registration is rejected).
- **Request Body:**
  ```json
  {
    "email": "user@university.edu",
    "full_name": "Dr. Sarah Mitchell",
    "password": "SecurePassword123",
    "role": "faculty"
  }
  ```
- **Response:** `201 Created` with User object.

### `POST /api/auth/login`
Authenticates credentials and returns a signed JWT access token.
- **Request Body:**
  ```json
  {
    "email": "user@university.edu",
    "password": "SecurePassword123"
  }
  ```
- **Response:**
  ```json
  {
    "access_token": "eyJhbG...",
    "token_type": "bearer",
    "role": "faculty",
    "user_id": 1,
    "full_name": "Dr. Sarah Mitchell"
  }
  ```

### `GET /api/auth/me`
Retrieves current authenticated profile. Header required: `Authorization: Bearer <token>`.

---

## 2. Student Accessibility Profile (`/api/student`)

### `GET /api/student/profile`
Retrieves the logged-in student's saved accommodation preferences.

### `PUT /api/student/profile`
Updates accommodation preferences:
- `category`: `"blind" | "low_vision" | "color_blind" | "none"`
- `font_size`: `"normal" | "large" | "x-large" | "xx-large"`
- `font_spacing`: `"normal" | "relaxed" | "wide"`
- `theme`: `"light" | "dark" | "high-contrast" | "yellow-black" | "black-yellow"`
- `reading_ruler`: `boolean`
- `tts_opt`: `boolean`
- `timer_announcement`: `boolean`

### `GET /api/student/exams`
Returns all published examinations ready for student attempts.

### `GET /api/student/results`
Returns verified student score transcripts with percentage, grade, and pass/fail status.

---

## 3. Examination Management (`/api/exams`)

- `POST /api/exams`: Create new examination.
- `GET /api/exams`: List faculty examinations.
- `GET /api/exams/{exam_id}`: Retrieve examination metadata.
- `PUT /api/exams/{exam_id}`: Update examination details.
- `DELETE /api/exams/{exam_id}`: Delete examination.
- `POST /api/exams/{exam_id}/publish`: Publish examination. **Fails with 400 if unresolved Critical accessibility barriers exist.**

---

## 4. Question Management (`/api/exams/{id}/questions` & `/api/questions/{id}`)

- `POST /api/exams/{exam_id}/questions`: Add question (MCQ, descriptive, programming, mathematical with LaTeX, image with alt text).
- `GET /api/exams/{exam_id}/questions`: Retrieve questions list.
- `PUT /api/questions/{question_id}`: Edit question content and options.
- `DELETE /api/questions/{question_id}`: Delete question.

---

## 5. Document Processing Engine (`/api/documents`)

### `POST /api/documents/upload`
Uploads PDF or DOCX file. Performs text, table, equation, and image extraction.
- **Multipart Form:** `exam_id: int`, `file: UploadFile`

### `GET /api/documents/{document_id}/extracted-content`
Returns extracted questions and confidence score for faculty verification.

### `POST /api/documents/{document_id}/apply-to-exam`
Imports verified extracted questions directly into the examination.

---

## 6. Accessibility Validation Engine (`/api/accessibility`)

### `POST /api/accessibility/validate/{exam_id}`
Executes deterministic rule-based checks across 8 WCAG 2.2 categories, persists issues, and calculates the overall score.

### `GET /api/accessibility/issues/{exam_id}`
Retrieves all detected accessibility issues with severity, element type, and suggested corrections.

### `POST /api/accessibility/issues/{issue_id}/resolve`
Marks issue as resolved or ignored.

### `GET /api/accessibility/download-report/{exam_id}`
Generates and downloads an official, accessible PDF Audit Compliance Report.

---

## 7. AI Accessibility Assistant (`/api/ai`)

- `POST /api/ai/image-description`: Generates descriptive alt text for figures and charts.
- `POST /api/ai/diagram-description`: Describes topological diagrams and directed workflows.
- `POST /api/ai/color-dependency`: Replaces color-dependent questions with dual-coded symbols.
- `POST /api/ai/readability`: Replaces complex sentences with clear academic phrasing.
- `POST /api/ai/suggestions/{issue_id}/generate`: Creates AI remediation candidate for a specific barrier.
- `POST /api/ai/suggestions/{suggestion_id}/decision`: Faculty accepts, edits, or rejects recommendation.

---

## 8. Student Examination Session & Faculty Grading (`/api/exams` & `/api/submissions`)

- `POST /api/exams/{exam_id}/start`: Initializes student submission, records server timestamp, and enforces server deadline.
- `GET /api/submissions/{submission_id}/exam`: Fetches questions without answer keys.
- `PUT /api/submissions/{submission_id}/answers`: Auto-saves question response. Rejects edits if server deadline passed.
- `POST /api/submissions/{submission_id}/submit`: Submits final responses, auto-evaluates MCQ questions, and publishes result.
- `GET /api/exams/{exam_id}/submissions`: Faculty overview of all student submissions, aggregate statistics, and status.
- `GET /api/exams/{exam_id}/submissions/{submission_id}`: Faculty detailed inspection of an individual student's answers.
- `PUT /api/submissions/{submission_id}/grade`: Faculty subjective grading endpoint (assigns marks awarded, evaluator comments, updates final scorecard).
- `GET /api/results/{exam_id}`: Faculty exam results summary with class statistics.

---

## 9. Administration & Security (`/api/admin`)

- `GET /api/admin/dashboard`: Global statistics (total users, exams, submissions, average score).
- `GET /api/admin/users`: User management table.
- `PUT /api/admin/users/{user_id}/role`: Elevates or changes user roles.
- `GET /api/admin/audit-logs`: Security audit trail of all platform operations.

