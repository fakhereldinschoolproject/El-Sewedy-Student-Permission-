import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Bell, Calendar, Timer, BookOpen, CheckCircle2, Info, Briefcase, Users, Palette } from 'lucide-react';
import EmployeePermissionsSection from '../components/EmployeePermissionsSection';
import EmployeeScheduleSection from '../components/EmployeeScheduleSection';
import OfficialActivityPermissionsManager from '../components/OfficialActivityPermissionsManager';
import ActivityRotationManager from '../components/ActivityRotationManager';

export default function TeacherDashboard({ activeTab = 'dashboard', setActiveTab }) {
  const { user, token, notifications, assignedClasses = [] } = useAuth();
  const { language } = useLanguage();
  const [schedulesCount, setSchedulesCount] = useState(0);
  const isActivityTeacher = ['Drama', 'Art', 'Music'].includes(user?.subject);

  useEffect(() => {
    async function loadCount() {
      try {
        const res = await fetch('/api/schedules/my', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setSchedulesCount((data.schedules || []).length);
        }
      } catch (_) {}
    }
    loadCount();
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

  if (activeTab === 'activities_rotation') {
    return <ActivityRotationManager />;
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Teacher Header Card */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#0B2854]/10 dark:border-[#D9A441]/25">
        <div className="flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 shadow-md">
            <BookOpen className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white">
              {language === 'ar' ? `مرحباً، ${user?.full_name_ar || user?.full_name}` : `Welcome, ${user?.full_name}`}
            </h1>
            <p className="text-xs font-medium text-[#5A677D] dark:text-[#CBD5E1] mt-0.5">
              {language === 'ar' ? 'بوابة المعلم — إدارة الجدول الدراسي والأذونات والتنبيهات المرتبطة بالحصص' : 'Teacher Portal — Personal Schedule, Permissions & Class-Matched Alerts'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {user?.subject && (
                <span className="inline-block px-3 py-0.5 rounded-full text-[11px] font-bold bg-[#EAF1FA] dark:bg-[#061B3A] text-[#061B3A] dark:text-[#D9A441] border border-[#0B2854]/20 dark:border-[#D9A441]/35">
                  {language === 'ar' ? `المادة: ${user.subject}` : `Subject: ${user.subject}`}
                </span>
              )}
              {assignedClasses.length > 0 && (
                <span className="inline-block px-3 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  {language === 'ar'
                    ? `مسؤول فصول: ${assignedClasses.map((c) => c.code).join(', ')}`
                    : `Assigned Classes: ${assignedClasses.map((c) => c.code).join(', ')}`}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {setActiveTab && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('my_schedule')}
                className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-extrabold flex items-center gap-1.5"
              >
                <Calendar className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? `جدولي (${schedulesCount})` : `My Schedule (${schedulesCount})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('my_permissions')}
                className="px-4 py-2.5 rounded-xl btn-theme-primary text-xs font-extrabold flex items-center gap-1.5"
              >
                <Timer className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? 'أذوناتي الشهرية' : 'My Permissions'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('official_activities')}
                className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-extrabold flex items-center gap-1.5"
              >
                <Briefcase className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? 'الأنشطة الرسمية' : 'Official Activities'}</span>
              </button>
              {assignedClasses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('permissions')}
                  className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4 text-[#D9A441]" />
                  <span>{language === 'ar' ? 'أذونات الفصول' : 'Class Requests'}</span>
                </button>
              )}
              {(isActivityTeacher || assignedClasses.length > 0) && (
                <button
                  type="button"
                  onClick={() => setActiveTab('activities_rotation')}
                  className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Palette className="w-4 h-4 text-[#D9A441]" />
                  <span>{language === 'ar' ? 'تبديل الأنشطة' : 'Activities Rotation'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Policy Info */}
      <div className="p-4 rounded-2xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/35 text-[#061B3A] dark:text-[#EAF1FA] text-xs flex items-start gap-2.5">
        <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#D9A441]" />
        <p className="font-semibold">
          {language === 'ar'
            ? 'تصل إليك إشعارات خروج الطلاب تلقائياً فقط عندما يتطابق وقت وتاريخ إذن الطالب مع إحدى الحصص المسجلة في جدولك الدراسي.'
            : 'Student exit alerts are delivered automatically only when a student permission time overlaps one of your scheduled classes.'}
        </p>
      </div>

      {/* Notifications Feed */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
          <h2 className="text-sm sm:text-base font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#D9A441]" />
            <span>{language === 'ar' ? 'إشعاراتي المرتبطة بالحصص والأنشطة' : 'Schedule & Activity Notifications'}</span>
          </h2>
          <span className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
            {notifications.length}
          </span>
        </div>

        {notifications.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا توجد إشعارات مسجلة حالياً' : 'No notifications received yet'}
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div key={n.id} className="p-4 rounded-2xl glass-card space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#061B3A] dark:text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#D9A441]" />
                    <span>{language === 'ar' ? n.title_ar : n.title}</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                    {n.created_at ? new Date(n.created_at).toLocaleString() : ''}
                  </span>
                </div>
                <p className="text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  {language === 'ar' ? n.message_ar : n.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
