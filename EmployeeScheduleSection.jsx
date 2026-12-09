import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Calendar, Clock, BookOpen, MapPin, PlusCircle, Edit3, Trash2,
  CheckCircle2, AlertCircle, Loader2, Layers, CheckSquare, Square
} from 'lucide-react';

// Official Working Days ONLY (Sunday to Thursday)
const WORK_DAYS = [
  { id: 'Sunday', ar: 'الأحد', en: 'Sunday' },
  { id: 'Monday', ar: 'الإثنين', en: 'Monday' },
  { id: 'Tuesday', ar: 'الثلاثاء', en: 'Tuesday' },
  { id: 'Wednesday', ar: 'الأربعاء', en: 'Wednesday' },
  { id: 'Thursday', ar: 'الخميس', en: 'Thursday' }
];

// Official 8-Period School Timetable (50 minutes/period + 2 Breaks)
const SCHOOL_PERIODS = [
  { period: 1, start_time: '08:00', end_time: '08:50', label_ar: 'الحصة 1 (08:00 - 08:50)', label_en: 'Period 1 (08:00 - 08:50)' },
  { period: 2, start_time: '08:50', end_time: '09:40', label_ar: 'الحصة 2 (08:50 - 09:40)', label_en: 'Period 2 (08:50 - 09:40)' },
  { period: 3, start_time: '09:40', end_time: '10:30', label_ar: 'الحصة 3 (09:40 - 10:30)', label_en: 'Period 3 (09:40 - 10:30)' },
  { period: 4, start_time: '11:00', end_time: '11:50', label_ar: 'الحصة 4 (11:00 - 11:50)', label_en: 'Period 4 (11:00 - 11:50)' },
  { period: 5, start_time: '11:50', end_time: '12:40', label_ar: 'الحصة 5 (11:50 - 12:40)', label_en: 'Period 5 (11:50 - 12:40)' },
  { period: 6, start_time: '12:40', end_time: '13:30', label_ar: 'الحصة 6 (12:40 - 13:30)', label_en: 'Period 6 (12:40 - 13:30)' },
  { period: 7, start_time: '13:50', end_time: '14:40', label_ar: 'الحصة 7 (13:50 - 14:40)', label_en: 'Period 7 (13:50 - 14:40)' },
  { period: 8, start_time: '14:40', end_time: '15:30', label_ar: 'الحصة 8 (14:40 - 15:30)', label_en: 'Period 8 (14:40 - 15:30)' }
];

function getSubjectLocationRules(subject) {
  const clean = String(subject || '').trim();
  const map = {
    English: {
      required: true,
      baseAllowed: ['Classroom', 'English Laboratory'],
      allowPlaygroundOption: false
    },
    Physics: {
      required: true,
      baseAllowed: ['Classroom', 'Physics Laboratory'],
      allowPlaygroundOption: false
    },
    Games: {
      required: true,
      baseAllowed: ['Classroom', 'Playground'],
      allowPlaygroundOption: false
    },
    Drama: {
      required: true,
      baseAllowed: ['Classroom', 'Drama Laboratory'],
      allowPlaygroundOption: true
    },
    Art: {
      required: true,
      baseAllowed: ['Classroom', 'Art Laboratory'],
      allowPlaygroundOption: true
    },
    Music: {
      required: true,
      baseAllowed: ['Classroom', 'Music Laboratory'],
      allowPlaygroundOption: true
    }
  };
  return map[clean] || { required: false, baseAllowed: [], allowPlaygroundOption: false };
}

