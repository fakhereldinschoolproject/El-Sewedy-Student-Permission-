import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Shield, Users, UserPlus, KeyRound, Lock, Bell, Settings,
  Edit3, CheckCircle2, AlertCircle, Loader2, Search, Eye, EyeOff,
  GraduationCap, RefreshCw
} from 'lucide-react';
import AdminDashboard from './AdminDashboard';
import EmployeePermissionsReviewPanel from '../components/EmployeePermissionsReviewPanel';
import OfficialActivityPermissionsManager from '../components/OfficialActivityPermissionsManager';
import EmployeeScheduleSection from '../components/EmployeeScheduleSection';
import StudentAffairsDashboard from './StudentAffairsDashboard';
import StudentRegistrationManager from '../components/StudentRegistrationManager';
import SchoolManagement from './SchoolManagement';
import SecurityDashboard from './SecurityDashboard';
import ReportsPage from './ReportsPage';
import AuditLogsPage from './AuditLogsPage';

const ALL_ROLES = [
  'Super Admin',
  'School Principal',
  'Human Resources',
  'Student Affairs',
  'Social Worker',
  'Psychological Specialist',
  'Teacher',
  'Class Engineers',
  'Security Team',
  'Student'
];

export default function SuperAdminDashboard({ activeTab = 'dashboard', setActiveTab }) {
  const { user, token } = useAuth();
  const { language } = useLanguage();

  // Users Management state
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Reauthentication password prompt for sensitive ops
  const [reauthModal, setReauthModal] = useState(null); // { title, onConfirm: async (pw) => ... }
  const [reauthPassword, setReauthPassword] = useState('');
  const [showReauthPw, setShowReauthPw] = useState(false);
  const [reauthBusy, setReauthBusy] = useState(false);
  const [opError, setOpError] = useState('');
  const [opSuccess, setOpSuccess] = useState('');

  // Create user modal
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    full_name: '',
    full_name_ar: '',
    email: '',
    phone: '',
    national_id: '',
    role: 'School Principal',
    subject: '',
    department: '',
    password: ''
  });

  // Edit user modal
  const [editUserModal, setEditUserModal] = useState(null);

  // Reset password modal
  const [resetPwModal, setResetPwModal] = useState(null);
  const [resetMode, setResetMode] = useState('generate_token'); // 'generate_token' | 'set_temporary'
  const [tempPassword, setTempPassword] = useState('');
  const [confirmTempPassword, setConfirmTempPassword] = useState('');
  const [issuedResetToken, setIssuedResetToken] = useState('');

  // Student Full Editor state
  const [students, setStudents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [editStudentModal, setEditStudentModal] = useState(null);

  // Notifications Monitor
  const [allNotifications, setAllNotifications] = useState([]);

  // System Config & Activation Code
  const [configData, setConfigData] = useState(null);
  const [newActivationCode, setNewActivationCode] = useState('');
  const [showActivationInput, setShowActivationInput] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setUsersLoading(true);
      const res = await fetch('/api/super-admin/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const d = await res.json();
        setUsers(Array.isArray(d.users) ? d.users : []);
      }
    } catch (_) {} finally {
      setUsersLoading(false);
    }
  }, [token]);

  const loadStudentsAndBatches = useCallback(async () => {
    try {
      const [sRes, bRes] = await Promise.all([
        fetch('/api/students?limit=300', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/metadata/batches')
      ]);
      if (sRes.ok) {
        const d = await sRes.json();
        setStudents(Array.isArray(d.students) ? d.students : []);
      }
      if (bRes.ok) {
        const bd = await bRes.json();
        setBatches(Array.isArray(bd) ? bd : []);
      }
    } catch (_) {}
  }, [token]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/super-admin/notifications', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const d = await res.json();
        setAllNotifications(Array.isArray(d) ? d : []);
      }
    } catch (_) {}
  }, [token]);

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/super-admin/config', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setConfigData(await res.json());
      }
    } catch (_) {}
  }, [token]);

  useEffect(() => {
    if (activeTab === 'users_management') loadUsers();
    if (activeTab === 'students_admin') loadStudentsAndBatches();
    if (activeTab === 'notifications_monitor') loadNotifications();
    if (activeTab === 'system_config') loadConfig();
  }, [activeTab, loadUsers, loadStudentsAndBatches, loadNotifications, loadConfig]);

  const promptReauth = (title, actionFn) => {
    setOpError('');
    setOpSuccess('');
    setReauthPassword('');
    setShowReauthPw(false);
    setReauthModal({ title, actionFn });
  };

  const executeReauthSubmit = async (e) => {
    e.preventDefault();
    if (!reauthModal || !reauthPassword || reauthBusy) return;
    setReauthBusy(true);
    setOpError('');
    try {
      await reauthModal.actionFn(reauthPassword);
      setReauthModal(null);
      setReauthPassword('');
    } catch (err) {
      setOpError(err.message || 'Operation failed');
    } finally {
      setReauthBusy(false);
    }
  };

  const handleCreateUserSubmit = (e) => {
    e.preventDefault();
    promptReauth(
      language === 'ar' ? 'تأكيد كلمة مرور السوبر أدمن لإنشاء الحساب' : 'Super Admin Reauthentication Required',
      async (pw) => {
        const res = await fetch('/api/super-admin/users', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-reauth-password': pw
          },
          body: JSON.stringify({ ...newUserForm, reauth_password: pw })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to create user');
        setOpSuccess(language === 'ar' ? 'تم إنشاء الحساب بنجاح.' : 'User account created successfully.');
        setShowCreateUser(false);
        setNewUserForm({
          full_name: '', full_name_ar: '', email: '', phone: '',
          national_id: '', role: 'School Principal', subject: '', department: '', password: ''
        });
        await loadUsers();
      }
    );
  };

  const handleSaveUserEdit = (e) => {
    e.preventDefault();
    if (!editUserModal) return;
    const target = { ...editUserModal };
    promptReauth(
      language === 'ar' ? 'تأكيد الهوية لتحديث بيانات وصلاحيات الحساب' : 'Confirm Reauthentication to Update User',
      async (pw) => {
        const res = await fetch(`/api/super-admin/users/${target.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-reauth-password': pw
          },
          body: JSON.stringify({
            full_name: target.full_name,
            full_name_ar: target.full_name_ar,
            email: target.email,
            phone: target.phone,
            national_id: target.national_id,
            role: target.role,
            subject: target.subject,
            department: target.department,
            account_status: target.account_status,
            reauth_password: pw
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Update failed');
        setOpSuccess(language === 'ar' ? 'تم تحديث الحساب بنجاح.' : 'User updated successfully.');
        setEditUserModal(null);
        await loadUsers();
      }
    );
  };

  const handleInitiatePasswordReset = (e) => {
    e.preventDefault();
    if (!resetPwModal) return;
    const targetId = resetPwModal.id;
    const mode = resetMode;
    const tp = tempPassword;
    const ctp = confirmTempPassword;

    promptReauth(
      language === 'ar' ? 'تأكيد كلمة مرور السوبر أدمن لإعادة تعيين كلمة المرور' : 'Reauthenticate to Reset Password',
      async (pw) => {
        const res = await fetch(`/api/super-admin/users/${targetId}/reset-password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-reauth-password': pw
          },
          body: JSON.stringify({
            mode,
            new_password: mode === 'set_temporary' ? tp : undefined,
            confirm_password: mode === 'set_temporary' ? ctp : undefined,
            reauth_password: pw
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Password reset failed');
        setIssuedResetToken(data.resetToken || '');
        setOpSuccess(data.message || 'Password reset completed.');
        setTempPassword('');
        setConfirmTempPassword('');
        if (mode === 'set_temporary') {
          setResetPwModal(null);
        }
        await loadUsers();
      }
    );
  };

  const handleSaveStudentEdit = async (e) => {
    e.preventDefault();
    if (!editStudentModal) return;
    setOpError('');
    setOpSuccess('');
    try {
      const res = await fetch(`/api/super-admin/students/${editStudentModal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          student_id: editStudentModal.student_id,
          full_name: editStudentModal.full_name,
          full_name_ar: editStudentModal.full_name_ar,
          batch_id: editStudentModal.batch_id,
          class_id: editStudentModal.class_id,
          parent_name: editStudentModal.parent_name,
          parent_phone: editStudentModal.parent_phone,
          national_id: editStudentModal.national_id,
          address: editStudentModal.address,
          status: editStudentModal.status
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setOpError(data.error || 'Student update failed');
        return;
      }
      setOpSuccess(language === 'ar' ? 'تم تحديث بيانات الطالب بنجاح.' : 'Student record updated successfully.');
      setEditStudentModal(null);
      await loadStudentsAndBatches();
    } catch (err) {
      setOpError(err.message);
    }
  };

  const handleRotateActivationCode = (e) => {
    e.preventDefault();
    const code = newActivationCode.trim();
    if (code.length < 8) {
      setOpError(language === 'ar' ? 'كود التفعيل يجب ألا يقل عن 8 أحرف.' : 'Activation code must be at least 8 characters.');
      return;
    }
    promptReauth(
      language === 'ar' ? 'تأكيد كلمة مرور السوبر أدمن لتحديث كود التفعيل' : 'Reauthenticate to Update Activation Code',
      async (pw) => {
        const res = await fetch('/api/super-admin/config/activation-code', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-reauth-password': pw
          },
          body: JSON.stringify({ new_code: code, reauth_password: pw })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to update activation code');
        setOpSuccess(data.message);
        setNewActivationCode('');
        await loadConfig();
      }
    );
  };

  // Delegate standard sub-modules cleanly
  if (activeTab === 'employee_permissions') return <EmployeePermissionsReviewPanel stageMode="super_admin" />;
  if (activeTab === 'official_activities') return <OfficialActivityPermissionsManager mode="super_admin" />;
  if (activeTab === 'schedules') return <EmployeeScheduleSection adminMode />;
  if (activeTab === 'permissions') return <StudentAffairsDashboard activeTab="permissions" />;
  if (activeTab === 'new_permission') return <StudentAffairsDashboard activeTab="new_permission" />;
  if (activeTab === 'classes') return <SchoolManagement />;
  if (activeTab === 'security_gate') return <SecurityDashboard activeTab="scanner" />;
  if (activeTab === 'reports') return <ReportsPage />;
  if (activeTab === 'audit_logs') return <AuditLogsPage />;
  if (activeTab === 'dashboard') return <AdminDashboard setActiveTab={setActiveTab} />;

  const renderGlobalAlerts = () => (
    <>
      {opError && (
        <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{opError}</span>
        </div>
      )}
      {opSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{opSuccess}</span>
        </div>
      )}
    </>
  );

  // REAUTH MODAL SHARED COMPONENT
  const renderReauthModal = () =>
    reauthModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/80 backdrop-blur-md">
        <form onSubmit={executeReauthSubmit} className="animate-enter glass-panel glass-panel-glow max-w-md w-full p-6 rounded-3xl space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#D9A441]" />
              <h3 className="font-black text-sm text-[#061B3A] dark:text-white">{reauthModal.title}</h3>
            </div>
            <button type="button" onClick={() => setReauthModal(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
          </div>

          {opError && (
            <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold">
              {opError}
            </div>
          )}

          <div>
            <label className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#CBD5E1]">
              {language === 'ar' ? 'أدخل كلمة مرور السوبر أدمن الحالية للتأكيد' : 'Enter Current Super Admin Password'} *
            </label>
            <div className="relative">
              <input
                type={showReauthPw ? 'text' : 'password'}
                required
                autoFocus
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                className="w-full h-10 px-3 rounded-xl input-futuristic"
              />
              <button
                type="button"
                onClick={() => setShowReauthPw(!showReauthPw)}
                className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 px-3 flex items-center text-[#94A3B8]"
              >
                {showReauthPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReauthModal(null)} className="px-4 py-2 rounded-xl btn-theme-secondary font-bold">
              {language === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" disabled={reauthBusy} className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold flex items-center gap-1.5">
              {reauthBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{language === 'ar' ? 'تأكيد وتنفيذ' : 'Verify & Execute'}</span>
            </button>
          </div>
        </form>
      </div>
    );

  // TAB: USERS MANAGEMENT
  if (activeTab === 'users_management') {
    const filteredUsers = users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      const q = userSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        (u.full_name && u.full_name.toLowerCase().includes(q)) ||
        (u.full_name_ar && u.full_name_ar.includes(userSearch.trim())) ||
        (u.email && u.email.toLowerCase().includes(q))
      );
    });

    return (
      <div className="space-y-6 animate-enter">
        <div className="glass-panel rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'إدارة الحسابات والأدوار والصلاحيات (Super Admin)' : 'Users, Roles & Password Resets'}</span>
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
              {language === 'ar'
                ? 'إنشاء وتعديل وتفعيل حسابات المعلمين والمهندسين والمدير وHR مع تسجيل كامل في سجل التدقيق.'
                : 'Create, edit, activate/deactivate accounts and initiate secure password resets with audit logging.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateUser(true)}
            className="px-4 py-2.5 rounded-xl btn-theme-primary text-xs font-extrabold flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4 text-[#D9A441]" />
            <span>{language === 'ar' ? 'إنشاء حساب موظف جديد' : 'Create User Account'}</span>
          </button>
        </div>

        {renderGlobalAlerts()}

        <div className="glass-panel rounded-2xl p-4 flex flex-wrap gap-3 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3 rtl:right-3 ltr:right-auto ltr:left-3 my-auto" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={language === 'ar' ? 'بحث بالاسم أو البريد...' : 'Search by name or email...'}
              className="w-full h-9 pr-9 pl-9 rounded-xl input-futuristic"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-9 px-3 rounded-xl input-futuristic font-bold"
          >
            <option value="">{language === 'ar' ? 'كل الأدوار' : 'All Roles'}</option>
            {ALL_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        <div className="glass-panel rounded-3xl p-6 overflow-x-auto">
          {usersLoading ? (
            <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">Loading...</div>
          ) : (
            <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                  <th className="py-3 px-3">{language === 'ar' ? 'الاسم' : 'Name'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'البريد الإلكتروني' : 'Email'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الدور' : 'Role'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-3 px-3 text-center">{language === 'ar' ? 'إجراءات الإدارة' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75">
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#061B3A] dark:text-white">{u.full_name_ar || u.full_name}</div>
                      <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{u.full_name}</div>
                    </td>
                    <td className="py-3 px-3 font-mono">{u.email || u.username}</td>
                    <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-[#D9A441]">{u.role}</td>
                    <td className="py-3 px-3">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`px-2 py-0.5 rounded-full font-bold ${
                          u.account_status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}>
                          {u.account_status}
                        </span>
                        {Number(u.must_change_password) === 1 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D9A441]/20 text-[#9A6E1B] dark:text-[#D9A441] border border-[#D9A441]/40">
                            {language === 'ar' ? 'تغيير كلمة المرور إلزامي' : 'Password Change Required'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditUserModal({ ...u })}
                          className="px-2.5 py-1 rounded-lg btn-theme-secondary font-bold flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{language === 'ar' ? 'تعديل' : 'Edit'}</span>
                        </button>
                        {u.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setResetPwModal(u);
                              setResetMode('set_temporary');
                              setTempPassword('');
                              setConfirmTempPassword('');
                              setIssuedResetToken('');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-[#D9A441]/50 bg-[#D9A441]/10 text-[#9A6E1B] dark:text-[#D9A441] hover:bg-[#D9A441]/20 font-bold flex items-center gap-1"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>{language === 'ar' ? 'إعادة تعيين كلمة المرور' : 'Reset Password'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Create User Modal */}
        {showCreateUser && (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
            <form onSubmit={handleCreateUserSubmit} className="animate-enter glass-panel glass-panel-glow max-w-lg w-full p-6 rounded-3xl space-y-4 text-xs max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
                <h3 className="font-black text-sm text-[#061B3A] dark:text-white">
                  {language === 'ar' ? 'إنشاء حساب جديد بالمنظومة' : 'Create New User Account'}
                </h3>
                <button type="button" onClick={() => setShowCreateUser(false)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">English Name *</label>
                  <input type="text" required value={newUserForm.full_name} onChange={(e) => setNewUserForm({ ...newUserForm, full_name: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">الاسم بالعربية *</label>
                  <input type="text" required value={newUserForm.full_name_ar} onChange={(e) => setNewUserForm({ ...newUserForm, full_name_ar: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Email *</label>
                  <input type="email" required value={newUserForm.email} onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Phone (01XXXXXXXXX)</label>
                  <input type="text" value={newUserForm.phone} onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-mono" />
                </div>
                <div>
                  <label className="block font-bold mb-1">National ID (14 digits)</label>
                  <input type="text" maxLength={14} value={newUserForm.national_id} onChange={(e) => setNewUserForm({ ...newUserForm, national_id: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-mono" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Role *</label>
                  <select value={newUserForm.role} onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-bold">
                    {ALL_ROLES.filter((r) => r !== 'Super Admin').map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Department</label>
                  <input type="text" value={newUserForm.department} onChange={(e) => setNewUserForm({ ...newUserForm, department: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Subject (for Teachers)</label>
                  <input type="text" value={newUserForm.subject} onChange={(e) => setNewUserForm({ ...newUserForm, subject: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Initial Temporary Password (12+ chars, A-Z, a-z, 0-9, symbol) *</label>
                <input type="password" required value={newUserForm.password} onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreateUser(false)} className="px-4 py-2 rounded-xl btn-theme-secondary font-bold">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold">Create Account</button>
              </div>
            </form>
          </div>
        )}

        {/* Edit User Modal */}
        {editUserModal && (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
            <form onSubmit={handleSaveUserEdit} className="animate-enter glass-panel glass-panel-glow max-w-lg w-full p-6 rounded-3xl space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
                <h3 className="font-black text-sm text-[#061B3A] dark:text-white">
                  {language === 'ar' ? `تعديل بيانات: ${editUserModal.full_name_ar}` : `Edit User: ${editUserModal.full_name}`}
                </h3>
                <button type="button" onClick={() => setEditUserModal(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">English Name</label>
                  <input type="text" value={editUserModal.full_name || ''} onChange={(e) => setEditUserModal({ ...editUserModal, full_name: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Arabic Name</label>
                  <input type="text" value={editUserModal.full_name_ar || ''} onChange={(e) => setEditUserModal({ ...editUserModal, full_name_ar: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Email</label>
                  <input type="email" value={editUserModal.email || ''} onChange={(e) => setEditUserModal({ ...editUserModal, email: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Phone</label>
                  <input type="text" value={editUserModal.phone || ''} onChange={(e) => setEditUserModal({ ...editUserModal, phone: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-mono" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Department</label>
                  <input type="text" value={editUserModal.department || ''} onChange={(e) => setEditUserModal({ ...editUserModal, department: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Subject</label>
                  <input type="text" value={editUserModal.subject || ''} onChange={(e) => setEditUserModal({ ...editUserModal, subject: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                {editUserModal.id !== user?.id && (
                  <>
                    <div>
                      <label className="block font-bold mb-1">Role</label>
                      <select value={editUserModal.role} onChange={(e) => setEditUserModal({ ...editUserModal, role: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-bold">
                        {ALL_ROLES.filter((r) => r !== 'Super Admin').map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold mb-1">Account Status</label>
                      <select value={editUserModal.account_status} onChange={(e) => setEditUserModal({ ...editUserModal, account_status: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-bold">
                        <option value="active">active</option>
                        <option value="inactive">inactive</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditUserModal(null)} className="px-4 py-2 rounded-xl btn-theme-secondary font-bold">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold">Save Changes</button>
              </div>
            </form>
          </div>
        )}

        {/* Reset Password Modal */}
        {resetPwModal && (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
            <form onSubmit={handleInitiatePasswordReset} className="animate-enter glass-panel glass-panel-glow max-w-md w-full p-6 rounded-3xl space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
                <h3 className="font-black text-sm text-[#061B3A] dark:text-white">
                  {language === 'ar' ? `إعادة تعيين كلمة مرور: ${resetPwModal.full_name_ar}` : `Initiate Password Reset: ${resetPwModal.full_name}`}
                </h3>
                <button type="button" onClick={() => setResetPwModal(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
              </div>

              <div className="flex gap-2">
                <button type="button" onClick={() => setResetMode('set_temporary')} className={`flex-1 py-2 rounded-xl font-bold ${resetMode === 'set_temporary' ? 'btn-theme-primary' : 'btn-theme-secondary'}`}>
                  {language === 'ar' ? 'تعيين كلمة مؤقتة' : 'Set Temporary Password'}
                </button>
                <button type="button" onClick={() => setResetMode('generate_token')} className={`flex-1 py-2 rounded-xl font-bold ${resetMode === 'generate_token' ? 'btn-theme-primary' : 'btn-theme-secondary'}`}>
                  {language === 'ar' ? 'توليد رمز استعادة آمن' : 'Generate Reset Token'}
                </button>
              </div>

              {resetMode === 'set_temporary' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/40 text-[#061B3A] dark:text-[#EAF1FA] leading-relaxed">
                    {language === 'ar'
                      ? 'سيُطلب من المستخدم إنشاء كلمة مرور جديدة إلزامياً فور تسجيل الدخول القادم، ولن يتمكن من الوصول إلى أي صفحة قبل إتمام التغيير.'
                      : 'Security notice: This user will be forcibly redirected to Create New Password upon next login and blocked from all dashboards until updated.'}
                  </div>
                  <div>
                    <label className="block font-bold mb-1">
                      {language === 'ar' ? 'كلمة المرور المؤقتة (12 حرفاً على الأقل)' : 'Temporary Password (12+ strong chars)'}
                    </label>
                    <input type="password" required value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">
                      {language === 'ar' ? 'تأكيد كلمة المرور المؤقتة' : 'Confirm Temporary Password'}
                    </label>
                    <input type="password" required value={confirmTempPassword} onChange={(e) => setConfirmTempPassword(e.target.value)} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                  </div>
                </div>
              )}

              {issuedResetToken && (
                <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 space-y-1">
                  <div className="font-bold">{language === 'ar' ? 'رمز إعادة التعيين الآمن:' : 'Single-use Reset Token:'}</div>
                  <div className="font-mono break-all select-all font-bold">{issuedResetToken}</div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetPwModal(null)} className="px-4 py-2 rounded-xl btn-theme-secondary font-bold">
                  {language === 'ar' ? 'إغلاق' : 'Close'}
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold">
                  {language === 'ar' ? 'تنفيذ التعيين' : 'Execute Reset'}
                </button>
              </div>
            </form>
          </div>
        )}

        {renderReauthModal()}
      </div>
    );
  }

  // TAB: STUDENTS ADMIN (FULL EDITOR + OFFICIAL REGISTRATION)
  if (activeTab === 'students_admin') {
    const filteredStudents = students.filter((s) => {
      const q = studentSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        (s.full_name && s.full_name.toLowerCase().includes(q)) ||
        (s.full_name_ar && s.full_name_ar.includes(studentSearch.trim())) ||
        (s.student_id && s.student_id.includes(q)) ||
        (s.class_code && s.class_code.toLowerCase().includes(q))
      );
    });

    const selectedBatchObj = batches.find((b) => b.id === editStudentModal?.batch_id);
    const availableClasses = selectedBatchObj?.classes || [];

    return (
      <div className="space-y-6 animate-enter">
        <div className="glass-panel rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'تعديل وإدارة جميع بيانات الطلاب' : 'Full Student Account & Record Editor'}</span>
            </h1>
          </div>
          <div className="relative w-full sm:w-72 text-xs">
            <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3 rtl:right-3 ltr:right-auto ltr:left-3 my-auto" />
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder={language === 'ar' ? 'ابحث بالكود أو الاسم أو الفصل...' : 'Search student...'}
              className="w-full h-9 pr-9 pl-9 rounded-xl input-futuristic"
            />
          </div>
        </div>

        {renderGlobalAlerts()}

        <div className="glass-panel rounded-3xl p-6 overflow-x-auto">
          {filteredStudents.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">No students found</div>
          ) : (
            <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                  <th className="py-3 px-3">{language === 'ar' ? 'الكود' : 'Code'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الاسم بالعربية' : 'Arabic Name'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الفصل' : 'Class'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'ولي الأمر' : 'Guardian'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-3 px-3 text-center">{language === 'ar' ? 'تعديل' : 'Edit'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10">
                {filteredStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{st.student_id}</td>
                    <td className="py-2.5 px-3 font-bold text-[#061B3A] dark:text-white">{st.full_name_ar}</td>
                    <td className="py-2.5 px-3">{st.class_code}</td>
                    <td className="py-2.5 px-3">{st.parent_name || '—'}</td>
                    <td className="py-2.5 px-3">{st.status}</td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => setEditStudentModal({ ...st })}
                        className="px-3 py-1 rounded-lg btn-theme-secondary font-bold"
                      >
                        {language === 'ar' ? 'تعديل شامل' : 'Edit'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <StudentRegistrationManager />

        {editStudentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
            <form onSubmit={handleSaveStudentEdit} className="animate-enter glass-panel glass-panel-glow max-w-lg w-full p-6 rounded-3xl space-y-4 text-xs max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
                <h3 className="font-black text-sm text-[#061B3A] dark:text-white">
                  {language === 'ar' ? `تعديل سجل الطالب: ${editStudentModal.full_name_ar}` : `Edit Student: ${editStudentModal.full_name}`}
                </h3>
                <button type="button" onClick={() => setEditStudentModal(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Student Code (6 digits)</label>
                  <input type="text" maxLength={6} value={editStudentModal.student_id || ''} onChange={(e) => setEditStudentModal({ ...editStudentModal, student_id: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-mono" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Status</label>
                  <select value={editStudentModal.status || 'active'} onChange={(e) => setEditStudentModal({ ...editStudentModal, status: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-bold">
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Arabic Name</label>
                  <input type="text" value={editStudentModal.full_name_ar || ''} onChange={(e) => setEditStudentModal({ ...editStudentModal, full_name_ar: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">English Name</label>
                  <input type="text" value={editStudentModal.full_name || ''} onChange={(e) => setEditStudentModal({ ...editStudentModal, full_name: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Batch</label>
                  <select
                    value={editStudentModal.batch_id || ''}
                    onChange={(e) => {
                      const nextBatch = batches.find((b) => b.id === e.target.value);
                      setEditStudentModal({
                        ...editStudentModal,
                        batch_id: e.target.value,
                        class_id: nextBatch?.classes?.[0]?.id || ''
                      });
                    }}
                    className="w-full h-9 px-3 rounded-xl input-futuristic font-bold"
                  >
                    {batches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Class</label>
                  <select
                    value={editStudentModal.class_id || ''}
                    onChange={(e) => setEditStudentModal({ ...editStudentModal, class_id: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl input-futuristic font-bold"
                  >
                    {availableClasses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Guardian Name</label>
                  <input type="text" value={editStudentModal.parent_name || ''} onChange={(e) => setEditStudentModal({ ...editStudentModal, parent_name: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Guardian Phone</label>
                  <input type="text" value={editStudentModal.parent_phone || ''} onChange={(e) => setEditStudentModal({ ...editStudentModal, parent_phone: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-mono" />
                </div>
                <div>
                  <label className="block font-bold mb-1">National ID</label>
                  <input type="text" maxLength={14} value={editStudentModal.national_id || ''} onChange={(e) => setEditStudentModal({ ...editStudentModal, national_id: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic font-mono" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Address</label>
                  <input type="text" value={editStudentModal.address || ''} onChange={(e) => setEditStudentModal({ ...editStudentModal, address: e.target.value })} className="w-full h-9 px-3 rounded-xl input-futuristic" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditStudentModal(null)} className="px-4 py-2 rounded-xl btn-theme-secondary font-bold">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold">Save Student</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // TAB: SYSTEM NOTIFICATIONS MONITOR
  if (activeTab === 'notifications_monitor') {
    return (
      <div className="space-y-6 animate-enter">
        <div className="glass-panel rounded-3xl p-6 flex items-center justify-between">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'مراقبة جميع إشعارات المنظومة' : 'System-Wide Notifications Monitor'}</span>
            </h1>
          </div>
          <button type="button" onClick={loadNotifications} className="px-3.5 py-2 rounded-xl btn-theme-secondary text-xs font-bold flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{language === 'ar' ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>

        <div className="glass-panel rounded-3xl p-6 space-y-3 text-xs">
          {allNotifications.length === 0 ? (
            <div className="py-12 text-center text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لا توجد إشعارات مسجلة في قاعدة البيانات' : 'No notifications recorded in database'}
            </div>
          ) : (
            allNotifications.map((n) => (
              <div key={n.id} className="p-4 rounded-2xl glass-card space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? n.title_ar : n.title}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] font-bold">
                      {n.recipient_name_ar || n.recipient_name} ({n.recipient_role})
                    </span>
                    <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {n.created_at ? new Date(n.created_at).toLocaleString() : ''}
                    </span>
                  </div>
                </div>
                <p className="text-[#334155] dark:text-[#CBD5E1]">{language === 'ar' ? n.message_ar : n.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // TAB: SYSTEM CONFIGURATION
  return (
    <div className="space-y-6 animate-enter">
      <div className="glass-panel rounded-3xl p-6">
        <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#D9A441]" />
          <span>{language === 'ar' ? 'إعدادات النظام وتدوير كود التفعيل' : 'System Configuration & Activation Code'}</span>
        </h1>
      </div>

      {renderGlobalAlerts()}

      <div className="glass-panel rounded-3xl p-6 space-y-5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl glass-card">
            <div className="text-[#64748B] dark:text-[#94A3B8] font-bold">{language === 'ar' ? 'الحد الشهري للأذونات' : 'Monthly Permission Cap'}</div>
            <div className="text-xl font-black text-[#061B3A] dark:text-white mt-1">
              {configData?.monthlyLimits?.maxPermissions ?? 3}
            </div>
          </div>
          <div className="p-4 rounded-2xl glass-card">
            <div className="text-[#64748B] dark:text-[#94A3B8] font-bold">{language === 'ar' ? 'الحد الشهري للدقائق' : 'Monthly Minutes Cap'}</div>
            <div className="text-xl font-black text-[#061B3A] dark:text-white mt-1">
              {configData?.monthlyLimits?.maxMinutes ?? 180} {language === 'ar' ? 'دقيقة' : 'mins'}
            </div>
          </div>
          <div className="p-4 rounded-2xl glass-card">
            <div className="text-[#64748B] dark:text-[#94A3B8] font-bold">{language === 'ar' ? 'معدل استخدام كود التفعيل النشط' : 'Active Activation Code Uses'}</div>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {configData?.activationCodesStats?.[0]?.used_count ?? 0}
            </div>
          </div>
        </div>

        <form onSubmit={handleRotateActivationCode} className="p-5 rounded-2xl glass-card space-y-4">
          <div className="font-extrabold text-sm text-[#061B3A] dark:text-white">
            {language === 'ar' ? 'تحديث / تدوير كود تفعيل المدرسة' : 'Update / Rotate School Activation Code'}
          </div>
          <p className="text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar'
              ? 'الكود لا يُعرض في الواجهة مطلقاً لأغراض الأمان؛ يتم إيقاف الكود السابق تلقائياً وتفعيل الكود الجديد بعد إعادة التحقق من السوبر أدمن.'
              : 'Activation codes are never exposed in frontend code or API payloads. Updating deactivates previous codes immediately.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-md">
              <input
                type={showActivationInput ? 'text' : 'password'}
                required
                dir="ltr"
                value={newActivationCode}
                onChange={(e) => setNewActivationCode(e.target.value)}
                placeholder={language === 'ar' ? 'أدخل كود التفعيل الجديد (8 أحرف على الأقل)' : 'New activation code (min 8 chars)'}
                className="w-full h-10 px-3.5 rounded-xl input-futuristic font-mono"
              />
              <button
                type="button"
                onClick={() => setShowActivationInput(!showActivationInput)}
                className="absolute inset-y-0 right-3 flex items-center text-[#94A3B8]"
              >
                {showActivationInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button type="submit" className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold">
              {language === 'ar' ? 'تحديث كود التفعيل' : 'Update Activation Code'}
            </button>
          </div>
        </form>
      </div>

      {renderReauthModal()}
    </div>
  );
}
