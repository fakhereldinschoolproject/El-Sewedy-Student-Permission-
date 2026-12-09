import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Bell, FileText, CheckCircle2, Clock, XCircle, Info,
  Laptop, Cpu, Sparkles, User, Calendar
} from 'lucide-react';
import ApprovalTimeline from '../components/ApprovalTimeline';
import EmployeePermissionsSection from '../components/EmployeePermissionsSection';
import EmployeeScheduleSection from '../components/EmployeeScheduleSection';
import OfficialActivityPermissionsManager from '../components/OfficialActivityPermissionsManager';

export default function EngineersDashboard({ activeTab = 'dashboard' }) {
  const { user, token, assignedClasses, notifications } = useAuth();
  const { language, t } = useLanguage();

  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const res = await fetch('/api/permissions', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          setPermissions(await res.json());
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [token]);

  if (activeTab === 'my_permissions') {
    return <EmployeePermissionsSection />;
  }

  if (activeTab === 'my_schedule') {
    return <EmployeeScheduleSection />;
  }

  if (activeTab === 'official_activities') {
    return <OfficialActivityPermissionsManager mode="employee" />;
  }

  return (
    <div className="space-y-6 animate-enter">
      
      {/* Header Banner */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 relative overflow-hidden border border-[#0B2854]/10 dark:border-[#D9A441]/25">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 flex items-center justify-center shadow-lg">
              <Laptop className="w-8 h-8" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 mb-1">
                <Sparkles className="w-3 h-3" />
                <span>{language === 'ar' ? 'بوابة المهندسين والورش التكنولوجية' : 'Engineers & Workshop Portal'}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
                {language === 'ar' ? user.full_name_ar : user.full_name}
              </h1>
              <p className="text-xs text-[#5A677D] dark:text-[#CBD5E1] mt-0.5">
                {language === 'ar'
                  ? 'مركز الإشعارات والمتابعة التلقائية لطلبات أذونات خروج الطلاب'
                  : 'Automated notification center and tracking for student exit permissions'}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#E2E8F0] text-xs font-bold max-w-xs text-center">
            <Info className="w-4 h-4 mx-auto mb-1 text-[#D9A441]" />
            <span>
              {language === 'ar'
                ? 'تنبيه نظامي: صلاحية المهندسين مخصصة للاطلاع والمتابعة، بينما تقتصر سلطة الاعتماد على معلم الفصل والأخصائيين.'
                : 'System Notice: Access is informational for engineering schedules. Approval authority is reserved for the Class Teacher and specialists.'}
            </span>
          </div>
        </div>
      </div>

      {/* Permissions Feed */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
        <div className="border-b border-[#D9A441]/30 pb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'إشعارات أذونات الخروج لفصولي المخصصة' : 'Class Permissions Tracking Feed'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'تصل الإشعارات آلياً فور رفع المدرسة لطلب إذن خروج الطالب' : 'Real-time notifications received upon school request submission'}
            </p>
          </div>

          <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40">
            {permissions.length} {language === 'ar' ? 'طلب مسجل' : 'requests'}
          </span>
        </div>

        {permissions.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا توجد أذونات خروج مسجلة حالياً لطلاب الفصول المخصصة لك' : 'No current exit permissions for your assigned classes'}
          </div>
        ) : (
          <div className="space-y-4">
            {permissions.map(p => (
              <div
                key={p.id}
                className="p-5 rounded-2xl glass-card space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#0B2854]/12 dark:border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/50 overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {p.student_photo ? (
                        <img
                          src={p.student_photo}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-6 h-6 text-[#061B3A] dark:text-[#D9A441]" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#061B3A] dark:text-white">
                        {language === 'ar' ? p.student_name_ar : p.student_name}
                      </div>
                      <div className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono">
                        {p.request_number} • {p.student_code} (فصل {p.class_code})
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441]">
                      {language === 'ar' ? 'اطلاع ومتابعة' : 'Informational Only'}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                        p.status === 'Approved'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : p.status === 'Used'
                          ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                          : p.status === 'Rejected'
                          ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#F5F7FB] dark:bg-[#061B3A]/70 p-3 rounded-xl border border-[#0B2854]/12 dark:border-[#D9A441]/20">
                  <div>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السبب: ' : 'Reason: '}</span>
                    <span className="font-bold text-[#061B3A] dark:text-white">{language === 'ar' ? p.reason_ar || p.reason : p.reason}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'تاريخ ووقت الخروج: ' : 'Exit Time: '}</span>
                    <span className="font-bold text-[#0B2854] dark:text-[#D9A441]">{p.exit_date} ({p.exit_time})</span>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'رافع الطلب: ' : 'Submitted by: '}</span>
                    <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{p.submitted_by_name}</span>
                  </div>
                </div>

                <ApprovalTimeline approvals={p.approvals} requestStatus={p.status} />
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
