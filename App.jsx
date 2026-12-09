import React, { useState, useEffect, Component } from 'react';
import { useAuth } from './context/AuthContext';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import LoginPage from './pages/LoginPage';
import StudentDashboard from './pages/StudentDashboard';
import StudentAffairsDashboard from './pages/StudentAffairsDashboard';
import ClassTeacherDashboard from './pages/ClassTeacherDashboard';
import EngineersDashboard from './pages/EngineersDashboard';
import SecurityDashboard from './pages/SecurityDashboard';
import TeacherDashboard from './pages/TeacherDashboard';
import HRDashboard from './pages/HRDashboard';
import PrincipalDashboard from './pages/PrincipalDashboard';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import EmployeePermissionsSection from './components/EmployeePermissionsSection';
import EmployeeScheduleSection from './components/EmployeeScheduleSection';
import ActivityRotationManager from './components/ActivityRotationManager';
import PersonalSettingsSection from './components/PersonalSettingsSection';
import ForcePasswordChangePage from './pages/ForcePasswordChangePage';
import AdminDashboard from './pages/AdminDashboard';
import SchoolManagement from './pages/SchoolManagement';
import StudentRecords from './pages/StudentRecords';
import ReportsPage from './pages/ReportsPage';
import AuditLogsPage from './pages/AuditLogsPage';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[Application Crash Caught by ErrorBoundary]:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen app-ambient-canvas flex flex-col items-center justify-center text-[#061B3A] dark:text-white p-6 text-center">
          <div className="p-6 rounded-3xl glass-panel glass-panel-glow max-w-md w-full space-y-4 border-t-4 border-t-[#D9A441]">
            <h2 className="text-base font-extrabold text-[#061B3A] dark:text-[#D9A441]">
              حدث خطأ غير متوقع أثناء عرض الصفحة
            </h2>
            <p className="text-xs text-[#334155] dark:text-[#CBD5E1] font-mono break-words bg-[#F5F7FB] dark:bg-[#061B3A]/90 border border-[#0B2854]/20 p-3 rounded-xl text-left dir-ltr">
              {this.state.error?.message || String(this.state.error)}
            </p>
            <button
              onClick={() => {
                localStorage.removeItem('elsewedy_token');
                sessionStorage.removeItem('elsewedy_token');
                window.location.reload();
              }}
              className="px-5 py-2.5 btn-theme-primary font-bold text-xs rounded-xl"
            >
              إعادة تحميل الصفحة وتسجيل الدخول مجدداً
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ROLE_ALLOWED_TABS = {
  Student: ['dashboard', 'qr_pass', 'my_permissions', 'profile', 'permissions', 'settings'],
  Teacher: ['dashboard', 'my_schedule', 'my_permissions', 'official_activities', 'permissions', 'class_students', 'reports', 'activities_rotation', 'settings'],
  'Security Team': ['dashboard', 'security_gate', 'permissions', 'staff_passes', 'my_permissions', 'reports', 'settings'],
  'Class Teacher': ['dashboard', 'permissions', 'class_students', 'official_activities', 'my_schedule', 'my_permissions', 'reports', 'activities_rotation', 'settings'],
  'Class Engineers': ['dashboard', 'permissions', 'class_students', 'official_activities', 'my_schedule', 'my_permissions', 'settings'],
  'Student Affairs': ['dashboard', 'manage_students', 'new_permission', 'permissions', 'official_activities', 'activities_rotation', 'students', 'schedules', 'my_permissions', 'reports', 'settings'],
  'Social Worker': ['dashboard', 'new_permission', 'permissions', 'students', 'my_permissions', 'reports', 'settings'],
  'Psychological Specialist': ['dashboard', 'permissions', 'students', 'my_permissions', 'reports', 'settings'],
  'Human Resources': ['dashboard', 'employee_permissions', 'official_activities', 'schedules', 'employees', 'reports', 'my_permissions', 'settings'],
  'School Principal': [
    'dashboard', 'permissions_overview', 'employee_permissions', 'official_activities',
    'activities_rotation', 'permissions', 'employees', 'schedules', 'students', 'classes', 'reports', 'settings'
  ],
  'Super Admin': [
    'dashboard', 'users_management', 'students_admin', 'employee_permissions',
    'official_activities', 'activities_rotation', 'permissions', 'new_permission', 'schedules',
    'classes', 'security_gate', 'notifications_monitor', 'system_config',
    'reports', 'audit_logs', 'students', 'settings'
  ]
};

const PATH_TO_TAB = {
  '/dashboard': 'dashboard',
  '/qr-pass': 'qr_pass',
  '/my-permissions': 'my_permissions',
  '/my-schedule': 'my_schedule',
  '/profile': 'profile',
  '/settings': 'settings',
  '/security': 'security_gate',
  '/security-gate': 'security_gate',
  '/staff-passes': 'staff_passes',
  '/new-permission': 'new_permission',
  '/manage-students': 'manage_students',
  '/official-activities': 'official_activities',
  '/activities-rotation': 'activities_rotation',
  '/permissions-overview': 'permissions_overview',
  '/employee-permissions': 'employee_permissions',
  '/schedules': 'schedules',
  '/employees': 'employees',
  '/users': 'users_management',
  '/permissions': 'permissions',
  '/classes': 'classes',
  '/class-students': 'class_students',
  '/students': 'students',
  '/reports': 'reports',
  '/notifications-monitor': 'notifications_monitor',
  '/system-config': 'system_config',
  '/audit-logs': 'audit_logs'
};

export default function App() {
  const { user, assignedClasses = [], loading } = useAuth();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [unauthorizedRoute, setUnauthorizedRoute] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const getDefaultTabForRole = (role) => (role === 'Security Team' ? 'security_gate' : 'dashboard');

  const navigateTab = (nextTab) => {
    if (!user) return;
    const allowed = ROLE_ALLOWED_TABS[user.role] || [];
    if (allowed.includes(nextTab)) {
      setUnauthorizedRoute(false);
      setActiveTab(nextTab);
    } else {
      setUnauthorizedRoute(true);
    }
  };

  // Set default activeTab and enforce URL path permissions when user changes or navigates
  useEffect(() => {
    if (!user) {
      setActiveTab('dashboard');
      setUnauthorizedRoute(false);
      return;
    }

    const syncFromUrl = () => {
      const cleanPath = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
      const mappedTab = PATH_TO_TAB[cleanPath];
      const allowed = ROLE_ALLOWED_TABS[user.role] || [];
      if (mappedTab) {
        if (allowed.includes(mappedTab)) {
          setUnauthorizedRoute(false);
          setActiveTab(mappedTab);
        } else {
          setUnauthorizedRoute(true);
        }
      } else {
        setUnauthorizedRoute(false);
        setActiveTab(getDefaultTabForRole(user.role));
      }
    };

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen app-ambient-canvas flex flex-col items-center justify-center text-[#061B3A] dark:text-white space-y-4">
        <div className="w-14 h-14 border-4 border-[#061B3A] dark:border-[#D9A441] border-t-[#D9A441] dark:border-t-transparent rounded-full animate-spin shadow-md"></div>
        <div className="text-sm font-bold text-[#061B3A] dark:text-[#D9A441] tracking-wide text-center px-4">
          El Sewedy International School for Applied Technology and Software
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  // Enforce mandatory personal password creation whenever administrator reset/changed the user's password
  if (user.must_change_password) {
    return <ForcePasswordChangePage />;
  }

  const renderAccessDenied = () => (
    <div className="glass-panel glass-panel-glow rounded-3xl p-8 max-w-xl mx-auto text-center space-y-4 my-8 border border-[#0B2854]/10 dark:border-[#D9A441]/25">
      <div className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400">
        غير مصرح لك بالوصول إلى هذه الصفحة / Access Denied
      </div>
      <p className="text-xs sm:text-sm text-[#5A677D] dark:text-[#CBD5E1]">
        الصلاحيات الممنوحة لدورك الحالي لا تسمح بعرض هذا القسم أو تنفيذ هذا الإجراء.
      </p>
      <button
        type="button"
        onClick={() => {
          setUnauthorizedRoute(false);
          setActiveTab(getDefaultTabForRole(user.role));
          if (window.location.pathname !== '/') {
            window.history.replaceState({}, '', '/');
          }
        }}
        className="px-5 py-2.5 rounded-xl btn-theme-primary text-xs font-bold"
      >
        العودة إلى الرئيسية / Back to Dashboard
      </button>
    </div>
  );

  // Render Page Content based strictly on activeTab and authorized user role
  const renderContent = () => {
    const allowedTabs = ROLE_ALLOWED_TABS[user.role] || [];
    if (unauthorizedRoute || !allowedTabs.includes(activeTab)) {
      return renderAccessDenied();
    }

    switch (activeTab) {
      case 'dashboard':
        if (user.role === 'Student') return <StudentDashboard activeTab="dashboard" setActiveTab={navigateTab} />;
        if (user.role === 'Teacher') return <TeacherDashboard activeTab="dashboard" setActiveTab={navigateTab} />;
        if (user.role === 'Security Team') return <SecurityDashboard activeTab="scanner" />;
        if (user.role === 'Class Teacher') return <ClassTeacherDashboard activeTab="requests" />;
        if (user.role === 'Class Engineers') return <EngineersDashboard activeTab="dashboard" />;
        if (user.role === 'Human Resources') return <HRDashboard activeTab="dashboard" />;
        if (user.role === 'School Principal') return <PrincipalDashboard activeTab="dashboard" setActiveTab={navigateTab} />;
        if (user.role === 'Super Admin') return <SuperAdminDashboard activeTab="dashboard" setActiveTab={navigateTab} />;
        if (['Student Affairs', 'Social Worker', 'Psychological Specialist'].includes(user.role)) {
          return <StudentAffairsDashboard activeTab="requests" />;
        }
        return renderAccessDenied();

      case 'qr_pass':
        if (user.role !== 'Student') return renderAccessDenied();
        return <StudentDashboard activeTab="qr_pass" setActiveTab={navigateTab} />;

      case 'my_permissions':
        if (user.role === 'Student') return <StudentDashboard activeTab="my_permissions" setActiveTab={navigateTab} />;
        if (['Teacher', 'Class Teacher', 'Class Engineers', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Security Team', 'Human Resources'].includes(user.role)) {
          return <EmployeePermissionsSection />;
        }
        return renderAccessDenied();

      case 'my_schedule':
        if (['Teacher', 'Class Teacher', 'Class Engineers'].includes(user.role)) {
          return <EmployeeScheduleSection />;
        }
        return renderAccessDenied();

      case 'profile':
        if (user.role !== 'Student') return renderAccessDenied();
        return <StudentDashboard activeTab="profile" setActiveTab={navigateTab} />;

      case 'security_gate':
        if (!['Super Admin', 'Security Team'].includes(user.role)) return renderAccessDenied();
        return <SecurityDashboard activeTab="scanner" />;

      case 'staff_passes':
        if (user.role !== 'Security Team') return renderAccessDenied();
        return <SecurityDashboard activeTab="staff_passes" />;

      case 'new_permission':
        if (!['Super Admin', 'Student Affairs', 'Social Worker'].includes(user.role)) return renderAccessDenied();
        return <StudentAffairsDashboard activeTab="new_permission" />;

      case 'manage_students':
        if (!['Student Affairs', 'Super Admin'].includes(user.role)) return renderAccessDenied();
        return <StudentAffairsDashboard activeTab="manage_students" />;

      case 'official_activities':
        if (user.role === 'Teacher') return <TeacherDashboard activeTab="official_activities" setActiveTab={navigateTab} />;
        if (user.role === 'Class Teacher') return <ClassTeacherDashboard activeTab="official_activities" />;
        if (user.role === 'Class Engineers') return <EngineersDashboard activeTab="official_activities" />;
        if (user.role === 'Student Affairs') return <StudentAffairsDashboard activeTab="official_activities" />;
        if (user.role === 'Human Resources') return <HRDashboard activeTab="official_activities" />;
        if (user.role === 'School Principal') return <PrincipalDashboard activeTab="official_activities" />;
        if (user.role === 'Super Admin') return <SuperAdminDashboard activeTab="official_activities" />;
        return renderAccessDenied();

      case 'employee_permissions':
        if (user.role === 'Human Resources') return <HRDashboard activeTab="employee_permissions" />;
        if (user.role === 'School Principal') return <PrincipalDashboard activeTab="employee_permissions" />;
        if (user.role === 'Super Admin') return <SuperAdminDashboard activeTab="employee_permissions" />;
        return renderAccessDenied();

      case 'schedules':
        if (user.role === 'Student Affairs') return <StudentAffairsDashboard activeTab="schedules" />;
        if (user.role === 'Human Resources') return <HRDashboard activeTab="schedules" />;
        if (user.role === 'School Principal') return <PrincipalDashboard activeTab="schedules" />;
        if (user.role === 'Super Admin') return <SuperAdminDashboard activeTab="schedules" />;
        return renderAccessDenied();

      case 'permissions_overview':
        if (user.role === 'School Principal') return <PrincipalDashboard activeTab="permissions_overview" setActiveTab={navigateTab} />;
        return renderAccessDenied();

      case 'employees':
        if (user.role === 'Human Resources') return <HRDashboard activeTab="employees" />;
        if (user.role === 'School Principal') return <PrincipalDashboard activeTab="employees" setActiveTab={navigateTab} />;
        return renderAccessDenied();

      case 'permissions':
        if (user.role === 'Student') return <StudentDashboard activeTab="my_permissions" setActiveTab={navigateTab} />;
        if (user.role === 'Security Team') return <SecurityDashboard activeTab="active_permissions" />;
        if (user.role === 'Class Teacher' || (user.role === 'Teacher' && assignedClasses.length > 0)) {
          return <ClassTeacherDashboard activeTab="permissions" />;
        }
        if (user.role === 'Class Engineers') return <EngineersDashboard activeTab="dashboard" />;
        if (['Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist'].includes(user.role)) {
          return <StudentAffairsDashboard activeTab="requests" />;
        }
        return renderAccessDenied();

      case 'classes':
        if (!['Super Admin', 'School Principal'].includes(user.role)) return renderAccessDenied();
        return <SchoolManagement />;

      case 'class_students':
        if (user.role === 'Class Teacher' || (user.role === 'Teacher' && assignedClasses.length > 0) || user.role === 'Class Engineers') {
          return <ClassTeacherDashboard activeTab="class_students" />;
        }
        return renderAccessDenied();

      case 'students':
        if (!['Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist'].includes(user.role)) {
          return renderAccessDenied();
        }
        return <StudentRecords />;

      case 'users_management':
      case 'students_admin':
      case 'notifications_monitor':
      case 'system_config':
        if (user.role !== 'Super Admin') return renderAccessDenied();
        return <SuperAdminDashboard activeTab={activeTab} setActiveTab={navigateTab} />;

      case 'reports':
        if (user.role === 'Human Resources') return <HRDashboard activeTab="reports" />;
        if (
          !['Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Security Team', 'Class Teacher'].includes(user.role) &&
          !(user.role === 'Teacher' && assignedClasses.length > 0)
        ) {
          return renderAccessDenied();
        }
        return <ReportsPage />;

      case 'activities_rotation':
        if (
          ['Super Admin', 'School Principal', 'Student Affairs'].includes(user.role) ||
          (user.role === 'Teacher' && (['Drama', 'Art', 'Music'].includes(user.subject) || assignedClasses.length > 0)) ||
          user.role === 'Class Teacher'
        ) {
          return <ActivityRotationManager />;
        }
        return renderAccessDenied();

      case 'settings':
        return <PersonalSettingsSection />;

      case 'audit_logs':
        if (user.role !== 'Super Admin') return renderAccessDenied();
        return <AuditLogsPage />;

      default:
        return renderAccessDenied();
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen app-ambient-canvas text-[#061B3A] dark:text-white flex flex-col transition-colors duration-300 overflow-x-hidden">
        <Header
          isSidebarOpen={isSidebarOpen}
          toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          onOpenSettings={() => navigateTab('settings')}
        />

        <div className="flex-1 max-w-7xl w-full mx-auto flex">
          <Sidebar
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            activeTab={activeTab}
            setActiveTab={navigateTab}
          />

          <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0 overflow-y-auto">
            {renderContent()}
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}
