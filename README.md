# EXAMORA: AI-Assisted Accessible Digital Examination Platform

Examora is an inclusive, full-stack digital examination platform engineered for students with:
1. **Blindness** (Screen-reader semantics, keyboard navigation, LaTeX speech synthesis, audio timer announcements)
2. **Low Vision** (Adjustable font scales up to 175%, yellow-on-black and high-contrast themes, interactive reading ruler)
3. **Color Blindness** (Dual-coded charts, pattern recognition, elimination of sensory color dependencies)

The platform combines a **deterministic Rule-Based Accessibility Validator** and a **modular AI Vision & Readability Assistant** to audit question papers before publication, preventing accessibility barriers from reaching students.

---

## 1. Demo Credentials (Local Development)

The system automatically seeds realistic test accounts upon initialization:

| Persona | Email | Password | Role / Accommodations |
| :--- | :--- | :--- | :--- |
| **Faculty Member** | `faculty@examora.edu` | `Faculty@123456` | Dr. Sarah Mitchell (Author, Validate & Publish Exams) |
| **Blind Student** | `blind.student@examora.edu` | `Student@123456` | Aarav Sharma (Screen reader, High Contrast, Audio TTS) |
| **Low-Vision Student** | `lowvision.student@examora.edu` | `Student@123456` | Elena Rostova (150% XL Font, Yellow-on-Black, Reading Ruler) |
| **Color-Blind Student**| `colorblind.student@examora.edu` | `Student@123456` | David Chen (Deuteranopia, Dual-Coded Patterns) |
| **System Administrator** | `admin@examora.edu` | `Admin@123456` | Full platform administration, RBAC, and Audit Logs |

---

## 2. Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router v7, Lucide React, KaTeX (Accessible Math), Recharts.
- **Backend:** Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, Native Bcrypt, PyJWT.
- **Document Processing:** PyMuPDF (fitz), python-docx, ReportLab (Accessible PDF Compliance Reports).
- **Database:** PostgreSQL (with automatic zero-config SQLite fallback for local development).
- **Standards:** WCAG 2.2 Level AA, WAI-ARIA 1.2.

---

## 3. Getting Started Locally

### Prerequisites
- Python 3.10+ (Python 3.11/3.14 tested)
- Node.js v18+ and npm

### A. Backend Setup

1. **Activate virtual environment:**
   ```bash
   # On Windows PowerShell:
   .\.venv\Scripts\Activate.ps1
   # Or on macOS/Linux:
   source .venv/bin/activate
   ```

2. **Install dependencies:**
   ```bash
   pip install -r backend/requirements.txt
   ```

3. **Initialize Database & Seed Demonstration Accounts:**
   ```bash
   python -m backend.app.database.init_db
   ```

4. **Run Database Migrations (Alembic):**
   ```bash
   alembic upgrade head
   ```

5. **Start FastAPI Backend Server:**
   ```bash
   uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
   *FastAPI Interactive Docs will be accessible at:* `http://localhost:8000/api/docs`

---

### B. Frontend Setup

1. **Navigate to the frontend directory:**
   ```bash
   cd frontend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the Vite development server:**
   ```bash
   npm run dev
   ```
   *Application will be accessible at:* `http://localhost:5173`

---

## 4. Running Automated Tests

### Backend Test Suite (Pytest)
```bash
# Run all 16 backend unit, integration, and benchmark tests:
pytest -v tests/backend/
```
*Coverage includes:*
- `test_accessibility_engine.py`: Document extraction (PDF/DOCX), WCAG 2.2 rule-based evaluation, heading hierarchy, contrast detection, and PDF audit compliance report generation.
- `test_api.py`: User registration, RBAC authorization gates, exam publishing blocks on critical issues, student adaptive profile retrieval, auto-saving, and server deadline enforcement.
- `test_student_examination_workflow.py`: Exam filtering, profile updates, answer recovery, option integrity, and unauthorized cross-student exam access prevention.
- `test_validation_benchmark.py`: Empirical performance evaluation comparing accessible vs. inaccessible question papers.

