import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Users, Search, Eye, Calendar, Timer, BookOpen, ShieldCheck, X
} from 'lucide-react';

export default function StaffDirectoryReadOnly() {
  const { user, token } = useAuth();
  const { language } = useLanguage();

  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Profile Inspection Modal (Strictly Read-Only)
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [staffSchedules, setStaffSchedules] = useState([]);
  const [staffPermissions, setStaffPermissions] = useState([]);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadDirectory = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/employees/directory', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStaff(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error loading staff directory:', err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const handleOpenProfile = async (emp) => {
    setSelectedStaff(emp);
    setStaffSchedules([]);
    setStaffPermissions([]);
    setProfileLoading(true);
    try {
      const [schRes, permRes] = await Promise.all([
        fetch(`/api/schedules?employee_user_id=${encodeURIComponent(emp.id)}`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`/api/employee-permissions?employee_user_id=${encodeURIComponent(emp.id)}`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);
      if (schRes.ok) {
        const sd = await schRes.json();
        setStaffSchedules(Array.isArray(sd.schedules) ? sd.schedules : []);
      }
      if (permRes.ok) {
        const pd = await permRes.json();
        setStaffPermissions(Array.isArray(pd) ? pd : []);
      }
    } catch (err) {
      console.error('Failed loading staff details:', err);
    } finally {
      setProfileLoading(false);
    }
  };

  const filteredStaff = staff.filter((emp) => {
    if (roleFilter === 'teachers' && !['Teacher', 'Class Teacher'].includes(emp.role)) return false;
    if (roleFilter === 'engineers' && emp.role !== 'Class Engineers') return false;
    if (roleFilter === 'admin_staff' && ['Teacher', 'Class Teacher', 'Class Engineers'].includes(emp.role)) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (emp.full_name && emp.full_name.toLowerCase().includes(q)) ||
      (emp.full_name_ar && emp.full_name_ar.includes(searchQuery.trim())) ||
      (emp.email && emp.email.toLowerCase().includes(q)) ||
      (emp.role && emp.role.toLowerCase().includes(q)) ||
      (emp.subject && emp.subject.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 animate-enter">
      {/* Header */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#D9A441]" />
            <span>
              {user?.role === 'School Principal'
                ? (language === 'ar' ? 'ملفات المعلمين والمهندسين والعاملين (للاطلاع فقط)' : 'Teachers, Engineers & Employee Profiles (Read-Only)')
                : (language === 'ar' ? 'دليل المعلمين والمهندسين والعاملين (شئون العاملين)' : 'Teachers, Engineers & Employee Directory (HR)')}
            </span>
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'استعراض الملفات الوظيفية وجداول الحصص وسجل الأذونات دون صلاحية تعديل أو إدارة كلمات المرور.'
              : 'Read-only directory showing profiles, schedules, and permission histories.'}
          </p>
        </div>

        <span className="px-3 py-1.5 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/35 text-[#061B3A] dark:text-[#D9A441] text-xs font-extrabold self-start sm:self-auto">
          {language === 'ar' ? 'وضع القراءة فقط' : 'Read-Only Access'}
        </span>
      </div>

      {/* Filters */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3 rtl:right-3 ltr:right-auto ltr:left-3 my-auto" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === 'ar' ? 'بحث بالاسم، البريد، الدور، أو المادة...' : 'Search by name, email, role, or subject...'}
            className="w-full h-10 pr-9 pl-9 rounded-xl input-futuristic"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', ar: 'الجميع', en: 'All' },
            { id: 'teachers', ar: 'المعلمون', en: 'Teachers' },
            { id: 'engineers', ar: 'المهندسون', en: 'Engineers' },
            { id: 'admin_staff', ar: 'الإداريون والأمن', en: 'Staff & Specialists' }
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRoleFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl font-bold ${
                roleFilter === f.id ? 'btn-theme-primary' : 'btn-theme-secondary'
              }`}
            >
              {language === 'ar' ? f.ar : f.en}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Table */}
      <div className="glass-panel rounded-3xl p-6 overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'جاري تحميل الدليل...' : 'Loading staff directory...'}
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا يوجد موظفون مطابقون لمعايير البحث' : 'No matching employee profiles found'}
          </div>
        ) : (
          <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
            <thead>
              <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                <th className="py-3 px-3">{language === 'ar' ? 'الاسم' : 'Name'}</th>
                <th className="py-3 px-3">{language === 'ar' ? 'الدور الوظيفي' : 'Role'}</th>
                <th className="py-3 px-3">{language === 'ar' ? 'المادة / القسم' : 'Subject / Dept'}</th>
                <th className="py-3 px-3">{language === 'ar' ? 'الفصول المخصصة' : 'Assigned Classes'}</th>
                <th className="py-3 px-3">{language === 'ar' ? 'البريد الإلكتروني' : 'Email'}</th>
                <th className="py-3 px-3">{language === 'ar' ? 'الهاتف' : 'Phone'}</th>
                <th className="py-3 px-3 text-center">{language === 'ar' ? 'الملف' : 'Profile'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
              {filteredStaff.map((emp) => (
                <tr key={emp.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                  <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? emp.full_name_ar : emp.full_name}
                  </td>
                  <td className="py-3 px-3 font-semibold text-[#0B2854] dark:text-[#D9A441]">{emp.role}</td>
                  <td className="py-3 px-3 text-[#334155] dark:text-[#CBD5E1]">{emp.subject || emp.department || '—'}</td>
                  <td className="py-3 px-3 font-mono text-[11px]">
                    {emp.assigned_classes?.length > 0
                      ? emp.assigned_classes.map((c) => c.class_code).join(', ')
                      : '—'}
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px]">{emp.email || '—'}</td>
                  <td className="py-3 px-3 font-mono text-[11px]">{emp.phone || '—'}</td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => handleOpenProfile(emp)}
                      className="px-3 py-1.5 rounded-lg btn-theme-secondary font-bold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#061B3A] dark:text-[#D9A441]" />
                      <span>{language === 'ar' ? 'عرض الملف' : 'View Profile'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Staff Profile & History Modal (Read-Only) */}
      {selectedStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 rounded-3xl space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
              <div>
                <h3 className="text-base font-black text-[#061B3A] dark:text-white">
                  {language === 'ar' ? selectedStaff.full_name_ar : selectedStaff.full_name}
                </h3>
                <div className="text-[#0B2854] dark:text-[#D9A441] font-bold">{selectedStaff.role}</div>
              </div>
              <button type="button" onClick={() => setSelectedStaff(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl glass-card">
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'البريد الإلكتروني:' : 'Email:'}</span>
                <div className="font-mono font-bold">{selectedStaff.email || '—'}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'رقم الهاتف:' : 'Phone:'}</span>
                <div className="font-mono font-bold">{selectedStaff.phone || '—'}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'المادة / القسم:' : 'Subject / Department:'}</span>
                <div className="font-bold">{selectedStaff.subject || selectedStaff.department || '—'}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'حالة الحساب:' : 'Account Status:'}</span>
                <div className="font-bold text-emerald-600 dark:text-emerald-400">{selectedStaff.account_status || 'active'}</div>
              </div>
            </div>

            {/* Staff Weekly Schedule (Read-Only) */}
            <div className="space-y-2">
              <h4 className="font-extrabold text-[#061B3A] dark:text-white flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? `الجدول الدراسي (${staffSchedules.length} حصة)` : `Schedule (${staffSchedules.length} sessions)`}</span>
              </h4>
              {profileLoading ? (
                <div className="text-[#94A3B8]">{language === 'ar' ? 'جاري التحميل...' : 'Loading...'}</div>
              ) : staffSchedules.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] text-[#64748B] dark:text-[#94A3B8]">
                  {language === 'ar' ? 'لا توجد حصص مسجلة لهذا الموظف حالياً' : 'No schedule slots recorded'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {staffSchedules.map((sch) => (
                    <div key={sch.id} className="p-3 rounded-xl glass-card flex items-center justify-between">
                      <div>
                        <div className="font-bold">{sch.day_of_week} • {sch.class_code}</div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{sch.subject} • {sch.room}</div>
                      </div>
                      <span className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{sch.start_time}-{sch.end_time}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Staff Permission History (Read-Only) */}
            <div className="space-y-2">
              <h4 className="font-extrabold text-[#061B3A] dark:text-white flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? `سجل أذونات الموظف (${staffPermissions.length})` : `Employee Permission History (${staffPermissions.length})`}</span>
              </h4>
              {profileLoading ? (
                <div className="text-[#94A3B8]">{language === 'ar' ? 'جاري التحميل...' : 'Loading...'}</div>
              ) : staffPermissions.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] text-[#64748B] dark:text-[#94A3B8]">
                  {language === 'ar' ? 'لا توجد أذونات مسجلة لهذا الموظف' : 'No employee permissions recorded'}
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {staffPermissions.map((ep) => (
                    <div key={ep.id} className="p-3 rounded-xl glass-card flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{ep.request_number} • {ep.request_date}</div>
                        <div className="text-[11px]">{ep.reason} ({ep.departure_time} → {ep.expected_return_time}, {ep.duration_minutes}m)</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full font-bold bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441]">{ep.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#D9A441]/25">
              <button type="button" onClick={() => setSelectedStaff(null)} className="px-4 py-2 rounded-xl btn-theme-primary font-bold">
                {language === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
