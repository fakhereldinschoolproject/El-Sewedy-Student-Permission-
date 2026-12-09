import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Briefcase, Users, MapPin, Calendar, Clock, PlusCircle, CheckCircle2,
  XCircle, AlertCircle, Loader2, Paperclip, Search, ShieldCheck, Info
} from 'lucide-react';

const ACTIVITY_CATEGORIES = [
  { id: 'Competitions', ar: 'مسابقات', en: 'Competitions' },
  { id: 'Educational Event', ar: 'فعاليات تعليمية', en: 'Educational Events' },
  { id: 'School Activity', ar: 'أنشطة مدرسية', en: 'School Activities' },
  { id: 'External Examinations', ar: 'اختبارات خارجية', en: 'External Examinations' },
  { id: 'Official School Visit', ar: 'زيارات مدرسية رسمية', en: 'Official School Visits' }
];

export default function OfficialActivityPermissionsManager({ mode = 'student_affairs' }) {
  const { user, token } = useAuth();
  const { language } = useLanguage();

  const canCreate = ['Student Affairs', 'Super Admin'].includes(user?.role);
  const canDecideHR = ['Human Resources', 'Super Admin'].includes(user?.role);
  const canDecidePrincipal = ['School Principal', 'Super Admin'].includes(user?.role);

  const [activities, setActivities] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form state
  const [employeeUserId, setEmployeeUserId] = useState('');
  const [department, setDepartment] = useState('');
  const [activityCategory, setActivityCategory] = useState('Competitions');
  const [activityName, setActivityName] = useState('');
  const [destination, setDestination] = useState('');
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [departureDate, setDepartureDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [departureTime, setDepartureTime] = useState('08:30');
  const [expectedReturnTime, setExpectedReturnTime] = useState('14:00');
  const [expectedDurationMinutes, setExpectedDurationMinutes] = useState('330');
  const [notes, setNotes] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Decision modal
  const [decisionModal, setDecisionModal] = useState(null); // { activity, stage }
  const [decisionValue, setDecisionValue] = useState('Approved');
  const [decisionComments, setDecisionComments] = useState('');
  const [processingDecision, setProcessingDecision] = useState(false);

  const getProtectedFileUrl = (url) => {
    if (!url || !token || !url.startsWith('/api/uploads/')) return url || '';
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}token=${encodeURIComponent(token)}`;
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const reqs = [
        fetch('/api/activity-permissions', { headers: { Authorization: `Bearer ${token}` } })
      ];
      if (canCreate) {
        reqs.push(
          fetch('/api/employees/directory', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/students?limit=250', { headers: { Authorization: `Bearer ${token}` } })
        );
      }

      const [actRes, empRes, stdRes] = await Promise.all(reqs);
      if (actRes.ok) {
        const list = await actRes.json();
        setActivities(Array.isArray(list) ? list : []);
      }
      if (empRes && empRes.ok) {
        const empList = await empRes.json();
        const accompaniedEligible = (Array.isArray(empList) ? empList : []).filter((e) =>
          ['Teacher', 'Class Teacher', 'Class Engineers'].includes(e.role) && e.account_status === 'active'
        );
        setEmployees(accompaniedEligible);
        if (!employeeUserId && accompaniedEligible.length > 0) {
          setEmployeeUserId(accompaniedEligible[0].id);
          setDepartment(accompaniedEligible[0].department || accompaniedEligible[0].subject || '');
        }
      }
      if (stdRes && stdRes.ok) {
        const sd = await stdRes.json();
        setStudents(Array.isArray(sd.students) ? sd.students : []);
      }
    } catch (err) {
      console.error('Failed to load activity permissions:', err);
    } finally {
      setLoading(false);
    }
  }, [canCreate, token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedEmployee = employees.find((e) => e.id === employeeUserId) || null;

  const toggleStudent = (studentId) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setFormError('');
    try {
      const fd = new FormData();
      for (const f of files) {
        fd.append('files', f);
      }
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setAttachments((prev) => [...prev, ...(data.files || [])]);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');
    setFormSuccess('');

    if (!employeeUserId || !activityName.trim() || !destination.trim() || !reason.trim()) {
      setFormError(
        language === 'ar'
          ? 'يرجى اختيار الموظف المسؤول وإدخال اسم النشاط والوجهة والسبب.'
          : 'Please choose responsible employee, activity name, destination, and reason.'
      );
      return;
    }

    if (selectedStudentIds.length === 0) {
      setFormError(
        language === 'ar'
          ? 'يجب اختيار طالب واحد على الأقل من قاعدة البيانات الفعلية.'
          : 'At least one real database student must be selected.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/activity-permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          employee_user_id: employeeUserId,
          department: department.trim(),
          activity_category: activityCategory,
          activity_name: activityName.trim(),
          destination: destination.trim(),
          reason: reason.trim(),
          description: description.trim(),
          departure_date: departureDate,
          departure_time: departureTime,
          expected_return_time: expectedReturnTime,
          expected_duration_minutes: Number(expectedDurationMinutes) || 60,
          student_ids: selectedStudentIds,
          notes: notes.trim(),
          supporting_documents: attachments
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || (language === 'ar' ? 'تعذر إنشاء إذن النشاط الرسمي.' : 'Failed to submit official activity permission.'));
        setSubmitting(false);
        return;
      }

      setFormSuccess(
        language === 'ar'
          ? `تم إنشاء إذن النشاط الرسمي (${data.activity?.request_number || ''}) بنجاح وإحالته إلى HR ومدير المدرسة.`
          : `Official activity permission (${data.activity?.request_number || ''}) submitted to HR & School Principal.`
      );
      setActivityName('');
      setDestination('');
      setReason('');
      setDescription('');
      setNotes('');
      setSelectedStudentIds([]);
      setAttachments([]);
      setShowCreateForm(false);
      await loadData();
    } catch (_) {
      setFormError(language === 'ar' ? 'خطأ في الاتصال بالخادم.' : 'Network error.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecisionSubmit = async () => {
    if (!decisionModal || processingDecision) return;
    if (decisionValue === 'Rejected' && !decisionComments.trim()) {
      alert(language === 'ar' ? 'يرجى كتابة سبب الرفض قبل تأكيد القرار.' : 'Rejection reason comment is required.');
      return;
    }
    setProcessingDecision(true);
    try {
      const res = await fetch(`/api/activity-permissions/${decisionModal.activity.id}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          decision: decisionValue,
          comments: decisionComments.trim(),
          stage: decisionModal.stage
        })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Decision failed');
      } else {
        setDecisionModal(null);
        setDecisionComments('');
        await loadData();
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setProcessingDecision(false);
    }
  };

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

  const getStageBadge = (st) => {
    if (st === 'Approved') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    if (st === 'Rejected') return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    return 'bg-[#D9A441]/15 text-[#9A6E1B] dark:text-[#D9A441] border-[#D9A441]/35';
  };

  return (
    <div className="space-y-6 animate-enter">
      {/* Banner Header */}
      <div className="glass-panel rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-[#D9A441]" />
            <span>
              {language === 'ar'
                ? 'أذونات الأنشطة والمأموريات المدرسية الرسمية'
                : 'Official Student Activity Permissions'}
            </span>
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'مرافقة الطلاب للمسابقات والزيارات والاختبارات — يتطلب اعتماد HR ومدير المدرسة.'
              : 'Staff-led external activities & student supervision — requires both HR & School Principal approvals.'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="px-4 py-2.5 rounded-xl btn-theme-primary text-xs font-extrabold flex items-center gap-1.5 flex-shrink-0"
          >
            <PlusCircle className="w-4 h-4 text-[#D9A441]" />
            <span>
              {showCreateForm
                ? (language === 'ar' ? 'إغلاق النموذج' : 'Close Form')
                : (language === 'ar' ? 'إنشاء إذن نشاط رسمي' : 'New Official Activity')}
            </span>
          </button>
        )}
      </div>

      {/* Zero Allowance Consumption Policy (shown to approvers/admin only, hidden from employee-facing view) */}
      {mode !== 'employee' && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2.5">
          <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <p className="font-semibold">
            {language === 'ar'
              ? 'هذه الفئة منفصلة تماماً عن نظام أذونات الموظف الشهرية (3 أذونات / 180 دقيقة) ولا تخصم أي رصيد من المعلم أو المهندس المرافق للطلاب.'
              : 'This workflow is completely separate from monthly personal employee permissions (3/180 mins) and never consumes the supervising employee balance.'}
          </p>
        </div>
      )}

      {formError && (
        <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {formSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{formSuccess}</span>
        </div>
      )}

      {/* Creation Form (Student Affairs / Super Admin) */}
      {showCreateForm && canCreate && (
        <form onSubmit={handleCreateSubmit} className="glass-panel glass-panel-glow rounded-3xl p-6 space-y-5 text-xs">
          <h3 className="text-sm font-black text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-3">
            {language === 'ar' ? 'بيانات طلب النشاط المدرسى الرسمي' : 'Official School Activity Request Form'}
          </h3>

          {/* Employee Information */}
          <div className="p-4 rounded-2xl glass-card space-y-3">
            <div className="font-extrabold text-[#061B3A] dark:text-white">
              {language === 'ar' ? '1. بيانات المعلم / المهندس المسؤول' : '1. Responsible Employee Information'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'الموظف' : 'Employee'} *</label>
                <select
                  required
                  value={employeeUserId}
                  onChange={(e) => {
                    const emp = employees.find((x) => x.id === e.target.value);
                    setEmployeeUserId(e.target.value);
                    setDepartment(emp?.department || emp?.subject || '');
                  }}
                  className="w-full h-10 px-3 rounded-xl input-futuristic font-bold"
                >
                  <option value="">{language === 'ar' ? '-- اختر الموظف --' : '-- Select Employee --'}</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {language === 'ar' ? emp.full_name_ar : emp.full_name} ({emp.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'معرف الموظف' : 'Employee ID'}</label>
                <input type="text" readOnly value={selectedEmployee?.id || '—'} className="w-full h-10 px-3 rounded-xl input-futuristic font-mono opacity-80" />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'الدور الوظيفي' : 'Role'}</label>
                <input type="text" readOnly value={selectedEmployee?.role || '—'} className="w-full h-10 px-3 rounded-xl input-futuristic opacity-80" />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'القسم / التخصص' : 'Department'}</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder={language === 'ar' ? 'القسم أو المادة' : 'Department / Subject'}
                  className="w-full h-10 px-3 rounded-xl input-futuristic"
                />
              </div>
            </div>
          </div>

          {/* Activity Details */}
          <div className="p-4 rounded-2xl glass-card space-y-3">
            <div className="font-extrabold text-[#061B3A] dark:text-white">
              {language === 'ar' ? '2. تفاصيل النشاط والوجهة والتوقيت' : '2. Activity, Destination & Timing'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'تصنيف النشاط' : 'Category'} *</label>
                <select
                  value={activityCategory}
                  onChange={(e) => setActivityCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl input-futuristic font-bold"
                >
                  {ACTIVITY_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{language === 'ar' ? c.ar : c.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'اسم النشاط' : 'Activity Name'} *</label>
                <input
                  type="text"
                  required
                  value={activityName}
                  onChange={(e) => setActivityName(e.target.value)}
                  placeholder={language === 'ar' ? 'مثال: مسابقة البرمجة الإقليمية' : 'e.g. National Robotics Competition'}
                  className="w-full h-10 px-3 rounded-xl input-futuristic"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'الوجهة' : 'Destination'} *</label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={language === 'ar' ? 'موقع الفعالية أو الاختبار' : 'Destination venue'}
                  className="w-full h-10 px-3 rounded-xl input-futuristic"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'تاريخ المغادرة' : 'Departure Date'} *</label>
                <input type="date" required value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} className="w-full h-10 px-3 rounded-xl input-futuristic font-mono" />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'وقت المغادرة' : 'Departure Time'} *</label>
                <input type="time" required value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} className="w-full h-10 px-3 rounded-xl input-futuristic font-mono" />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'وقت العودة المتوقع' : 'Expected Return Time'} *</label>
                <input type="time" required value={expectedReturnTime} onChange={(e) => setExpectedReturnTime(e.target.value)} className="w-full h-10 px-3 rounded-xl input-futuristic font-mono" />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'المدة المتوقعة (دقيقة)' : 'Expected Duration (mins)'} *</label>
                <input type="number" min="1" required value={expectedDurationMinutes} onChange={(e) => setExpectedDurationMinutes(e.target.value)} className="w-full h-10 px-3 rounded-xl input-futuristic font-mono" />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'السبب الرسمي' : 'Official Reason'} *</label>
                <input type="text" required value={reason} onChange={(e) => setReason(e.target.value)} className="w-full h-10 px-3 rounded-xl input-futuristic" />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'ملاحظات إضافية' : 'Additional Notes'}</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-10 px-3 rounded-xl input-futuristic" />
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">{language === 'ar' ? 'وصف النشاط والمهام' : 'Description'}</label>
              <textarea rows="2" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-3 rounded-xl input-futuristic" />
            </div>
          </div>

          {/* Student Selection from Real DB */}
          <div className="p-4 rounded-2xl glass-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#D9A441]" />
                <span>
                  {language === 'ar'
                    ? `3. اختيار الطلاب المشاركين من السجلات (${selectedStudentIds.length} محدد)`
                    : `3. Select Participating Real Students (${selectedStudentIds.length} selected)`}
                </span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute inset-y-0 right-3 rtl:right-3 ltr:right-auto ltr:left-3 my-auto" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder={language === 'ar' ? 'ابحث بالكود أو الاسم أو الفصل...' : 'Search by code, name, class...'}
                  className="w-full h-9 pr-9 pl-9 rounded-xl input-futuristic"
                />
              </div>
            </div>

            {students.length === 0 ? (
              <div className="py-6 text-center text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'لا يوجد طلاب مسجلون في قاعدة البيانات حالياً' : 'No registered students in database'}
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-1">
                {filteredStudents.map((s) => {
                  const isSelected = selectedStudentIds.includes(s.id);
                  return (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => toggleStudent(s.id)}
                      className={`p-2.5 rounded-xl border text-right rtl:text-right ltr:text-left transition-all flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#EAF1FA] dark:bg-[#0B2854] border-[#D9A441] text-[#061B3A] dark:text-white'
                          : 'bg-[#F5F7FB] dark:bg-[#061B3A]/60 border-[#0B2854]/15 text-[#334155] dark:text-[#CBD5E1]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{language === 'ar' ? s.full_name_ar : s.full_name}</div>
                        <div className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                          {s.student_id} • {s.class_code}
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#D9A441] flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Attachments & Submit */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl btn-theme-secondary cursor-pointer font-bold">
              <Paperclip className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
              <span>
                {uploading
                  ? (language === 'ar' ? 'جاري الرفع...' : 'Uploading...')
                  : (language === 'ar' ? `إرفاق مستندات رسمية (${attachments.length})` : `Attach Documents (${attachments.length})`)}
              </span>
              <input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={handleFileUpload} className="hidden" />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl btn-theme-primary font-extrabold flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-[#D9A441]" />}
              <span>{language === 'ar' ? 'إرسال للاعتماد (HR + مدير المدرسة)' : 'Submit for HR & Principal Approval'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Official Activities List */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <h3 className="text-sm sm:text-base font-extrabold text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-3">
          {language === 'ar' ? 'سجل أذونات الأنشطة المدرسية الرسمية' : 'Official Activity Permissions Log'}
        </h3>

        {loading ? (
          <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'جاري التحميل...' : 'Loading...'}
          </div>
        ) : activities.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا توجد أذونات أنشطة رسمية مسجلة حالياً' : 'No official activity permissions recorded yet'}
          </div>
        ) : (
          <div className="space-y-4">
            {activities.map((act) => {
              const showHRBtn = canDecideHR && act.status === 'Pending' && act.hr_status === 'Pending' && mode !== 'principal';
              const showPrincipalBtn = canDecidePrincipal && act.status === 'Pending' && act.principal_status === 'Pending' && mode !== 'hr';
              const docs = Array.isArray(act.supporting_documents) ? act.supporting_documents : [];

              return (
                <div key={act.id} className="p-5 rounded-2xl glass-card space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B2854]/12 dark:border-white/10 pb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-black text-[#0B2854] dark:text-[#D9A441]">{act.request_number}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] font-bold">{act.activity_category}</span>
                        <span className="font-extrabold text-sm text-[#061B3A] dark:text-white">{act.activity_name}</span>
                      </div>
                      <div className="text-[#64748B] dark:text-[#94A3B8] mt-1">
                        {language === 'ar' ? 'المشرف: ' : 'Supervisor: '}
                        <span className="font-bold text-[#061B3A] dark:text-white">{act.employee_name_ar || act.employee_name}</span>
                        {' '}({act.employee_role}{act.department ? ` - ${act.department}` : ''})
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-3 py-1 rounded-full font-extrabold border ${getStageBadge(act.status)}`}>
                        {act.status}
                      </span>
                      {showHRBtn && (
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionModal({ activity: act, stage: 'HR' });
                            setDecisionValue('Approved');
                            setDecisionComments('');
                          }}
                          className="px-3.5 py-1.5 rounded-xl btn-theme-primary font-bold"
                        >
                          {language === 'ar' ? 'قرار HR' : 'HR Decide'}
                        </button>
                      )}
                      {showPrincipalBtn && (
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionModal({ activity: act, stage: 'Principal' });
                            setDecisionValue('Approved');
                            setDecisionComments('');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          {language === 'ar' ? 'قرار مدير المدرسة' : 'Principal Decide'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الوجهة: ' : 'Destination: '}</span>
                      <span className="font-bold">{act.destination}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'التاريخ والوقت: ' : 'Schedule: '}</span>
                      <span className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{act.departure_date} • {act.departure_time} → {act.expected_return_time}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السبب: ' : 'Reason: '}</span>
                      <span className="font-semibold">{act.reason}</span>
                    </div>
                  </div>

                  {/* Students List */}
                  <div className="p-3 rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 space-y-1.5">
                    <div className="font-bold text-[#64748B] dark:text-[#94A3B8]">
                      {language === 'ar' ? `الطلاب المشاركون (${act.student_count}):` : `Participating Students (${act.student_count}):`}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(act.students || []).map((st, idx) => (
                        <span key={idx} className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0B2854] border border-[#D9A441]/25 text-[11px] font-bold">
                          {language === 'ar' ? st.student_name_ar : st.student_name} ({st.student_code} • {st.class_code})
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Separate HR and School Principal Decisions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className={`p-2.5 rounded-xl border ${getStageBadge(act.hr_status)}`}>
                      <span className="font-bold">{language === 'ar' ? 'شئون العاملين (HR): ' : 'HR Decision: '}</span>
                      <span className="font-black">{act.hr_status}</span>
                      {act.hr_comments && <div className="opacity-90 mt-0.5">{act.hr_comments}</div>}
                    </div>
                    <div className={`p-2.5 rounded-xl border ${getStageBadge(act.principal_status)}`}>
                      <span className="font-bold">{language === 'ar' ? 'مدير المدرسة: ' : 'School Principal: '}</span>
                      <span className="font-black">{act.principal_status}</span>
                      {act.principal_comments && <div className="opacity-90 mt-0.5">{act.principal_comments}</div>}
                    </div>
                  </div>

                  {docs.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {docs.map((doc, dIdx) => (
                        <a
                          key={dIdx}
                          href={getProtectedFileUrl(doc.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg btn-theme-secondary font-bold text-[11px]"
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>{doc.originalName || doc.filename || 'Document'}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Decision Modal */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-md w-full p-6 rounded-3xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#D9A441]/30">
              <h3 className="text-sm font-black text-[#061B3A] dark:text-white">
                {language === 'ar'
                  ? `قرار ${decisionModal.stage === 'HR' ? 'شئون العاملين' : 'مدير المدرسة'} — ${decisionModal.activity.request_number}`
                  : `${decisionModal.stage} Decision — ${decisionModal.activity.request_number}`}
              </h3>
              <button type="button" onClick={() => setDecisionModal(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDecisionValue('Approved')}
                className={`flex-1 py-2.5 rounded-xl font-bold border ${decisionValue === 'Approved' ? 'bg-emerald-600 text-white border-emerald-600' : 'btn-theme-secondary'}`}
              >
                ✓ {language === 'ar' ? 'موافقة' : 'Approve'}
              </button>
              <button
                type="button"
                onClick={() => setDecisionValue('Rejected')}
                className={`flex-1 py-2.5 rounded-xl font-bold border ${decisionValue === 'Rejected' ? 'bg-rose-600 text-white border-rose-600' : 'btn-theme-secondary'}`}
              >
                ✕ {language === 'ar' ? 'رفض' : 'Reject'}
              </button>
            </div>

            <div>
              <label className="block font-bold mb-1">
                {decisionValue === 'Rejected'
                  ? (language === 'ar' ? 'سبب الرفض (إلزامي)' : 'Rejection Reason (Required)')
                  : (language === 'ar' ? 'ملاحظات (اختياري)' : 'Comments (Optional)')}
              </label>
              <textarea
                rows="3"
                value={decisionComments}
                onChange={(e) => setDecisionComments(e.target.value)}
                className="w-full p-3 rounded-xl input-futuristic"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDecisionModal(null)} className="px-4 py-2 rounded-xl btn-theme-secondary font-bold">
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={processingDecision}
                onClick={handleDecisionSubmit}
                className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold"
              >
                {processingDecision ? '...' : (language === 'ar' ? 'تأكيد القرار' : 'Confirm Decision')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
