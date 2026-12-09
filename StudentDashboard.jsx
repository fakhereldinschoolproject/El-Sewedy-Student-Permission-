import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  FileText, CheckCircle2, Clock, XCircle, QrCode, Maximize2,
  Calendar, Phone, ShieldCheck, AlertCircle, Sparkles, User,
  GraduationCap, Building2, MapPin, BadgeCheck, Printer, ArrowRight,
  ArrowLeft, Search, Layers, IdCard, Palette, RefreshCw
} from 'lucide-react';
import ApprovalTimeline from '../components/ApprovalTimeline';
import QRCodeModal from '../components/QRCodeModal';

export default function StudentDashboard({ activeTab = 'dashboard', setActiveTab }) {
  const { user, student, token } = useAuth();
  const { language, t, isRtl } = useLanguage();

  const [permissions, setPermissions] = useState([]);
  const [activityData, setActivityData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeApprovedPerm, setActiveApprovedPerm] = useState(null);
  const [activeQrDataUrl, setActiveQrDataUrl] = useState(null);
  const [selectedRequestForModal, setSelectedRequestForModal] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Fetch student permissions & activity rotation status
  const fetchStudentData = async () => {
    try {
      setLoading(true);
      const [res, actRes] = await Promise.all([
        fetch('/api/permissions', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/activities/my', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
      ]);
      if (res.ok) {
        const data = await res.json();
        setPermissions(data);

        // Find active approved permission
        const approved = data.find(p => p.status === 'Approved');
        if (approved) {
          setActiveApprovedPerm(approved);
          if (approved.qr_token) {
            setActiveQrDataUrl(`/api/qr/render/${encodeURIComponent(approved.qr_token)}`);
          }
        } else {
          setActiveApprovedPerm(null);
          setActiveQrDataUrl(null);
        }
      }
      if (actRes && actRes.ok) {
        setActivityData(await actRes.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudentData();
  }, [token]);

  // Statistics
  const total = permissions.length;
  const approvedCount = permissions.filter(p => p.status === 'Approved' || p.status === 'Used').length;
  const pendingCount = permissions.filter(p => p.status === 'Pending').length;
  const rejectedCount = permissions.filter(p => p.status === 'Rejected').length;

  const filteredPermissions = permissions.filter(p => {
    const matchesSearch =
      (p.request_number && p.request_number.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.reason && p.reason.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.reason_ar && p.reason_ar.includes(searchQuery));

    if (statusFilter === 'all') return matchesSearch;
    return matchesSearch && p.status === statusFilter;
  });

  const studentDetails = {
    name: student?.name || user?.full_name || '—',
    nameAr: student?.name_ar || user?.full_name_ar || '—',
    studentId: student?.student_id || user?.student_id || '—',
    nationalId: student?.national_id || user?.national_id || '—',
    batchName: student?.batch_name || '—',
    batchNameAr: student?.batch_name_ar || '—',
    className: student?.class_name || '—',
    classNameAr: student?.class_name_ar || '—',
    classCode: student?.class_code || '—',
    photoUrl: student?.photo_url || user?.avatar_url || null,
    parentName: student?.parent_name || '—',
    parentPhone: student?.parent_phone || '—',
    parentNationalId: student?.parent_national_id || '—',
    address: student?.address || '—',
    enrollmentStatus: student?.enrollment_status || 'Active',
    academicYear: student?.academic_year || '2025 / 2026'
  };

  if (loading && permissions.length === 0) {
    return (
      <div className="py-20 text-center space-y-3">
        <div className="w-12 h-12 border-4 border-[#061B3A] dark:border-[#D9A441] border-t-transparent rounded-full animate-spin mx-auto"></div>
        <div className="text-xs font-bold text-[#5A677D] dark:text-[#94A3B8]">
          {language === 'ar' ? 'جاري تحميل بيانات الطالب...' : 'Loading student portal...'}
        </div>
      </div>
    );
  }

  // Sub-component: Official Student Welcome Header Banner
  const renderWelcomeHeader = () => (
    <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 relative overflow-hidden border border-[#0B2854]/10 dark:border-[#D9A441]/25">
      <div className="absolute top-0 right-0 w-80 h-80 bg-[#D9A441]/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 relative z-10 text-center sm:text-right rtl:sm:text-right ltr:sm:text-left">
        {/* Student Photo */}
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-[#061B3A] border-2 border-[#D9A441] shadow-lg flex-shrink-0 flex items-center justify-center">
          {studentDetails.photoUrl ? (
            <img
              src={studentDetails.photoUrl}
              alt={studentDetails.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <User className="w-10 h-10 text-[#D9A441]" />
          )}
        </div>

        {/* Student Details */}
        <div className="flex-1 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{language === 'ar' ? 'بوابة الطالب الرقمية المعتمدة' : 'Official Student Portal'}</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            {language === 'ar' ? studentDetails.nameAr : studentDetails.name}
          </h1>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1 text-xs">
            <span className="font-mono font-bold px-3 py-1 rounded-lg bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40">
              {studentDetails.studentId}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25 font-bold text-[#061B3A] dark:text-[#E2E8F0]">
              {language === 'ar' ? studentDetails.batchNameAr : studentDetails.batchName}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25 font-bold text-[#061B3A] dark:text-[#E2E8F0]">
              {language === 'ar' ? `فصل ${studentDetails.classCode}` : `Class ${studentDetails.classCode}`}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-extrabold flex items-center gap-1">
              <BadgeCheck className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'حالة القيد: مقيد رسمي' : 'Status: Active Enrolled'}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  // Sub-component: Metric Cards
  const renderMetricCards = () => (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="glass-card p-4 rounded-2xl">
        <div className="flex items-center justify-between text-[#5A677D] dark:text-[#94A3B8] mb-2">
          <span className="text-xs font-bold">{t.totalRequests}</span>
          <FileText className="w-4 h-4 text-[#0B2854] dark:text-[#D9A441]" />
        </div>
        <div className="text-2xl font-black text-[#061B3A] dark:text-white">{total}</div>
        <div className="text-[10px] text-[#5A677D] dark:text-[#94A3B8] mt-0.5">{language === 'ar' ? 'إجمالي الطلبات' : 'Total Requests'}</div>
      </div>

      <div className="glass-card p-4 rounded-2xl">
        <div className="flex items-center justify-between text-[#5A677D] dark:text-[#94A3B8] mb-2">
          <span className="text-xs font-bold">{t.approvedRequests}</span>
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
        </div>
        <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{approvedCount}</div>
        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">{language === 'ar' ? 'معتمد / تم الخروج' : 'Approved / Used'}</div>
      </div>

      <div className="glass-card p-4 rounded-2xl">
        <div className="flex items-center justify-between text-[#5A677D] dark:text-[#94A3B8] mb-2">
          <span className="text-xs font-bold">{t.pendingRequests}</span>
          <Clock className="w-4 h-4 text-[#D9A441]" />
        </div>
        <div className="text-2xl font-black text-[#D9A441]">{pendingCount}</div>
        <div className="text-[10px] text-[#D9A441] font-bold mt-0.5">{language === 'ar' ? 'بانتظار الموافقات' : 'In Approval Pipeline'}</div>
      </div>

      <div className="glass-card p-4 rounded-2xl">
        <div className="flex items-center justify-between text-[#5A677D] dark:text-[#94A3B8] mb-2">
          <span className="text-xs font-bold">{t.rejectedRequests}</span>
          <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
        </div>
        <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{rejectedCount}</div>
        <div className="text-[10px] text-rose-600 dark:text-rose-400 font-bold mt-0.5">{language === 'ar' ? 'غير مصرح' : 'Rejected'}</div>
      </div>
    </div>
  );

  // Sub-component: Active Exit Pass View (QR Code)
  const renderActivePassView = () => (
    <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 border-b border-[#0B2854]/10 dark:border-[#D9A441]/25">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 shadow-md">
            <QrCode className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#061B3A] dark:text-white">
              {t.activePass}
            </h2>
            <p className="text-xs text-[#5A677D] dark:text-[#94A3B8]">
              {language === 'ar'
                ? 'تصريح الخروج الرقمي المعتمد للإبراز عند بوابة المدرسة الأمنية'
                : 'Official verified digital exit pass for gate security inspection'}
            </p>
          </div>
        </div>

        {activeApprovedPerm && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedRequestForModal(activeApprovedPerm)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl btn-theme-primary text-xs font-black"
            >
              <Maximize2 className="w-4 h-4" />
              <span>{t.fullScreenQR}</span>
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl btn-theme-secondary text-xs font-bold"
              title="طباعة التصريح"
            >
              <Printer className="w-4 h-4 text-[#0B2854] dark:text-[#D9A441]" />
            </button>
          </div>
        )}
      </div>

      {activeApprovedPerm ? (
        <div className="flex flex-col md:flex-row items-center gap-8 justify-center pt-2">
          
          {/* Visual Pass Card */}
          <div className="p-6 bg-white dark:bg-[#0B2854] rounded-3xl border border-[#D9A441]/60 shadow-lg flex flex-col items-center max-w-xs w-full text-center relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#061B3A] via-[#D9A441] to-[#061B3A]"></div>
            
            <div className="text-[11px] font-extrabold text-[#061B3A] dark:text-white uppercase tracking-wider mb-2 mt-1">
              {language === 'ar' ? 'تصريح خروج طالب معتمد' : 'Authorized Student Exit Pass'}
            </div>

            <div className="p-3 bg-white rounded-2xl border-2 border-[#D9A441]/50 shadow-inner my-2">
              {activeQrDataUrl ? (
                <img
                  src={activeQrDataUrl}
                  alt="QR Code"
                  className="w-52 h-52 object-contain"
                />
              ) : (
                <div className="w-52 h-52 flex items-center justify-center text-slate-400">
                  <QrCode className="w-12 h-12" />
                </div>
              )}
            </div>

            <div className="text-[10px] font-mono font-black text-[#061B3A] dark:text-[#D9A441] mt-2 px-2.5 py-1 rounded-lg bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#D9A441]/35">
              {activeApprovedPerm.qr_token || 'VALID-TOKEN'}
            </div>

            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-2 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'صالح للاستخدام لمرة واحدة فقط' : 'Single Use Authorized'}</span>
            </div>
          </div>

          {/* Pass Details */}
          <div className="space-y-4 text-xs flex-1 max-w-lg">
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-3">
              <ShieldCheck className="w-6 h-6 flex-shrink-0" />
              <div>
                <div className="text-xs font-black">
                  {language === 'ar' ? 'تم استيفاء وتوثيق الموافقات الأربع الرسمية بنجاح' : 'All 4 Mandatory Approvals Verified'}
                </div>
                <div className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {language === 'ar' ? 'مدرس الفصل • شؤون الطلاب • الأخصائي الاجتماعي • الأخصائي النفسي' : 'Class Teacher • Student Affairs • Social Worker • Psychologist'}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 p-4 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854]/85 border border-[#0B2854]/15 dark:border-[#D9A441]/25">
              <div className="flex justify-between items-center py-1 border-b border-[#0B2854]/10 dark:border-white/10">
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'رقم الإذن:' : 'Request No:'}</span>
                <span className="font-mono font-bold text-[#061B3A] dark:text-white">{activeApprovedPerm.request_number}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-[#0B2854]/10 dark:border-white/10">
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'تاريخ الخروج المعتمد:' : 'Exit Date:'}</span>
                <span className="font-bold text-[#061B3A] dark:text-white">{activeApprovedPerm.exit_date}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-[#0B2854]/10 dark:border-white/10">
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الوقت المصرح به:' : 'Allowed Exit Time:'}</span>
                <span className="font-black text-[#061B3A] dark:text-[#D9A441] text-sm px-2.5 py-0.5 rounded-lg bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#D9A441]/35">{activeApprovedPerm.exit_time}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-[#0B2854]/10 dark:border-white/10">
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'سبب الإذن:' : 'Reason:'}</span>
                <span className="font-bold text-[#061B3A] dark:text-[#CBD5E1] truncate max-w-[220px]">
                  {language === 'ar' ? activeApprovedPerm.reason_ar || activeApprovedPerm.reason : activeApprovedPerm.reason}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'ولي الأمر المرافق:' : 'Guardian Contact:'}</span>
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{activeApprovedPerm.parent_name || studentDetails.parentName}</span>
              </div>
            </div>

            {/* Approvals Tracker */}
            <div>
              <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-2">
                {language === 'ar' ? 'سجل توقيعات الاعتماد:' : 'Approval Signatures:'}
              </div>
              <ApprovalTimeline approvals={activeApprovedPerm.approvals} requestStatus={activeApprovedPerm.status} />
            </div>
          </div>

        </div>
      ) : (
        <div className="py-16 text-center space-y-3">
          <div className="w-16 h-16 rounded-3xl bg-[#EAF1FA] dark:bg-[#0B2854] text-[#061B3A] dark:text-[#D9A441] flex items-center justify-center mx-auto border border-[#D9A441]/40">
            <QrCode className="w-8 h-8 text-[#061B3A] dark:text-[#D9A441]" />
          </div>
          <div className="text-base font-bold text-[#061B3A] dark:text-white">
            {t.noActivePass}
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto leading-relaxed">
            {language === 'ar'
              ? 'لا يوجد تصريح خروج نشط في الوقت الحالي. يصدر رمز الـ QR تلقائياً ومباشرة بمجرد اكتمال الموافقات الأربع الإلزامية على الطلب المرفوع من إدارة المدرسة.'
              : 'No active exit pass is currently open. The exit QR Code will be issued immediately once all 4 mandatory administrative approvals are signed.'}
          </p>
          {setActiveTab && (
            <button
              onClick={() => setActiveTab('my_permissions')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-theme-secondary font-bold text-xs mt-2"
            >
              <span>{language === 'ar' ? 'عرض سجل طلباتي' : 'View Permissions History'}</span>
              {isRtl ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Sub-component: Student Permissions History View
  const renderPermissionsHistoryView = () => (
    <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-3 border-b border-[#D9A441]/30">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#061B3A] dark:text-white">
            {t.myPermissions}
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'سجل تفصيلي لكافة أذونات الخروج وحالات الاعتماد' : 'Complete log of exit permissions and decision records'}
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.search}
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl input-futuristic text-xs"
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl input-futuristic text-xs"
          >
            <option value="all">{language === 'ar' ? 'جميع الحالات' : 'All Statuses'}</option>
            <option value="Approved">{language === 'ar' ? 'معتمد' : 'Approved'}</option>
            <option value="Pending">{language === 'ar' ? 'قيد الانتظار' : 'Pending'}</option>
            <option value="Used">{language === 'ar' ? 'مستخدم' : 'Used'}</option>
            <option value="Rejected">{language === 'ar' ? 'مرفوض' : 'Rejected'}</option>
          </select>
        </div>
      </div>

      {filteredPermissions.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8] space-y-2">
          <FileText className="w-8 h-8 mx-auto text-[#94A3B8]/60" />
          <div>{language === 'ar' ? 'لا توجد طلبات أذونات مطابقة للبحث' : 'No matching permission records found'}</div>
        </div>
      ) : (
        <div className="space-y-4 pt-2">
          {filteredPermissions.map(p => (
            <div
              key={p.id}
              className="p-5 rounded-2xl glass-card space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#0B2854]/12 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-xs text-[#0B2854] dark:text-[#D9A441]">
                    {p.request_number}
                  </span>
                  <span className="text-xs text-[#94A3B8]">•</span>
                  <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    {p.exit_date} ({p.exit_time})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                      p.status === 'Approved'
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : p.status === 'Used'
                        ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                        : p.status === 'Rejected'
                        ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {p.status === 'Approved' && (language === 'ar' ? 'معتمد ومصرح بالخروج' : 'Approved')}
                    {p.status === 'Used' && (language === 'ar' ? 'تم الخروج الفعلي' : 'Exited (Used)')}
                    {p.status === 'Rejected' && (language === 'ar' ? 'مرفوض' : 'Rejected')}
                    {p.status === 'Pending' && (language === 'ar' ? 'قيد الموافقات' : 'Pending Approvals')}
                  </span>

                  {p.status === 'Approved' && (
                    <button
                      onClick={() => setSelectedRequestForModal(p)}
                      className="p-1.5 rounded-lg btn-theme-primary"
                      title={t.fullScreenQR}
                    >
                      <QrCode className="w-4 h-4 text-[#D9A441]" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-0.5">
                  {language === 'ar' ? 'سبب الخروج:' : 'Reason:'}
                </div>
                <div className="text-sm font-semibold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? p.reason_ar || p.reason : p.reason}
                </div>
                {p.reason_details && (
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                    {p.reason_details}
                  </div>
                )}
              </div>

              {/* 4 Approval Stages Tracker */}
              <div className="pt-2">
                <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-2">
                  {language === 'ar' ? 'مسار الموافقات الأربع الإلزامية:' : 'Approval Workflow Status:'}
                </div>
                <ApprovalTimeline approvals={p.approvals} requestStatus={p.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // Sub-component: Official Student Academic Profile View
  const renderProfileView = () => (
    <div className="space-y-6">
      
      {/* Official Institutional ID Card */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-[#D9A441]/30 relative z-10">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/45">
              <IdCard className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'بطاقة الهوية الأكاديمية للطالب' : 'Official Student Identification Card'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'مدرسة السويدي الدولية للتكنولوجيا التطبيقية والبرمجيات' : 'El Sewedy International School for Applied Technology & Software'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl btn-theme-secondary font-bold text-xs"
            >
              <Printer className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
              <span>{language === 'ar' ? 'طباعة بطاقة الطالب' : 'Print Student Card'}</span>
            </button>
          </div>
        </div>

        {/* Digital ID Card Preview */}
        <div className="mt-6 max-w-xl mx-auto rounded-3xl bg-gradient-to-br from-[#061B3A] via-[#0B2854] to-[#041229] text-white p-6 sm:p-8 border-2 border-[#D9A441]/60 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#D9A441] via-[#F2CA74] to-[#D9A441]" />
          {/* Card Header (without logos) */}
          <div className="flex items-center justify-center pb-4 border-b border-[#D9A441]/30">
            <div className="text-center">
              <div className="text-xs font-extrabold text-[#D9A441] tracking-wider">مدرسة السويدي الدولية للتكنولوجيا التطبيقية والبرمجيات</div>
              <div className="text-[10px] text-[#EAF1FA] mt-0.5">بطاقة قيد طالب رسمي</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 mt-6">
            <div className="w-28 h-28 rounded-2xl overflow-hidden border-2 border-[#D9A441] shadow-lg flex-shrink-0 bg-[#0B2854] flex items-center justify-center">
              {studentDetails.photoUrl ? (
                <img src={studentDetails.photoUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <User className="w-12 h-12 text-[#D9A441]" />
              )}
            </div>

            <div className="space-y-1.5 text-center sm:text-right rtl:sm:text-right ltr:sm:text-left flex-1">
              <div className="text-base sm:text-lg font-black text-white">{studentDetails.nameAr}</div>
              <div className="text-xs text-[#EAF1FA] font-medium">{studentDetails.name}</div>
              <div className="font-mono text-xs font-bold text-[#D9A441] pt-1">
                كود الطالب: {studentDetails.studentId}
              </div>
              <div className="text-xs text-[#EAF1FA]">
                الرقم القومي: <span className="font-mono">{studentDetails.nationalId}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-6 pt-4 border-t border-white/10 text-center text-xs">
            <div className="p-2 rounded-xl bg-white/5 border border-[#D9A441]/25">
              <div className="text-[10px] text-[#EAF1FA]/80">السنة الدراسية</div>
              <div className="font-bold text-[#D9A441] text-[11px] mt-0.5">{studentDetails.batchNameAr}</div>
            </div>
            <div className="p-2 rounded-xl bg-white/5 border border-[#D9A441]/25">
              <div className="text-[10px] text-[#EAF1FA]/80">الفصل الدراسي</div>
              <div className="font-bold text-white text-[11px] mt-0.5">{studentDetails.classNameAr}</div>
            </div>
            <div className="p-2 rounded-xl bg-white/5 border border-[#D9A441]/25">
              <div className="text-[10px] text-[#EAF1FA]/80">العام الدراسي</div>
              <div className="font-bold text-emerald-400 text-[11px] mt-0.5">{studentDetails.academicYear}</div>
            </div>
          </div>
        </div>

        {/* Detailed Academic & Guardian Record Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
          <div className="p-5 rounded-2xl glass-card space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#061B3A] dark:text-white pb-2 border-b border-[#D9A441]/30">
              <GraduationCap className="w-4 h-4 text-[#D9A441]" />
              <span>{language === 'ar' ? 'البيانات الأكاديمية والقيد' : 'Academic Registration Details'}</span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السنة الدراسية:' : 'Academic Year:'}</span><span className="font-bold text-[#061B3A] dark:text-white">{studentDetails.batchNameAr} ({studentDetails.batchName})</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الفصل الدراسي:' : 'Class:'}</span><span className="font-bold text-[#061B3A] dark:text-white">{studentDetails.classNameAr} ({studentDetails.classCode})</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'كود الطالب:' : 'Student ID:'}</span><span className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{studentDetails.studentId}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الرقم القومي للطالب:' : 'National ID:'}</span><span className="font-mono text-[#334155] dark:text-[#CBD5E1]">{studentDetails.nationalId}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'العام الدراسي:' : 'Academic Year:'}</span><span className="font-bold text-[#061B3A] dark:text-white">{studentDetails.academicYear}</span></div>
            </div>
          </div>

          <div className="p-5 rounded-2xl glass-card space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#061B3A] dark:text-white pb-2 border-b border-[#D9A441]/30">
              <User className="w-4 h-4 text-[#D9A441]" />
              <span>{language === 'ar' ? 'بيانات ولي الأمر والاتصال المعتمد' : 'Guardian & Official Contact Info'}</span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'اسم ولي الأمر:' : 'Guardian Name:'}</span><span className="font-bold text-[#061B3A] dark:text-white">{studentDetails.parentName}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'رقم الهاتف المعتمد:' : 'Contact Phone:'}</span><span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{studentDetails.parentPhone}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الرقم القومي لولي الأمر:' : 'Guardian National ID:'}</span><span className="font-mono text-[#334155] dark:text-[#CBD5E1]">{studentDetails.parentNationalId}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'العنوان المسجل:' : 'Registered Address:'}</span><span className="font-medium text-[#334155] dark:text-[#CBD5E1]">{studentDetails.address}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'حالة الاعتماد في البوابة:' : 'Gate Verification:'}</span><span className="font-bold text-emerald-600 dark:text-emerald-400">{language === 'ar' ? 'مطابق لسجلات الأمن' : 'Verified'}</span></div>
            </div>
          </div>
        </div>

      </div>

    </div>
  );

  // Sub-component: Student Read-Only Activity Rotation Card
  const renderActivityRotationCard = () => {
    if (!activityData) return null;

    return (
      <div className="glass-panel rounded-3xl p-5 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#D9A441]/30">
          <h2 className="text-base font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#D9A441]" />
            <span>{language === 'ar' ? 'نشاطي المدرسي الأسبوعي ودورة التبديل' : 'My Assigned School Activity & Rotation'}</span>
          </h2>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#EAF1FA] dark:bg-[#0B2854] text-[#061B3A] dark:text-[#D9A441] border border-[#D9A441]/30">
            {language === 'ar' ? 'توزيع معتمد من المدرسة (للقراءة فقط)' : 'School Assigned (Read-Only)'}
          </span>
        </div>

        {activityData.hasPendingUpdate ? (
          <div className="p-4 rounded-2xl bg-[#D9A441]/15 border border-[#D9A441]/40 text-[#9A6E1B] dark:text-[#D9A441] text-xs flex items-start gap-3">
            <RefreshCw className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-black">
                {language === 'ar'
                  ? `الدورة #${activityData.pendingCycle?.cycle_number || ''} بانتظار التحديث والتأكيد`
                  : `Cycle #${activityData.pendingCycle?.cycle_number || ''} Awaiting Assignment Confirmation`}
              </div>
              <p className="font-semibold leading-relaxed">
                {language === 'ar' ? activityData.pendingCycle?.message_ar : activityData.pendingCycle?.message_en}
              </p>
            </div>
          </div>
        ) : activityData.canAccessSession && activityData.activeAssignment ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl glass-card">
              <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'النشاط المعين' : 'Assigned Activity'}</div>
              <div className="text-sm font-black text-[#0B2854] dark:text-[#D9A441] mt-1">{activityData.activeAssignment.activity_type}</div>
            </div>
            <div className="p-3.5 rounded-2xl glass-card">
              <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'مجموعة النشاط' : 'Activity Group'}</div>
              <div className="text-sm font-black text-[#061B3A] dark:text-white mt-1">
                {language === 'ar' ? `المجموعة ${activityData.activeAssignment.group_code}` : `Group ${activityData.activeAssignment.group_code}`}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl glass-card">
              <div className="text-[10px] text-[#64748B] dark:text-[#929BAD]">{language === 'ar' ? 'معلم النشاط المسؤول' : 'Assigned Teacher'}</div>
              <div className="text-xs font-bold text-[#10172A] dark:text-white mt-1">
                {language === 'ar'
                  ? (activityData.activeAssignment.teacher_name_ar || activityData.activeAssignment.teacher_name || 'سيتم التحديد')
                  : (activityData.activeAssignment.teacher_name || 'To be assigned')}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl glass-card">
              <div className="text-[10px] text-[#5A677D] dark:text-[#94A3B8]">{language === 'ar' ? 'المكان المخصص' : 'Location'}</div>
              <div className="text-xs font-bold text-[#061B3A] dark:text-white mt-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#D9A441]" />
                <span>{activityData.activeAssignment.location || '—'}</span>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl glass-card">
              <div className="text-[10px] text-[#5A677D] dark:text-[#94A3B8]">{language === 'ar' ? 'الدورة الحالية والتقدم' : 'Current Cycle'}</div>
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {language === 'ar'
                  ? `الدورة ${activityData.activeAssignment.current_cycle_number} (${activityData.activeAssignment.lessons_recorded}/${activityData.activeAssignment.interval_lessons} حصص)`
                  : `Cycle ${activityData.activeAssignment.current_cycle_number} (${activityData.activeAssignment.lessons_recorded}/${activityData.activeAssignment.interval_lessons} lessons)`}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl glass-card">
              <div className="text-[10px] text-[#5A677D] dark:text-[#94A3B8]">{language === 'ar' ? 'التبديل القادم المجدول' : 'Next Scheduled Rotation'}</div>
              <div className="text-xs font-bold text-[#061B3A] dark:text-white mt-1">
                {activityData.activeAssignment.next_rotation_activity || '—'}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-xs text-[#64748B] dark:text-[#929BAD]">
            {language === 'ar' ? activityData.unassignedMessage?.ar : activityData.unassignedMessage?.en}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      
      {/* Top Welcome Header is displayed on all views */}
      {renderWelcomeHeader()}

      {/* Render matching view based on activeTab */}
      {activeTab === 'dashboard' && (
        <>
          {renderMetricCards()}
          {renderActivityRotationCard()}
          {renderActivePassView()}
          {renderPermissionsHistoryView()}
        </>
      )}

      {activeTab === 'qr_pass' && (
        <>
          {renderActivePassView()}
        </>
      )}

      {activeTab === 'my_permissions' && (
        <>
          {renderMetricCards()}
          {renderPermissionsHistoryView()}
        </>
      )}

      {activeTab === 'profile' && (
        <>
          {renderProfileView()}
        </>
      )}

      {/* QR Code Full Screen Modal */}
      {selectedRequestForModal && (
        <QRCodeModal
          isOpen={true}
          onClose={() => setSelectedRequestForModal(null)}
          request={selectedRequestForModal}
          qrDataUrl={activeQrDataUrl}
          token={selectedRequestForModal.qr_token}
        />
      )}

    </div>
  );
}
