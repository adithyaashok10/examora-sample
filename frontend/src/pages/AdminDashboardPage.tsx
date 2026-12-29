import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { AdminDashboardStats, User, AuditLog } from '../types';
import { ACADEMIC_YEARS, SEMESTERS } from '../constants/academics';
import {
  ShieldAlert, Users, Activity, Save
} from 'lucide-react';

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [editCourses, setEditCourses] = useState<string>('');
  const [editYear, setEditYear] = useState<string>('');
  const [editSem, setEditSem] = useState<string>('');

  const loadAdminData = async () => {
    try {
      const [s, u, a] = await Promise.all([
        api.getAdminStats(),
        api.getAdminUsers(),
        api.getAdminAuditLogs(),
      ]);
      setStats(s);
      setUsers(u);
      setAuditLogs(a);
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleRoleChange = async (userId: number, newRole: string) => {
    try {
      await api.updateUserRole(userId, newRole);
      await loadAdminData();
    } catch (err: any) {
      alert(err.message || 'Failed to update user role');
    }
  };

  const handleEditAcademic = (u: User) => {
    setEditingUserId(u.id);
    setEditCourses((u.enrolled_courses || []).join(', '));
    setEditYear(u.academic_year || '');
    setEditSem(u.semester || '');
  };

  const handleSaveAcademic = async (userId: number) => {
    try {
      const courses = editCourses.split(',').map((c) => c.trim()).filter(Boolean);
      await api.updateAdminUserAcademicProfile(userId, {
        enrolled_courses: courses,
        academic_year: editYear || null,
        semester: editSem || null,
      });
      setEditingUserId(null);
      await loadAdminData();
    } catch (err: any) {
      alert(err.message || 'Failed to update student categorization');
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-20 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="font-bold text-slate-600 dark:text-slate-400">Loading System Administration Console...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
          <ShieldAlert className="w-8 h-8 text-indigo-700 dark:text-indigo-400" />
          Platform Administration & Security
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Global overview of user credentials, courseware publishing metrics, and immutable security audit logs.
        </p>
      </div>

      {/* Metrics Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-slate-600 shadow-soft space-y-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Total Users</span>
            <div className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">{stats.total_users}</div>
            <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">
              {stats.student_count} Students &bull; {stats.faculty_count} Faculty
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-emerald-600 shadow-soft space-y-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Total Examinations</span>
            <div className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">{stats.total_exams}</div>
            <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
              {stats.published_exams} Published Active
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-sky-600 shadow-soft space-y-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Student Submissions</span>
            <div className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">{stats.total_submissions}</div>
            <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">Recorded sessions</div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-indigo-600 shadow-soft space-y-1.5">
            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">Avg Accessibility Score</span>
            <div className="font-display text-3xl font-extrabold text-indigo-700 dark:text-indigo-400 tabular-nums">{stats.avg_accessibility_score}%</div>
            <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">System Operational</div>
          </div>
        </div>
      )}

      {/* User Management Section */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft overflow-hidden">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            <span>Authorized User Accounts ({users.length})</span>
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" role="table">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 text-xs font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th scope="col" className="px-6 py-4">Full Name</th>
                <th scope="col" className="px-6 py-4">Email</th>
                <th scope="col" className="px-6 py-4">Role</th>
                <th scope="col" className="px-6 py-4">Course / Year / Semester</th>
                <th scope="col" className="px-6 py-4">Status</th>
                <th scope="col" className="px-6 py-4 text-right">Change Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-medium">
              {users.map((u) => {
                const isEditingAcad = editingUserId === u.id;
                return (
                <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50">
                  <td className="px-6 py-4 font-bold text-slate-900 dark:text-white">{u.full_name}</td>
                  <td className="px-6 py-4 text-slate-600 dark:text-slate-300 font-mono text-xs">{u.email}</td>
                  <td className="px-6 py-4">
                    <span className="px-3 py-1 bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-full text-xs font-black uppercase">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs">
                    {u.role !== 'student' ? (
                      <span className="text-slate-400">&mdash;</span>
                    ) : isEditingAcad ? (
                      <div className="space-y-1.5 min-w-52">
                        <div className="flex gap-1">
                          <select
                            value={editYear}
                            onChange={(e) => setEditYear(e.target.value)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                          >
                            <option value="">Year</option>
                            {ACADEMIC_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                          </select>
                          <select
                            value={editSem}
                            onChange={(e) => setEditSem(e.target.value)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                          >
                            <option value="">Semester</option>
                            {SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                        <input
                          type="text"
                          value={editCourses}
                          onChange={(e) => setEditCourses(e.target.value)}
                          placeholder="Courses (comma separated)"
                          className="w-full px-2 py-1 rounded border border-indigo-400 bg-white dark:bg-slate-900 text-xs"
                        />
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => handleSaveAcademic(u.id)}
                            className="px-2 py-0.5 bg-indigo-700 text-white rounded text-[11px] font-bold flex items-center gap-1"
                          >
                            <Save className="w-3 h-3" /> Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUserId(null)}
                            className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 rounded text-[11px] font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="text-slate-700 dark:text-slate-300 font-semibold">
                          {u.academic_year || 'No Year'} &bull; {u.semester || 'No Sem'}
                        </div>
                        <div className="flex flex-wrap gap-1 items-center">
                          {(u.enrolled_courses || []).map((c) => (
                            <span key={c} className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 text-[10px] font-bold">
                              {c}
                            </span>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleEditAcademic(u)}
                            className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 hover:underline ml-1"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Active
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      <option value="student">Student</option>
                      <option value="faculty">Faculty</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Security Audit Logs */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft overflow-hidden">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
            <span>Security Audit Trail (Last 100 Events)</span>
          </h2>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs" role="table">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 font-bold uppercase tracking-wider sticky top-0 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-6 py-3">Timestamp (UTC)</th>
                <th className="px-6 py-3">Action</th>
                <th className="px-6 py-3">Resource</th>
                <th className="px-6 py-3">User ID</th>
                <th className="px-6 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-mono">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                  <td className="px-6 py-3 text-slate-500">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-6 py-3 font-bold text-indigo-700 dark:text-indigo-400">
                    {log.action}
                  </td>
                  <td className="px-6 py-3 text-slate-700 dark:text-slate-300">
                    {log.resource_type}:{log.resource_id}
                  </td>
                  <td className="px-6 py-3 text-slate-500">
                    {log.user_id ? `#${log.user_id}` : 'Anonymous'}
                  </td>
                  <td className="px-6 py-3 text-slate-500 truncate max-w-xs">
                    {JSON.stringify(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
