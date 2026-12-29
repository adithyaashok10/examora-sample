import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { AlertCircle, Eye, EyeOff, Plus, X } from 'lucide-react';
import { ACADEMIC_YEARS, SEMESTERS, SUGGESTED_COURSES } from '../constants/academics';

export const RegisterPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'student' | 'faculty'>('student');
  const [academicYear, setAcademicYear] = useState('');
  const [semester, setSemester] = useState('');
  const [enrolledCourses, setEnrolledCourses] = useState<string[]>([]);
  const [customCourse, setCustomCourse] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { register, isAuthenticated, user, isLoading } = useAuth();
  const { announce } = useAccessibility();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      if (user.role === 'student') {
        navigate('/student/dashboard', { replace: true });
      } else if (user.role === 'faculty') {
        navigate('/faculty/dashboard', { replace: true });
      } else {
        navigate('/admin/dashboard', { replace: true });
      }
    }
  }, [isAuthenticated, user, isLoading, navigate]);

  const toggleSuggestedCourse = (course: string) => {
    setEnrolledCourses((prev) =>
      prev.some((c) => c.toLowerCase() === course.toLowerCase())
        ? prev.filter((c) => c.toLowerCase() !== course.toLowerCase())
        : [...prev, course]
    );
  };

  const handleAddCustomCourse = () => {
    const trimmed = customCourse.trim();
    if (!trimmed) return;
    if (!enrolledCourses.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setEnrolledCourses((prev) => [...prev, trimmed]);
    }
    setCustomCourse('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await register(
        email,
        fullName,
        password,
        role,
        role === 'student'
          ? {
              enrolled_courses: enrolledCourses,
              academic_year: academicYear || undefined,
              semester: semester || undefined,
            }
          : undefined
      );
      navigate('/login?registered=true');
    } catch (err: any) {
      const msg = err.message || 'Registration failed.';
      setError(msg);
      announce(`Registration error: ${msg}`, 'assertive');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Obsidian Showcase Column */}
      <aside className="hidden lg:flex lg:col-span-5 bg-[#090D16] text-white p-10 xl:p-12 flex-col justify-between border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-700 flex items-center justify-center p-1.5 border border-indigo-500/40">
            <img src="/logo.png" alt="Examora Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="font-display font-bold text-lg leading-none">Examora Studio</div>
            <div className="font-mono text-[11px] text-slate-400 mt-1">Academic Exam Portal v2.0</div>
          </div>
        </div>

        <div className="space-y-4 max-w-md">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] font-bold text-indigo-300">
            Academic Onboarding
          </span>
          <h2 className="font-display text-3xl xl:text-4xl font-extrabold tracking-tight leading-tight">
            Personalized portals for faculty and students.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Students register with their enrolled courses, academic year, and semester so faculty can deliver targeted, accommodation-calibrated examinations automatically.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 space-y-1.5">
          <div className="font-bold text-white">Universal Access Guarantee</div>
          <p>All accounts support full WCAG 2.0/2.2 keyboard navigation, high-contrast modes, and voice-to-text dictation.</p>
        </div>
      </aside>

      {/* Right Form Column */}
      <div className="lg:col-span-7 flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-soft border border-slate-200 dark:border-slate-800 p-7 sm:p-8 space-y-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Create Examora Account</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Join the accessible academic examination network
            </p>
          </div>

        {error && (
          <div
            id="register-error-alert"
            role="alert"
            aria-live="polite"
            className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl flex items-start gap-3 text-rose-800 dark:text-rose-200 text-sm font-medium"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="reg-name-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
            >
              Full Name <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <input
              id="reg-name-input"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? 'register-error-alert' : undefined}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-indigo-400 focus:outline-none"
              placeholder="e.g. Dr. Alex Mercer or Maya Patel"
            />
          </div>

          <div>
            <label
              htmlFor="reg-email-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
            >
              Academic Email <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <input
              id="reg-email-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? 'register-error-alert' : undefined}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-indigo-400 focus:outline-none"
              placeholder="user@university.edu"
            />
          </div>

          <div>
            <label
              htmlFor="reg-password-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
            >
              Password (Minimum 6 characters) <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <div className="relative">
              <input
                id="reg-password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                aria-required="true"
                aria-invalid={!!error}
                aria-describedby={error ? 'register-error-alert' : undefined}
                className="w-full px-4 py-3 pr-12 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-indigo-400 focus:outline-none"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg focus:ring-2 focus:ring-indigo-500"
                aria-label={showPassword ? 'Hide entered characters' : 'Show entered characters'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div>
            <span id="role-selection-label" className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
              Select Role <span className="text-rose-600" aria-hidden="true">*</span>
            </span>
            <div
              role="group"
              aria-labelledby="role-selection-label"
              className="grid grid-cols-2 gap-3"
            >
              <button
                type="button"
                aria-pressed={role === 'student'}
                onClick={() => setRole('student')}
                className={`py-3 px-4 rounded-xl border text-sm font-bold flex flex-col items-center gap-1 focus:ring-2 focus:ring-indigo-500 ${
                  role === 'student'
                    ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>Student</span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Take examinations</span>
              </button>
              <button
                type="button"
                aria-pressed={role === 'faculty'}
                onClick={() => setRole('faculty')}
                className={`py-3 px-4 rounded-xl border text-sm font-bold flex flex-col items-center gap-1 focus:ring-2 focus:ring-indigo-500 ${
                  role === 'faculty'
                    ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>Faculty</span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Author &amp; validate</span>
              </button>
            </div>
          </div>

          {role === 'student' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <span className="block text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Academic Categorization (Course, Year &amp; Semester)
              </span>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-year-select" className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Year / Class
                  </label>
                  <select
                    id="reg-year-select"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="">Select Year</option>
                    {ACADEMIC_YEARS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-sem-select" className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Semester
                  </label>
                  <select
                    id="reg-sem-select"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="">Select Semester</option>
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Courses / Subjects Taken
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_COURSES.map((course) => {
                    const active = enrolledCourses.some((c) => c.toLowerCase() === course.toLowerCase());
                    return (
                      <button
                        key={course}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSuggestedCourse(course)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          active
                            ? 'bg-indigo-700 text-white border-indigo-700'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {course}
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customCourse}
                    onChange={(e) => setCustomCourse(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomCourse();
                      }
                    }}
                    placeholder="Add custom course/code (e.g. CST401)"
                    aria-label="Add custom course or subject"
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCourse}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </div>

                {enrolledCourses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {enrolledCourses.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 rounded-md text-[11px] font-bold"
                      >
                        {c}
                        <button
                          type="button"
                          onClick={() => toggleSuggestedCourse(c)}
                          aria-label={`Remove ${c}`}
                          className="hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            id="btn-register-submit"
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-indigo-700 hover:bg-indigo-600 text-white font-bold text-sm rounded-xl shadow-xs transition-all focus:ring-4 focus:ring-indigo-300 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? 'Creating Account...' : 'Complete Registration'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-600 dark:text-slate-400">
          Already registered?{' '}
          <Link to="/login" className="text-indigo-700 dark:text-indigo-400 font-bold hover:underline">
            Sign in
          </Link>
        </p>
        </div>
      </div>
    </div>
  );
};
