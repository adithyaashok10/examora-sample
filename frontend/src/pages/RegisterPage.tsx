import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'student' | 'faculty'>('student');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await register(email, fullName, password, role);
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
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 p-8 space-y-6">
        <div className="text-center space-y-2">
          <img
            src="/logo.png"
            alt="Examora Logo"
            className="w-16 h-16 object-contain mx-auto drop-shadow-sm mb-3"
          />
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Create Examora Account</h1>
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
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-teal-400 focus:outline-none"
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
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-teal-400 focus:outline-none"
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
                className="w-full px-4 py-3 pr-12 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-teal-400 focus:outline-none"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg focus:ring-2 focus:ring-teal-500"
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
                className={`py-3 px-4 rounded-xl border text-sm font-bold flex flex-col items-center gap-1 focus:ring-2 focus:ring-teal-500 ${
                  role === 'student'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <span>Student</span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Take examinations</span>
              </button>
              <button
                type="button"
                aria-pressed={role === 'faculty'}
                onClick={() => setRole('faculty')}
                className={`py-3 px-4 rounded-xl border text-sm font-bold flex flex-col items-center gap-1 focus:ring-2 focus:ring-teal-500 ${
                  role === 'faculty'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <span>Faculty</span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Author & validate</span>
              </button>
            </div>
          </div>

          <button
            id="btn-register-submit"
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm rounded-xl shadow-md transition-all focus:ring-4 focus:ring-teal-300 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? 'Creating Account...' : 'Complete Registration'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-600 dark:text-slate-400">
          Already registered?{' '}
          <Link to="/login" className="text-teal-700 dark:text-teal-400 font-bold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
