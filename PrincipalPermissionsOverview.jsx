import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Search, Eye, Calendar, Clock, ShieldCheck, CheckCircle2,
  XCircle, Filter, RefreshCw, Briefcase, Users, FileText, X
} from 'lucide-react';

export default function PrincipalPermissionsOverview({ onNavigateTab }) {
  const { token } = useAuth();
  const { language } = useLanguage();

  const [audience, setAudience] = useState('all'); // 'all' | 'students' | 'teachers' | 'engineers' | 'employees'
  const [status, setStatus] = useState('all'); // 'all' | 'Pending' | 'Approved' | 'Rejected'
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        audience,
        status,
        date: dateFilter,
        month: monthFilter,
        query: searchQuery.trim()
      });
      const res = await fetch(`/api/principal/permissions-overview?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRecords(Array.isArray(data.records) ? data.records : []);
      }
    } catch (err) {
      console.error('Failed to load permissions overview:', err);
    } finally {
      setLoading(false);
    }
  }, [audience, status, dateFilter, monthFilter, searchQuery, token]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const getPermissionTypeLabel = (type) => {
    if (type === 'student_permission') return language === 'ar' ? 'إذن خروج طالب' : 'Student Exit';
    if (type === 'employee_permission') return language === 'ar' ? 'إذن موظف شهري' : 'Employee Leave';
    if (type === 'official_activity') return language === 'ar' ? 'نشاط مدرسي رسمي' : 'Official Activity';
    return type;
  };

  const getStatusBadgeClass = (st) => {
    if (['Approved', 'Used'].includes(st)) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    if (st === 'Rejected') return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    if (st === 'Cancelled') return 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30';
    return 'bg-[#D9A441]/15 text-[#9A6E1B] dark:text-[#D9A441] border-[#D9A441]/35';
  };

  const getReviewTabForType = (type) => {
    if (type === 'employee_permission') return 'employee_permissions';
    if (type === 'official_activity') return 'official_activities';
    return 'permissions';
  };

  return (
    <div className="space-y-6 animate-enter">
      {/* Header Banner */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#D9A441]" />
            <span>{language === 'ar' ? 'متابعة الأذونات الشاملة (Permissions Overview)' : 'Permissions Overview – متابعة الأذونات'}</span>
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'مراقبة مركزية لجميع أذونات الطلاب والمعلمين والمهندسين والعاملين والأنشطة الرسمية مع حالة الاعتماد والأمن.'
              : 'Centralized real-time monitoring of student, teacher, engineer, employee, and official activity permissions.'}
          </p>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          className="px-4 py-2 rounded-xl btn-theme-secondary text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#061B3A] dark:text-[#D9A441] ${loading ? 'animate-spin' : ''}`} />
          <span>{language === 'ar' ? 'تحديث البيانات' : 'Refresh'}</span>
        </button>
      </div>

      {/* Filters Panel */}
      <div className="glass-panel rounded-3xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', ar: 'الجميع', en: 'All' },
            { id: 'students', ar: 'الطلاب', en: 'Students' },
            { id: 'teachers', ar: 'المعلمون', en: 'Teachers' },
            { id: 'engineers', ar: 'المهندسون', en: 'Engineers' },
            { id: 'employees', ar: 'العاملون', en: 'Employees' }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAudience(item.id)}
              className={`px-3.5 py-1.5 rounded-xl font-bold transition-all ${
                audience === item.id ? 'btn-theme-primary' : 'btn-theme-secondary'
              }`}
            >
              {language === 'ar' ? item.ar : item.en}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3 rtl:right-3 ltr:right-auto ltr:left-3 my-auto" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={language === 'ar' ? 'بحث بالاسم، رقم الطلب، الفصل أو السبب...' : 'Search name, permit #, class, or reason...'}
              className="w-full h-10 pr-9 pl-9 rounded-xl input-futuristic font-medium"
            />
          </div>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-10 px-3 rounded-xl input-futuristic font-bold"
          >
            <option value="all">{language === 'ar' ? 'كل الحالات' : 'All Statuses'}</option>
            <option value="Pending">{language === 'ar' ? 'قيد المراجعة' : 'Pending'}</option>
            <option value="Approved">{language === 'ar' ? 'معتمد' : 'Approved'}</option>
            <option value="Rejected">{language === 'ar' ? 'مرفوض' : 'Rejected'}</option>
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label={language === 'ar' ? 'تصفية بالتاريخ' : 'Filter by Date'}
            className="h-10 px-3 rounded-xl input-futuristic font-mono"
          />

          <div className="flex items-center gap-2">
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label={language === 'ar' ? 'تصفية بالشهر' : 'Filter by Month'}
              className="flex-1 h-10 px-3 rounded-xl input-futuristic font-mono"
            />
            {(dateFilter || monthFilter || searchQuery || status !== 'all' || audience !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setAudience('all');
                  setStatus('all');
                  setDateFilter('');
                  setMonthFilter('');
                  setSearchQuery('');
                }}
                className="h-10 px-3 rounded-xl btn-theme-secondary font-bold text-rose-600 dark:text-rose-400"
                title={language === 'ar' ? 'إعادة ضبط' : 'Reset'}
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Unified Permissions Monitoring Table */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
          <div className="text-xs font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#D9A441]" />
            <span>
              {language === 'ar' ? `السجلات المطابقة: ${records.length}` : `Matching Records: ${records.length}`}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'جاري تحميل متابعة الأذونات...' : 'Loading permissions overview...'}
          </div>
        ) : records.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا توجد أذونات مسجلة مطابقة لمعايير البحث الحالية' : 'No permissions recorded matching selected filters'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
            <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                  <th className="py-3 px-3">{language === 'ar' ? 'مقدم الطلب / الاسم' : 'Requester'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الدور والفصل/القسم' : 'Role & Class/Dept'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'نوع الإذن' : 'Type'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'التاريخ والوقت والمدة' : 'Schedule & Duration'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'السبب' : 'Reason'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الحالة / HR / شئون الطلاب' : 'Approval & HR / SA Status'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'إشعار الأمن' : 'Security'}</th>
                  <th className="py-3 px-3 text-center">{language === 'ar' ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
                {records.map((r) => (
                  <tr key={`${r.permission_type}_${r.id}`} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#061B3A] dark:text-white">
                        {language === 'ar' ? r.person_name_ar : r.person_name}
                      </div>
                      <div className="text-[10px] font-mono text-[#0B2854] dark:text-[#D9A441]">{r.request_number}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#061B3A] dark:text-white">{r.person_role}</div>
                      <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{r.class_or_department}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] text-[10px] font-bold">
                        {getPermissionTypeLabel(r.permission_type)}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono font-bold text-[#061B3A] dark:text-white">{r.request_date}</div>
                      <div className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                        {r.departure_time} → {r.expected_return_time}
                        {r.duration_minutes ? ` (${r.duration_minutes}m)` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-[180px] truncate" title={language === 'ar' ? r.reason_ar : r.reason}>
                      {language === 'ar' ? (r.reason_ar || r.reason) : r.reason}
                    </td>
                    <td className="py-3 px-3 space-y-1">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${getStatusBadgeClass(r.status)}`}>
                        {r.status}
                      </span>
                      {r.hr_status && r.hr_status !== 'N/A' && (
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          HR: <strong className="text-[#061B3A] dark:text-white">{r.hr_status}</strong>
                        </div>
                      )}
                      {r.student_affairs_info && (
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          SA: <strong className="text-[#061B3A] dark:text-white">{r.student_affairs_info}</strong>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {r.security_notified ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          {language === 'ar' ? 'تم إخطار الأمن' : 'Notified'}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#94A3B8]">
                          {language === 'ar' ? 'غير مُخطر بعد' : 'Not Yet'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(r)}
                          className="px-2.5 py-1.5 rounded-lg btn-theme-secondary font-bold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#061B3A] dark:text-[#D9A441]" />
                          <span>{language === 'ar' ? 'عرض' : 'View'}</span>
                        </button>
                        {onNavigateTab && ['Pending', 'Pending HR', 'Pending Principal'].includes(r.status) && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(getReviewTabForType(r.permission_type))}
                            className="px-2.5 py-1.5 rounded-lg btn-theme-primary font-bold"
                          >
                            {language === 'ar' ? 'مراجعة' : 'Review'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Details Modal (Read-Only + Redirect to Stage Workflow) */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-lg w-full p-6 rounded-3xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
              <div>
                <h3 className="text-sm font-black text-[#061B3A] dark:text-white">
                  {language === 'ar' ? 'تفاصيل الإذن والموقف التنفيذي' : 'Permission Details & Workflow Status'}
                </h3>
                <div className="font-mono text-[#0B2854] dark:text-[#D9A441] font-bold">{selectedRecord.request_number}</div>
              </div>
              <button type="button" onClick={() => setSelectedRecord(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl glass-card">
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الاسم:' : 'Person:'}</span>
                <div className="font-bold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? selectedRecord.person_name_ar : selectedRecord.person_name}
                </div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الدور / القسم:' : 'Role / Dept:'}</span>
                <div className="font-bold">{selectedRecord.person_role} • {selectedRecord.class_or_department}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'التاريخ:' : 'Date:'}</span>
                <div className="font-mono font-bold">{selectedRecord.request_date}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'التوقيت والمدة:' : 'Timing:'}</span>
                <div className="font-mono font-bold">
                  {selectedRecord.departure_time} → {selectedRecord.expected_return_time}
                  {selectedRecord.duration_minutes ? ` (${selectedRecord.duration_minutes}m)` : ''}
                </div>
              </div>
              <div className="col-span-2">
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السبب:' : 'Reason:'}</span>
                <div className="font-bold text-[#061B3A] dark:text-white mt-0.5">
                  {language === 'ar' ? (selectedRecord.reason_ar || selectedRecord.reason) : selectedRecord.reason}
                </div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'حالة HR:' : 'HR Status:'}</span>
                <div className="font-bold">{selectedRecord.hr_status || 'N/A'} {selectedRecord.hr_name ? `(${selectedRecord.hr_name})` : ''}</div>
                {selectedRecord.hr_comments && <div className="text-[10px] italic mt-0.5">"{selectedRecord.hr_comments}"</div>}
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'معلومات شئون الطلاب:' : 'Student Affairs Info:'}</span>
                <div className="font-bold">{selectedRecord.student_affairs_info || '—'} ({selectedRecord.student_affairs_status || 'N/A'})</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'إشعار أمن البوابة:' : 'Security Notified:'}</span>
                <div className="font-bold">{selectedRecord.security_notified ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No')}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'حالة الموافقة الحالية:' : 'Current Status:'}</span>
                <div className="font-extrabold text-[#0B2854] dark:text-[#D9A441]">{selectedRecord.status}</div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {onNavigateTab && ['Pending', 'Pending HR', 'Pending Principal'].includes(selectedRecord.status) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = getReviewTabForType(selectedRecord.permission_type);
                    setSelectedRecord(null);
                    onNavigateTab(target);
                  }}
                  className="px-4 py-2 rounded-xl btn-theme-primary font-bold"
                >
                  {language === 'ar' ? 'الانتقال لمسار الاعتماد' : 'Open Approval Queue'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 rounded-xl btn-theme-secondary font-bold"
              >
                {language === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
