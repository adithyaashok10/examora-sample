import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { AccessibilityProvider } from './contexts/AccessibilityContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { SkipLink } from './components/SkipLink';
import { ReadingRuler } from './components/ReadingRuler';
import { AccessibilityToolbar } from './components/AccessibilityToolbar';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { ProtectedRoute } from './components/ProtectedRoute';
import { SpeechController } from './accessibility/SpeechController';

// Pages
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { StudentExamsPage } from './pages/StudentExamsPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { StudentExamTakingPage } from './pages/StudentExamTakingPage';
import { StudentResultsPage } from './pages/StudentResultsPage';
import { FacultyDashboardPage } from './pages/FacultyDashboardPage';
import { FacultyExamEditorPage } from './pages/FacultyExamEditorPage';
import { FacultyAccessibilityReviewPage } from './pages/FacultyAccessibilityReviewPage';
import { FacultyExamPreviewPage } from './pages/FacultyExamPreviewPage';
import { FacultySubmissionsPage } from './pages/FacultySubmissionsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AccessibilityProvider>
          {/* Global Speech Synthesis Controller & Announcer */}
          <SpeechController />

          <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors">
            {/* Accessible Skip Navigation Link */}
            <SkipLink />

            {/* Reading Ruler Guide Overlay */}
            <ReadingRuler />

            {/* Main Navigation Bar */}
            <Navbar />

            {/* Application Main Content */}
            <main className="flex-1 focus:outline-none" id="main-content" role="main" tabIndex={-1}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />

                {/* Student Protected Routes */}
                <Route element={<ProtectedRoute allowedRoles={['student']} />}>
                  <Route path="/student/dashboard" element={<StudentDashboardPage />} />
                  <Route path="/student/exams" element={<StudentExamsPage />} />
                  <Route path="/student/profile" element={<StudentProfilePage />} />
                  <Route path="/student/exam/:submissionId" element={<StudentExamTakingPage />} />
                  <Route path="/student/results" element={<StudentResultsPage />} />
                  <Route path="/student" element={<Navigate to="/student/dashboard" replace />} />
                </Route>

                {/* Faculty Protected Routes */}
                <Route element={<ProtectedRoute allowedRoles={['faculty', 'admin']} />}>
                  <Route path="/faculty/dashboard" element={<FacultyDashboardPage />} />
                  <Route path="/faculty/exams/new" element={<FacultyExamEditorPage />} />
                  <Route path="/faculty/exams/:examId/edit" element={<FacultyExamEditorPage />} />
                  <Route path="/faculty/exams/:examId/review" element={<FacultyAccessibilityReviewPage />} />
                  <Route path="/faculty/exams/:examId/preview" element={<FacultyExamPreviewPage />} />
                  <Route path="/faculty/exams/:examId/submissions" element={<FacultySubmissionsPage />} />
                  <Route path="/faculty" element={<Navigate to="/faculty/dashboard" replace />} />
                </Route>

                {/* Admin Protected Routes */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                  <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                </Route>

                {/* Catch-all fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>

            {/* Persistent Accessibility Floating Toolbar */}
            <AccessibilityToolbar />
            <KeyboardShortcutsModal />

            {/* Global Accessible Footer */}
            <Footer />
          </div>
        </AccessibilityProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
