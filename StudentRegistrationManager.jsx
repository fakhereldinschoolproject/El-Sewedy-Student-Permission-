import React, { useState, useEffect, useMemo } from 'react';
import {
  UserPlus, Search, Edit3, CheckCircle2, AlertTriangle,
  Users, Hash, BadgeCheck, Clock, Loader2, X, ShieldCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  validateArabicFullName,
  validateStudentIdFormat,
  normalizeArabicName
} from '../utils/validation';

export default function StudentRegistrationManager() {
  const { user, token } = useAuth();
  const { language } = useLanguage();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Add Student Form State (strictly empty initially)
  const [newNameAr, setNewNameAr] = useState('');
  const [newCode, setNewCode] = useState('');
  const [addErrors, setAddErrors] = useState({});
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [bannerSuccess, setBannerSuccess] = useState('');
  const [bannerError, setBannerError] = useState('');

  // Edit Student Modal State
  const [editingStudent, setEditingStudent] = useState(null);
  const [editNameAr, setEditNameAr] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editErrors, setEditErrors] = useState({});
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editServerError, setEditServerError] = useState('');

  const fetchOfficialStudents = async () => {
    setLoading(true);
    setFetchError('');
    try {
      const res = await fetch('/api/student-affairs/students', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تحميل قائمة الطلاب الرسمية.');
      }
      setStudents(Array.isArray(data.students) ? data.students : []);
    } catch (err) {
      setFetchError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token && ['Student Affairs', 'Super Admin'].includes(user?.role)) {
      fetchOfficialStudents();
    }
  }, [token, user?.role]);

  // Client-side search across Arabic name and 6-digit student code
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      String(s.full_name_ar || '').toLowerCase().includes(q) ||
      String(s.student_id || '').toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const registeredCount = useMemo(() => students.filter((s) => s.is_registered).length, [students]);
  const unregisteredCount = students.length - registeredCount;

  if (!['Student Affairs', 'Super Admin'].includes(user?.role)) {
    return (
      <div className="glass-panel rounded-3xl p-8 border border-rose-500/40 text-center text-sm font-bold text-rose-700 dark:text-rose-300">
        {language === 'ar'
          ? 'غير مصرح بالوصول: هذا القسم مخصص لشئون الطلاب والسوبر أدمن.'
          : 'Unauthorized: Student Affairs or Super Admin role is required.'}
      </div>
    );
  }

  const validateFormFields = (nameVal, codeVal) => {
    const errs = {};
    const nameErr = validateArabicFullName(nameVal, 'ar');
    if (nameErr) errs.full_name_ar = nameErr;
    const codeErr = validateStudentIdFormat(codeVal, 'ar');
    if (codeErr) errs.student_id = codeErr;
    return errs;
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    setBannerSuccess('');
    setBannerError('');

    const errs = validateFormFields(newNameAr, newCode);
    if (Object.keys(errs).length > 0) {
      setAddErrors(errs);
      return;
    }

    setAddSubmitting(true);
    try {
      const res = await fetch('/api/student-affairs/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          full_name_ar: normalizeArabicName(newNameAr),
          student_id: String(newCode).trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors) setAddErrors(data.fieldErrors);
        setBannerError(data.error || 'تعذر إضافة الطالب، يرجى مراجعة البيانات.');
        return;
      }

      setNewNameAr('');
      setNewCode('');
      setAddErrors({});
      setBannerSuccess(
        data.message || `تم إضافة الطالب (${data.student?.full_name_ar}) بكود (${data.student?.student_id}) بنجاح.`
      );
      await fetchOfficialStudents();
    } catch (err) {
      setBannerError(err.message || 'حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setAddSubmitting(false);
    }
  };

  const openEditModal = (student) => {
    setEditingStudent(student);
    setEditNameAr(student.full_name_ar || '');
    setEditCode(String(student.student_id || ''));
    setEditErrors({});
    setEditServerError('');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;
    setEditServerError('');

    const errs = validateFormFields(editNameAr, editCode);
    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      return;
    }

    setEditSubmitting(true);
    try {
      const res = await fetch(`/api/student-affairs/students/${editingStudent.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          full_name_ar: normalizeArabicName(editNameAr),
          student_id: String(editCode).trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors) setEditErrors(data.fieldErrors);
        setEditServerError(data.error || 'فشل تحديث بيانات الطالب.');
        return;
      }

      setEditingStudent(null);
      setBannerError('');
      setBannerSuccess(data.message || 'تم تحديث بيانات الطالب بنجاح.');
      await fetchOfficialStudents();
    } catch (err) {
      setEditServerError(err.message || 'حدث خطأ في الاتصال بالخادم.');
    } finally {
      setEditSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-enter" dir="rtl">
      {/* Section Header & Summary Stats */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>السجل الرسمي المعتمد لشئون الطلاب</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            إدارة بيانات الطلاب
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
            تسجيل وتعديل الاسم الرسمي باللغة العربية وكود الطالب المكوّن من 6 أرقام للتحكم في صلاحية تفعيل حسابات الطلاب
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
          <div className="px-3.5 py-2.5 rounded-2xl glass-card text-center">
            <div className="text-lg font-black text-[#061B3A] dark:text-white font-mono">{students.length}</div>
            <div className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">إجمالي السجلات</div>
          </div>
          <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-center">
            <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">{registeredCount}</div>
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">حسابات مفعّلة</div>
          </div>
          <div className="px-3.5 py-2.5 rounded-2xl bg-[#D9A441]/12 border border-[#D9A441]/35 text-center">
            <div className="text-lg font-black text-[#9A6E1B] dark:text-[#D9A441] font-mono">{unregisteredCount}</div>
            <div className="text-[11px] font-semibold text-[#9A6E1B] dark:text-[#D9A441]">بانتظار التسجيل</div>
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {bannerSuccess && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-bold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerSuccess('')}
            className="p-1 rounded-lg hover:bg-emerald-500/20"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {bannerError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-500/12 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-bold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError('')}
            className="p-1 rounded-lg hover:bg-rose-500/20"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add New Student Form */}
      <div className="glass-panel rounded-3xl p-6">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-9 h-9 rounded-xl bg-[#061B3A] border border-[#D9A441]/45 flex items-center justify-center text-[#D9A441]">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#061B3A] dark:text-white">
              إضافة طالب جديد
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              أدخل الاسم الكامل باللغة العربية وكود الطالب المكوّن من 6 أرقام بالضبط (يحفظ الأصفار في البداية مثل 001234)
            </p>
          </div>
        </div>

        <form onSubmit={handleAddStudent} noValidate className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Arabic Full Name */}
          <div className="md:col-span-6 space-y-1.5">
            <label htmlFor="sa-add-name-ar" className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1]">
              اسم الطالب باللغة العربية <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Users className="w-4 h-4 text-[#94A3B8] absolute right-3.5 top-3.5 pointer-events-none" />
              <input
                id="sa-add-name-ar"
                type="text"
                value={newNameAr}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewNameAr(val);
                  if (addErrors.full_name_ar) {
                    setAddErrors((prev) => ({
                      ...prev,
                      full_name_ar: validateArabicFullName(val, 'ar')
                    }));
                  }
                }}
                placeholder="مثال: أحمد محمد محمود علي"
                className={`w-full pr-10 pl-4 py-3 rounded-xl input-futuristic text-xs sm:text-sm font-medium ${
                  addErrors.full_name_ar ? '!border-rose-500' : ''
                }`}
              />
            </div>
            {addErrors.full_name_ar && (
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{addErrors.full_name_ar}</p>
            )}
          </div>

          {/* 6-Digit Student Code */}
          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="sa-add-code" className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1]">
              كود الطالب (6 أرقام) <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Hash className="w-4 h-4 text-[#94A3B8] absolute right-3.5 top-3.5 pointer-events-none" />
              <input
                id="sa-add-code"
                type="text"
                inputMode="numeric"
                maxLength={8}
                dir="ltr"
                value={newCode}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewCode(val);
                  if (addErrors.student_id) {
                    setAddErrors((prev) => ({
                      ...prev,
                      student_id: validateStudentIdFormat(val, 'ar')
                    }));
                  }
                }}
                placeholder="001234"
                className={`w-full pr-10 pl-4 py-3 rounded-xl input-futuristic text-xs sm:text-sm font-mono font-bold tracking-widest placeholder:font-sans placeholder:tracking-normal ${
                  addErrors.student_id ? '!border-rose-500' : ''
                }`}
              />
            </div>
            {addErrors.student_id && (
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{addErrors.student_id}</p>
            )}
          </div>

          {/* Submit */}
          <div className="md:col-span-3 md:pt-6">
            <button
              type="submit"
              disabled={addSubmitting}
              className="w-full py-3 px-4 rounded-xl btn-theme-primary font-black text-xs sm:text-sm disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {addSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري الحفظ...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 text-[#D9A441]" />
                  <span>إضافة طالب جديد</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Existing Students Table & Search */}
      <div className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-[#061B3A] dark:text-white">
              سجل الطلاب المسجلين
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              ابحث بالاسم العربي أو كود الطالب المكوّن من 6 أرقام وقم بتعديل البيانات عند الحاجة
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#94A3B8] absolute right-3.5 top-3 pointer-events-none" />
            <input
              id="sa-search-students"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الطالب أو كود الطالب..."
              className="w-full pr-10 pl-4 py-2.5 rounded-xl input-futuristic text-xs font-medium"
            />
          </div>
        </div>

        {fetchError ? (
          <div className="p-4 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-xs font-bold text-rose-700 dark:text-rose-300">
            {fetchError}
          </div>
        ) : loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
            <Loader2 className="w-5 h-5 animate-spin text-[#061B3A] dark:text-[#D9A441]" />
            <span>جاري تحميل سجلات الطلاب...</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-12 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
            {searchQuery.trim()
              ? 'لا توجد سجلات طلاب مطابقة لبحثك الحالي.'
              : 'لا يوجد طلاب مسجلون في السجل الرسمي بعد.'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[11px] font-black text-[#061B3A] dark:text-[#D9A441]">
                  <th className="py-3.5 px-4">اسم الطالب باللغة العربية</th>
                  <th className="py-3.5 px-4">كود الطالب</th>
                  <th className="py-3.5 px-4">حالة تسجيل الحساب</th>
                  <th className="py-3.5 px-4 text-center">تعديل البيانات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 text-xs sm:text-sm">
                {filteredStudents.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-bold text-[#061B3A] dark:text-white">
                      {s.full_name_ar}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold tracking-wider">
                      <span dir="ltr" className="inline-block px-2.5 py-1 rounded-lg bg-[#EAF1FA] dark:bg-[#061B3A] text-[#0B2854] dark:text-[#D9A441] border border-[#D9A441]/35">
                        {s.student_id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {s.is_registered ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>تم تسجيل الحساب</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#D9A441]/15 text-[#9A6E1B] dark:text-[#D9A441] border border-[#D9A441]/35">
                          <Clock className="w-3.5 h-3.5" />
                          <span>لم يُسجَّل بعد</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-theme-secondary text-xs font-bold"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#061B3A] dark:text-[#D9A441]" />
                        <span>تعديل البيانات</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow w-full max-w-lg rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#061B3A] border border-[#D9A441]/45 flex items-center justify-center text-[#D9A441]">
                  <Edit3 className="w-4 h-4" />
                </div>
                <h3 className="text-base font-black text-[#061B3A] dark:text-white">
                  تعديل بيانات الطالب
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-xl text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingStudent.is_registered && (
              <div className="p-3.5 rounded-2xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/40 text-[#061B3A] dark:text-[#EAF1FA] text-xs font-semibold leading-relaxed">
                هذا الطالب قام بتسجيل وتفعيل حسابه بالفعل. سيتم تحديث بيانات السجل الرسمي وربطها بنفس حسابه الحالي تلقائياً دون إنشاء حساب ثانٍ.
              </div>
            )}

            {editServerError && (
              <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/40 text-xs font-bold text-rose-700 dark:text-rose-300">
                {editServerError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="sa-edit-name-ar" className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1]">
                  اسم الطالب باللغة العربية <span className="text-rose-600">*</span>
                </label>
                <input
                  id="sa-edit-name-ar"
                  type="text"
                  value={editNameAr}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditNameAr(val);
                    if (editErrors.full_name_ar) {
                      setEditErrors((prev) => ({
                        ...prev,
                        full_name_ar: validateArabicFullName(val, 'ar')
                      }));
                    }
                  }}
                  className={`w-full px-4 py-3 rounded-xl input-futuristic text-xs sm:text-sm font-medium ${
                    editErrors.full_name_ar ? '!border-rose-500' : ''
                  }`}
                />
                {editErrors.full_name_ar && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{editErrors.full_name_ar}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sa-edit-code" className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1]">
                  كود الطالب (6 أرقام) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="sa-edit-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  dir="ltr"
                  value={editCode}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditCode(val);
                    if (editErrors.student_id) {
                      setEditErrors((prev) => ({
                        ...prev,
                        student_id: validateStudentIdFormat(val, 'ar')
                      }));
                    }
                  }}
                  className={`w-full px-4 py-3 rounded-xl input-futuristic text-xs sm:text-sm font-mono font-bold tracking-widest ${
                    editErrors.student_id ? '!border-rose-500' : ''
                  }`}
                />
                {editErrors.student_id && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{editErrors.student_id}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#D9A441]/25">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="px-5 py-2.5 rounded-xl btn-theme-primary font-black text-xs flex items-center gap-2 disabled:opacity-60"
                >
                  {editSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري التحديث...</span>
                    </>
                  ) : (
                    <span>حفظ التعديلات</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
