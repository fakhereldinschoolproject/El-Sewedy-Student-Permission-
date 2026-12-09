import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  GraduationCap, Users, UserPlus, BookOpen, Layers,
  ChevronRight, ChevronLeft, ShieldCheck, Laptop, Search, PlusCircle, Check
} from 'lucide-react';

export default function SchoolManagement() {
  const { user, token } = useAuth();
  const { language, t, isRtl } = useLanguage();

  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [selectedClass, setSelectedClass] = useState(null);
  const [classDetails, setClassDetails] = useState(null);
  const [loading, setLoading] = useState(true);

  // Assign staff modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignType, setAssignType] = useState('teacher'); // 'teacher' or 'engineer'
  const [allStaff, setAllStaff] = useState([]);
  const [selectedStaffUser, setSelectedStaffUser] = useState('');
  const [roleTitle, setRoleTitle] = useState('Software & AI Engineer');
  const [roleTitleAr, setRoleTitleAr] = useState('مهندس برمجيات وذكاء اصطناعي');

  const fetchBatches = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/batches', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setBatches(data);
        if (data.length > 0 && !selectedBatch) {
          setSelectedBatch(data[0]);
          if (data[0].classes?.length > 0 && !selectedClass) {
            loadClassDetails(data[0].classes[0]);
          }
        }
      }

      // Fetch staff accounts strictly for Super Admin assignment dropdown
      if (user?.role === 'Super Admin') {
        const accRes = await fetch('/api/auth/demo-accounts', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (accRes.ok) {
          setAllStaff(await accRes.json());
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, [token]);

  const loadClassDetails = async (cls) => {
    setSelectedClass(cls);
    try {
      const res = await fetch(`/api/classes/${cls.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setClassDetails(await res.json());
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAssignStaff = async (e) => {
    e.preventDefault();
    if (!selectedClass || !selectedStaffUser) return;

    try {
      const res = await fetch(`/api/classes/${selectedClass.id}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          type: assignType,
          userId: selectedStaffUser,
          roleTitle,
          roleTitleAr
        })
      });

      if (res.ok) {
        setShowAssignModal(false);
        loadClassDetails(selectedClass);
        fetchBatches();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6 animate-enter">
      
      {/* Header */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            {language === 'ar' ? 'إدارة الهيكل الأكاديمي والفصول الـ 11' : 'Academic Batches & 11 Classes Management'}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'نظام الدفعات الثلاث (Junior • Wheeler • Sunior) وإسناد معلمي الفصول والمهندسين'
              : 'The 3 Official Batches (Junior, Wheeler, Sunior) and Class Teacher/Engineer Staffing'}
          </p>
        </div>
        {user?.role !== 'Super Admin' && (
          <span className="px-3 py-1.5 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/35 text-[#061B3A] dark:text-[#D9A441] text-xs font-extrabold self-start sm:self-auto">
            {language === 'ar' ? 'للاطلاع فقط' : 'Read-Only View'}
          </span>
        )}
      </div>

      {/* 3 Batches Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {batches.map(batch => (
          <div
            key={batch.id}
            onClick={() => {
              setSelectedBatch(batch);
              if (batch.classes?.length > 0) {
                loadClassDetails(batch.classes[0]);
              }
            }}
            className={`p-5 rounded-3xl border cursor-pointer transition-all ${
              selectedBatch?.id === batch.id
                ? 'bg-gradient-to-br from-[#0B2854] via-[#061B3A] to-[#041229] text-white border-[#D9A441] shadow-lg scale-[1.02]'
                : 'glass-card text-[#061B3A] dark:text-white'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                selectedBatch?.id === batch.id ? 'bg-[#D9A441] text-[#061B3A]' : 'bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/30'
              }`}>
                {batch.code}
              </span>
              <span className={`text-xs ${selectedBatch?.id === batch.id ? 'text-[#EAF1FA]' : 'text-[#64748B] dark:text-[#94A3B8]'}`}>
                {batch.classes?.length || 0} {language === 'ar' ? 'فصول دراسية' : 'classes'}
              </span>
            </div>

            <div className="text-base font-black">
              {language === 'ar' ? batch.name_ar : batch.name}
            </div>

            <div className={`flex items-center gap-1.5 mt-3 pt-3 border-t text-xs ${selectedBatch?.id === batch.id ? 'border-[#D9A441]/35' : 'border-[#0B2854]/12 dark:border-white/10'}`}>
              {batch.classes?.map(c => (
                <span
                  key={c.code}
                  className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] ${
                    selectedClass?.id === c.id ? 'bg-[#D9A441] text-[#061B3A] shadow-sm' : selectedBatch?.id === batch.id ? 'bg-white/10 text-[#EAF1FA]' : 'bg-[#EAF1FA] dark:bg-[#061B3A] text-[#061B3A] dark:text-[#CBD5E1]'
                  }`}
                >
                  {c.code}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Classes in Selected Batch */}
      {selectedBatch && (
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 border-b border-[#D9A441]/30">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? `فصول دفعة: ${selectedBatch.name_ar}` : `Classes in: ${selectedBatch.name}`}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'اختر الفصل لعرض قائمة الطلاب ومعلمي الفصل والمهندسين' : 'Select a class to view roster and assigned staff'}
              </p>
            </div>

            {/* Class Tabs */}
            <div className="flex items-center gap-2 flex-wrap">
              {selectedBatch.classes?.map(cls => (
                <button
                  key={cls.id}
                  onClick={() => loadClassDetails(cls)}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                    selectedClass?.id === cls.id
                      ? 'btn-theme-primary scale-105'
                      : 'btn-theme-secondary'
                  }`}
                >
                  {cls.code}
                </button>
              ))}
            </div>
          </div>

          {/* Selected Class Dashboard Details */}
          {classDetails && (
            <div className="space-y-6">
              
              {/* Class Header Card with Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl glass-card text-center">
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الطلاب المقيدين' : 'Students'}</div>
                  <div className="text-xl font-black text-[#061B3A] dark:text-white mt-1">
                    {classDetails.students?.length || 0}
                  </div>
                </div>

                <div className="p-4 rounded-2xl glass-card text-center">
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'معلمو الفصل' : 'Class Teachers'}</div>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                    {classDetails.teachers?.length || 0}
                  </div>
                </div>

                <div className="p-4 rounded-2xl glass-card text-center">
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'المهندسون' : 'Engineers'}</div>
                  <div className="text-xl font-black text-[#0B2854] dark:text-[#D9A441] mt-1">
                    {classDetails.engineers?.length || 0}
                  </div>
                </div>

                {user?.role === 'Super Admin' && (
                  <div className="p-4 rounded-2xl glass-card text-center flex items-center justify-center">
                    <button
                      onClick={() => setShowAssignModal(true)}
                      className="px-4 py-2 rounded-xl btn-theme-primary text-xs font-bold flex items-center gap-2"
                    >
                      <PlusCircle className="w-4 h-4 text-[#D9A441]" />
                      <span>{language === 'ar' ? 'تعيين طاقم الفصل' : 'Assign Staff'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Assigned Staff Section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Teachers */}
                <div className="p-5 rounded-2xl glass-card space-y-3">
                  <div className="text-xs font-bold text-[#061B3A] dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{language === 'ar' ? `معلمو فصل ${selectedClass.code} المصرح لهم بالاعتماد:` : 'Assigned Class Teachers:'}</span>
                  </div>

                  {classDetails.teachers?.length === 0 ? (
                    <div className="text-xs text-[#64748B] dark:text-[#94A3B8] italic">{language === 'ar' ? 'لم يتم تعيين معلم فصل' : 'No teacher assigned'}</div>
                  ) : (
                    <div className="space-y-2">
                      {classDetails.teachers.map(t => (
                        <div key={t.id} className="p-3 rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/12 dark:border-[#D9A441]/20 text-xs flex items-center justify-between">
                          <div>
                            <div className="font-bold text-[#061B3A] dark:text-white">
                              {language === 'ar' ? t.full_name_ar : t.full_name}
                            </div>
                            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{t.email}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                            {language === 'ar' ? 'معلم الفصل الأساسي' : 'Primary Teacher'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Engineers */}
                <div className="p-5 rounded-2xl glass-card space-y-3">
                  <div className="text-xs font-bold text-[#061B3A] dark:text-white flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-[#0B2854] dark:text-[#D9A441]" />
                    <span>{language === 'ar' ? `مهندسو فصل ${selectedClass.code} (مستلمو الإشعارات):` : 'Assigned Engineers:'}</span>
                  </div>

                  {classDetails.engineers?.length === 0 ? (
                    <div className="text-xs text-[#64748B] dark:text-[#94A3B8] italic">{language === 'ar' ? 'لم يتم تعيين مهندس' : 'No engineer assigned'}</div>
                  ) : (
                    <div className="space-y-2">
                      {classDetails.engineers.map(e => (
                        <div key={e.id} className="p-3 rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/12 dark:border-[#D9A441]/20 text-xs flex items-center justify-between">
                          <div>
                            <div className="font-bold text-[#061B3A] dark:text-white">
                              {language === 'ar' ? e.full_name_ar : e.full_name}
                            </div>
                            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? e.role_title_ar : e.role_title}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/30">
                            {language === 'ar' ? 'إشعار متابعة' : 'Informational'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Class Students Roster Table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? `قائمة طلاب فصل ${selectedClass.code}:` : `Students in Class ${selectedClass.code}:`}
                  </h3>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
                  <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
                    <thead>
                      <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                        <th className="py-3.5 px-3">#</th>
                        <th className="py-3.5 px-3">{language === 'ar' ? 'اسم الطالب' : 'Student Name'}</th>
                        <th className="py-3.5 px-3">{language === 'ar' ? 'كود الطالب' : 'Student ID'}</th>
                        <th className="py-3.5 px-3">{language === 'ar' ? 'ولي الأمر' : 'Guardian'}</th>
                        <th className="py-3.5 px-3">{language === 'ar' ? 'الهاتف' : 'Phone'}</th>
                        <th className="py-3.5 px-3">{language === 'ar' ? 'إجمالي الأذونات' : 'Permits'}</th>
                        <th className="py-3.5 px-3">{language === 'ar' ? 'معتمد' : 'Approved'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
                      {classDetails.students?.map((std, idx) => (
                        <tr key={std.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                          <td className="py-3 px-3 text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                          <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">
                            {language === 'ar' ? std.full_name_ar : std.full_name}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{std.student_id}</td>
                          <td className="py-3 px-3 text-[#334155] dark:text-[#CBD5E1]">{std.parent_name}</td>
                          <td className="py-3 px-3 font-mono text-[#334155] dark:text-[#CBD5E1]">{std.parent_phone}</td>
                          <td className="py-3 px-3">{std.permission_count || 0}</td>
                          <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400 font-bold">{std.approved_count || 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}
        </div>
      )}

      {/* Assign Staff Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-md w-full p-6 sm:p-8 rounded-3xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#0B2854]/10 dark:border-[#D9A441]/25">
              <h3 className="text-base font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? `تعيين طاقم لفصل ${selectedClass?.code}` : `Assign Staff to ${selectedClass?.code}`}
              </h3>
              <button onClick={() => setShowAssignModal(false)} className="text-[#5A677D] hover:text-rose-600">✕</button>
            </div>

            <form onSubmit={handleAssignStaff} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#061B3A] dark:text-[#E2E8F0] mb-1.5">
                  {language === 'ar' ? 'نوع التعيين:' : 'Staff Type:'}
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignType('teacher')}
                    className={`flex-1 py-2 rounded-xl font-bold border transition-all ${
                      assignType === 'teacher' ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'btn-theme-secondary'
                    }`}
                  >
                    {language === 'ar' ? 'معلم مسؤول فصل' : 'Teacher (Class)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignType('engineer')}
                    className={`flex-1 py-2 rounded-xl font-bold border transition-all ${
                      assignType === 'engineer' ? 'btn-theme-primary' : 'btn-theme-secondary'
                    }`}
                  >
                    {language === 'ar' ? 'المهندس' : 'Engineer'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#061B3A] dark:text-[#E2E8F0] mb-1.5">
                  {language === 'ar' ? 'اختر العضو من طاقم العمل:' : 'Select Staff Member:'}
                </label>
                <select
                  required
                  value={selectedStaffUser}
                  onChange={(e) => setSelectedStaffUser(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl input-futuristic font-bold"
                >
                  <option value="">{language === 'ar' ? '-- اختر الموظف --' : '-- Select Staff --'}</option>
                  {allStaff
                    .filter(s => assignType === 'teacher' ? (s.role === 'Teacher' || s.role === 'Class Teacher') : s.role === 'Class Engineers')
                    .map(s => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.subject || s.role})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#AEB8CC]/25 dark:border-[#AEB8CC]/20">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 rounded-xl btn-theme-secondary font-bold"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl btn-theme-primary font-black"
                >
                  {language === 'ar' ? 'تأكيد التعيين' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
