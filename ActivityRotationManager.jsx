import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Palette, RefreshCw, Users, CheckCircle2, AlertCircle, Clock,
  Loader2, Sparkles, Sliders, PlusCircle, History, MapPin, UserCheck
} from 'lucide-react';

const ACTIVITY_LABELS = {
  Drama: { ar: 'المسرح (Drama)', en: 'Drama', badge: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/35' },
  Art: { ar: 'التربية الفنية (Art)', en: 'Art', badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35' },
  Music: { ar: 'الموسيقى (Music)', en: 'Music', badge: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/35' }
};

export default function ActivityRotationManager() {
  const { token } = useAuth();
  const { language } = useLanguage();

  const [data, setData] = useState(null);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Config interval state (Student Affairs / Super Admin)
  const [intervalInput, setIntervalInput] = useState('5');
  const [savingConfig, setSavingConfig] = useState(false);

  // Student batch assignment state
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [assignGroup, setAssignGroup] = useState('A');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignLocation, setAssignLocation] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Record lesson state
  const [lessonDate, setLessonDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [lessonPeriod, setLessonPeriod] = useState('');
  const [lessonNotes, setLessonNotes] = useState('');
  const [recordingLesson, setRecordingLesson] = useState(false);
  const [confirmingCycle, setConfirmingCycle] = useState(false);

  const loadOverview = useCallback(async (classIdOverride) => {
    try {
      setLoading(true);
      const targetClass = classIdOverride !== undefined ? classIdOverride : selectedClassId;
      const qs = targetClass ? `?class_id=${encodeURIComponent(targetClass)}` : '';
      const res = await fetch(`/api/activities/overview${qs}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || (language === 'ar' ? 'تعذر تحميل بيانات الأنشطة.' : 'Failed to load activity overview.'));
      } else {
        setData(json);
        if (json.selectedClass?.id && !selectedClassId) {
          setSelectedClassId(json.selectedClass.id);
        }
        if (json.rotationInterval) {
          setIntervalInput(String(json.rotationInterval));
        }
        setSelectedStudentIds([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, selectedClassId, language]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const currentCycle = data?.currentCycle;
  const targetActivityForGroup = currentCycle ? currentCycle[`group_${assignGroup.toLowerCase()}_activity`] : 'Drama';

  const matchingTeachers = (data?.activityTeachers || []).filter(
    (t) => t.subject === targetActivityForGroup
  );

  const allowedLocationsForTarget = ['Classroom', `${targetActivityForGroup} Laboratory`, 'Playground'];

  useEffect(() => {
    if (!assignLocation || !allowedLocationsForTarget.includes(assignLocation)) {
      setAssignLocation(`${targetActivityForGroup} Laboratory`);
    }
  }, [targetActivityForGroup]);

  const toggleStudent = (id) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAllStudents = () => {
    const allIds = (data?.students || []).map((s) => s.id);
    if (selectedStudentIds.length === allIds.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(allIds);
    }
  };

  const handleSaveInterval = async (e) => {
    e.preventDefault();
    if (savingConfig) return;
    setError('');
    setSuccessMsg('');
    setSavingConfig(true);
    try {
      const res = await fetch('/api/activities/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ interval_lessons: parseInt(intervalInput, 10) })
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to update rotation interval');
      } else {
        setSuccessMsg(json.message);
        await loadOverview();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (assigning) return;
    setError('');
    setSuccessMsg('');

    if (selectedStudentIds.length === 0) {
      setError(language === 'ar' ? 'يرجى تحديد طالب واحد على الأقل من الجدول.' : 'Please select at least one student.');
      return;
    }

    setAssigning(true);
    try {
      const res = await fetch('/api/activities/assign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          class_id: data?.selectedClass?.id,
          student_ids: selectedStudentIds,
          group_code: assignGroup,
          teacher_user_id: assignTeacherId || undefined,
          location: assignLocation
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Assignment failed');
      } else {
        setSuccessMsg(json.message);
        await loadOverview();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setAssigning(false);
    }
  };

  const handleRecordLesson = async (e) => {
    e.preventDefault();
    if (recordingLesson) return;
    setError('');
    setSuccessMsg('');
    setRecordingLesson(true);
    try {
      const res = await fetch('/api/activities/record-lesson', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          class_id: data?.selectedClass?.id,
          lesson_date: lessonDate,
          period_number: lessonPeriod ? parseInt(lessonPeriod, 10) : undefined,
          notes: lessonNotes.trim() || undefined
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to record activity lesson');
      } else {
        setSuccessMsg(json.message);
        setLessonNotes('');
        await loadOverview();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRecordingLesson(false);
    }
  };

  const handleConfirmCycle = async () => {
    if (confirmingCycle) return;
    setError('');
    setSuccessMsg('');
    setConfirmingCycle(true);
    try {
      const res = await fetch('/api/activities/confirm-cycle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          class_id: data?.selectedClass?.id,
          cycle_number: currentCycle?.cycle_number
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Confirmation failed');
      } else {
        setSuccessMsg(json.message);
        await loadOverview();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setConfirmingCycle(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="glass-panel rounded-3xl py-16 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
        {language === 'ar' ? 'جاري تحميل نظام إدارة وتبديل الأنشطة...' : 'Loading Activity Rotation Management System...'}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Header Banner */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{language === 'ar' ? 'المسرح • التربية الفنية • الموسيقى' : 'Drama • Art • Music'}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#D9A441]" />
            <span>{language === 'ar' ? 'نظام إدارة وتبديل مجموعات الأنشطة' : 'Activity Rotation Management System'}</span>
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'تقسيم الفصول إلى 3 مجموعات (A, B, C) مع تبديل تلقائي كل 5 حصص نشاط محتسبة. لا يُسمح للطلاب بتعديل المجموعات.'
              : 'Organize classes into 3 groups (A, B, C) with automatic rotation every 5 counted activity lessons. Students cannot self-modify.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              loadOverview(e.target.value);
            }}
            className="h-10 px-3 rounded-xl input-futuristic font-bold min-w-[160px]"
          >
            {(data?.classes || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} • {language === 'ar' ? c.name_ar : c.name}
              </option>
            ))}
          </select>
        </div>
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

      {/* Pending Rotation Confirmation Alert */}
      {currentCycle?.status === 'pending_assignment' && data?.canManage && (
        <div className="p-5 rounded-3xl bg-[#D9A441]/15 border border-[#D9A441]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <div className="text-sm font-black text-[#061B3A] dark:text-[#D9A441] flex items-center gap-2">
              <RefreshCw className="w-4 h-4" />
              <span>
                {language === 'ar'
                  ? `الدورة رقم ${currentCycle.cycle_number} بانتظار المراجعة وتأكيد التفعيل`
                  : `Cycle #${currentCycle.cycle_number} is Pending Updated Confirmation`}
              </span>
            </div>
            <p className="text-[#334155] dark:text-[#EAF1FA]">
              {language === 'ar'
                ? 'تم إغلاق الدورة السابقة وحظر الجلسات القديمة عن الطلاب. اضغط تأكيد وتفعيل بعد مراجعة التوزيع لإتاحة الدورة الجديدة في حسابات الطلاب.'
                : 'Previous cycle is closed and outdated sessions are blocked. Confirm & activate once assignments are verified to make the new cycle live.'}
            </p>
          </div>
          <button
            type="button"
            disabled={confirmingCycle}
            onClick={handleConfirmCycle}
            className="px-5 py-2.5 rounded-xl btn-theme-gold font-extrabold flex items-center justify-center gap-2 flex-shrink-0"
          >
            {confirmingCycle ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{language === 'ar' ? 'تأكيد وتفعيل الدورة الجديدة' : 'Confirm & Activate Cycle'}</span>
          </button>
        </div>
      )}

      {/* 3 Groups & Progress Metrics */}
      {currentCycle && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Cycle Progress Card */}
          <div className="glass-card rounded-2xl p-4 space-y-2 border border-[#D9A441]/40">
            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span className="font-bold">{language === 'ar' ? 'تقدم الدورة الحالية' : 'Cycle Progress'}</span>
              <RefreshCw className="w-4 h-4 text-[#D9A441]" />
            </div>
            <div className="text-2xl font-black text-[#061B3A] dark:text-white">
              {language === 'ar' ? `الدورة ${currentCycle.cycle_number}` : `Cycle ${currentCycle.cycle_number}`}
            </div>
            <div className="text-xs font-extrabold text-[#0B2854] dark:text-[#D9A441]">
              {currentCycle.lessons_recorded} / {currentCycle.interval_lessons}{' '}
              {language === 'ar' ? 'حصص نشاط محتسبة' : 'counted activity lessons'}
            </div>
            <div className="h-2 w-full rounded-full bg-[#EAF1FA] dark:bg-[#061B3A] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#061B3A] via-[#D9A441] to-emerald-500 transition-all"
                style={{ width: `${Math.min(100, Math.round((currentCycle.lessons_recorded / Math.max(1, currentCycle.interval_lessons)) * 100))}%` }}
              />
            </div>
          </div>

          {(data?.groups || []).map((grp) => {
            const actMeta = ACTIVITY_LABELS[grp.current_activity] || ACTIVITY_LABELS.Drama;
            const nextMeta = ACTIVITY_LABELS[grp.next_activity] || ACTIVITY_LABELS.Art;
            const grpCount = (data?.students || []).filter((s) => s.group_code === grp.group_code).length;
            return (
              <div key={grp.id} className="glass-card rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-[#061B3A] dark:text-white">
                    {language === 'ar' ? grp.name_ar : grp.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441]">
                    {grpCount} {language === 'ar' ? 'طالب' : 'students'}
                  </span>
                </div>
                <div className={`inline-block px-2.5 py-1 rounded-lg text-xs font-extrabold border ${actMeta.badge}`}>
                  {language === 'ar' ? actMeta.ar : actMeta.en}
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {language === 'ar' ? 'التبديل القادم: ' : 'Next Rotation: '}
                  <span className="font-bold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? nextMeta.ar : nextMeta.en}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action Panels (Record Lesson + Student Affairs Interval Config) */}
      {(data?.canManage || data?.canConfigureInterval) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data?.canManage && (
            <form onSubmit={handleRecordLesson} className="glass-panel rounded-3xl p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-sm text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-2">
                <PlusCircle className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? 'احتساب حصة نشاط مدرسي (تستثني الحصص الدراسية والفسح)' : 'Record Counted Activity Lesson'}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'التاريخ' : 'Date'}</label>
                  <input type="date" required value={lessonDate} onChange={(e) => setLessonDate(e.target.value)} className="w-full h-9 px-2.5 rounded-xl input-futuristic" />
                </div>
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'الحصة (1-8 اختياري)' : 'Period (1-8 Opt.)'}</label>
                  <select value={lessonPeriod} onChange={(e) => setLessonPeriod(e.target.value)} className="w-full h-9 px-2.5 rounded-xl input-futuristic">
                    <option value="">{language === 'ar' ? 'عام' : 'General'}</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                      <option key={p} value={p}>{language === 'ar' ? `الحصة ${p}` : `Period ${p}`}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'ملاحظات' : 'Notes'}</label>
                  <input type="text" value={lessonNotes} onChange={(e) => setLessonNotes(e.target.value)} placeholder={language === 'ar' ? 'اختياري' : 'Optional'} className="w-full h-9 px-2.5 rounded-xl input-futuristic" />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={recordingLesson || currentCycle?.status === 'pending_assignment'}
                  className="px-4 py-2 rounded-xl btn-theme-primary font-extrabold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {recordingLesson ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4 text-[#D9A441]" />}
                  <span>{language === 'ar' ? 'تسجيل حصة نشاط' : 'Log Activity Lesson'}</span>
                </button>
              </div>
            </form>
          )}

          {data?.canConfigureInterval && (
            <form onSubmit={handleSaveInterval} className="glass-panel rounded-3xl p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-sm text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-2">
                <Sliders className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? 'ضبط عدد حصص التبديل (شؤون الطلاب)' : 'Configure Rotation Interval (Student Affairs)'}</span>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="flex-1">
                  <label className="block font-bold mb-1">
                    {language === 'ar' ? 'عدد حصص النشاط قبل التبديل التلقائي (الافتراضي 5)' : 'Activity Lessons per Rotation (Default 5)'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    required
                    value={intervalInput}
                    onChange={(e) => setIntervalInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl input-futuristic font-mono font-bold"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="px-5 h-9 rounded-xl btn-theme-secondary font-extrabold flex items-center justify-center gap-1.5"
                >
                  {savingConfig && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{language === 'ar' ? 'حفظ الإعداد' : 'Update Interval'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Assign Students to Groups Table */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#D9A441]/30 pb-3">
          <h2 className="text-sm font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D9A441]" />
            <span>
              {language === 'ar'
                ? `توزيع طلاب فصل ${data?.selectedClass?.code || ''} على المجموعات (A / B / C)`
                : `Class ${data?.selectedClass?.code || ''} Student Group Assignments (A / B / C)`}
            </span>
          </h2>

          {data?.canManage && (
            <form onSubmit={handleAssignSubmit} className="flex flex-wrap items-center gap-2">
              <select value={assignGroup} onChange={(e) => setAssignGroup(e.target.value)} className="h-9 px-2.5 rounded-xl input-futuristic font-bold">
                <option value="A">{language === 'ar' ? `المجموعة A (${currentCycle?.group_a_activity})` : `Group A (${currentCycle?.group_a_activity})`}</option>
                <option value="B">{language === 'ar' ? `المجموعة B (${currentCycle?.group_b_activity})` : `Group B (${currentCycle?.group_b_activity})`}</option>
                <option value="C">{language === 'ar' ? `المجموعة C (${currentCycle?.group_c_activity})` : `Group C (${currentCycle?.group_c_activity})`}</option>
              </select>

              <select value={assignTeacherId} onChange={(e) => setAssignTeacherId(e.target.value)} className="h-9 px-2.5 rounded-xl input-futuristic font-bold">
                <option value="">{language === 'ar' ? `معلم ${targetActivityForGroup} (تلقائي)` : `Auto ${targetActivityForGroup} Teacher`}</option>
                {matchingTeachers.map((t) => (
                  <option key={t.id} value={t.id}>{language === 'ar' ? t.full_name_ar : t.full_name}</option>
                ))}
              </select>

              <select value={assignLocation} onChange={(e) => setAssignLocation(e.target.value)} className="h-9 px-2.5 rounded-xl input-futuristic font-bold">
                {allowedLocationsForTarget.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>

              <button
                type="submit"
                disabled={assigning}
                className="h-9 px-4 rounded-xl btn-theme-primary font-extrabold flex items-center gap-1.5"
              >
                {assigning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5 text-[#D9A441]" />}
                <span>{language === 'ar' ? `تعيين المحدد (${selectedStudentIds.length})` : `Assign (${selectedStudentIds.length})`}</span>
              </button>
            </form>
          )}
        </div>

        {(data?.students || []).length === 0 ? (
          <div className="py-10 text-center text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا يوجد طلاب مسجلون في هذا الفصل حالياً' : 'No active students found in this class'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right rtl:text-right ltr:text-left">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                  {data?.canManage && (
                    <th className="py-2.5 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.length === (data?.students || []).length && data.students.length > 0}
                        onChange={toggleAllStudents}
                        className="accent-[#061B3A]"
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-3">{language === 'ar' ? 'الكود' : 'ID'}</th>
                  <th className="py-2.5 px-3">{language === 'ar' ? 'الطالب' : 'Student'}</th>
                  <th className="py-2.5 px-3">{language === 'ar' ? 'المجموعة' : 'Group'}</th>
                  <th className="py-2.5 px-3">{language === 'ar' ? 'النشاط' : 'Activity'}</th>
                  <th className="py-2.5 px-3">{language === 'ar' ? 'المعلم' : 'Teacher'}</th>
                  <th className="py-2.5 px-3">{language === 'ar' ? 'المكان' : 'Location'}</th>
                  <th className="py-2.5 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10">
                {(data?.students || []).map((st) => {
                  const actBadge = st.activity_type ? (ACTIVITY_LABELS[st.activity_type]?.badge || '') : '';
                  return (
                    <tr key={st.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/60">
                      {data?.canManage && (
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={selectedStudentIds.includes(st.id)}
                            onChange={() => toggleStudent(st.id)}
                            className="accent-[#061B3A]"
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{st.student_id}</td>
                      <td className="py-2.5 px-3 font-bold text-[#061B3A] dark:text-white">{language === 'ar' ? st.full_name_ar : st.full_name}</td>
                      <td className="py-2.5 px-3 font-black">{st.group_code || '—'}</td>
                      <td className="py-2.5 px-3">
                        {st.activity_type ? (
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${actBadge}`}>
                            {st.activity_type}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="py-2.5 px-3">{language === 'ar' ? (st.teacher_name_ar || st.teacher_name || '—') : (st.teacher_name || '—')}</td>
                      <td className="py-2.5 px-3 flex items-center gap-1">
                        {st.location ? (
                          <>
                            <MapPin className="w-3 h-3 text-[#D9A441]" />
                            <span>{st.location}</span>
                          </>
                        ) : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-bold">
                        {st.assignment_status === 'active' && <span className="text-emerald-600 dark:text-emerald-400">{language === 'ar' ? 'نشط' : 'Active'}</span>}
                        {st.assignment_status === 'pending_update' && <span className="text-[#9A6E1B] dark:text-[#D9A441]">{language === 'ar' ? 'بانتظار التأكيد' : 'Pending Confirm'}</span>}
                        {!st.assignment_status && <span className="text-[#94A3B8]">{language === 'ar' ? 'غير معين' : 'Unassigned'}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cycle History */}
      {(data?.cycleHistory || []).length > 0 && (
        <div className="glass-panel rounded-3xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2 border-b border-[#D9A441]/30 pb-2">
            <History className="w-4 h-4 text-[#D9A441]" />
            <span>{language === 'ar' ? 'سجل دورات النشاط السابقة والحالية' : 'Rotation Cycles History'}</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right rtl:text-right ltr:text-left">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] text-[#061B3A] dark:text-[#D9A441] font-bold">
                  <th className="py-2 px-3">{language === 'ar' ? 'الدورة' : 'Cycle'}</th>
                  <th className="py-2 px-3">Group A</th>
                  <th className="py-2 px-3">Group B</th>
                  <th className="py-2 px-3">Group C</th>
                  <th className="py-2 px-3">{language === 'ar' ? 'الحصص' : 'Lessons'}</th>
                  <th className="py-2 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10">
                {data.cycleHistory.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 px-3 font-mono font-bold">#{c.cycle_number}</td>
                    <td className="py-2 px-3 font-bold">{c.group_a_activity}</td>
                    <td className="py-2 px-3 font-bold">{c.group_b_activity}</td>
                    <td className="py-2 px-3 font-bold">{c.group_c_activity}</td>
                    <td className="py-2 px-3 font-mono">{c.lessons_recorded} / {c.interval_lessons}</td>
                    <td className="py-2 px-3 font-bold">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