### Frontend Test Suite (Vitest)
```bash
cd frontend
npm test
```
*Coverage includes:*
- `Accessibility.test.tsx`: Accessible skip links, ARIA live regions, and phonetic mathematical speech synthesis (`latexToAccessibleSpeech`).
- `NavigationAndDashboards.test.tsx`: Route guards, role-based navigation headers, and student/faculty dashboard views.
- `StudentExaminationWorkflow.test.tsx`: Real-time answer selection, question palette status tracking, and autosave indicators.

---

## 5. Empirical Evaluation Benchmark Results

The validation pipeline was evaluated using synthetic and representative multi-format question papers (`tests/samples/sample_accessible_exam.pdf` and `sample_inaccessible_exam.pdf`):

| Metric | Result | Benchmark Target |
| :--- | :--- | :--- |
| **Rule-Based Validator Latency** | **0.70 ms** | < 100 ms |
| **PDF Extraction Latency** | **13.1 – 48.7 ms** | < 500 ms |
| **DOCX Extraction Latency** | **9.7 – 32.1 ms** | < 500 ms |
| **True Positive Detections** | **8** | 8 known issues |
| **False Positives / Negatives**| **0 / 0** | 0 |
| **Precision / Recall / F1** | **100.0% / 100.0% / 100.0%** | > 95% |

---

## 6. Docker Compose Deployment

To deploy the entire monorepo with PostgreSQL 15, FastAPI, and Vite via Docker:

```bash
docker-compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API & Docs: `http://localhost:8000/api/docs`
- PostgreSQL: `localhost:5432`

---

## 7. End-to-End Workflow Demonstration

1. **Sign In as Faculty:** Go to `/login`, enter `faculty@examora.edu` / `Faculty@123456`.
2. **Review Existing Exam:** In the Faculty Dashboard, click **Review** on *CS301: Accessible Algorithms*.
3. **Audit Issues:** Inspect the accessibility score, detected issues, and click **Generate AI Suggestion** to see the multimodal assistant in action.
4. **Simulate Student View (Module 9):** Click **Simulated Preview** to test the paper under different visual accommodations:
   - **Blind Persona:** Hear synthetic speech readings and examine acoustic transcripts.
   - **Low-Vision Persona:** Adjust zoom/font scaling (up to 200%), activate high-contrast Yellow-on-Black themes, and toggle the interactive Reading Ruler.
   - **Color Blindness Persona:** Apply Deuteranopia, Protanopia, Tritanopia, or Achromatopsia SVG color-matrix filters.
5. **Publish Examination:** Once satisfied with accessibility compliance, click **Publish Examination**.
6. **Sign In as Student:** Log out and log in as `lowvision.student@examora.edu` or `blind.student@examora.edu` (Password: `Student@123456`).
7. **Experience Adaptive Accommodations:** Launch the examination. The interface auto-applies font scaling, high contrast themes, the reading ruler, and speech synthesis.
8. **Take & Submit Exam:** Answer questions, observe the real-time server auto-save indicators, and submit before deadline.
9. **View Student Results:** Review grades, percentage, and performance transcripts in the Student Results portal.
10. **Faculty Grading & Evaluation (Module 12):** Faculty can navigate to `/faculty/exams/:id/submissions` to review subjective answers, award marks, provide feedback, and update scorecards.
11. **Download PDF Report:** Faculty can download the official audit report as a compliance PDF.

---

## 8. Troubleshooting

- **CORS Issues:** The backend is configured to accept requests from `http://localhost:5173` and `http://127.0.0.1:5173`. Ensure your frontend is running on standard Vite ports.
- **AI Demo Mode:** By default, `AI_DEMO_MODE=true` is enabled in `.env.example`. When no external API key is supplied, Examora uses an explicit simulation engine. To connect live Gemini models, set `AI_API_KEY` in `.env`.
- **Resetting Database:** Simply delete `examora.db` and run `python -m backend.app.database.init_db`.

