import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { LogIn, AlertCircle, Eye, EyeOff } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { login, isAuthenticated, user, isLoading } = useAuth();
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
      const role = await login(email, password);
      if (role === 'student') {
        navigate('/student/dashboard');
      } else if (role === 'faculty') {
        navigate('/faculty/dashboard');
      } else {
        navigate('/admin/dashboard');
      }
    } catch (err: any) {
      const msg = err.message || 'Login failed. Please check credentials.';
      setError(msg);
      announce(`Error: ${msg}`, 'assertive');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError(null);
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-elevated border border-slate-200/90 dark:border-slate-800 p-8 sm:p-9 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 mx-auto mb-2 shadow-xs">
            <img
              src="/logo.png"
              alt="Examora Logo"
              className="w-12 h-12 object-contain"
            />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Sign In to Examora</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Access your accessible examination workspace
          </p>
        </div>

        {error && (
          <div
            id="login-error-alert"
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
              htmlFor="email-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
            >
              Email Address <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <input
              id="email-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? 'login-error-alert' : undefined}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-teal-400 focus:outline-none"
              placeholder="e.g. faculty@examora.edu"
            />
          </div>

          <div>
            <label
              htmlFor="password-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
            >
              Password <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <div className="relative">
              <input
                id="password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                aria-required="true"
                aria-invalid={!!error}
                aria-describedby={error ? 'login-error-alert' : undefined}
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

          <button
            id="btn-login-submit"
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm rounded-xl shadow-md transition-all focus:ring-4 focus:ring-teal-300 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                Signing in...
              </span>
            ) : (
              <>
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Sign In
              </>
            )}
          </button>
        </form>

        {/* Quick Demo Credentials */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-center">
            One-Click Demo Personas
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleQuickLogin('faculty@examora.edu', 'Faculty@123456')}
              className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-left font-medium focus:ring-2 focus:ring-teal-500"
            >
              <div className="font-bold text-teal-700 dark:text-teal-300">Dr. Sarah (Faculty)</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">faculty@examora.edu</div>
            </button>
            <button
              type="button"
              onClick={() => handleQuickLogin('blind.student@examora.edu', 'Student@123456')}
              className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-left font-medium focus:ring-2 focus:ring-teal-500"
            >
              <div className="font-bold text-teal-700 dark:text-teal-300">Aarav (Blind Mode)</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">blind.student@...</div>
            </button>
            <button
              type="button"
              onClick={() => handleQuickLogin('lowvision.student@examora.edu', 'Student@123456')}
              className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-left font-medium focus:ring-2 focus:ring-teal-500"
            >
              <div className="font-bold text-teal-700 dark:text-teal-300">Elena (Low Vision)</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">lowvision.student@...</div>
            </button>
            <button
              type="button"
              onClick={() => handleQuickLogin('admin@examora.edu', 'Admin@123456')}
              className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-left font-medium focus:ring-2 focus:ring-teal-500"
            >
              <div className="font-bold text-teal-700 dark:text-teal-300">SysAdmin</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">admin@examora.edu</div>
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 dark:text-slate-400">
          Need an account?{' '}
          <Link to="/register" className="text-teal-700 dark:text-teal-400 font-bold hover:underline">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
};
