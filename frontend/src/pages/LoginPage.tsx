import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { LogIn, AlertCircle, Eye, EyeOff, ShieldCheck, Mic, Clock } from 'lucide-react';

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
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Zero-Barrier Examination Core
          </span>
          <h2 className="font-display text-3xl xl:text-4xl font-extrabold tracking-tight leading-tight">
            Built for equitable digital examinations.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Sign in with your institutional credentials or select a demo persona to experience synchronized voice dictation, precision contrast themes, and server-verified timers.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Platform Compliance &amp; Telemetry
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
            <span className="flex items-center gap-2 font-semibold text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              WCAG 2.2 AA
            </span>
            <span className="font-mono text-[11px] text-slate-400">4.5:1+ Contrast Verified</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
            <span className="flex items-center gap-2 font-semibold text-white">
              <Mic className="w-4 h-4 text-indigo-400" aria-hidden="true" />
              Voice-to-Text Ready
            </span>
            <span className="font-mono text-[11px] text-slate-400">Alt+V Live Dictation</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
            <span className="flex items-center gap-2 font-semibold text-white">
              <Clock className="w-4 h-4 text-amber-400" aria-hidden="true" />
              Server-Enforced Timers
            </span>
            <span className="font-mono text-[11px] text-slate-400">Auto-Save Synchronized</span>
          </div>
        </div>
      </aside>

      {/* Right Form Column */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Sign In to Examora
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Enter your academic credentials or select a one-click demo persona below.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-6 sm:p-7 space-y-5">
            {error && (
              <div
                id="login-error-alert"
                role="alert"
                aria-live="polite"
                className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl flex items-start gap-2.5 text-rose-800 dark:text-rose-200 text-xs font-semibold"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="email-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                  placeholder="e.g. faculty@examora.edu"
                />
              </div>

              <div>
                <label
                  htmlFor="password-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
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
                    className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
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
                className="w-full py-3 bg-indigo-700 hover:bg-indigo-600 text-white font-bold text-sm rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                    Signing in...
                  </span>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* One-Click Demo Personas */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">One-Click Demo Personas</span>
              <span className="font-mono text-[11px] text-slate-500">Instant Sandbox Auth</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => handleQuickLogin('faculty@examora.edu', 'Faculty@123456')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500 text-left transition-colors"
              >
                <div className="font-bold text-slate-900 dark:text-white">Dr. Sarah (Faculty)</div>
                <div className="text-[11px] text-slate-500 font-mono truncate">faculty@examora.edu</div>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('blind.student@examora.edu', 'Student@123456')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500 text-left transition-colors"
              >
                <div className="font-bold text-indigo-700 dark:text-indigo-300">Aarav (Blind Mode)</div>
                <div className="text-[11px] text-slate-500 font-mono truncate">blind.student@examora.edu</div>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('lowvision.student@examora.edu', 'Student@123456')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500 text-left transition-colors"
              >
                <div className="font-bold text-slate-900 dark:text-white">Elena (Low Vision)</div>
                <div className="text-[11px] text-slate-500 font-mono truncate">lowvision.student@examora.edu</div>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('admin@examora.edu', 'Admin@123456')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500 text-left transition-colors"
              >
                <div className="font-bold text-slate-900 dark:text-white">SysAdmin</div>
                <div className="text-[11px] text-slate-500 font-mono truncate">admin@examora.edu</div>
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-slate-600 dark:text-slate-400">
            Need an account?{' '}
            <Link to="/register" className="text-indigo-700 dark:text-indigo-400 font-bold hover:underline">
              Register here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
