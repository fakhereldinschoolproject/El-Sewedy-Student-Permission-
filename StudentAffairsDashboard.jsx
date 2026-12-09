import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  PlusCircle, FileText, CheckCircle2, Clock, XCircle, Search,
  Calendar, User, Phone, Check, AlertTriangle, ShieldCheck, QrCode,
  Sparkles, Upload, FileUp, Send, Paperclip, Image as ImageIcon,
  File, Download, Maximize2, Eye, Trash2, X, Building2, ExternalLink
} from 'lucide-react';
import ApprovalTimeline from '../components/ApprovalTimeline';
import QRCodeModal from '../components/QRCodeModal';
import StudentRegistrationManager from '../components/StudentRegistrationManager';
import OfficialActivityPermissionsManager from '../components/OfficialActivityPermissionsManager';
import EmployeePermissionsSection from '../components/EmployeePermissionsSection';
import EmployeeScheduleSection from '../components/EmployeeScheduleSection';
import confetti from 'canvas-confetti';

export default function StudentAffairsDashboard({ activeTab: externalTab = 'requests' }) {
  const { user, token } = useAuth();
  const { language, t } = useLanguage();
  const { isDark } = useTheme();

  const canSubmitPermissions = ['Super Admin', 'Student Affairs', 'Social Worker'].includes(user?.role);
  const canManageAdminStage = ['Super Admin', 'School Principal'].includes(user?.role);
  const ROLE_STAGE_MAP = {
    'Student Affairs': 'Student Affairs',
    'Social Worker': 'Social Worker',
    'Psychological Specialist': 'Psychological Specialist'
  };
  const fixedStageForRole = ROLE_STAGE_MAP[user?.role] || null;

  const getProtectedFileUrl = (url) => {
    if (!url) return '';
    if (!token || !url.startsWith('/api/uploads/')) return url;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}token=${encodeURIComponent(token)}`;
  };

  const resolveTab = (tabName) => {
    if (tabName === 'new_permission' && canSubmitPermissions) return 'new_submission';
    if (tabName === 'manage_students' && ['Student Affairs', 'Super Admin'].includes(user?.role)) return 'manage_students';
    if (tabName === 'official_activities' && ['Student Affairs', 'Super Admin'].includes(user?.role)) return 'official_activities';
    if (tabName === 'schedules' && user?.role === 'Student Affairs') return 'schedules';
    if (tabName === 'my_permissions') return 'my_permissions';
    return 'requests';
  };

  const [activeTab, setActiveTab] = useState(() => resolveTab(externalTab));

  useEffect(() => {
    setActiveTab(resolveTab(externalTab));
  }, [externalTab, user?.role, canSubmitPermissions]);

  const [permissions, setPermissions] = useState([]);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');

  // New Request Form State
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [reasonCategory, setReasonCategory] = useState('Medical Appointment');
  const [reasonAr, setReasonAr] = useState('كشف طبي عاجل بمستشفى تخصصي');
  const [reasonDetails, setReasonDetails] = useState('');
  const [exitDate, setExitDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [exitTime, setExitTime] = useState('12:30 PM');
  const [expectedReturn, setExpectedReturn] = useState('Next Academic Day');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState('');
  const [submitError, setSubmitError] = useState('');

  // File Attachments State
  const [attachments, setAttachments] = useState([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Selected Request Modals
  const [selectedRequestForDecision, setSelectedRequestForDecision] = useState(null);
  const [selectedAdminStage, setSelectedAdminStage] = useState('');
  const [decisionType, setDecisionType] = useState('Approved');
  const [decisionComments, setDecisionComments] = useState('');
  const [isProcessingDecision, setIsProcessingDecision] = useState(false);
  const [selectedQrRequest, setSelectedQrRequest] = useState(null);

  // Full Details Modal & Lightbox
  const [selectedRequestDetails, setSelectedRequestDetails] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);

  // Fetch initial permissions, students, classes
  const fetchData = async () => {
    try {
      setLoading(true);
      const [permRes, stdRes, clsRes] = await Promise.all([
        fetch('/api/permissions', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/students', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/classes', { headers: { Authorization: `Bearer ${token}` } })
      ]);

      if (permRes.ok) {
        const permData = await permRes.json();
        setPermissions(Array.isArray(permData) ? permData : (permData?.permissions || []));
      }
      if (stdRes.ok) {
        const stdData = await stdRes.json();
        setStudents(Array.isArray(stdData) ? stdData : (stdData?.students || []));
      }
      if (clsRes.ok) {
        const clsData = await clsRes.json();
        setClasses(Array.isArray(clsData) ? clsData : (clsData?.classes || []));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  // Handle Multi-file Upload
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setUploadingFiles(true);
    setUploadError('');

    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        setUploadError(
          language === 'ar'
            ? `الملف ${file.name} يتجاوز الحد الأقصى المسموح (10 ميجابايت)`
            : `File ${file.name} exceeds 10MB limit`
        );
        continue;
      }

      const formData = new FormData();
      formData.append('file', file);

      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData
        });

        if (res.ok) {
          const data = await res.json();
          setAttachments(prev => [...prev, {
            url: data.url,
            filename: data.filename,
            originalName: data.originalName,
            mimetype: data.mimetype,
            size: data.size
          }]);
        } else {
          const errData = await res.json();
          setUploadError(errData.error || 'Failed to upload file');
        }
      } catch (err) {
        setUploadError(err.message);
      }
    }

    setUploadingFiles(false);
    e.target.value = '';
  };

  const handleRemoveAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // Filter students for search dropdown in New Request Form
  const filteredStudentsForSearch = students.filter(s =>
    (s.full_name && s.full_name.toLowerCase().includes(studentSearch.toLowerCase())) ||
    (s.full_name_ar && s.full_name_ar.includes(studentSearch)) ||
    (s.student_id && s.student_id.toLowerCase().includes(studentSearch.toLowerCase()))
  ).slice(0, 8);

  const handleSelectStudent = (std) => {
    setSelectedStudent(std);
    setStudentSearch('');
    setParentName(std.parent_name || '');
    setParentPhone(std.parent_phone || '');
  };

  // Submit Official Request
  const handleSubmitPermission = async (e) => {
    e.preventDefault();
    if (!selectedStudent) {
      setSubmitError(language === 'ar' ? 'يرجى اختيار الطالب أولاً' : 'Please select a student');
      return;
    }

    setSubmitError('');
    setIsSubmitting(true);

    try {
      const payload = {
        student_id: selectedStudent.id,
        reason: reasonCategory,
        reason_ar: reasonAr,
        reason_details: reasonDetails,
        request_date: new Date().toISOString().split('T')[0],
        exit_date: exitDate,
        exit_time: exitTime,
        expected_return_time: expectedReturn,
        parent_guardian_info: parentName,
        parent_contact_phone: parentPhone,
        additional_notes: additionalNotes,
        supporting_documents: attachments
      };

      const res = await fetch('/api/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');

      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
      setSubmitSuccessMsg(language === 'ar'
        ? `تم رفع طلب الإذن ${data.requestNumber} بنجاح! تم إرسال الإشعارات التلقائية فوراً إلى جميع معلمي ومهندسي فصل ${selectedStudent.class_code} والأخصائيين.`
        : `Permission request ${data.requestNumber} officially submitted! Automatic notifications dispatched immediately to class ${selectedStudent.class_code} teachers, engineers, and specialists.`);

      // Reset form
      setSelectedStudent(null);
      setReasonDetails('');
      setAdditionalNotes('');
      setAttachments([]);
      fetchData();
      setTimeout(() => {
        setSubmitSuccessMsg('');
        setActiveTab('requests');
      }, 4000);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Decide Approval stage
  const handleMakeDecision = async () => {
    if (!selectedRequestForDecision) return;
    const myStage = canManageAdminStage ? selectedAdminStage : fixedStageForRole;
    if (!myStage) {
      alert(language === 'ar' ? 'يرجى تحديد مرحلة الاعتماد المطلوبة.' : 'Please select an approval stage.');
      return;
    }
    setIsProcessingDecision(true);

    try {
      const res = await fetch(`/api/approvals/${selectedRequestForDecision.id}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          request_id: selectedRequestForDecision.id,
          stage: myStage,
          decision: decisionType,
          comments: decisionComments
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Approval action failed');

      if (data.allApproved) {
        confetti({ particleCount: 100, spread: 80 });
      }

      setSelectedRequestForDecision(null);
      setDecisionComments('');
      fetchData();
    } catch (err) {
      alert(err.message);
    } finally {
      setIsProcessingDecision(false);
    }
  };

  const filteredPermissions = permissions.filter(p => {
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const matchesClass = !classFilter || p.class_id === classFilter;
    const matchesQuery = !searchQuery ||
      (p.student_name && p.student_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.student_name_ar && p.student_name_ar.includes(searchQuery)) ||
      (p.student_code && p.student_code.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.request_number && p.request_number.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesStatus && matchesClass && matchesQuery;
  });

  const parseAttachments = (docs) => {
    if (!docs) return [];
    if (Array.isArray(docs)) return docs;
    try {
      return JSON.parse(docs);
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header & Tab Navigation */}
      <div className="glass-panel rounded-3xl p-6 border border-[#0B2854]/15 dark:border-[#D9A441]/25 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            {language === 'ar' ? 'إدارة أذونات خروج الطلاب' : 'Student Exit Permissions'}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {t.targetedNotifNotice}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25">
          <button
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'requests'
                ? 'btn-theme-primary'
                : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
            }`}
          >
            {t.navPermissions}
          </button>
          
          {canSubmitPermissions && (
            <button
              onClick={() => setActiveTab('new_submission')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'new_submission'
                  ? 'btn-theme-primary'
                  : 'text-[#061B3A] dark:text-[#D9A441] hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854]'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>{t.navNewPermission}</span>
            </button>
          )}

          {['Student Affairs', 'Super Admin'].includes(user?.role) && (
            <>
              <button
                onClick={() => setActiveTab('manage_students')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'manage_students'
                    ? 'btn-theme-primary'
                    : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854]'
                }`}
              >
                <User className="w-4 h-4" />
                <span>{language === 'ar' ? 'إدارة بيانات الطلاب' : 'Student Registration'}</span>
              </button>

              <button
                onClick={() => setActiveTab('official_activities')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'official_activities'
                    ? 'btn-theme-primary'
                    : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854]'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>{language === 'ar' ? 'أذونات الأنشطة الرسمية' : 'Official Activities'}</span>
              </button>
            </>
          )}

          {['Student Affairs', 'Social Worker', 'Psychological Specialist'].includes(user?.role) && (
            <button
              onClick={() => setActiveTab('my_permissions')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'my_permissions'
                  ? 'btn-theme-primary'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854]'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{language === 'ar' ? 'أذوناتي' : 'My Permissions'}</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 0: STUDENT AFFAIRS OFFICIAL STUDENT REGISTRATION */}
      {activeTab === 'manage_students' && ['Student Affairs', 'Super Admin'].includes(user?.role) && (
        <StudentRegistrationManager />
      )}

      {/* TAB 0B: OFFICIAL STUDENT ACTIVITY PERMISSIONS */}
      {activeTab === 'official_activities' && ['Student Affairs', 'Super Admin'].includes(user?.role) && (
        <OfficialActivityPermissionsManager mode="student_affairs" />
      )}

      {/* TAB 0C: STAFF SCHEDULES OVERSIGHT (STUDENT AFFAIRS READ-ONLY) */}
      {activeTab === 'schedules' && user?.role === 'Student Affairs' && (
        <EmployeeScheduleSection adminMode readOnly />
      )}

      {/* TAB 0D: MY PERMISSIONS */}
      {activeTab === 'my_permissions' && <EmployeePermissionsSection />}

      {/* TAB 1: NEW OFFICIAL PERMISSION SUBMISSION FORM */}
      {activeTab === 'new_submission' && canSubmitPermissions && (
        <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
          <div className="border-b border-[#D9A441]/30 pb-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'نموذج الرفع المؤسسي الرسمي' : 'Official Institutional Request Form'}</span>
            </div>
            <h2 className="text-lg font-bold text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'رفع طلب إذن خروج طالب (خاص بالمدرسة حصرياً)' : 'Submit Student Exit Permission (School Portal Only)'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
              {t.parentNotice}
            </p>
          </div>

          {submitSuccessMsg && (
            <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 flex-shrink-0" />
              <div>{submitSuccessMsg}</div>
            </div>
          )}

          {submitError && (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <div>{submitError}</div>
            </div>
          )}

          <form onSubmit={handleSubmitPermission} className="space-y-6">
            
            {/* Step 1: Select Student from Database */}
            <div>
              <label className="block text-xs font-bold text-[#061B3A] dark:text-white mb-2">
                1. {language === 'ar' ? 'اختيار الطالب من قاعدة البيانات المدرسية' : 'Select Student from Database'} <span className="text-rose-600">*</span>
              </label>

              {!selectedStudent ? (
                <div className="relative">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3.5 rtl:right-3.5 ltr:right-auto ltr:left-3.5 my-auto pointer-events-none" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder={language === 'ar' ? 'ابحث بالاسم، كود الطالب (مثال: 516165)، أو الفصل...' : 'Search student by name, student ID, or class...'}
                    className="w-full pr-10 rtl:pr-10 ltr:pr-4 ltr:pl-10 py-3 rounded-2xl input-futuristic text-xs shadow-sm"
                  />

                  {studentSearch.trim() && (
                    <div className="animate-enter absolute top-full mt-2 inset-x-0 glass-panel glass-panel-glow rounded-2xl p-2 z-30 max-h-60 overflow-y-auto">
                      {filteredStudentsForSearch.length === 0 ? (
                        <div className="p-3 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {language === 'ar' ? 'لا يوجد طالب مطابق لهذا البحث' : 'No matching student found'}
                        </div>
                      ) : (
                        filteredStudentsForSearch.map(s => (
                          <div
                            key={s.id}
                            onClick={() => handleSelectStudent(s)}
                            className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854] cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-lg bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/50 overflow-hidden flex-shrink-0 flex items-center justify-center">
                                {s.photo_url ? (
                                  <img
                                    src={s.photo_url}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <User className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
                                )}
                              </div>
                              <div>
                                <div className="text-xs font-bold text-[#061B3A] dark:text-white">
                                  {language === 'ar' ? s.full_name_ar : s.full_name}
                                </div>
                                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] font-mono">
                                  {s.student_id} • فصل {s.class_code}
                                </div>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/30">
                              {language === 'ar' ? 'اختيار' : 'Select'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl glass-card border-[#D9A441]/50 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border-2 border-[#D9A441] overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {selectedStudent.photo_url ? (
                        <img
                          src={selectedStudent.photo_url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-6 h-6 text-[#061B3A] dark:text-[#D9A441]" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#061B3A] dark:text-white">
                        {language === 'ar' ? selectedStudent.full_name_ar : selectedStudent.full_name}
                      </div>
                      <div className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono mt-0.5">
                        {selectedStudent.student_id} • فصل {selectedStudent.class_code} ({selectedStudent.batch_name_ar})
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    className="px-3 py-1.5 rounded-xl btn-theme-secondary text-xs font-bold"
                  >
                    {language === 'ar' ? 'تغيير الطالب' : 'Change'}
                  </button>
                </div>
              )}
            </div>

            {/* Step 2: Reason Category & Standard Arabic Text */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  2. {t.reasonCategory} <span className="text-rose-600">*</span>
                </label>
                <select
                  value={reasonCategory}
                  onChange={(e) => {
                    const cat = e.target.value;
                    setReasonCategory(cat);
                    if (cat === 'Medical Appointment') setReasonAr('كشف طبي عاجل بمستشفى تخصصي');
                    else if (cat === 'Family Emergency') setReasonAr('ظرف أسري طارئ يستدعي مرافقة ولي الأمر');
                    else if (cat === 'Official Competition') setReasonAr('مشاركة في بطولة / مسابقة تكنولوجية رسمية');
                    else if (cat === 'Embassy/Government Procedure') setReasonAr('إنهاء إجراءات حكومية أو سفارة رسمية');
                    else setReasonAr('سبب خاص بإذن مسبق وموثق');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                >
                  <option value="Medical Appointment">{language === 'ar' ? 'كشف / موعد طبي عاجل' : 'Medical Appointment'}</option>
                  <option value="Family Emergency">{language === 'ar' ? 'ظرف أسري طارئ' : 'Family Emergency'}</option>
                  <option value="Official Competition">{language === 'ar' ? 'مسابقة / بطولة تكنولوجية رسمية' : 'Official Competition'}</option>
                  <option value="Embassy/Government Procedure">{language === 'ar' ? 'معاملة حكومية / سفارة' : 'Government Procedure'}</option>
                  <option value="Other Authorized Reason">{language === 'ar' ? 'سبب آخر معتمد' : 'Other Authorized Reason'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  3. {language === 'ar' ? 'الصيغة المعتمدة للسبب' : 'Standard Stated Reason'}
                </label>
                <input
                  type="text"
                  value={reasonAr}
                  onChange={(e) => setReasonAr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                />
              </div>
            </div>

            {/* Dates & Times */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  4. {t.exitDate} <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={exitDate}
                  onChange={(e) => setExitDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  5. {t.exitTime} <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={exitTime}
                  onChange={(e) => setExitTime(e.target.value)}
                  placeholder="12:30 PM"
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  6. {t.expectedReturn}
                </label>
                <input
                  type="text"
                  value={expectedReturn}
                  onChange={(e) => setExpectedReturn(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                />
              </div>
            </div>

            {/* Guardian Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  7. {t.parentInfo} <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder={language === 'ar' ? 'اسم ولي الأمر المتواصل' : 'Guardian Name'}
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  8. {t.parentPhone} <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="010XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
                />
              </div>
            </div>

            {/* Reason Details & Notes */}
            <div>
              <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                9. {t.reasonDetails}
              </label>
              <textarea
                rows="3"
                value={reasonDetails}
                onChange={(e) => setReasonDetails(e.target.value)}
                placeholder={language === 'ar' ? 'أدخل تفاصيل التواصل مع ولي الأمر أو أي مستجدات مبررة...' : 'Enter details of parent communication and justifications...'}
                className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-semibold"
              />
            </div>

            {/* Step 10: Multi-file / Image Attachment Zone */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1]">
                  10. {language === 'ar' ? 'رفع الصور والمستندات الداعمة (مستند طبي، إشعار ولي أمر، PDF)' : 'Upload Supporting Documents & Photos'}
                </label>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {language === 'ar' ? 'الحد الأقصى 10 ميجابايت (JPG, PNG, WEBP, PDF)' : 'Max 10MB (JPG, PNG, WEBP, PDF)'}
                </span>
              </div>

              {/* Upload Dropzone / Button */}
              <div className="relative border-2 border-dashed border-[#0B2854]/25 dark:border-[#D9A441]/30 rounded-2xl p-6 text-center hover:border-[#D9A441] transition-colors bg-[#F5F7FB] dark:bg-[#061B3A]/70">
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleFileUpload}
                  disabled={uploadingFiles}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#061B3A] border border-[#D9A441]/45 text-[#D9A441] flex items-center justify-center">
                    <FileUp className="w-6 h-6" />
                  </div>
                  <div className="text-xs font-bold text-[#061B3A] dark:text-white">
                    {uploadingFiles
                      ? (language === 'ar' ? 'جاري رفع الملفات وتأمينها...' : 'Uploading files...')
                      : (language === 'ar' ? 'اضغط هنا أو اسحب الملفات لرفعها' : 'Click or drag files here to upload')}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'ar' ? 'يمكنك رفع عدة صور أو مستندات بصيغة JPG أو PNG أو PDF' : 'Upload multiple images or PDF documents'}
                  </div>
                </div>
              </div>

              {uploadError && (
                <div className="text-xs text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Attachments Preview Grid */}
              {attachments.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  {attachments.map((file, idx) => {
                    const isImg = file.mimetype?.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(file.filename);
                    return (
                      <div
                        key={idx}
                        className="relative group p-2.5 rounded-xl glass-card flex flex-col items-center"
                      >
                        {isImg ? (
                          <div className="w-full h-24 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#061B3A] mb-2 relative">
                            <img
                              src={getProtectedFileUrl(file.url)}
                              alt={file.originalName}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => setLightboxImage(getProtectedFileUrl(file.url))}
                              className="absolute inset-0 bg-[#061B3A]/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[#D9A441] transition-opacity"
                            >
                              <Eye className="w-5 h-5" />
                            </button>
                          </div>
                        ) : (
                          <div className="w-full h-24 rounded-lg bg-[#EAF1FA] dark:bg-[#0B2854] flex flex-col items-center justify-center mb-2">
                            <File className="w-8 h-8 text-[#061B3A] dark:text-[#D9A441]" />
                            <span className="text-[10px] font-mono font-bold text-[#061B3A] dark:text-[#D9A441] mt-1 uppercase">PDF</span>
                          </div>
                        )}

                        <div className="w-full text-center">
                          <div className="text-[11px] font-bold text-[#061B3A] dark:text-white truncate" title={file.originalName}>
                            {file.originalName}
                          </div>
                          <div className="text-[9px] text-[#64748B] dark:text-[#94A3B8]">
                            {(file.size / 1024).toFixed(0)} KB
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          className="absolute -top-2 -right-2 p-1 rounded-full bg-rose-600 text-white shadow-md hover:bg-rose-700 transition-colors"
                          title="حذف الملف"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Submitter Info Card (Auto-stamped) */}
            <div className="p-3.5 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854] border border-[#D9A441]/30 flex items-center justify-between text-xs">
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{t.submittedBy}: </span>
                <span className="font-bold text-[#061B3A] dark:text-white">{user.full_name} ({user.role})</span>
              </div>
              <div>
                <span className="text-[#64748B] dark:text-[#94A3B8]">{t.submissionTime}: </span>
                <span className="font-mono text-[#0B2854] dark:text-[#D9A441]">{new Date().toLocaleString()}</span>
              </div>
            </div>

            {/* Official Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting || !selectedStudent}
              className="w-full py-3.5 rounded-2xl btn-theme-primary font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4 text-[#D9A441]" />
              <span>{isSubmitting ? (language === 'ar' ? 'جاري رفع الطلب وإرسال الإشعارات...' : 'Dispatching Notifications...') : t.submitRequest}</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: PERMISSIONS MANAGEMENT LIST & ACTIONS */}
      {activeTab === 'requests' && (
        <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-[#0B2854]/15 dark:border-[#D9A441]/25 shadow-lg space-y-6">
          
          {/* Filters Bar */}
          <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              
              {/* Status Tabs */}
              {['all', 'Pending', 'Approved', 'Rejected', 'Used'].map(status => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    statusFilter === status
                      ? 'btn-theme-primary'
                      : 'btn-theme-secondary'
                  }`}
                >
                  {status === 'all' && (language === 'ar' ? 'الكل' : 'All')}
                  {status === 'Pending' && (language === 'ar' ? 'قيد المراجعة' : 'Pending')}
                  {status === 'Approved' && (language === 'ar' ? 'معتمد' : 'Approved')}
                  {status === 'Rejected' && (language === 'ar' ? 'مرفوض' : 'Rejected')}
                  {status === 'Used' && (language === 'ar' ? 'تم الخروج' : 'Used')}
                </button>
              ))}

              {/* Class Filter (11 classes) */}
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl input-futuristic text-xs font-bold"
              >
                <option value="">{language === 'ar' ? 'كل الفصول (11 فصلاً)' : 'All 11 Classes'}</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {language === 'ar' ? c.name_ar : c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3.5 rtl:right-3.5 ltr:right-auto ltr:left-3.5 my-auto pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.search}
                className="w-full pr-10 rtl:pr-10 ltr:pr-4 ltr:pl-10 py-2 rounded-xl input-futuristic text-xs"
              />
            </div>
          </div>

          {/* Requests Table / Cards */}
          {filteredPermissions.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لا توجد طلبات مطابقة للمعايير المحددة' : 'No permission requests match criteria'}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPermissions.map(req => {
                const pendingStages = (req.approvals || []).filter(a => a.status === 'Pending');
                const myApprovalRecord = fixedStageForRole
                  ? (req.approvals || []).find(a => a.stage === fixedStageForRole)
                  : null;
                const canDecide = req.status === 'Pending' && (
                  canManageAdminStage
                    ? pendingStages.length > 0
                    : myApprovalRecord?.status === 'Pending'
                );
                const docs = parseAttachments(req.supporting_documents);

                return (
                  <div
                    key={req.id}
                    className="p-5 rounded-2xl glass-card space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#0B2854]/12 dark:border-white/10">
                      
                      {/* Student & Request Metadata */}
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
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-[#061B3A] dark:text-white">
                              {language === 'ar' ? req.student_name_ar : req.student_name}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/30">
                              فصل {req.class_code}
                            </span>
                            {docs.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#EAF1FA] dark:bg-[#0B2854] text-[#061B3A] dark:text-[#D9A441] border border-[#D9A441]/30 flex items-center gap-1">
                                <Paperclip className="w-3 h-3" />
                                <span>{docs.length} {language === 'ar' ? 'مرفقات' : 'files'}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono">
                            {req.request_number} • {req.student_code}
                          </div>
                        </div>
                      </div>

                      {/* Status & Actions */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                            req.status === 'Approved'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : req.status === 'Used'
                              ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                              : req.status === 'Rejected'
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {req.status === 'Approved' && (language === 'ar' ? 'معتمد ومصرح بالخروج' : 'Approved')}
                          {req.status === 'Used' && (language === 'ar' ? 'تم الخروج الفعلي' : 'Exited (Used)')}
                          {req.status === 'Rejected' && (language === 'ar' ? 'مرفوض' : 'Rejected')}
                          {req.status === 'Pending' && (language === 'ar' ? 'قيد المراجعة' : 'Pending')}
                        </span>

                        {/* Full Details Button */}
                        <button
                          onClick={() => setSelectedRequestDetails(req)}
                          className="px-3 py-1.5 rounded-xl btn-theme-secondary text-xs font-bold flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#061B3A] dark:text-[#D9A441]" />
                          <span>{language === 'ar' ? 'التفاصيل والمرفقات' : 'Details & Files'}</span>
                        </button>

                        {/* Review / Decision button if authorized and pending */}
                        {canDecide ? (
                          <button
                            onClick={() => {
                              setSelectedRequestForDecision(req);
                              setDecisionType('Approved');
                              setDecisionComments('');
                              setSelectedAdminStage(
                                canManageAdminStage
                                  ? (pendingStages[0]?.stage || '')
                                  : (fixedStageForRole || '')
                              );
                            }}
                            className="px-3.5 py-1.5 rounded-xl btn-theme-primary font-bold text-xs"
                          >
                            {language === 'ar' ? 'اتخاذ القرار' : 'Take Action'}
                          </button>
                        ) : (
                          req.status === 'Pending' && myApprovalRecord && (
                            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#F5F7FB] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25 text-[#334155] dark:text-[#CBD5E1]">
                              {language === 'ar' ? 'تم تسجيل قرار مرحلتك' : 'Stage Decided'}
                            </span>
                          )
                        )}

                        {req.qr_token && (
                          <button
                            onClick={() => setSelectedQrRequest(req)}
                            className="p-1.5 rounded-lg bg-[#061B3A] text-[#D9A441] hover:bg-[#0B2854] border border-[#D9A441]/40"
                            title="عرض QR"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Exit Info & Reason */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#F5F7FB] dark:bg-[#061B3A]/70 p-3 rounded-xl border border-[#0B2854]/12 dark:border-[#D9A441]/20">
                      <div>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السبب: ' : 'Reason: '}</span>
                        <span className="font-bold text-[#061B3A] dark:text-white">
                          {language === 'ar' ? req.reason_ar || req.reason : req.reason}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'موعد الخروج: ' : 'Exit Time: '}</span>
                        <span className="font-bold text-[#0B2854] dark:text-[#D9A441]">{req.exit_date} ({req.exit_time})</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'ولي الأمر: ' : 'Guardian: '}</span>
                        <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{req.parent_name || req.parent_guardian_info} ({req.parent_phone})</span>
                      </div>
                    </div>

                    {/* 4 Approval Stages Timeline */}
                    <ApprovalTimeline approvals={req.approvals} requestStatus={req.status} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Decision / Approval Modal */}
      {selectedRequestForDecision && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-lg w-full p-6 sm:p-8 rounded-3xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#D9A441]/30">
              <div>
                <h3 className="text-base font-bold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? 'تسجيل قرار الموافقة / الرفض الرسمي' : 'Record Official Decision'}
                </h3>
                <div className="text-xs text-[#0B2854] dark:text-[#D9A441] font-mono mt-0.5">
                  {selectedRequestForDecision.request_number} — {selectedRequestForDecision.student_name}
                </div>
              </div>
              <button
                onClick={() => setSelectedRequestForDecision(null)}
                className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {canManageAdminStage ? (
                <div>
                  <label className="block font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                    {language === 'ar' ? 'اختر مرحلة الاعتماد المعلقة:' : 'Select Pending Approval Stage:'}
                  </label>
                  <select
                    value={selectedAdminStage}
                    onChange={(e) => setSelectedAdminStage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl input-futuristic text-xs font-bold"
                  >
                    {(selectedRequestForDecision.approvals || [])
                      .filter(a => a.status === 'Pending')
                      .map(a => (
                        <option key={a.stage} value={a.stage}>
                          {language === 'ar' ? a.stage_ar : a.stage}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/30 text-[#061B3A] dark:text-[#CBD5E1] font-bold">
                  {language === 'ar' ? 'المرحلة المختصة: ' : 'Approval Stage: '}
                  <span className="text-[#0B2854] dark:text-[#D9A441]">{fixedStageForRole}</span>
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDecisionType('Approved')}
                  className={`flex-1 py-2.5 rounded-xl font-bold border transition-all ${
                    decisionType === 'Approved'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                      : 'btn-theme-secondary'
                  }`}
                >
                  ✓ {t.approve}
                </button>

                <button
                  type="button"
                  onClick={() => setDecisionType('Rejected')}
                  className={`flex-1 py-2.5 rounded-xl font-bold border transition-all ${
                    decisionType === 'Rejected'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-md'
                      : 'btn-theme-secondary'
                  }`}
                >
                  ✕ {t.reject}
                </button>
              </div>

              <div>
                <label className="block font-bold text-[#061B3A] dark:text-[#CBD5E1] mb-1.5">
                  {decisionType === 'Rejected' ? (language === 'ar' ? 'سبب الرفض (إلزامي)' : 'Rejection Reason (Required)') : (language === 'ar' ? 'ملاحظات وتوصيات إدارية (اختياري)' : 'Administrative Comments (Optional)')}
                </label>
                <textarea
                  rows="3"
                  value={decisionComments}
                  onChange={(e) => setDecisionComments(e.target.value)}
                  placeholder={decisionType === 'Rejected' ? (language === 'ar' ? 'يرجى تدوين سبب رفض الطلب بالتفصيل...' : 'Please specify why request is rejected...') : (language === 'ar' ? 'تم التحقق من ولي الأمر والموافقة...' : 'Approved after verification...')}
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
                disabled={isProcessingDecision}
                onClick={handleMakeDecision}
                className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all ${
                  decisionType === 'Approved' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {isProcessingDecision ? 'جاري الحفظ...' : (decisionType === 'Approved' ? t.approve : t.reject)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL PERMISSION DETAILS & ATTACHMENTS MODAL */}
      {selectedRequestDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md overflow-y-auto">
          <div className="animate-enter glass-panel glass-panel-glow max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 rounded-3xl space-y-6 my-auto">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#D9A441]/30">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#061B3A] text-[#D9A441] flex items-center justify-center border border-[#D9A441]/45">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? 'ملف إذن الخروج والمرفقات الرسمية' : 'Permission Request Dossier & Attachments'}
                  </h3>
                  <div className="text-xs text-[#0B2854] dark:text-[#D9A441] font-mono">
                    {selectedRequestDetails.request_number}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedRequestDetails(null)}
                className="p-2 rounded-xl hover:bg-[#EAF1FA] dark:hover:bg-[#0B2854] text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Student Dossier Card */}
            <div className="p-4 rounded-2xl glass-card flex flex-col sm:flex-row items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#EAF1FA] dark:bg-[#0B2854] border-2 border-[#D9A441] overflow-hidden flex-shrink-0 flex items-center justify-center">
                {selectedRequestDetails.student_photo ? (
                  <img
                    src={selectedRequestDetails.student_photo}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-7 h-7 text-[#061B3A] dark:text-[#D9A441]" />
                )}
              </div>
              <div className="flex-1 text-center sm:text-right rtl:sm:text-right ltr:sm:text-left space-y-1">
                <div className="text-sm font-bold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? selectedRequestDetails.student_name_ar : selectedRequestDetails.student_name}
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs">
                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/30">
                    {selectedRequestDetails.student_code}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#EAF1FA] dark:bg-[#061B3A] font-bold text-[#061B3A] dark:text-[#CBD5E1]">
                    فصل {selectedRequestDetails.class_code}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#EAF1FA] dark:bg-[#061B3A] font-bold text-[#061B3A] dark:text-[#CBD5E1]">
                    {selectedRequestDetails.batch_name_ar || selectedRequestDetails.batch_name}
                  </span>
                </div>
              </div>
              <div>
                <span
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold ${
                    selectedRequestDetails.status === 'Approved'
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : selectedRequestDetails.status === 'Used'
                      ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                      : selectedRequestDetails.status === 'Rejected'
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {selectedRequestDetails.status === 'Approved' && (language === 'ar' ? 'معتمد ومصرح' : 'Approved')}
                  {selectedRequestDetails.status === 'Used' && (language === 'ar' ? 'تم الخروج الفعلي' : 'Used')}
                  {selectedRequestDetails.status === 'Rejected' && (language === 'ar' ? 'مرفوض' : 'Rejected')}
                  {selectedRequestDetails.status === 'Pending' && (language === 'ar' ? 'قيد المراجعة' : 'Pending')}
                </span>
              </div>
            </div>

            {/* Permission Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl glass-card space-y-1.5">
                <div className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] uppercase">{language === 'ar' ? 'بيانات الخروج' : 'Exit Info'}</div>
                <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'تاريخ الخروج:' : 'Date:'}</span><span className="font-bold text-[#061B3A] dark:text-white">{selectedRequestDetails.exit_date}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'وقت الخروج:' : 'Time:'}</span><span className="font-bold text-[#0B2854] dark:text-[#D9A441]">{selectedRequestDetails.exit_time}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'العودة المتوقعة:' : 'Return:'}</span><span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{selectedRequestDetails.expected_return_time || 'اليوم الدراسي التالي'}</span></div>
              </div>

              <div className="p-3.5 rounded-xl glass-card space-y-1.5">
                <div className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] uppercase">{language === 'ar' ? 'بيانات ولي الأمر' : 'Guardian Info'}</div>
                <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'اسم ولي الأمر:' : 'Name:'}</span><span className="font-bold text-[#061B3A] dark:text-white">{selectedRequestDetails.parent_name || selectedRequestDetails.parent_guardian_info}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'هاتف الاتصال:' : 'Phone:'}</span><span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{selectedRequestDetails.parent_phone || selectedRequestDetails.parent_contact_phone}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'جهة الرفع:' : 'Submitter:'}</span><span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{selectedRequestDetails.submitted_by_name || 'شؤون الطلاب'}</span></div>
              </div>
            </div>

            {/* Reason & Detailed Notes */}
            <div className="p-4 rounded-xl glass-card space-y-2 text-xs">
              <div className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] uppercase">{language === 'ar' ? 'سبب الإذن الموثق والملاحظات' : 'Documented Reason & Notes'}</div>
              <div className="font-bold text-[#061B3A] dark:text-white text-sm">
                {language === 'ar' ? selectedRequestDetails.reason_ar || selectedRequestDetails.reason : selectedRequestDetails.reason}
              </div>
              {selectedRequestDetails.reason_details && (
                <p className="text-[#334155] dark:text-[#CBD5E1] leading-relaxed bg-[#F5F7FB] dark:bg-[#061B3A]/70 p-2.5 rounded-lg border border-[#0B2854]/12 dark:border-white/10">
                  {selectedRequestDetails.reason_details}
                </p>
              )}
            </div>

            {/* Supporting Documents Gallery */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#061B3A] dark:text-white">
                <Paperclip className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? 'معرض المرفقات والمستندات الداعمة' : 'Supporting Documents Gallery'}</span>
              </div>

              {parseAttachments(selectedRequestDetails.supporting_documents).length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A]/60 border border-[#0B2854]/12 dark:border-[#D9A441]/20 text-center text-[#64748B] dark:text-[#94A3B8]">
                  {language === 'ar' ? 'لا توجد مرفقات أو مستندات مرفوعة مع هذا الإذن' : 'No attachments uploaded with this request'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {parseAttachments(selectedRequestDetails.supporting_documents).map((file, idx) => {
                    const isImg = file.mimetype?.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(file.filename || file.url);
                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-2xl glass-card flex flex-col items-center group"
                      >
                        {isImg ? (
                          <div
                            onClick={() => setLightboxImage(getProtectedFileUrl(file.url))}
                            className="w-full h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#061B3A] mb-2 cursor-pointer relative"
                          >
                            <img
                              src={getProtectedFileUrl(file.url)}
                              alt={file.originalName || 'Attachment'}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <div className="absolute inset-0 bg-[#061B3A]/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[#D9A441] transition-opacity">
                              <Eye className="w-5 h-5" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-full h-24 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] flex flex-col items-center justify-center mb-2">
                            <File className="w-8 h-8 text-[#061B3A] dark:text-[#D9A441]" />
                            <span className="text-[10px] font-mono font-bold text-[#061B3A] dark:text-[#D9A441] mt-1 uppercase">PDF</span>
                          </div>
                        )}

                        <div className="w-full text-center">
                          <div className="text-[11px] font-bold text-[#061B3A] dark:text-white truncate" title={file.originalName || file.filename}>
                            {file.originalName || file.filename}
                          </div>
                          {file.size && (
                            <div className="text-[9px] text-[#64748B] dark:text-[#94A3B8]">
                              {(file.size / 1024).toFixed(0)} KB
                            </div>
                          )}
                        </div>

                        <a
                          href={getProtectedFileUrl(file.url)}
                          target="_blank"
                          rel="noreferrer"
                          download={file.originalName || file.filename}
                          className="mt-2 w-full py-1 rounded-lg btn-theme-secondary text-[10px] font-bold flex items-center justify-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>{language === 'ar' ? 'تحميل' : 'Download'}</span>
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4 Approval Stages Timeline */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'سجل مراحل الاعتماد الأربعة الإلزامية:' : 'Mandatory 4 Approvals Tracker:'}
              </div>
              <ApprovalTimeline approvals={selectedRequestDetails.approvals} requestStatus={selectedRequestDetails.status} />
            </div>

            {/* Gate Exit Status */}
            {selectedRequestDetails.status === 'Used' && (
              <div className="p-3.5 rounded-2xl bg-blue-500/12 border border-blue-500/35 text-blue-700 dark:text-blue-300 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 flex-shrink-0" />
                  <span className="font-bold">
                    {language === 'ar' ? 'تم مسح رمز الـ QR واعتماد خروج الطالب فعلياً من بوابة الأمن' : 'Exit QR successfully scanned and student departed through security gate'}
                  </span>
                </div>
                {selectedRequestDetails.exit_confirmed_at && (
                  <span className="font-mono text-[11px] font-bold">
                    {selectedRequestDetails.exit_confirmed_at}
                  </span>
                )}
              </div>
            )}

            {/* Close Button */}
            <div className="flex justify-end pt-3 border-t border-[#D9A441]/25">
              <button
                type="button"
                onClick={() => setSelectedRequestDetails(null)}
                className="px-5 py-2 rounded-xl btn-theme-secondary text-xs font-bold"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal for Attachment Zoom */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/90 backdrop-blur-md cursor-pointer"
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={lightboxImage}
              alt="Preview"
              className="max-w-full max-h-[90vh] object-contain rounded-2xl shadow-2xl"
            />
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-[#061B3A]/80 text-[#D9A441] hover:bg-[#061B3A]"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}

      {/* QR Code Modal View */}
      {selectedQrRequest && (
        <QRCodeModal
          isOpen={true}
          onClose={() => setSelectedQrRequest(null)}
          request={selectedQrRequest}
          token={selectedQrRequest.qr_token}
        />
      )}

    </div>
  );
}