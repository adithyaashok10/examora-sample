import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  BookOpen, LayoutDashboard, UserCheck,
  LogOut, CheckCircle2, Menu, X, Home, Keyboard
} from 'lucide-react';

import { speechService } from '../accessibility/speechService';
import { triggerKeyboardShortcutsModal } from './KeyboardShortcutsModal';

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuToggleRef = useRef<HTMLButtonElement>(null);

  const navLinkClass = (path: string) => {
    const active = location.pathname === path || (path !== '/' && location.pathname.startsWith(path));
    return `flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
      active
        ? 'bg-indigo-700 text-white shadow-xs'
        : 'text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/90'
    }`;
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileMenuOpen(false);
        window.setTimeout(() => mobileMenuToggleRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    speechService.stop();
    try { await logout(); } finally { navigate('/login', { replace: true }); }
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
  };

  return (
    <nav
      className="bg-white/85 dark:bg-[#090D16]/90 backdrop-blur-xl sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/90 transition-colors"
      role="navigation"
      aria-label="Main Application Navigation"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo & Brand */}
          <Link
            to="/"
            onClick={closeMobileMenu}
            className="flex items-center gap-2.5 text-slate-900 dark:text-white font-extrabold tracking-tight hover:opacity-90 transition-opacity shrink-0"
            aria-label="Examora Home"
          >
            <div className="w-9 h-9 rounded-xl bg-[#090D16] dark:bg-indigo-700 flex items-center justify-center p-1.5 shadow-xs border border-slate-800 dark:border-indigo-500/40">
              <img
                src="/logo.png"
                alt="Examora Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">Examora</span>
              <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-mono text-[10px] font-bold">
                2.0
              </span>
            </div>
          </Link>

          {/* Desktop Centered Navigation Pill */}
          <div className="hidden md:flex items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800">
            {!isAuthenticated ? (
              <>
                <Link
                  to="/"
                  className={navLinkClass('/')}
                >
                  Home
                </Link>
                <a
                  href="/#features"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  Features
                </a>
                <a
                  href="/#how-it-works"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  Workflow
                </a>
              </>
            ) : user?.role === 'student' ? (
              <>
                <Link
                  to="/student/dashboard"
                  className={navLinkClass('/student/dashboard')}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
                  Dashboard
                </Link>
                <Link
                  to="/student/exams"
                  className={navLinkClass('/student/exams')}
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  Available Exams
                </Link>
                <Link
                  to="/student/results"
                  className={navLinkClass('/student/results')}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  My Results
                </Link>
                <Link
                  to="/student/profile"
                  className={navLinkClass('/student/profile')}
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Accessibility Profile
                </Link>
              </>
            ) : user?.role === 'faculty' ? (
              <>
                <Link
                  to="/faculty/dashboard"
                  className={navLinkClass('/faculty/dashboard')}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
                  Faculty Dashboard
                </Link>
                <Link
                  to="/faculty/exams/new"
                  className={navLinkClass('/faculty/exams/new')}
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  Create Examination
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/admin/dashboard"
                  className={navLinkClass('/admin/dashboard')}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
                  Admin Overview
                </Link>
              </>
            )}
          </div>

          {/* Desktop User profile / Auth buttons */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={triggerKeyboardShortcutsModal}
              aria-label="Keyboard shortcuts guide (Alt+K)"
              title="Keyboard shortcuts guide (Alt+K)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Keyboard className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              <span>Shortcuts</span>
              <kbd className="hidden lg:inline px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 dark:bg-slate-800 rounded border border-slate-300 dark:border-slate-600">
                Alt+K
              </kbd>
            </button>
            {!isAuthenticated ? (
              <>
                <Link
                  to="/login"
                  id="nav-btn-signin"
                  className="px-3.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  id="nav-btn-register"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-600 rounded-lg shadow-xs transition-all"
                >
                  Register
                </Link>
              </>
            ) : (
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{user?.full_name}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200 border border-indigo-200/70 dark:border-indigo-800">
                    {user?.role}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-2 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400 transition-colors rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  aria-label="Log out of Examora"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Mobile Hamburger Menu Toggle Button */}
          <div className="flex md:hidden items-center gap-2">
            <button
              ref={mobileMenuToggleRef}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus:ring-4 focus:ring-indigo-400"
              aria-label="Toggle mobile navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Responsive Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pt-3 pb-6 space-y-3"
          role="menu"
          aria-label="Mobile Navigation Menu"
        >
          <button
            type="button"
            onClick={() => {
              closeMobileMenu();
              triggerKeyboardShortcutsModal();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span className="flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              Keyboard Shortcuts Guide
            </span>
            <kbd className="px-1.5 py-0.5 font-mono text-[10px] rounded border border-slate-300 dark:border-slate-600">Alt+K</kbd>
          </button>
          {!isAuthenticated ? (
            <div className="space-y-2">
              <Link
                to="/"
                onClick={closeMobileMenu}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Home className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <span>Home</span>
              </Link>
              <Link
                to="/login"
                onClick={closeMobileMenu}
                className="block w-full text-center py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={closeMobileMenu}
                className="block w-full text-center py-2.5 rounded-xl bg-indigo-700 text-white text-sm font-bold"
              >
                Create Account
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl mb-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{user?.full_name}</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200">
                  {user?.role}
                </span>
              </div>

              {user?.role === 'student' && (
                <>
                  <Link
                    to="/student/dashboard"
                    onClick={closeMobileMenu}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <LayoutDashboard className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    Student Dashboard
                  </Link>
                  <Link
                    to="/student/exams"
                    onClick={closeMobileMenu}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <BookOpen className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    Available Examinations
                  </Link>
                  <Link
                    to="/student/results"
                    onClick={closeMobileMenu}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <CheckCircle2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    My Results
                  </Link>
                  <Link
                    to="/student/profile"
                    onClick={closeMobileMenu}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <UserCheck className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    Accessibility Profile
                  </Link>
                </>
              )}

              {user?.role === 'faculty' && (
                <>
                  <Link
                    to="/faculty/dashboard"
                    onClick={closeMobileMenu}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <LayoutDashboard className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    Faculty Dashboard
                  </Link>
                  <Link
                    to="/faculty/exams/new"
                    onClick={closeMobileMenu}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <BookOpen className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    Create Examination
                  </Link>
                </>
              )}

              {user?.role === 'admin' && (
                <Link
                  to="/admin/dashboard"
                  onClick={closeMobileMenu}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <LayoutDashboard className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  Admin Dashboard
                </Link>
              )}

              <button
                onClick={handleLogout}
                className="w-full mt-2 py-2.5 px-3 rounded-xl text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center gap-2 border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      )}
    </nav>
  );
};
