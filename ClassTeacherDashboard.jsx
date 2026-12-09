import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Users, FileText, CheckCircle2, Clock, XCircle, Search,
  GraduationCap, AlertCircle, Check, Sparkles, User
} from 'lucide-react';
import ApprovalTimeline from '../components/ApprovalTimeline';
import EmployeePermissionsSection from '../components/EmployeePermissionsSection';
import EmployeeScheduleSection from '../components/EmployeeScheduleSection';
import OfficialActivityPermissionsManager from '../components/OfficialActivityPermissionsManager';
import confetti from 'canvas-confetti';

export default function ClassTeacherDashboard({ activeTab: externalTab = 'requests' }) {
  const { user, token, assignedClasses = [] } = useAuth();
  const { language, t } = useLanguage();
  const isClassTeacher = user?.role === 'Class Teacher' || (user?.role === 'Teacher' && assignedClasses.length > 0);

  const [permissions, setPermissions] = useState([]);
  const [classStudents, setClassStudents] = useState([]);
  const [selectedClass, setSelectedClass] = useState(assignedClasses?.[0]?.id || '');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(() => {
    if (externalTab === 'my_permissions') return 'my_permissions';
    if (externalTab === 'my_schedule') return 'my_schedule';
    if (externalTab === 'official_activities') return 'official_activities';
    return !isClassTeacher || externalTab === 'class_students' ? 'students' : 'requests';
  }); // 'requests', 'students', 'my_permissions', 'my_schedule', 'official_activities'

  useEffect(() => {
    if (assignedClasses.length > 0 && (!selectedClass || !assignedClasses.some(c => c.id === selectedClass))) {
      setSelectedClass(assignedClasses[0].id);
    } else if (assignedClasses.length === 0) {
      setSelectedClass('');
    }
  }, [assignedClasses, selectedClass]);

  useEffect(() => {
    if (externalTab === 'my_permissions') {
      setActiveTab('my_permissions');
    } else if (externalTab === 'my_schedule') {
      setActiveTab('my_schedule');
    } else if (externalTab === 'official_activities') {
      setActiveTab('official_activities');
    } else if (!isClassTeacher || externalTab === 'class_students') {
      setActiveTab('students');
    } else if (externalTab === 'permissions' || externalTab === 'dashboard') {
      setActiveTab('requests');
    }
  }, [externalTab, isClassTeacher]);

  // Decision Modal
  const [selectedRequestForDecision, setSelectedRequestForDecision] = useState(null);
  const [decisionType, setDecisionType] = useState('Approved');
  const [comments, setComments] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const fetchClassTeacherData = async () => {
    const targetClass = selectedClass || assignedClasses?.[0]?.id || '';
    if (!targetClass) {
      setPermissions([]);
      setClassStudents([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      if (isClassTeacher) {
        const res = await fetch('/api/permissions', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          setPermissions(await res.json());
        } else {
          setPermissions([]);
        }
      } else {
        setPermissions([]);
      }

      // Fetch students strictly for assigned class
      const stdRes = await fetch(`/api/classes/${targetClass}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (stdRes.ok) {
        const d = await stdRes.json();
        setClassStudents(d.students || []);
      } else {
        setClassStudents([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClassTeacherData();
  }, [token, selectedClass, assignedClasses.length, isClassTeacher]);

  const handleMakeDecision = async () => {
    if (!selectedRequestForDecision) return;
    setIsProcessing(true);

    try {
      const res = await fetch(`/api/approvals/${selectedRequestForDecision.id}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          request_id: selectedRequestForDecision.id,
          stage: 'Class Teacher',
          decision: decisionType,
          comments: comments || (decisionType === 'Approved' ? 'Approved by Class Teacher' : 'Rejected by Class Teacher')
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Approval action failed');

      if (decisionType === 'Approved') {
        confetti({ particleCount: 70, spread: 60 });
      }

      setSelectedRequestForDecision(null);
      setComments('');
      fetchClassTeacherData();
    } catch (err) {
      alert(err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6 animate-enter">
      
      {/* Teacher Header */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 relative overflow-hidden border border-[#0B2854]/10 dark:border-[#D9A441]/25">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isClassTeacher
                    ? (language === 'ar' ? 'بوابة معلم الفصل المعتمدة' : 'Official Class Teacher Portal')
                    : (language === 'ar' ? 'بوابة مهندس الفصل — عرض الطلاب' : 'Class Engineer Portal — Students View')}
                </span>
              </div>
              {user.subject && (
                <span className="inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  {language === 'ar'
                    ? `المادة الدراسية: ${user.subject === 'Arabic & Religion' || user.subject === 'Arabic' ? 'اللغة العربية والدين' : user.subject}`
                    : `Subject: ${user.subject}`}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
              {language === 'ar' ? user.full_name_ar : user.full_name}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
              {language === 'ar'
                ? 'مراجعة واعتماد أذونات خروج طلاب الفصول المسندة إليك'
                : 'Review and decide exit permissions for your classes'}
            </p>
          </div>

          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25">
            {isClassTeacher && (
              <button
                onClick={() => setActiveTab('requests')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'requests'
                    ? 'btn-theme-primary'
                    : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
                }`}
              >
                {language === 'ar' ? `طلبات أذونات فصلي (${permissions.length})` : `Class Permissions (${permissions.length})`}
              </button>
            )}

            <button
              onClick={() => setActiveTab('students')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'students'
                  ? 'btn-theme-primary'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
              }`}
            >
              {language === 'ar' ? `قائمة طلاب الفصل (${classStudents.length})` : `Class Students (${classStudents.length})`}
            </button>
          </div>
        </div>
      </div>

      {assignedClasses.length === 0 && (
        <div className="glass-panel rounded-3xl p-6 text-center space-y-2 border border-[#D9A441]/40 bg-[#D9A441]/10">
          <div className="text-sm font-extrabold text-[#9A6E1B] dark:text-[#D9A441]">
            {language === 'ar' ? 'لم يتم إسناد أي فصول دراسية لحسابك بعد' : 'No classes are currently assigned to your account'}
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar'
              ? 'يرجى التواصل مع إدارة النظام لإسناد الفصول المخصصة لك لعرض بيانات الطلاب أو مراجعة الطلبات.'
              : 'Please contact School Administration to assign your authorized classes.'}
          </p>
        </div>
      )}

      {/* TAB 1: PERMISSIONS (Class Teacher only) */}
      {isClassTeacher && activeTab === 'requests' && (
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="border-b border-[#D9A441]/30 pb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'طلبات أذونات خروج طلاب فصلي' : 'Class Exit Permission Requests'}
            </h2>
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'المرحلة 1 في مسار الموافقات الإلزامي' : 'Stage 1 of the 4-Stage Approval Workflow'}
            </div>
          </div>

          {permissions.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لا توجد طلبات أذونات حالية لطلاب فصلك' : 'No current permission requests from your class'}
            </div>
          ) : (
            <div className="space-y-4">
              {permissions.map(req => {
                const teacherApproval = req.approvals?.find(a => a.stage === 'Class Teacher');
                const isPendingTeacher = teacherApproval?.status === 'Pending';

                return (
                  <div
                    key={req.id}
                    className="p-5 rounded-2xl glass-card space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#0B2854]/12 dark:border-white/10">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/50 overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {req.student_photo ? (
                            <img
                              src={req.student_photo}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-6 h-6 text-[#061B3A] dark:text-[#D9A441]" />
                          )}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[#061B3A] dark:text-white">
                            {language === 'ar' ? req.student_name_ar : req.student_name}
                          </div>
                          <div className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono">
                            {req.request_number} • {req.student_code} (فصل {req.class_code})
                          </div>
                        </div>
                      </div>

                      {/* Action Button (Class Teacher only) */}
                      {isClassTeacher && isPendingTeacher ? (
                        <button
                          onClick={() => {
                            setSelectedRequestForDecision(req);
                            setDecisionType('Approved');
                            setComments('');
                          }}
                          className="px-4 py-2 rounded-xl btn-theme-primary text-xs font-black"
                        >
                          {language === 'ar' ? 'مراجعة واتخاذ القرار كمعلم فصل' : 'Review & Decide (Teacher)'}
                        </button>
                      ) : (
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441]">
                          {language === 'ar' ? 'تم تسجيل قرارك بالفعل' : 'Decision already recorded'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#F5F7FB] dark:bg-[#061B3A]/70 p-3 rounded-xl border border-[#0B2854]/12 dark:border-[#D9A441]/20">
                      <div>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السبب: ' : 'Reason: '}</span>
                        <span className="font-bold text-[#061B3A] dark:text-white">{language === 'ar' ? req.reason_ar || req.reason : req.reason}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'موعد الخروج: ' : 'Exit Time: '}</span>
                        <span className="font-bold text-[#0B2854] dark:text-[#D9A441]">{req.exit_date} ({req.exit_time})</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'رفع بواسطة: ' : 'Submitted by: '}</span>
                        <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{req.submitted_by_name}</span>
                      </div>
                    </div>

                    <ApprovalTimeline approvals={req.approvals} requestStatus={req.status} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CLASS STUDENTS ROSTER */}
      {activeTab === 'students' && (
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="border-b border-[#D9A441]/30 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'سجل طلاب الفصل المقيدين' : 'Enrolled Class Students'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {language === 'ar' ? 'بيانات الطلاب وأرقام أولياء الأمور وإحصائيات أذونات الخروج' : 'Student profiles, guardian contacts, and exit records'}
              </p>
            </div>
            {assignedClasses.length > 1 && (
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="px-3 py-2 rounded-xl input-futuristic text-xs font-bold"
              >
                {assignedClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {language === 'ar' ? cls.name_ar : cls.name} ({cls.code})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {classStudents.map(std => (
              <div
                key={std.id}
                className="p-4 rounded-2xl glass-card space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/50 overflow-hidden flex-shrink-0 flex items-center justify-center">
                    {std.photo_url ? (
                      <img
                        src={std.photo_url}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-6 h-6 text-[#061B3A] dark:text-[#D9A441]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-[#061B3A] dark:text-white truncate">
                      {language === 'ar' ? std.full_name_ar : std.full_name}
                    </div>
                    <div className="text-xs font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">
                      {std.student_id}
                    </div>
                  </div>
                </div>

                <div className="space-y-1 text-xs text-[#334155] dark:text-[#CBD5E1] border-t border-[#0B2854]/12 dark:border-white/10 pt-2">
                  <div>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'ولي الأمر: ' : 'Guardian: '}</span>
                    <span className="font-semibold">{std.parent_name}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الهاتف: ' : 'Phone: '}</span>
                    <span className="font-mono">{std.parent_phone}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'أذونات سابقة: ' : 'Permissions: '}</span>
                    <span className="font-bold text-[#0B2854] dark:text-[#D9A441]">{std.permission_count || 0}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Gate for My Permissions, My Schedule & Official Activities tabs */}
      {activeTab === 'my_permissions' && <EmployeePermissionsSection />}
      {activeTab === 'my_schedule' && <EmployeeScheduleSection />}
      {activeTab === 'official_activities' && <OfficialActivityPermissionsManager mode="employee" />}

      {/* Decision Modal */}
      {selectedRequestForDecision && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-lg w-full p-6 sm:p-8 rounded-3xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#D9A441]/30">
              <div>
                <h3 className="text-base font-bold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? 'قرار معلم الفصل الرسمي' : 'Class Teacher Official Decision'}
                </h3>
                <div className="text-xs text-[#0B2854] dark:text-[#D9A441] font-mono mt-0.5">
                  {selectedRequestForDecision.request_number} — {selectedRequestForDecision.student_name}
                </div>
              </div>
              <button onClick={() => setSelectedRequestForDecision(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDecisionType('Approved')}
                  className={`flex-1 py-2.5 rounded-xl font-bold border transition-all ${
                    decisionType === 'Approved' ? 'bg-emerald-600 text-white border-emerald-600 shadow-md' : 'btn-theme-secondary'
                  }`}
                >
                  ✓ {t.approve}
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionType('Rejected')}
                  className={`flex-1 py-2.5 rounded-xl font-bold border transition-all ${
                    decisionType === 'Rejected' ? 'bg-rose-600 text-white border-rose-600 shadow-md' : 'btn-theme-secondary'
                  }`}
                >
                  ✕ {t.reject}
                </button>
              </div>

              <div>
                <label className="block font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  {decisionType === 'Rejected' ? (language === 'ar' ? 'سبب رفض معلم الفصل (إلزامي)' : 'Rejection Reason') : (language === 'ar' ? 'ملاحظة تعليمية أو تعليق (اختياري)' : 'Academic Comments (Optional)')}
                </label>
                <textarea
                  rows="3"
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder={decisionType === 'Rejected' ? (language === 'ar' ? 'لدى الطالب تقييم عملي أو امتحان هام...' : 'Student has mandatory workshop review...') : (language === 'ar' ? 'تمت مراجعة ورشة العمل والموافقة...' : 'Approved after reviewing session...')}
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D9A441]/25">
              <button
                type="button"
                onClick={() => setSelectedRequestForDecision(null)}
                className="px-4 py-2 rounded-xl btn-theme-secondary text-xs font-bold"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleMakeDecision}
                className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all ${
                  decisionType === 'Approved' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {isProcessing ? 'جاري التسجيل...' : (decisionType === 'Approved' ? t.approve : t.reject)}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
