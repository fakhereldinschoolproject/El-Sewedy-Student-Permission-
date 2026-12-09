import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Users, Search, PlusCircle, Filter, ChevronRight, ChevronLeft,
  UserCheck, FileText, Phone, Calendar, ShieldCheck, MapPin, X, User
} from 'lucide-react';
import ApprovalTimeline from '../components/ApprovalTimeline';

export default function StudentRecords() {
  const { user, token } = useAuth();
  const { language, t } = useLanguage();

  const [students, setStudents] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [classes, setClasses] = useState([]);

  // Selected student profile view modal
  const [selectedStudentProfile, setSelectedStudentProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // Add student modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newStudent, setNewStudent] = useState({
    student_id: '',
    full_name: '',
    full_name_ar: '',
    batch_id: 'b_junior',
    class_id: 'c_j1',
    parent_name: '',
    parent_phone: '',
    national_id: '',
    birth_date: '2010-01-01',
    address: ''
  });

  const fetchStudents = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page,
        limit: 15,
        query: searchQuery,
        batch_id: batchFilter,
        class_id: classFilter
      });

      const res = await fetch(`/api/students?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStudents(data.students || []);
        setTotal(data.total || 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudents();
  }, [token, page, searchQuery, batchFilter, classFilter]);

  useEffect(() => {
    fetch('/api/classes', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(d => setClasses(d))
      .catch(console.error);
  }, [token]);

  const handleOpenProfile = async (stdId) => {
    try {
      setProfileLoading(true);
      const res = await fetch(`/api/students/${stdId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setSelectedStudentProfile(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(newStudent)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add student');

      alert(language === 'ar' ? 'تم تسجيل الطالب بنجاح وإنشاء حسابه بالمنظومة!' : 'Student created successfully!');
      setShowAddModal(false);
      fetchStudents();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-[#0B2854]/15 dark:border-[#D9A441]/25 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            {t.navStudents}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'البحث المركزي والملفات الأكاديمية وسجلات أذونات الخروج الشاملة'
              : 'Global student directory and comprehensive permission profiles'}
          </p>
        </div>

        {['Student Affairs', 'Super Admin'].includes(user?.role) ? (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl btn-theme-primary font-black text-xs"
          >
            <PlusCircle className="w-4 h-4 text-[#D9A441]" />
            <span>{language === 'ar' ? 'تسجيل طالب جديد' : 'Register New Student'}</span>
          </button>
        ) : (
          <span className="px-3 py-1.5 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/35 text-[#061B3A] dark:text-[#D9A441] text-xs font-extrabold">
            {language === 'ar' ? 'عرض فقط (دون صلاحية تعديل)' : 'Read-Only View'}
          </span>
        )}
      </div>

      {/* Filters & Search Bar */}
      <div className="glass-panel rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3.5 rtl:right-3.5 ltr:right-auto ltr:left-3.5 my-auto pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchStudentPlaceholder}
            className="w-full pr-10 rtl:pr-10 ltr:pr-4 ltr:pl-10 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 rounded-xl input-futuristic text-xs font-bold"
          >
            <option value="">{language === 'ar' ? 'كل الفصول' : 'All Classes'}</option>
            {classes.map(c => (
              <option key={c.id} value={c.id}>{c.code} - {c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Students Table */}
      <div className="glass-panel rounded-3xl p-6">
        {students.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا يوجد طلاب مطابقين لمعايير البحث' : 'No students found'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
            <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                  <th className="py-3.5 px-3">#</th>
                  <th className="py-3.5 px-3">{language === 'ar' ? 'اسم الطالب' : 'Student Name'}</th>
                  <th className="py-3.5 px-3">{language === 'ar' ? 'كود الطالب' : 'Student ID'}</th>
                  <th className="py-3.5 px-3">{language === 'ar' ? 'الدفعة والفصل' : 'Batch & Class'}</th>
                  <th className="py-3.5 px-3">{language === 'ar' ? 'ولي الأمر' : 'Guardian'}</th>
                  <th className="py-3.5 px-3">{language === 'ar' ? 'الهاتف' : 'Phone'}</th>
                  <th className="py-3.5 px-3">{language === 'ar' ? 'الأذونات' : 'Permissions'}</th>
                  <th className="py-3.5 px-3 text-center">{language === 'ar' ? 'الإجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
                {students.map((std, idx) => (
                  <tr key={std.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                    <td className="py-3 px-3 text-[#64748B] dark:text-[#94A3B8]">{(page - 1) * 15 + idx + 1}</td>
                    <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/50 flex-shrink-0 flex items-center justify-center">
                        {std.photo_url ? (
                          <img
                            src={std.photo_url}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
                        )}
                      </div>
                      <span>{language === 'ar' ? std.full_name_ar : std.full_name}</span>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{std.student_id}</td>
                    <td className="py-3 px-3 text-[#334155] dark:text-[#CBD5E1]">{std.batch_code} • {std.class_code}</td>
                    <td className="py-3 px-3 text-[#334155] dark:text-[#CBD5E1]">{std.parent_name}</td>
                    <td className="py-3 px-3 font-mono text-[#334155] dark:text-[#CBD5E1]">{std.parent_phone}</td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-[#061B3A] dark:text-white">{std.permission_count || 0}</span>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold ml-1 rtl:mr-1">({std.approved_count || 0} {language === 'ar' ? 'معتمد' : 'appr'})</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() => handleOpenProfile(std.id)}
                        className="px-3 py-1.5 rounded-lg btn-theme-secondary text-xs font-bold"
                      >
                        {t.viewDetails}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Profile Modal */}
      {selectedStudentProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 rounded-3xl space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#D9A441]/30">
              <h3 className="text-base font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'الملف الأكاديمي وسجل أذونات الطالب' : 'Student Academic Profile & Permission Log'}
              </h3>
              <button onClick={() => setSelectedStudentProfile(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
            </div>

            {/* Profile Card */}
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854] border border-[#D9A441]/30">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#EAF1FA] dark:bg-[#061B3A] border-2 border-[#D9A441] flex-shrink-0 flex items-center justify-center">
                {selectedStudentProfile.student.photo_url ? (
                  <img
                    src={selectedStudentProfile.student.photo_url}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-7 h-7 text-[#061B3A] dark:text-[#D9A441]" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-bold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? selectedStudentProfile.student.full_name_ar : selectedStudentProfile.student.full_name}
                </div>
                <div className="text-xs font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">
                  {selectedStudentProfile.student.student_id}
                </div>
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  {selectedStudentProfile.student.batch_name} • فصل {selectedStudentProfile.student.class_code}
                </div>
              </div>
            </div>

            {/* Personal & Guardian Info */}
            <div className="grid grid-cols-2 gap-3 text-xs p-4 rounded-2xl glass-card">
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الرقم القومي:' : 'National ID:'}</span>
                <div className="font-mono font-bold text-[#061B3A] dark:text-white">{selectedStudentProfile.student.national_id || '—'}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'تاريخ الميلاد:' : 'Birth Date:'}</span>
                <div className="font-bold text-[#061B3A] dark:text-white">{selectedStudentProfile.student.birth_date || '—'}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'ولي الأمر المسجل:' : 'Guardian:'}</span>
                <div className="font-bold text-[#061B3A] dark:text-white">{selectedStudentProfile.student.parent_name}</div>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'هاتف ولي الأمر:' : 'Guardian Phone:'}</span>
                <div className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{selectedStudentProfile.student.parent_phone}</div>
              </div>
            </div>

            {/* Permission History */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'سجل الأذونات السابقة:' : 'Permission History:'}
              </h4>

              {selectedStudentProfile.permissions?.length === 0 ? (
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8] italic">{language === 'ar' ? 'لا توجد أذونات سابقة' : 'No permissions'}</div>
              ) : (
                <div className="space-y-3">
                  {selectedStudentProfile.permissions.map(p => (
                    <div key={p.id} className="p-3.5 rounded-xl glass-card space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{p.request_number}</span>
                        <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#D9A441]/30">{p.status}</span>
                      </div>
                      <div>{language === 'ar' ? p.reason_ar || p.reason : p.reason} — {p.exit_date} ({p.exit_time})</div>
                      <ApprovalTimeline approvals={p.approvals} requestStatus={p.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-[#D9A441]/25">
              <button
                onClick={() => setSelectedStudentProfile(null)}
                className="px-4 py-2 rounded-xl btn-theme-primary text-xs font-bold"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Student Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 rounded-3xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#D9A441]/30">
              <h3 className="text-base font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'تسجيل طالب جديد بالمنظومة' : 'Register New Student'}
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
            </div>

            <form onSubmit={handleAddStudent} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'كود الطالب' : 'Student ID'} *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={newStudent.student_id}
                    onChange={(e) => setNewStudent({ ...newStudent, student_id: e.target.value.replace(/[^0-9]/g, '') })}
                    placeholder={language === 'ar' ? 'أدخل 6 أرقام' : '6 digits'}
                    className="w-full px-3 py-2 rounded-xl input-futuristic font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'الاسم بالعربية' : 'Arabic Name'} *</label>
                  <input
                    type="text"
                    required
                    value={newStudent.full_name_ar}
                    onChange={(e) => setNewStudent({ ...newStudent, full_name_ar: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl input-futuristic"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'الاسم بالإنجليزية' : 'English Name'} *</label>
                  <input
                    type="text"
                    required
                    value={newStudent.full_name}
                    onChange={(e) => setNewStudent({ ...newStudent, full_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl input-futuristic"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'الفصل الدراسي' : 'Class'} *</label>
                  <select
                    value={newStudent.class_id}
                    onChange={(e) => {
                      const selected = classes.find(c => c.id === e.target.value);
                      setNewStudent({
                        ...newStudent,
                        class_id: e.target.value,
                        batch_id: selected?.batch_id || 'b_junior'
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl input-futuristic font-bold"
                  >
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>{c.code} - {c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'اسم ولي الأمر' : 'Guardian Name'} *</label>
                  <input
                    type="text"
                    required
                    value={newStudent.parent_name}
                    onChange={(e) => setNewStudent({ ...newStudent, parent_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl input-futuristic"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{language === 'ar' ? 'هاتف ولي الأمر' : 'Guardian Phone'} *</label>
                  <input
                    type="text"
                    required
                    value={newStudent.parent_phone}
                    onChange={(e) => setNewStudent({ ...newStudent, parent_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl input-futuristic font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#AEB8CC]/25 dark:border-[#AEB8CC]/20">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl btn-theme-secondary font-bold"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl btn-theme-primary font-black"
                >
                  {language === 'ar' ? 'حفظ وتسجيل' : 'Save & Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
