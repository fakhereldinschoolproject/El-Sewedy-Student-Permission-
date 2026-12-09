import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  LayoutDashboard, FileText, PlusCircle, Users, GraduationCap,
  ShieldAlert, BarChart3, History, QrCode, X, Calendar, Timer,
  Briefcase, Shield, Bell, Settings
} from 'lucide-react';

export default function Sidebar({ isOpen, onClose, activeTab, setActiveTab }) {
  const { user, assignedClasses = [] } = useAuth();
  const { t, language, isRtl } = useLanguage();
  const { isDark } = useTheme();

  if (!user) return null;

  const getRoleDisplayName = (role) => {
    if (language !== 'ar') {
      if (role === 'Class Engineers') return 'Engineer';
      if (role === 'Security Team') return 'Gate Security';
      if (role === 'Class Teacher') return 'Teacher';
      return role;
    }
    const map = {
      'Super Admin': 'السوبر أدمن',
      'School Principal': 'مدير المدرسة',
      'Human Resources': 'شئون العاملين',
      Student: 'طالب',
      'Class Teacher': 'معلم',
      Teacher: 'معلم',
      'Student Affairs': 'شئون الطلاب',
      'Class Engineers': 'المهندس',
      'Social Worker': 'الأخصائي الاجتماعي',
      'Psychological Specialist': 'الأخصائي النفسي',
      'Security Team': 'أمن البوابة',
      Admin: 'مدير المدرسة'
    };
    return map[role] || role;
  };

  // Determine authorized navigation items based on user role
  const getNavItems = () => {
    const role = user.role;
    const settingsItem = { id: 'settings', label: language === 'ar' ? 'الإعدادات' : 'Settings', icon: Settings };
    const activitiesRotationLabel = language === 'ar' ? 'تبديل الأنشطة المدرسية' : 'Activity Rotation';

    if (role === 'Student') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
        { id: 'qr_pass', label: t.activePass, icon: QrCode, badge: 'Live' },
        { id: 'my_permissions', label: t.myPermissions, icon: FileText },
        { id: 'profile', label: t.studentProfile, icon: Users },
        settingsItem
      ];
    }

    if (role === 'Teacher' || role === 'Class Teacher') {
      const hasAssignedClasses = assignedClasses.length > 0 || role === 'Class Teacher';
      const isActivityTeacher = ['Drama', 'Art', 'Music'].includes(user.subject);
      const items = [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard }
      ];
      if (hasAssignedClasses) {
        items.push(
          { id: 'permissions', label: t.navPermissions, icon: FileText },
          { id: 'class_students', label: language === 'ar' ? 'طلاب الفصول' : 'Class Students', icon: Users }
        );
      }
      items.push(
        { id: 'my_schedule', label: t.navMySchedule, icon: Calendar },
        { id: 'my_permissions', label: t.navMyMonthlyPermissions, icon: Timer },
        { id: 'official_activities', label: t.navOfficialActivities, icon: Briefcase }
      );
      if (isActivityTeacher || hasAssignedClasses) {
        items.push({ id: 'activities_rotation', label: activitiesRotationLabel, icon: GraduationCap });
      }
      if (hasAssignedClasses) {
        items.push({ id: 'reports', label: t.navReports, icon: BarChart3 });
      }
      items.push(settingsItem);
      return items;
    }

    if (role === 'Security Team') {
      return [
        { id: 'security_gate', label: t.navSecurityGate, icon: ShieldAlert, badge: 'Scanner' },
        { id: 'permissions', label: t.navPermissions, icon: FileText },
        { id: 'staff_passes', label: language === 'ar' ? 'تصاريح العاملين والأنشطة' : 'Staff & Activities', icon: Briefcase },
        { id: 'my_permissions', label: t.navMyMonthlyPermissions, icon: Timer },
        { id: 'reports', label: t.navReports, icon: BarChart3 },
        settingsItem
      ];
    }

    if (role === 'Class Engineers') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
        { id: 'permissions', label: t.navPermissions, icon: FileText, badge: 'Info' },
        { id: 'class_students', label: language === 'ar' ? 'طلاب الفصول' : 'Class Students', icon: Users },
        { id: 'official_activities', label: t.navOfficialActivities, icon: Briefcase },
        { id: 'my_schedule', label: t.navMySchedule, icon: Calendar },
        { id: 'my_permissions', label: t.navMyMonthlyPermissions, icon: Timer },
        settingsItem
      ];
    }

    if (role === 'Student Affairs') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
        { id: 'manage_students', label: language === 'ar' ? 'إدارة بيانات الطلاب' : 'Student Registration', icon: GraduationCap, highlight: true },
        { id: 'new_permission', label: t.navNewPermission, icon: PlusCircle },
        { id: 'permissions', label: t.navPermissions, icon: FileText },
        { id: 'official_activities', label: t.navOfficialActivities, icon: Briefcase },
        { id: 'activities_rotation', label: activitiesRotationLabel, icon: Users },
        { id: 'students', label: t.navStudents, icon: Users },
        { id: 'schedules', label: t.navSchedules, icon: Calendar },
        { id: 'my_permissions', label: t.navMyMonthlyPermissions, icon: Timer },
        { id: 'reports', label: t.navReports, icon: BarChart3 },
        settingsItem
      ];
    }

    if (role === 'Social Worker') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
        { id: 'new_permission', label: t.navNewPermission, icon: PlusCircle, highlight: true },
        { id: 'permissions', label: t.navPermissions, icon: FileText },
        { id: 'students', label: t.navStudents, icon: Users },
        { id: 'my_permissions', label: t.navMyMonthlyPermissions, icon: Timer },
        { id: 'reports', label: t.navReports, icon: BarChart3 },
        settingsItem
      ];
    }

    if (role === 'Psychological Specialist') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
        { id: 'permissions', label: t.navPermissions, icon: FileText },
        { id: 'students', label: t.navStudents, icon: Users },
        { id: 'my_permissions', label: t.navMyMonthlyPermissions, icon: Timer },
        { id: 'reports', label: t.navReports, icon: BarChart3 },
        settingsItem
      ];
    }

    if (role === 'Human Resources') {
      return [
        { id: 'dashboard', label: t.navEmployeePermissions, icon: Timer, highlight: true },
        { id: 'official_activities', label: t.navOfficialActivities, icon: Briefcase },
        { id: 'schedules', label: t.navSchedules, icon: Calendar },
        { id: 'employees', label: t.navStaffDirectory, icon: Users },
        { id: 'reports', label: t.navReports, icon: BarChart3 },
        { id: 'my_permissions', label: t.navMyMonthlyPermissions, icon: FileText },
        settingsItem
      ];
    }

    if (role === 'School Principal') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
        { id: 'permissions_overview', label: t.navPermissionsOverview, icon: ShieldAlert, highlight: true },
        { id: 'employee_permissions', label: t.navEmployeePermissions, icon: Timer },
        { id: 'official_activities', label: t.navOfficialActivities, icon: Briefcase },
        { id: 'activities_rotation', label: activitiesRotationLabel, icon: Users },
        { id: 'permissions', label: t.navPermissions, icon: FileText },
        { id: 'employees', label: t.navStaffDirectory, icon: Users },
        { id: 'schedules', label: t.navSchedules, icon: Calendar },
        { id: 'students', label: t.navStudents, icon: GraduationCap },
        { id: 'classes', label: t.navClasses, icon: Users },
        { id: 'reports', label: t.navReports, icon: BarChart3 },
        settingsItem
      ];
    }

    // Super Admin
    if (role === 'Super Admin') {
      return [
        { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
        { id: 'users_management', label: t.navUsers, icon: Shield, highlight: true },
        { id: 'students_admin', label: t.navStudents, icon: Users },
        { id: 'employee_permissions', label: t.navEmployeePermissions, icon: Timer },
        { id: 'official_activities', label: t.navOfficialActivities, icon: Briefcase },
        { id: 'activities_rotation', label: activitiesRotationLabel, icon: GraduationCap },
        { id: 'permissions', label: t.navPermissions, icon: FileText },
        { id: 'new_permission', label: t.navNewPermission, icon: PlusCircle },
        { id: 'schedules', label: t.navSchedules, icon: Calendar },
        { id: 'classes', label: t.navClasses, icon: GraduationCap },
        { id: 'security_gate', label: t.navSecurityGate, icon: ShieldAlert },
        { id: 'notifications_monitor', label: t.navNotificationsMonitor, icon: Bell },
        { id: 'system_config', label: t.navSystemConfig, icon: Shield },
        { id: 'reports', label: t.navReports, icon: BarChart3 },
        { id: 'audit_logs', label: t.navAuditLogs, icon: History },
        settingsItem
      ];
    }

    return [settingsItem];
  };

  const navItems = getNavItems();

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden transition-opacity"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 lg:top-20 h-screen lg:h-[calc(100vh-5rem)] z-50 lg:z-30 w-72 bg-white dark:bg-[#061B3A] border-r lg:border-r-0 border-l border-[#061B3A]/10 dark:border-[#D9A441]/25 shadow-lg dark:shadow-[8px_0_32px_rgba(2,10,24,0.65)] flex flex-col justify-between p-4 transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : (isRtl ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0')
        }`}
      >
        <div className="flex flex-col gap-4 overflow-y-auto flex-1 min-h-0 pr-0.5">
          <div className="flex items-center justify-between lg:hidden pb-3 border-b border-[#061B3A]/10 dark:border-[#D9A441]/25">
            <span className="text-xs font-extrabold text-[#061B3A] dark:text-white">
              {t.projectName}
            </span>
            <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854]">
              <X className="w-5 h-5 text-slate-400 hover:text-[#D9A441]" />
            </button>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#061B3A] to-[#0B2854] text-white border border-[#D9A441]/60 shadow-[0_10px_28px_rgba(6,27,58,0.22)]">
            <div className="text-[11px] font-bold text-[#D9A441] uppercase tracking-wider">
              {language === 'ar' ? 'الدور المصرح به' : 'Active Role'}
            </div>
            <div className="text-sm font-black mt-1 truncate text-white">
              {language === 'ar' ? (user.full_name_ar || user.full_name) : user.full_name}
            </div>
            <div className="inline-block mt-2.5 px-3 py-0.5 rounded-full text-[10px] font-black bg-[#D9A441] text-[#061B3A] shadow-sm">
              {getRoleDisplayName(user.role)}
            </div>
          </div>

          <nav className="flex flex-col gap-1.5 py-2">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (window.innerWidth < 1024) onClose();
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ${
                    isActive
                      ? 'nav-active-pill translate-x-1 rtl:-translate-x-1'
                      : item.highlight
                      ? 'bg-[#EAF1FA] dark:bg-[#0B2854] text-[#061B3A] dark:text-[#D9A441] hover:bg-[#EAF1FA]/80 border border-[#D9A441]/50 hover:shadow-[0_0_14px_rgba(217,164,65,0.22)]'
                      : 'text-[#0B2854] dark:text-[#EAF1FA]/85 hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854] hover:text-[#061B3A] dark:hover:text-white border border-transparent hover:border-[#D9A441]/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-[#D9A441]' : item.highlight ? 'text-[#D9A441]' : 'text-slate-400 dark:text-[#D9A441]/75'}`} />
                    <span>{item.label}</span>
                  </div>

                  {item.badge && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      isActive
                        ? 'bg-[#D9A441] text-[#061B3A] border-[#D9A441]'
                        : 'bg-[#EAF1FA] dark:bg-[#0B2854] text-[#061B3A] dark:text-[#D9A441] border-[#D9A441]/40'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#061B3A]/10 dark:border-[#D9A441]/25 text-center">
          <div className="text-[10px] font-bold text-[#061B3A]/70 dark:text-[#D9A441]">
            El Sewedy Electrometer Group
          </div>
          <div className="text-[9px] text-slate-500 dark:text-[#EAF1FA]/60">
            Applied Technology & Software School © 2026
          </div>
        </div>
      </aside>
    </>
  );
}