export default function EmployeeScheduleSection({ adminMode = false, readOnly = false }) {
  const { user, token, assignedClasses = [] } = useAuth();
  const { language } = useLanguage();

  const [schedules, setSchedules] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('weekly'); // 'weekly' | 'daily'
  const [dayFilter, setDayFilter] = useState('Sunday');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formEmployeeId, setFormEmployeeId] = useState(user?.id || '');
  const [dayOfWeek, setDayOfWeek] = useState('Sunday');
  const [periodNumber, setPeriodNumber] = useState(1);
  const [subject, setSubject] = useState(user?.subject || '');

  // Single-class edit state
  const [editClassId, setEditClassId] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editAllowPlayground, setEditAllowPlayground] = useState(false);

  // Multi-class assignment state for creating one or more classes in the same period:
  // map of { [class_id]: { selected: bool, location: string, allowPlayground: bool } }
  const [classSelections, setClassSelections] = useState({});

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const canModify = !readOnly && (
    !adminMode
      ? ['Teacher', 'Class Teacher', 'Class Engineers'].includes(user?.role)
      : user?.role === 'Super Admin'
  );

  // Automatically resolve effective teacher/engineer subject from profile
  const selectedEmployeeObj = adminMode
    ? employees.find((e) => e.id === formEmployeeId) || null
    : user;

  const isTeacherProfileLockedSubject = Boolean(
    selectedEmployeeObj &&
    ['Teacher', 'Class Teacher'].includes(selectedEmployeeObj.role) &&
    selectedEmployeeObj.subject
  );

  const effectiveSubject = isTeacherProfileLockedSubject ? selectedEmployeeObj.subject : subject;
  const locationRules = getSubjectLocationRules(effectiveSubject);
  const selectedPeriodObj = SCHOOL_PERIODS.find((p) => p.period === Number(periodNumber)) || SCHOOL_PERIODS[0];

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const scheduleUrl = adminMode ? '/api/schedules' : '/api/schedules/my';
      const requests = [
        fetch(scheduleUrl, { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/metadata/batches'),
        fetch('/api/metadata/subjects')
      ];
      if (adminMode) {
        requests.push(fetch('/api/employees/directory', { headers: { Authorization: `Bearer ${token}` } }));
      }

      const [schedRes, batchRes, subRes, empRes] = await Promise.all(requests);

      if (schedRes.ok) {
        const d = await schedRes.json();
        setSchedules(Array.isArray(d.schedules) ? d.schedules : []);
      }

      if (batchRes.ok) {
        const bList = await batchRes.json();
        const flatClasses = [];
        for (const b of bList || []) {
          for (const c of b.classes || []) {
            flatClasses.push({ ...c, batch_name: b.name, batch_name_ar: b.name_ar });
          }
        }
        setClasses(flatClasses);
      }

      if (subRes.ok) {
        const sList = await subRes.json();
        setSubjects(Array.isArray(sList) ? sList : []);
      }

      if (empRes && empRes.ok) {
        const eList = await empRes.json();
        const schedStaff = (Array.isArray(eList) ? eList : []).filter((u) =>
          ['Teacher', 'Class Teacher', 'Class Engineers'].includes(u.role)
        );
        setEmployees(schedStaff);
        if (!formEmployeeId && schedStaff.length > 0) {
          setFormEmployeeId(schedStaff[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load schedule data:', err);
    } finally {
      setLoading(false);
    }
  }, [adminMode, token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync automatic subject whenever selected employee changes
  useEffect(() => {
    if (isTeacherProfileLockedSubject) {
      setSubject(selectedEmployeeObj.subject);
    }
  }, [isTeacherProfileLockedSubject, selectedEmployeeObj?.subject]);

  const resetForm = () => {
    setEditingId(null);
    setDayOfWeek('Sunday');
    setPeriodNumber(1);
    setSubject(user?.subject || '');
    setEditClassId(classes[0]?.id || '');
    setEditLocation('');
    setEditAllowPlayground(false);
    setClassSelections({});
    if (adminMode && employees.length > 0) {
      setFormEmployeeId(employees[0].id);
    } else {
      setFormEmployeeId(user?.id || '');
    }
  };

  const openEditForm = (entry) => {
    setEditingId(entry.id);
    setFormEmployeeId(entry.employee_user_id || user?.id || '');
    setDayOfWeek(WORK_DAYS.some((d) => d.id === entry.day_of_week) ? entry.day_of_week : 'Sunday');
    setPeriodNumber(entry.period_number || 1);
    setSubject(entry.subject || '');
    setEditClassId(entry.class_id || '');
    const currentLoc = entry.location || entry.room || '';
    setEditLocation(currentLoc);
    setEditAllowPlayground(currentLoc === 'Playground');
    setShowForm(true);
    setError('');
    setSuccessMsg('');
  };

  const toggleClassInMultiSelect = (clsId) => {
    const defaultLoc = locationRules.required ? (locationRules.baseAllowed[0] || '') : '';
    setClassSelections((prev) => {
      const curr = prev[clsId];
      if (curr?.selected) {
        const next = { ...prev };
        delete next[clsId];
        return next;
      }
      return {
        ...prev,
        [clsId]: {
          selected: true,
          location: defaultLoc,
          allowPlayground: false
        }
      };
    });
  };

  const updateClassAssignmentField = (clsId, patch) => {
    setClassSelections((prev) => ({
      ...prev,
      [clsId]: {
        selected: true,
        location: locationRules.baseAllowed[0] || '',
        allowPlayground: false,
        ...(prev[clsId] || {}),
        ...patch
      }
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSuccessMsg('');

    const cleanSub = String(effectiveSubject || '').trim();
    if (!dayOfWeek || !periodNumber || !cleanSub) {
      setError(
        language === 'ar'
          ? 'يرجى استكمال اليوم ورقم الحصة والمادة.'
          : 'Please complete day, period, and subject.'
      );
      return;
    }

    if (editingId) {
      if (!editClassId) {
        setError(language === 'ar' ? 'يرجى اختيار الفصل الدراسي.' : 'Please select class.');
        return;
      }
      if (locationRules.required && !editLocation) {
        setError(language === 'ar' ? 'يرجى تحديد مكان الحصة المطلوب للمادة.' : 'Please select session location.');
        return;
      }
    } else {
      const selectedEntries = Object.entries(classSelections).filter(([, v]) => v?.selected);
      if (selectedEntries.length === 0) {
        setError(language === 'ar' ? 'يرجى اختيار فصل واحد على الأقل للحصة.' : 'Please select at least one class.');
        return;
      }
      if (locationRules.required) {
        for (const [, cfg] of selectedEntries) {
          if (!cfg.location) {
            setError(language === 'ar' ? 'يرجى اختيار المكان لكل فصل محدد.' : 'Please specify location for every selected class.');
            return;
          }
        }
      }
    }

    setSaving(true);
    try {
      const url = editingId ? `/api/schedules/${editingId}` : '/api/schedules';
      const method = editingId ? 'PUT' : 'POST';

      const payload = editingId
        ? {
            day_of_week: dayOfWeek,
            period_number: Number(periodNumber),
            subject: cleanSub,
            class_id: editClassId,
            location: locationRules.required ? editLocation : '',
            allow_playground: locationRules.allowPlaygroundOption && editLocation === 'Playground' ? editAllowPlayground : false
          }
        : {
            day_of_week: dayOfWeek,
            period_number: Number(periodNumber),
            subject: cleanSub,
            class_assignments: Object.entries(classSelections)
              .filter(([, v]) => v?.selected)
              .map(([cid, v]) => ({
                class_id: cid,
                location: locationRules.required ? v.location : '',
                allow_playground: locationRules.allowPlaygroundOption && v.location === 'Playground' ? Boolean(v.allowPlayground) : false
              }))
          };

      if (adminMode && formEmployeeId) {
        payload.employee_user_id = formEmployeeId;
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (language === 'ar' ? 'تعذر حفظ الحصة في الجدول.' : 'Failed to save schedule entry.'));
        setSaving(false);
        return;
      }

      setSuccessMsg(data.message || (language === 'ar' ? 'تم حفظ الجدول بنجاح.' : 'Schedule saved successfully.'));
      setShowForm(false);
      resetForm();
      await loadData();
    } catch (_) {
      setError(language === 'ar' ? 'خطأ في الاتصال بالخادم.' : 'Network error saving schedule.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/schedules/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (language === 'ar' ? 'تعذر حذف الحصة.' : 'Failed to remove schedule entry.'));
      } else {
        setSuccessMsg(language === 'ar' ? 'تم حذف الحصة من الجدول.' : 'Schedule slot deleted.');
        await loadData();
      }
    } catch (_) {
      setError(language === 'ar' ? 'خطأ أثناء الحذف.' : 'Error removing schedule slot.');
    }
  };

  const filteredSchedules = schedules.filter((s) => {
    if (!WORK_DAYS.some((d) => d.id === s.day_of_week)) return false;
    if (adminMode && employeeFilter && s.employee_user_id !== employeeFilter) return false;
    if (classFilter && s.class_id !== classFilter) return false;
    if (viewMode === 'daily' && dayFilter && s.day_of_week !== dayFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6 animate-enter">
      {/* Header Panel */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#0B2854]/10 dark:border-[#D9A441]/25">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#D9A441]" />
            <span>
              {adminMode
                ? (language === 'ar' ? 'الجداول الدراسية للمعلمين والمهندسين' : 'Teachers & Engineers Schedules')
                : (language === 'ar' ? 'جدولي الدراسي (النظام الرسمي 8 حصص)' : 'My Teaching & Lab Schedule (8-Period Timetable)')}
            </span>
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-[#5A677D] dark:text-[#94A3B8]">
            <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-[#EAF1FA] dark:bg-[#061B3A] text-[#061B3A] dark:text-[#E2E8F0]">
              {language === 'ar' ? 'معرف الموظف: ' : 'ID: '} {user?.username || user?.id}
            </span>
            {user?.subject && (
              <span className="px-2.5 py-0.5 rounded-md bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/30 font-bold">
                {user.subject}
              </span>
            )}
            {assignedClasses.length > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] font-bold">
                {language === 'ar' ? 'الفصول المخصصة: ' : 'Assigned: '}
                {assignedClasses.map((c) => c.code).join(', ')}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25 p-1">
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'weekly' ? 'btn-theme-primary' : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              {language === 'ar' ? 'الجدول الأسبوعي' : 'Weekly View'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'daily' ? 'btn-theme-primary' : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              {language === 'ar' ? 'العرض اليومي' : 'Daily View'}
            </button>
          </div>

          {canModify && (
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  setShowForm(false);
                  resetForm();
                } else {
                  resetForm();
                  setShowForm(true);
                }
              }}
              className="px-4 py-2 rounded-xl btn-theme-primary text-xs font-extrabold flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4 text-[#D9A441]" />
              <span>{showForm ? (language === 'ar' ? 'إغلاق' : 'Close') : (language === 'ar' ? 'إضافة حصة' : 'Add Period')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Official Timetable Reference Banner (Sun-Thu, 8 periods x 50m, 2 Breaks) */}
      <div className="p-4 rounded-2xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/35 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[#061B3A] dark:text-[#EAF1FA]">
        <div className="flex items-center gap-2 font-bold">
          <Clock className="w-4 h-4 text-[#D9A441] flex-shrink-0" />
          <span>
            {language === 'ar'
              ? 'الأسبوع الدراسي: الأحد – الخميس | 8 حصص × 50 دقيقة (08:00 – 15:30)'
              : 'Week: Sun–Thu | 8 Periods × 50 mins (08:00 – 15:30)'}
          </span>
        </div>
        <div className="font-semibold">
          {language === 'ar'
            ? 'الفسحة الأولى (10:30-11:00) ← الحصة 4 | الفسحة الثانية (13:30-13:50) ← الحصة 7'
            : 'Break 1 (10:30–11:00) → Period 4 | Break 2 (13:30–13:50) → Period 7'}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-[#64748B] dark:text-[#94A3B8]">
          <Layers className="w-4 h-4 text-[#D9A441]" />
          <span>{language === 'ar' ? 'تصفية:' : 'Filter:'}</span>
        </div>

        {viewMode === 'daily' && (
          <select
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            className="px-3 py-2 rounded-xl input-futuristic font-bold"
          >
            {WORK_DAYS.map((d) => (
              <option key={d.id} value={d.id}>{language === 'ar' ? d.ar : d.en}</option>
            ))}
          </select>
        )}

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 rounded-xl input-futuristic font-bold"
        >
          <option value="">{language === 'ar' ? 'جميع الفصول' : 'All Classes'}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.code} • {language === 'ar' ? c.name_ar : c.name}</option>
          ))}
        </select>

        {adminMode && (
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl input-futuristic font-bold"
          >
            <option value="">{language === 'ar' ? 'كل المعلمين والمهندسين' : 'All Teachers & Engineers'}</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {language === 'ar' ? emp.full_name_ar : emp.full_name} ({emp.role})
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Add / Edit Period Form (No manual time inputs, Subject auto-loaded, Multi-class same period & Conditional Location) */}
      {showForm && canModify && (
        <form onSubmit={handleSave} className="glass-panel glass-panel-glow rounded-3xl p-5 sm:p-6 space-y-5 text-xs animate-enter">
          <h2 className="text-sm font-extrabold text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-2">
            {editingId
              ? (language === 'ar' ? 'تعديل تعيين حصة في الجدول' : 'Edit Period Slot')
              : (language === 'ar' ? 'إضافة حصة للجدول الرسمي (يدعم أكثر من فصل في نفس الحصة)' : 'Add Official Period Slot (Multi-Class Supported)')}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {adminMode && (
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'المعلم / المهندس' : 'Employee'} *</label>
                <select
                  required
                  value={formEmployeeId}
                  onChange={(e) => setFormEmployeeId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl input-futuristic font-bold"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {language === 'ar' ? emp.full_name_ar : emp.full_name} ({emp.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-bold mb-1">{language === 'ar' ? 'اليوم (الأحد - الخميس فقط)' : 'Day (Sun – Thu Only)'} *</label>
              <select
                required
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
                className="w-full h-10 px-3 rounded-xl input-futuristic font-bold"
              >
                {WORK_DAYS.map((d) => (
                  <option key={d.id} value={d.id}>{language === 'ar' ? d.ar : d.en}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">{language === 'ar' ? 'الحصة الرسمية (1 - 8)' : 'Official Period (1 - 8)'} *</label>
              <select
                required
                value={periodNumber}
                onChange={(e) => setPeriodNumber(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl input-futuristic font-bold"
              >
                {SCHOOL_PERIODS.map((p) => (
                  <option key={p.period} value={p.period}>
                    {language === 'ar' ? p.label_ar : p.label_en}
                  </option>
                ))}
              </select>
              <div className="text-[11px] font-mono text-[#0B2854] dark:text-[#D9A441] mt-1 font-bold">
                {language === 'ar' ? 'التوقيت التلقائي: ' : 'Auto Window: '}
                {selectedPeriodObj.start_time} – {selectedPeriodObj.end_time} (50m)
              </div>
            </div>

            {/* Subject: Automatically retrieved & locked for teachers with assigned subject */}
            <div>
              <label className="block font-bold mb-1">{language === 'ar' ? 'المادة / التخصص' : 'Assigned Subject'} *</label>
              {isTeacherProfileLockedSubject ? (
                <div className="h-10 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between font-bold text-emerald-700 dark:text-emerald-300">
                  <span>{effectiveSubject}</span>
                  <span className="text-[10px]">{language === 'ar' ? 'تلقائي من الملف' : 'From Profile'}</span>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    required
                    list="schedule-subjects-list"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={language === 'ar' ? 'مثال: Mechanics / Lab' : 'e.g. Mechanics / Lab'}
                    className="w-full h-10 px-3 rounded-xl input-futuristic"
                  />
                  <datalist id="schedule-subjects-list">
                    {subjects.map((s) => (
                      <option key={s.id} value={s.name}>{s.name_ar}</option>
                    ))}
                  </datalist>
                </>
              )}
            </div>
          </div>

          {/* Conditional Single vs Multi-Class Assignment */}
          {editingId ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#D9A441]/25">
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'الفصل الدراسي' : 'Class'} *</label>
                <select
                  required
                  value={editClassId}
                  onChange={(e) => setEditClassId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl input-futuristic font-bold"
                >
                  <option value="">{language === 'ar' ? '-- اختر الفصل --' : '-- Select Class --'}</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} • {language === 'ar' ? c.name_ar : c.name}
                    </option>
                  ))}
                </select>
              </div>

              {locationRules.required && (
                <div className="space-y-2">
                  <label className="block font-bold mb-1">{language === 'ar' ? 'المكان المعتمد للمادة' : 'Required Location'} *</label>
                  <select
                    required
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl input-futuristic font-bold"
                  >
                    <option value="">{language === 'ar' ? '-- اختر المكان --' : '-- Select Location --'}</option>
                    {locationRules.baseAllowed.map((loc) => (
                      <option key={loc} value={loc}>{loc}</option>
                    ))}
                    {locationRules.allowPlaygroundOption && editAllowPlayground && (
                      <option value="Playground">Playground</option>
                    )}
                  </select>
                  {locationRules.allowPlaygroundOption && (
                    <label className="flex items-center gap-2 font-bold text-[#64748B] dark:text-[#94A3B8] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editAllowPlayground}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditAllowPlayground(checked);
                          if (!checked && editLocation === 'Playground') {
                            setEditLocation(locationRules.baseAllowed[0]);
                          }
                        }}
                        className="accent-[#061B3A]"
                      />
                      <span>{language === 'ar' ? 'تفويض خاص لاستخدام الملعب (Playground)' : 'Authorize Playground Usage'}</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 pt-2 border-t border-[#D9A441]/25">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="font-bold text-[#061B3A] dark:text-white">
                  {language === 'ar'
                    ? 'اختر الفصل أو الفصول في هذه الحصة (يمكن تعليم عدة فصول لنفس الحصة بمكان مستقل لكل فصل):'
                    : 'Select Class(es) for this Period (multiple classes allowed with independent locations):'}
                </label>
                {!locationRules.required && (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    {language === 'ar' ? 'لا تتطلب هذه المادة تحديد مكان إضافي' : 'No extra location field required for this subject'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {classes.map((c) => {
                  const cfg = classSelections[c.id] || { selected: false, location: locationRules.baseAllowed[0] || '', allowPlayground: false };
                  const isSelected = Boolean(cfg.selected);
                  return (
                    <div
                      key={c.id}
                      className={`p-3 rounded-2xl border transition-all space-y-2 ${
                        isSelected
                          ? 'border-[#D9A441] bg-[#EAF1FA] dark:bg-[#0B2854]'
                          : 'border-[#0B2854]/15 dark:border-white/10 bg-[#F5F7FB] dark:bg-[#061B3A]/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleClassInMultiSelect(c.id)}
                        className="w-full flex items-center justify-between gap-2 text-left rtl:text-right font-bold"
                      >
                        <span className="flex items-center gap-2">
                          {isSelected ? <CheckSquare className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" /> : <Square className="w-4 h-4 text-[#94A3B8]" />}
                          <span className="font-mono font-black text-[#061B3A] dark:text-white">{c.code}</span>
                          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? c.name_ar : c.name}</span>
                        </span>
                      </button>

                      {isSelected && locationRules.required && (
                        <div className="space-y-1.5 pt-1 border-t border-[#D9A441]/25">
                          <select
                            value={cfg.location || ''}
                            onChange={(e) => updateClassAssignmentField(c.id, { location: e.target.value })}
                            className="w-full h-8 px-2 rounded-lg input-futuristic font-bold text-[11px]"
                          >
                            {locationRules.baseAllowed.map((loc) => (
                              <option key={loc} value={loc}>{loc}</option>
                            ))}
                            {locationRules.allowPlaygroundOption && cfg.allowPlayground && (
                              <option value="Playground">Playground</option>
                            )}
                          </select>
                          {locationRules.allowPlaygroundOption && (
                            <label className="flex items-center gap-1.5 text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(cfg.allowPlayground)}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  updateClassAssignmentField(c.id, {
                                    allowPlayground: checked,
                                    location: !checked && cfg.location === 'Playground' ? locationRules.baseAllowed[0] : cfg.location
                                  });
                                }}
                                className="accent-[#061B3A]"
                              />
                              <span>{language === 'ar' ? 'إتاحة الملعب (تفويض)' : 'Authorize Playground'}</span>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl btn-theme-secondary font-bold"
            >
              {language === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold flex items-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingId ? (language === 'ar' ? 'حفظ التعديلات' : 'Update Slot') : (language === 'ar' ? 'إضافة للجدول' : 'Save Slot(s)')}</span>
            </button>
          </div>
        </form>
      )}

      {/* Schedule Display */}
      {loading ? (
        <div className="glass-panel rounded-3xl py-14 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          {language === 'ar' ? 'جاري تحميل الجدول الدراسي...' : 'Loading schedules...'}
        </div>
      ) : filteredSchedules.length === 0 ? (
        <div className="glass-panel rounded-3xl py-16 text-center space-y-2">
          <Calendar className="w-10 h-10 mx-auto text-[#94A3B8]/60" />
          <div className="text-sm font-bold text-[#061B3A] dark:text-white">
            {language === 'ar' ? 'لا توجد حصص مسجلة في الجدول بعد' : 'No schedule entries recorded yet'}
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {canModify
              ? (language === 'ar' ? 'اضغط "إضافة حصة" لإدخال حصصك وتفعيل تنبيهات خروج الطلاب التلقائية.' : 'Click "Add Period" to configure sessions and receive schedule-matched student exit notifications.')
              : (language === 'ar' ? 'لا توجد حصص مطابقة للتصفية الحالية.' : 'No scheduled sessions match the selected filters.')}
          </p>
        </div>
      ) : viewMode === 'weekly' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {WORK_DAYS.map((day) => {
            const daySlots = filteredSchedules.filter((s) => s.day_of_week === day.id);
            return (
              <div key={day.id} className="glass-panel rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-2">
                  <span className="text-sm font-black text-[#061B3A] dark:text-white">
                    {language === 'ar' ? day.ar : day.en}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#061B3A] text-[#D9A441]">
                    {daySlots.length} {language === 'ar' ? 'حصة' : 'slots'}
                  </span>
                </div>

                {daySlots.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#94A3B8]">
                    {language === 'ar' ? 'لا توجد حصص' : 'No sessions'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {daySlots.map((slot) => {
                      const loc = slot.location || slot.room;
                      return (
                        <div key={slot.id} className="p-3.5 rounded-2xl glass-card space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-extrabold text-[#0B2854] dark:text-[#D9A441]">
                              {slot.period_number ? (language === 'ar' ? `ح${slot.period_number} ` : `P${slot.period_number} `) : ''}
                              {slot.start_time} - {slot.end_time}
                            </span>
                            <span className="px-2 py-0.5 rounded-md font-mono font-bold bg-[#061B3A] text-[#D9A441] text-[10px]">
                              {slot.class_code}
                            </span>
                          </div>
                          <div className="font-bold text-[#061B3A] dark:text-white flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-[#D9A441]" />
                            <span>{slot.subject}</span>
                          </div>
                          {adminMode && (
                            <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                              {language === 'ar' ? slot.employee_name_ar : slot.employee_name} ({slot.employee_role})
                            </div>
                          )}
                          {loc && (
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              <span>{loc}</span>
                            </div>
                          )}
                          {canModify && (
                            <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-[#D9A441]/20">
                              <button
                                type="button"
                                onClick={() => openEditForm(slot)}
                                className="text-[11px] font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{language === 'ar' ? 'تعديل' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(slot.id)}
                                className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>{language === 'ar' ? 'حذف' : 'Delete'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-6 space-y-3">
          {filteredSchedules.map((slot) => {
            const loc = slot.location || slot.room;
            return (
              <div key={slot.id} className="p-4 rounded-2xl glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-extrabold text-[#0B2854] dark:text-[#D9A441]">
                      {slot.period_number ? (language === 'ar' ? `الحصة ${slot.period_number} • ` : `Period ${slot.period_number} • `) : ''}
                      {slot.start_time} → {slot.end_time}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#061B3A] text-[#D9A441] font-mono font-bold">{slot.class_code}</span>
                    <span className="font-bold text-[#061B3A] dark:text-white">{slot.subject}</span>
                  </div>
                  <div className="text-[#64748B] dark:text-[#94A3B8]">
                    {adminMode ? `${language === 'ar' ? slot.employee_name_ar : slot.employee_name} • ` : ''}
                    {loc ? `${loc} • ` : ''}
                    {language === 'ar' ? slot.class_name_ar : slot.class_name}
                  </div>
                </div>
                {canModify && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(slot)}
                      className="px-3 py-1.5 rounded-xl btn-theme-secondary font-bold flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{language === 'ar' ? 'تعديل' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(slot.id)}
                      className="px-3 py-1.5 rounded-xl border border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{language === 'ar' ? 'حذف' : 'Delete'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
