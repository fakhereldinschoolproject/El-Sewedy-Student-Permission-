import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  FileSpreadsheet, Printer, Download
} from 'lucide-react';
import { exportToExcel, exportToPDF } from '../utils/exportUtils';

export default function ReportsPage() {
  const { user, token, assignedClasses = [] } = useAuth();
  const { language, t } = useLanguage();

  const isHR = user?.role === 'Human Resources';
  const canViewStaffReports = ['Super Admin', 'School Principal', 'Human Resources'].includes(user?.role);
  const canViewStudentReports = user?.role !== 'Human Resources';

  const [reportCategory, setReportCategory] = useState(() => (isHR ? 'staff_permissions' : 'student_exits'));
  const [reportType, setReportType] = useState('all'); // 'all', 'exits_only'
  const [batchId, setBatchId] = useState('');
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [staffScope, setStaffScope] = useState('all'); // 'all' | 'employee_permissions' | 'official_activities'
  const [monthFilter, setMonthFilter] = useState('');

  const [classes, setClasses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [reportData, setReportData] = useState([]);
  const [staffReport, setStaffReport] = useState({ employeePermissions: [], officialActivities: [] });
  const [loading, setLoading] = useState(false);

  const assignedClassKey = (assignedClasses || []).map(c => c.id).join(',');

  useEffect(() => {
    if (!canViewStudentReports) return;
    fetch('/api/batches', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => (res.ok ? res.json() : []))
      .then(d => {
        if (!Array.isArray(d)) return;
        const isTeacher = user?.role === 'Class Teacher' || user?.role === 'Teacher';
        const allowedIds = new Set((assignedClasses || []).map(c => c.id));
        const scopedBatches = isTeacher
          ? d.map(b => ({
              ...b,
              classes: (b.classes || []).filter(c => allowedIds.has(c.id))
            })).filter(b => b.classes.length > 0)
          : d;
        setBatches(scopedBatches);
        setClasses(scopedBatches.flatMap(b => b.classes || []));
      })
      .catch(console.error);
  }, [token, user?.role, assignedClassKey, canViewStudentReports]);

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      if (reportCategory === 'staff_permissions' && canViewStaffReports) {
        const params = new URLSearchParams({
          scope: staffScope,
          status,
          from_date: fromDate,
          to_date: toDate,
          month: monthFilter
        });
        const res = await fetch(`/api/reports/staff?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const d = await res.json();
          setStaffReport({
            employeePermissions: Array.isArray(d.employeePermissions) ? d.employeePermissions : [],
            officialActivities: Array.isArray(d.officialActivities) ? d.officialActivities : []
          });
        }
      } else if (canViewStudentReports) {
        const params = new URLSearchParams({
          report_type: reportType,
          batch_id: batchId,
          class_id: classId,
          status,
          from_date: fromDate,
          to_date: toDate
        });
        const res = await fetch(`/api/reports/query?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const d = await res.json();
          setReportData(d.records || []);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [reportCategory, canViewStaffReports, canViewStudentReports, staffScope, status, fromDate, toDate, monthFilter, reportType, batchId, classId, token]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const staffExportRows = reportCategory === 'staff_permissions'
    ? [
        ...staffReport.employeePermissions.map((ep) => ({
          request_number: ep.request_number,
          type: 'Employee Monthly Permission',
          name: ep.employee_name_ar || ep.employee_name,
          role: ep.employee_role,
          date: ep.request_date,
          time: `${ep.departure_time} - ${ep.expected_return_time}`,
          duration: `${ep.duration_minutes}m`,
          status: ep.status,
          hr_status: ep.hr_status,
          principal_status: ep.principal_status
        })),
        ...staffReport.officialActivities.map((act) => ({
          request_number: act.request_number,
          type: `Official Activity (${act.activity_category})`,
          name: act.employee_name_ar || act.employee_name,
          role: act.employee_role,
          date: act.departure_date,
          time: `${act.departure_time} - ${act.expected_return_time}`,
          duration: `${act.expected_duration_minutes}m`,
          status: act.status,
          hr_status: act.hr_status,
          principal_status: act.principal_status
        }))
      ]
    : reportData;

  return (
    <div className="space-y-6 animate-enter">
      {/* Header */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            {t.navReports}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {isHR
              ? (language === 'ar'
                  ? 'تقارير أذونات العاملين والأنشطة المدرسية الرسمية وتصديرها بصيغ Excel و PDF'
                  : 'Employee permissions and official school activity reports with Excel & PDF export')
              : (language === 'ar'
                  ? 'توليد التقارير الإدارية المعتمدة وتصدير البيانات بصيغ Excel و PDF والطباعة المباشرة'
                  : 'Generate administrative reports, export to Excel & PDF, and print official tables')}
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => exportToExcel(staffExportRows, reportCategory === 'staff_permissions' ? 'elsewedy_staff_permissions' : 'elsewedy_permissions')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-all"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t.exportExcel}</span>
          </button>

          <button
            onClick={() => exportToPDF(staffExportRows, reportCategory === 'staff_permissions' ? 'El Sewedy Employee Permissions & Activity Report' : 'El Sewedy Student Permission Management Official Report')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl btn-theme-primary font-bold text-xs"
          >
            <Download className="w-4 h-4 text-[#D9A441]" />
            <span>{t.exportPdf}</span>
          </button>

          <button
            onClick={() => window.print()}
            className="p-2.5 rounded-xl btn-theme-secondary"
            title={language === 'ar' ? 'طباعة مباشرة' : 'Print'}
          >
            <Printer className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
          </button>
        </div>
      </div>

      {/* Category Switcher for Principal & Super Admin */}
      {canViewStudentReports && canViewStaffReports && (
        <div className="glass-panel rounded-2xl p-2 inline-flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              setReportCategory('student_exits');
              setStatus('all');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
              reportCategory === 'student_exits' ? 'btn-theme-primary' : 'btn-theme-secondary'
            }`}
          >
            {language === 'ar' ? 'تقارير أذونات خروج الطلاب' : 'Student Exit Reports'}
          </button>
          <button
            type="button"
            onClick={() => {
              setReportCategory('staff_permissions');
              setStatus('all');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
              reportCategory === 'staff_permissions' ? 'btn-theme-primary' : 'btn-theme-secondary'
            }`}
          >
            {language === 'ar' ? 'تقارير أذونات العاملين والأنشطة الرسمية' : 'Employee & Activity Reports'}
          </button>
        </div>
      )}

      {/* Filter Parameters Controls */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
          {language === 'ar' ? 'معايير وتصفية التقارير:' : 'Report Filters:'}
        </div>

        {reportCategory === 'staff_permissions' ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold mb-1">{language === 'ar' ? 'نطاق التقرير' : 'Scope'}</label>
              <select
                value={staffScope}
                onChange={(e) => setStaffScope(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic font-bold"
              >
                <option value="all">{language === 'ar' ? 'الأذونات والأنشطة الرسمية' : 'Employee Permissions & Activities'}</option>
                <option value="employee_permissions">{language === 'ar' ? 'أذونات العاملين الشهرية' : 'Employee Monthly Permissions'}</option>
                <option value="official_activities">{language === 'ar' ? 'الأنشطة المدرسية الرسمية' : 'Official School Activities'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">{language === 'ar' ? 'الحالة' : 'Status'}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic font-bold"
              >
                <option value="all">{language === 'ar' ? 'كل الحالات' : 'All Statuses'}</option>
                <option value="Pending">{language === 'ar' ? 'قيد المراجعة' : 'Pending'}</option>
                <option value="Approved">{language === 'ar' ? 'معتمد' : 'Approved'}</option>
                <option value="Rejected">{language === 'ar' ? 'مرفوض' : 'Rejected'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">{language === 'ar' ? 'الشهر' : 'Month'}</label>
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">{language === 'ar' ? 'من تاريخ' : 'From Date'}</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">{language === 'ar' ? 'إلى تاريخ' : 'To Date'}</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">{language === 'ar' ? 'نوع التقرير' : 'Report Type'}</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic font-bold"
              >
                <option value="all">{language === 'ar' ? 'شامل لجميع الأذونات' : 'All Permissions'}</option>
                <option value="exits_only">{language === 'ar' ? 'الخروج الفعلي فقط' : 'Actual Gate Exits'}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">{language === 'ar' ? 'حالة الإذن' : 'Status'}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic font-bold"
              >
                <option value="all">{language === 'ar' ? 'كل الحالات' : 'All Statuses'}</option>
                <option value="Approved">{language === 'ar' ? 'معتمد' : 'Approved'}</option>
                <option value="Pending">{language === 'ar' ? 'قيد المراجعة' : 'Pending'}</option>
                <option value="Used">{language === 'ar' ? 'تم الخروج' : 'Used'}</option>
                <option value="Rejected">{language === 'ar' ? 'مرفوض' : 'Rejected'}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">{language === 'ar' ? 'الدفعة' : 'Batch'}</label>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic font-bold"
              >
                <option value="">{language === 'ar' ? 'كل الدفعات (3)' : 'All Batches (3)'}</option>
                {batches.map(b => (
                  <option key={b.id} value={b.id}>{b.code} - {b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">{language === 'ar' ? 'الفصل' : 'Class'}</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic font-bold"
              >
                <option value="">{language === 'ar' ? `كل الفصول (${classes.length})` : `All Classes (${classes.length})`}</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.code}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">{language === 'ar' ? 'من تاريخ' : 'From Date'}</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">{language === 'ar' ? 'إلى تاريخ' : 'To Date'}</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl input-futuristic"
              />
            </div>
          </div>
        )}
      </div>

      {/* Printable Report Header for Official Print View (no logos) */}
      <div className="print-only hidden p-6 text-center border-b-2 border-black mb-6">
        <div className="flex items-center justify-center">
          <div>
            <h1 className="text-base font-bold">جمهورية مصر العربية - وزارة التربية والتعليم والتعليم الفني</h1>
            <h2 className="text-sm font-bold">مدرسة السويدي الدولية للتكنولوجيا التطبيقية والبرمجيات</h2>
            <h3 className="text-xs">
              {reportCategory === 'staff_permissions'
                ? 'تقرير أذونات العاملين والأنشطة المدرسية الرسمية'
                : 'تقرير متابعة أذونات انصراف الطلاب الرسمي'}
            </h3>
          </div>
        </div>
      </div>

      {/* Report Data Table */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        {reportCategory === 'staff_permissions' ? (
          <>
            {staffScope !== 'official_activities' && (
              <div className="space-y-3">
                <div className="text-xs font-bold text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-2">
                  {language === 'ar'
                    ? `تقرير أذونات العاملين الشهرية (${staffReport.employeePermissions.length} سجل)`
                    : `Employee Monthly Permissions Report (${staffReport.employeePermissions.length} records)`}
                </div>
                {loading ? (
                  <div className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'جاري التحميل...' : 'Loading...'}</div>
                ) : staffReport.employeePermissions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'ar' ? 'لا توجد أذونات عاملين مطابقة للخيارات المحددة' : 'No employee permissions match filters'}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
                    <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
                      <thead>
                        <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                          <th className="py-3 px-3">{language === 'ar' ? 'رقم الطلب' : 'Req #'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'الموظف' : 'Employee'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'الدور' : 'Role'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'التاريخ والوقت' : 'Date & Time'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'المدة' : 'Duration'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'السبب' : 'Reason'}</th>
                          <th className="py-3 px-3">HR</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'المدير' : 'Principal'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
                        {staffReport.employeePermissions.map((ep) => (
                          <tr key={ep.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75">
                            <td className="py-3 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{ep.request_number}</td>
                            <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">{language === 'ar' ? ep.employee_name_ar : ep.employee_name}</td>
                            <td className="py-3 px-3">{ep.employee_role}</td>
                            <td className="py-3 px-3 font-mono">{ep.request_date} ({ep.departure_time} → {ep.expected_return_time})</td>
                            <td className="py-3 px-3 font-mono">{ep.duration_minutes}m</td>
                            <td className="py-3 px-3 max-w-[180px] truncate">{ep.reason}</td>
                            <td className="py-3 px-3 font-bold">{ep.hr_status}</td>
                            <td className="py-3 px-3 font-bold">{ep.principal_status}</td>
                            <td className="py-3 px-3 font-extrabold">{ep.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {staffScope !== 'employee_permissions' && (
              <div className="space-y-3">
                <div className="text-xs font-bold text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-2">
                  {language === 'ar'
                    ? `تقرير الأنشطة والرحلات المدرسية الرسمية (${staffReport.officialActivities.length} سجل)`
                    : `Official School Activities Report (${staffReport.officialActivities.length} records)`}
                </div>
                {staffReport.officialActivities.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'ar' ? 'لا توجد أنشطة رسمية مطابقة للخيارات المحددة' : 'No official activities match filters'}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
                    <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
                      <thead>
                        <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                          <th className="py-3 px-3">{language === 'ar' ? 'رقم النشاط' : 'Activity #'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'اسم النشاط والوجهة' : 'Activity & Venue'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'المشرف' : 'Supervisor'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'عدد الطلاب' : 'Students'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'التاريخ والوقت' : 'Date & Time'}</th>
                          <th className="py-3 px-3">HR</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'المدير' : 'Principal'}</th>
                          <th className="py-3 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
                        {staffReport.officialActivities.map((act) => (
                          <tr key={act.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75">
                            <td className="py-3 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{act.request_number}</td>
                            <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">{act.activity_name} — {act.destination}</td>
                            <td className="py-3 px-3">{language === 'ar' ? act.employee_name_ar : act.employee_name}</td>
                            <td className="py-3 px-3 font-mono font-bold">{act.student_count}</td>
                            <td className="py-3 px-3 font-mono">{act.departure_date} ({act.departure_time})</td>
                            <td className="py-3 px-3 font-bold">{act.hr_status}</td>
                            <td className="py-3 px-3 font-bold">{act.principal_status}</td>
                            <td className="py-3 px-3 font-extrabold">{act.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between pb-3 border-b border-[#D9A441]/30 mb-4">
              <div className="text-xs font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? `نتائج التقرير: (${reportData.length} سجل)` : `Report Records: (${reportData.length} entries)`}
              </div>
            </div>

            {reportData.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'لا توجد بيانات مطابقة لخيارات التصفية' : 'No records match filter'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
                <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
                  <thead>
                    <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                      <th className="py-3.5 px-3">#</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'رقم الإذن' : 'Permit #'}</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'اسم الطالب' : 'Student Name'}</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'كود الطالب' : 'Student ID'}</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'الفصل' : 'Class'}</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'السبب' : 'Reason'}</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'تاريخ ووقت الخروج' : 'Exit Time'}</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                      <th className="py-3.5 px-3">{language === 'ar' ? 'الخروج الفعلي' : 'Gate Exit'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
                    {reportData.map((r, idx) => (
                      <tr key={r.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                        <td className="py-3 px-3 text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                        <td className="py-3 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{r.request_number}</td>
                        <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">
                          {language === 'ar' ? r.student_name_ar : r.student_name}
                        </td>
                        <td className="py-3 px-3 font-mono text-[#64748B] dark:text-[#94A3B8]">{r.student_code}</td>
                        <td className="py-3 px-3">{r.class_code}</td>
                        <td className="py-3 px-3 max-w-[200px] truncate">{language === 'ar' ? r.reason_ar || r.reason : r.reason}</td>
                        <td className="py-3 px-3">{r.exit_date} ({r.exit_time})</td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              r.status === 'Approved'
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : r.status === 'Used'
                                ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                                : r.status === 'Rejected'
                                ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">
                          {r.exit_timestamp ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              {new Date(r.exit_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
