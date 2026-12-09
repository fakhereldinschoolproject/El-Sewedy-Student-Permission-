import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Users, GraduationCap, FileText, CheckCircle2, Clock, XCircle,
  ShieldCheck, Briefcase, Calendar, Timer, Laptop, BookOpen,
  BarChart3, ArrowUpRight, Filter
} from 'lucide-react';
import EmployeePermissionsReviewPanel from '../components/EmployeePermissionsReviewPanel';
import OfficialActivityPermissionsManager from '../components/OfficialActivityPermissionsManager';
import PrincipalPermissionsOverview from '../components/PrincipalPermissionsOverview';
import StaffDirectoryReadOnly from '../components/StaffDirectoryReadOnly';
import StudentAffairsDashboard from './StudentAffairsDashboard';
import StudentRecords from './StudentRecords';
import SchoolManagement from './SchoolManagement';
import EmployeeScheduleSection from '../components/EmployeeScheduleSection';
import ReportsPage from './ReportsPage';

export default function PrincipalDashboard({ activeTab = 'dashboard', setActiveTab }) {
  const { user, token } = useAuth();
  const { language } = useLanguage();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activeTab !== 'dashboard') return;
    let active = true;
    async function loadStats() {
      try {
        setLoading(true);
        const res = await fetch('/api/stats/dashboard', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok && active) {
          setStats(await res.json());
        }
      } catch (err) {
        console.error('Failed loading principal dashboard stats:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadStats();
    return () => { active = false; };
  }, [activeTab, token]);

  if (activeTab === 'permissions_overview') {
    return <PrincipalPermissionsOverview onNavigateTab={setActiveTab} />;
  }

  if (activeTab === 'employee_permissions') {
    return <EmployeePermissionsReviewPanel stageMode="principal" />;
  }

  if (activeTab === 'official_activities') {
    return <OfficialActivityPermissionsManager mode="principal" />;
  }

  if (activeTab === 'permissions') {
    return <StudentAffairsDashboard activeTab="requests" />;
  }

  if (activeTab === 'employees') {
    return <StaffDirectoryReadOnly />;
  }

  if (activeTab === 'students') {
    return <StudentRecords />;
  }

  if (activeTab === 'school_management' || activeTab === 'classes') {
    return <SchoolManagement />;
  }

  if (activeTab === 'schedules') {
    return <EmployeeScheduleSection adminMode readOnly />;
  }

  if (activeTab === 'reports') {
    return <ReportsPage />;
  }

  if (loading || !stats) {
    return (
      <div className="py-20 text-center space-y-3">
        <div className="w-12 h-12 border-4 border-[#061B3A] dark:border-[#D9A441] border-t-transparent rounded-full animate-spin mx-auto shadow-md"></div>
        <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
          {language === 'ar' ? 'جاري تحميل لوحة مدير المدرسة...' : 'Loading School Principal Dashboard...'}
        </div>
      </div>
    );
  }

  const m = stats.metrics || {};

  return (
    <div className="space-y-6 animate-enter">
      {/* Executive Header Banner */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{language === 'ar' ? 'لوحة مدير المدرسة – متابعة واعتماد' : 'School Principal Portal – Oversight & Approvals'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            {language === 'ar' ? `مرحباً، ${user?.full_name_ar || user?.full_name}` : `Welcome, ${user?.full_name}`}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'إشراف شامل على الطلاب والمعلمين والمهندسين وأذونات المدرسة والاعتمادات المسندة لمدير المدرسة.'
              : 'Comprehensive read-only school visibility and authorized approval management.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {setActiveTab && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('permissions_overview')}
                className="px-4 py-2.5 rounded-xl btn-theme-primary text-xs font-extrabold flex items-center gap-1.5"
              >
                <Filter className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? 'متابعة الأذونات' : 'Permissions Overview'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('employee_permissions')}
                className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-extrabold flex items-center gap-1.5"
              >
                <Timer className="w-4 h-4 text-[#D9A441]" />
                <span>
                  {language === 'ar'
                    ? `بانتظار اعتمادك (${m.employeePermissionsPendingPrincipal ?? 0})`
                    : `Pending Your Approval (${m.employeePermissionsPendingPrincipal ?? 0})`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Section 3.1 School Population & Workforce Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-[#061B3A] dark:border-t-[#D9A441]">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{language === 'ar' ? 'الطلاب المسجلون' : 'Registered Students'}</span>
            <GraduationCap className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalStudents ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? `طالب قدّم إذناً: ${m.distinctStudentsRequested ?? 0}`
              : `Requested leave: ${m.distinctStudentsRequested ?? 0}`}
          </div>
        </div>

        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-emerald-600">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{language === 'ar' ? 'إجمالي المعلمين' : 'Total Teachers'}</span>
            <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalTeachers ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-1">{language === 'ar' ? 'معلمو المواد والفصول' : 'Subject & Class Teachers'}</div>
        </div>

        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-[#0B2854] dark:border-t-[#D9A441]">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{language === 'ar' ? 'إجمالي المهندسين' : 'Total Engineers'}</span>
            <Laptop className="w-4 h-4 text-[#0B2854] dark:text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalEngineers ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-1">{language === 'ar' ? 'مهندسو الفصول والورش' : 'Class & Workshop Engineers'}</div>
        </div>

        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-[#D9A441]">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{language === 'ar' ? 'إجمالي العاملين' : 'Total Employees'}</span>
            <Users className="w-4 h-4 text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalEmployees ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? `موظف قدّم إذناً: ${m.distinctEmployeesRequested ?? 0}`
              : `Requested leave: ${m.distinctEmployeesRequested ?? 0}`}
          </div>
        </div>
      </div>

      {/* Permissions Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'أذونات الطلاب' : 'Student Permissions'}
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalRequests ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === 'ar' ? `خروج اليوم: ${m.exitedToday ?? 0}` : `Exits today: ${m.exitedToday ?? 0}`}
          </div>
        </div>

        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'أذونات العاملين' : 'Employee Permissions'}
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.employeePermissionsTotal ?? 0}</div>
          <div className="text-[10px] text-[#9A6E1B] dark:text-[#D9A441] font-bold mt-0.5">
            {language === 'ar' ? `بانتظار المدير: ${m.employeePermissionsPendingPrincipal ?? 0}` : `Awaiting Principal: ${m.employeePermissionsPendingPrincipal ?? 0}`}
          </div>
        </div>

        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'إجمالي المعتمدة' : 'Total Approved'}
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{m.combinedApproved ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === 'ar' ? `طلاب ${m.approvedRequests ?? 0} • موظفون ${m.employeePermissionsApproved ?? 0}` : `Std ${m.approvedRequests ?? 0} • Emp ${m.employeePermissionsApproved ?? 0}`}
          </div>
        </div>

        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'إجمالي المرفوضة' : 'Total Rejected'}
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{m.combinedRejected ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === 'ar' ? `طلاب ${m.rejectedRequests ?? 0} • موظفون ${m.employeePermissionsRejected ?? 0}` : `Std ${m.rejectedRequests ?? 0} • Emp ${m.employeePermissionsRejected ?? 0}`}
          </div>
        </div>

        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'إجمالي قيد الانتظار' : 'Total Pending'}
          </div>
          <div className="text-2xl font-black text-[#D9A441]">{m.combinedPending ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === 'ar' ? `أنشطة رسمية معلقة: ${m.officialActivitiesPendingPrincipal ?? 0}` : `Activities pending: ${m.officialActivitiesPendingPrincipal ?? 0}`}
          </div>
        </div>
      </div>

      {/* School Activity Reports & Quick Navigation Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-panel rounded-3xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'الأنشطة والرحلات الرسمية' : 'Official School Activities'}
            </div>
            <div className="text-xl font-black text-[#061B3A] dark:text-white mt-1">{m.officialActivitiesTotal ?? 0}</div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
              {language === 'ar' ? `معتمد: ${m.officialActivitiesApproved ?? 0}` : `Approved: ${m.officialActivitiesApproved ?? 0}`}
            </div>
          </div>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('official_activities')}
              className="px-3.5 py-2 rounded-xl btn-theme-secondary text-xs font-bold flex items-center gap-1"
            >
              <span>{language === 'ar' ? 'فتح' : 'Open'}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#D9A441]" />
            </button>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'جداول الحصص المسجلة' : 'Recorded Staff Schedules'}
            </div>
            <div className="text-xl font-black text-[#061B3A] dark:text-white mt-1">{m.schedulesCount ?? 0}</div>
            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? `${m.totalClasses ?? 11} فصلاً • ${m.totalBatches ?? 3} دفعات` : `${m.totalClasses ?? 11} Classes • ${m.totalBatches ?? 3} Batches`}
            </div>
          </div>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('schedules')}
              className="px-3.5 py-2 rounded-xl btn-theme-secondary text-xs font-bold flex items-center gap-1"
            >
              <span>{language === 'ar' ? 'عرض' : 'View'}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#D9A441]" />
            </button>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'تقارير النشاط المدرسي' : 'School Activity Reports'}
            </div>
            <div className="text-sm font-black text-[#061B3A] dark:text-white mt-1">
              {language === 'ar' ? 'تقارير الطلاب والعاملين' : 'Students & Staff Reports'}
            </div>
            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Excel • PDF • Print</div>
          </div>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="px-3.5 py-2 rounded-xl btn-theme-primary text-xs font-bold flex items-center gap-1"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'التقارير' : 'Reports'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Recent Student & Employee Activity Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Student Exit Requests */}
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
            <h2 className="text-sm sm:text-base font-extrabold text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'أحدث طلبات أذونات الطلاب' : 'Recent Student Permission Requests'}
            </h2>
            {setActiveTab && (
              <button type="button" onClick={() => setActiveTab('permissions')} className="text-xs font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline">
                {language === 'ar' ? 'مراجعة الكل' : 'Review All'}
              </button>
            )}
          </div>
          {(stats.recentRequests || []).length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لا توجد طلبات أذونات طلاب مسجلة حالياً' : 'No student permission requests recorded yet'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {(stats.recentRequests || []).map((r) => (
                <div key={r.id} className="p-3.5 rounded-2xl glass-card flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#061B3A] dark:text-white truncate">
                      {language === 'ar' ? r.student_name_ar : r.student_name} ({r.class_code})
                    </div>
                    <div className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">{r.request_number} • {r.exit_date} {r.exit_time}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] border border-[#0B2854]/15 dark:border-[#D9A441]/30 flex-shrink-0">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Employee Permission Requests */}
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
            <h2 className="text-sm sm:text-base font-extrabold text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'أحدث طلبات أذونات العاملين' : 'Recent Employee Permission Requests'}
            </h2>
            {setActiveTab && (
              <button type="button" onClick={() => setActiveTab('employee_permissions')} className="text-xs font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline">
                {language === 'ar' ? 'مراجعة الكل' : 'Review All'}
              </button>
            )}
          </div>
          {(stats.recentEmployeeRequests || []).length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لا توجد طلبات أذونات عاملين مسجلة حالياً' : 'No employee permission requests recorded yet'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {(stats.recentEmployeeRequests || []).map((ep) => (
                <div key={ep.id} className="p-3.5 rounded-2xl glass-card flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#061B3A] dark:text-white truncate">
                      {language === 'ar' ? ep.employee_name_ar : ep.employee_name} ({ep.employee_role})
                    </div>
                    <div className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {ep.request_number} • {ep.request_date} ({ep.departure_time} → {ep.expected_return_time})
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] border border-[#0B2854]/15 dark:border-[#D9A441]/30 flex-shrink-0">
                    {ep.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
