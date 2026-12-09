import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Shield, ShieldCheck, ShieldAlert, Camera, Search, UserCheck,
  CheckCircle2, XCircle, Clock, AlertTriangle, ArrowRight, ArrowLeft,
  Building2, History, Sparkles, Phone, Calendar, User
} from 'lucide-react';
import QRCameraScanner from '../components/QRCameraScanner';
import ApprovalTimeline from '../components/ApprovalTimeline';
import EmployeePermissionsSection from '../components/EmployeePermissionsSection';
import confetti from 'canvas-confetti';

export default function SecurityDashboard({ activeTab: externalTab = 'scanner' }) {
  const { user, token } = useAuth();
  const { language, t, isRtl } = useLanguage();

  const [activeTab, setActiveTab] = useState(
    externalTab === 'permissions' ? 'active_permissions' : externalTab
  ); // 'scanner', 'active_permissions', 'staff_passes', 'exit_logs', 'my_permissions'

  useEffect(() => {
    if (externalTab) {
      if (externalTab === 'permissions') {
        setActiveTab('active_permissions');
      } else if (externalTab === 'dashboard' || externalTab === 'scanner' || externalTab === 'scan_qr') {
        setActiveTab('scanner');
      } else {
        setActiveTab(externalTab);
      }
    }
  }, [externalTab]);
  const [verificationResult, setVerificationResult] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [activePermissions, setActivePermissions] = useState([]);
  const [staffPasses, setStaffPasses] = useState({ employeePermissions: [], officialActivities: [] });
  const [exitLogs, setExitLogs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [gateNumber, setGateNumber] = useState('Main Gate (Gate 1)');
  const [gateNotes, setGateNotes] = useState('');
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [exitSuccessMsg, setExitSuccessMsg] = useState('');

  const fetchSecurityData = async () => {
    try {
      const [activeRes, logsRes, staffRes] = await Promise.all([
        fetch('/api/security/active-permissions', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/security/exit-logs', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/security/authorized-staff-passes', { headers: { Authorization: `Bearer ${token}` } })
      ]);

      if (activeRes.ok) setActivePermissions(await activeRes.json());
      if (logsRes.ok) setExitLogs(await logsRes.json());
      if (staffRes.ok) {
        const sd = await staffRes.json();
        setStaffPasses({
          employeePermissions: Array.isArray(sd.employeePermissions) ? sd.employeePermissions : [],
          officialActivities: Array.isArray(sd.officialActivities) ? sd.officialActivities : []
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchSecurityData();
    const interval = setInterval(fetchSecurityData, 10000);
    return () => clearInterval(interval);
  }, [token]);

  // Handle scanned or entered QR Token
  const handleVerifyToken = async (scannedToken) => {
    if (!scannedToken) return;
    setVerifying(true);
    setExitSuccessMsg('');
    setVerificationResult(null);

    try {
      const res = await fetch(`/api/qr/verify/${encodeURIComponent(scannedToken)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setVerificationResult(data);

      if (data.stateColor === 'GREEN') {
        confetti({ particleCount: 60, spread: 60, origin: { y: 0.7 } });
      }
    } catch (err) {
      setVerificationResult({
        verificationState: 'INVALID',
        stateColor: 'RED',
        stateTitle: 'Verification Failed',
        stateTitleAr: 'فشل التحقق من التصريح',
        message: err.message
      });
    } finally {
      setVerifying(false);
    }
  };

  // Confirm Student Exit
  const handleConfirmExit = async () => {
    if (!verificationResult || !verificationResult.requestId) return;
    setConfirmingExit(true);

    try {
      const res = await fetch('/api/security/confirm-exit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          request_id: verificationResult.requestId,
          gate_number: gateNumber,
          gate_number_ar: gateNumber === 'Main Gate (Gate 1)' ? 'البوابة الرئيسية (بوابة 1)' : gateNumber,
          verification_method: 'QR_SCANNER',
          notes: gateNotes || 'Verified by gate security'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record exit');

      confetti({ particleCount: 120, spread: 90 });
      setExitSuccessMsg(language === 'ar'
        ? `تم تسجيل الخروج الفعلي للطالب ${verificationResult.student?.nameAr || ''} بنجاح عبر ${gateNumber}. تم تحديث حالة الإذن إلى (مستخدم) ومنع إعادة استخدامه.`
        : `Student exit officially confirmed for ${verificationResult.student?.name || ''}. Status updated to Used.`);

      // Update current verification state to USED
      setVerificationResult(prev => ({
        ...prev,
        status: 'Used',
        verificationState: 'ALREADY_USED',
        stateColor: 'BLUE',
        stateTitle: 'ALREADY USED – EXIT PREVIOUSLY RECORDED',
        stateTitleAr: 'مستخدم سابقاً – تم تسجيل خروج الطالب بالفعل',
        exitRecord: {
          exit_timestamp: new Date().toISOString(),
          security_officer_name: user.full_name,
          gate_number: gateNumber
        }
      }));

      fetchSecurityData();
    } catch (err) {
      alert(err.message);
    } finally {
      setConfirmingExit(false);
    }
  };

  return (
    <div className="space-y-6 animate-enter">
      
      {/* Security Header Banner */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0B2854] to-[#061B3A] border-2 border-[#D9A441] flex items-center justify-center text-[#D9A441] shadow-lg">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 mb-1">
                <Sparkles className="w-3 h-3" />
                <span>{language === 'ar' ? 'منظومة أمن البوابة الرسمية' : 'Official Gate Security System'}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'عمليات أمن البوابة والتحقق من QR' : 'Gate Security & QR Verification'}
              </h1>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'مسح تصاريح خروج الطلاب، التحقق من الموافقات الأربع، وتسجيل الخروج الفعلي' : 'Scan exit passes, verify 4 mandatory approvals, and record official departure'}
              </p>
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25 flex-wrap">
            <button
              onClick={() => setActiveTab('scanner')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'scanner'
                  ? 'btn-theme-primary'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Camera className="w-4 h-4" />
                <span>{language === 'ar' ? 'ماسح الكاميرا' : 'Camera Scanner'}</span>
              </span>
            </button>

            <button
              onClick={() => setActiveTab('active_permissions')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'active_permissions'
                  ? 'btn-theme-primary'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
              }`}
            >
              <span>{language === 'ar' ? `المعتمد لليوم (${activePermissions.length})` : `Approved Today (${activePermissions.length})`}</span>
            </button>

            <button
              onClick={() => setActiveTab('exit_logs')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'exit_logs'
                  ? 'btn-theme-primary'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
              }`}
            >
              <span>{language === 'ar' ? 'سجل الخروج' : 'Exit Logs'}</span>
            </button>

            <button
              onClick={() => setActiveTab('staff_passes')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'staff_passes'
                  ? 'btn-theme-primary'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
              }`}
            >
              <span>
                {language === 'ar'
                  ? `العاملون والأنشطة (${staffPasses.employeePermissions.length + staffPasses.officialActivities.length})`
                  : `Staff & Activities (${staffPasses.employeePermissions.length + staffPasses.officialActivities.length})`}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('my_permissions')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'my_permissions'
                  ? 'btn-theme-primary'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#061B3A] dark:hover:text-white'
              }`}
            >
              <span>{language === 'ar' ? 'أذوناتي' : 'My Permissions'}</span>
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'my_permissions' && <EmployeePermissionsSection />}

      {activeTab === 'staff_passes' && (
        <div className="space-y-6">
          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
            <h2 className="text-base font-bold text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-3">
              {language === 'ar' ? 'تصاريح خروج العاملين المعتمدة لليوم' : 'Approved Employee Permissions Today'}
            </h2>
            {staffPasses.employeePermissions.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'لا توجد تصاريح خروج عاملين معتمدة لهذا اليوم' : 'No approved employee exit passes for today'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {staffPasses.employeePermissions.map((ep) => (
                  <div key={ep.id} className="p-4 rounded-2xl glass-card text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{ep.request_number}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                        {ep.status}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-[#061B3A] dark:text-white">
                      {language === 'ar' ? ep.employee_name_ar : ep.employee_name}
                    </div>
                    <div className="text-[#64748B] dark:text-[#94A3B8]">
                      {ep.employee_role} • {ep.departure_time} → {ep.expected_return_time} ({ep.duration_minutes} {language === 'ar' ? 'د' : 'min'})
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
            <h2 className="text-base font-bold text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-3">
              {language === 'ar' ? 'أذونات الأنشطة المدرسية الرسمية المعتمدة لليوم' : 'Approved Official Activity Passes Today'}
            </h2>
            {staffPasses.officialActivities.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'لا توجد مأموريات أو أنشطة رسمية معتمدة لهذا اليوم' : 'No approved official activity missions for today'}
              </div>
            ) : (
              <div className="space-y-4">
                {staffPasses.officialActivities.map((act) => (
                  <div key={act.id} className="p-4 rounded-2xl glass-card text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{act.request_number}</span>
                      <span className="font-bold text-[#061B3A] dark:text-white">{act.activity_name} ({act.destination})</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">{act.status}</span>
                    </div>
                    <div className="text-[#334155] dark:text-[#CBD5E1]">
                      {language === 'ar' ? 'المشرف: ' : 'Responsible: '}
                      <span className="font-bold">{language === 'ar' ? (act.employee_name_ar || act.employee_name) : act.employee_name}</span>
                      {' • '}{act.departure_time} → {act.expected_return_time}
                    </div>
                    {act.students?.length > 0 && (
                      <div className="pt-2 border-t border-[#D9A441]/25 flex flex-wrap gap-1.5">
                        {act.students.map((st, i) => (
                          <span key={i} className="px-2 py-0.5 rounded-md bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] text-[11px] font-semibold">
                            {language === 'ar' ? st.student_name_ar : st.student_name} ({st.student_code} - {st.class_code})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: SMART CAMERA SCANNER & INSTANT VERIFICATION */}
      {activeTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Column: Device Camera Scanner */}
          <div className="lg:col-span-6 glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="border-b border-[#D9A441]/30 pb-3">
              <h2 className="text-base font-bold text-[#061B3A] dark:text-white flex items-center gap-2">
                <Camera className="w-5 h-5 text-[#061B3A] dark:text-[#D9A441]" />
                <span>{t.scannerTitle}</span>
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {language === 'ar' ? 'قم بتوجيه كاميرا الجهاز نحو رمز QR المعروض في هاتف الطالب' : 'Point device camera at QR code on student phone'}
              </p>
            </div>

            <QRCameraScanner onScanSuccess={handleVerifyToken} />
          </div>

          {/* Right Column: Live Verification Card & Confirm Exit Action */}
          <div className="lg:col-span-6 glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="border-b border-[#D9A441]/30 pb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#061B3A] dark:text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#061B3A] dark:text-[#D9A441]" />
                <span>{t.verificationResult}</span>
              </h2>

              {verificationResult && (
                <button
                  onClick={() => setVerificationResult(null)}
                  className="text-xs text-[#64748B] dark:text-[#94A3B8] hover:text-[#061B3A] dark:hover:text-[#D9A441] underline font-bold"
                >
                  {language === 'ar' ? 'مسح جديد' : 'Clear'}
                </button>
              )}
            </div>

            {exitSuccessMsg && (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 flex-shrink-0 text-emerald-500" />
                <span>{exitSuccessMsg}</span>
              </div>
            )}

            {verifying ? (
              <div className="py-16 text-center space-y-3">
                <div className="w-12 h-12 border-4 border-[#061B3A] dark:border-[#D9A441] border-t-transparent rounded-full animate-spin mx-auto shadow-md"></div>
                <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                  {language === 'ar' ? 'جاري التحقق من أمان وصلاحية التصريح...' : 'Verifying pass validity and approvals...'}
                </div>
              </div>
            ) : verificationResult ? (
              <div className="space-y-5">
                
                {/* Status Callout Banner */}
                <div
                  className={`p-4 rounded-2xl border-2 flex items-center gap-3 text-xs font-black shadow-md ${
                    verificationResult.stateColor === 'GREEN'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : verificationResult.stateColor === 'RED'
                      ? 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300'
                      : verificationResult.stateColor === 'BLUE'
                      ? 'bg-blue-500/15 border-blue-500 text-blue-700 dark:text-blue-300'
                      : verificationResult.stateColor === 'ORANGE'
                      ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                      : 'bg-yellow-500/15 border-yellow-500 text-yellow-700'
                  }`}
                >
                  {verificationResult.stateColor === 'GREEN' && <CheckCircle2 className="w-7 h-7 flex-shrink-0 text-emerald-500" />}
                  {verificationResult.stateColor === 'RED' && <XCircle className="w-7 h-7 flex-shrink-0 text-rose-600" />}
                  {verificationResult.stateColor === 'BLUE' && <UserCheck className="w-7 h-7 flex-shrink-0 text-blue-600" />}
                  {verificationResult.stateColor === 'ORANGE' && <Clock className="w-7 h-7 flex-shrink-0 text-amber-600" />}

                  <div>
                    <div className="text-sm font-extrabold uppercase">
                      {language === 'ar' ? verificationResult.stateTitleAr : verificationResult.stateTitle}
                    </div>
                    {verificationResult.message && (
                      <div className="text-xs font-medium mt-0.5 opacity-90">{verificationResult.message}</div>
                    )}
                  </div>
                </div>

                {/* Student Profile Overview */}
                {verificationResult.student && (
                  <div className="flex items-center gap-4 p-4 rounded-2xl glass-card">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#EAF1FA] dark:bg-[#0B2854] border-2 border-[#D9A441] flex-shrink-0 flex items-center justify-center">
                      {verificationResult.student.photoUrl ? (
                        <img
                          src={verificationResult.student.photoUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-7 h-7 text-[#061B3A] dark:text-[#D9A441]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-base font-extrabold text-[#061B3A] dark:text-white truncate">
                        {language === 'ar' ? verificationResult.student.nameAr : verificationResult.student.name}
                      </div>
                      <div className="text-xs font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">
                        {verificationResult.student.studentId}
                      </div>
                      <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        {verificationResult.student.batchName} • فصل {verificationResult.student.classCode}
                      </div>
                    </div>
                  </div>
                )}

                {/* Details Breakdown */}
                {verificationResult.requestNumber && (
                  <div className="grid grid-cols-2 gap-3 text-xs p-3.5 rounded-2xl glass-card">
                    <div>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'رقم الإذن:' : 'Permit #:'}</span>
                      <div className="font-bold text-[#061B3A] dark:text-white">{verificationResult.requestNumber}</div>
                    </div>
                    <div>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الوقت المصرح به:' : 'Allowed Exit Time:'}</span>
                      <div className="font-extrabold text-[#0B2854] dark:text-[#D9A441]">{verificationResult.exitTime}</div>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'سبب الخروج:' : 'Reason:'}</span>
                      <div className="font-semibold text-[#061B3A] dark:text-[#CBD5E1]">
                        {language === 'ar' ? verificationResult.reasonAr || verificationResult.reason : verificationResult.reason}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'ولي الأمر المرافق:' : 'Guardian Contact:'}</span>
                      <div className="font-semibold text-[#061B3A] dark:text-[#CBD5E1]">
                        {verificationResult.parentInfo} ({verificationResult.parentPhone})
                      </div>
                    </div>
                  </div>
                )}

                {/* The 4 Mandatory Approvals Verification status */}
                {verificationResult.approvals && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                      {language === 'ar' ? 'الموافقات الرسمية الأربع المسجلة:' : 'Mandatory 4 Approvals Record:'}
                    </div>
                    <ApprovalTimeline approvals={verificationResult.approvals} requestStatus={verificationResult.status} />
                  </div>
                )}

                {/* CONFIRM STUDENT EXIT BUTTON (Security Core Action) */}
                {verificationResult.stateColor === 'GREEN' && (
                  <div className="pt-2 border-t border-[#D9A441]/30 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <label className="block text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
                          {language === 'ar' ? 'البوابة / المنفذ:' : 'Exit Gate:'}
                        </label>
                        <select
                          value={gateNumber}
                          onChange={(e) => setGateNumber(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl input-futuristic text-xs font-bold"
                        >
                          <option value="Main Gate (Gate 1)">{language === 'ar' ? 'البوابة الرئيسية (بوابة 1)' : 'Main Gate 1'}</option>
                          <option value="Buses Gate (Gate 2)">{language === 'ar' ? 'بوابة الحافلات (بوابة 2)' : 'Buses Gate 2'}</option>
                          <option value="VIP Gate">{language === 'ar' ? 'بوابة كبار الزوار' : 'VIP Gate'}</option>
                        </select>
                      </div>

                      <div className="flex-1">
                        <label className="block text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
                          {language === 'ar' ? 'ملاحظة أمنية (اختياري):' : 'Security Notes:'}
                        </label>
                        <input
                          type="text"
                          value={gateNotes}
                          onChange={(e) => setGateNotes(e.target.value)}
                          placeholder={language === 'ar' ? 'خرج بصحبة والده...' : 'Accompanied by father...'}
                          className="w-full px-3 py-2 rounded-xl input-futuristic text-xs"
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleConfirmExit}
                      disabled={confirmingExit}
                      className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 text-white font-black text-sm shadow-xl hover:shadow-2xl hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-3"
                    >
                      <UserCheck className="w-5 h-5" />
                      <span>{confirmingExit ? (language === 'ar' ? 'جاري تسجيل الخروج الفعلي...' : 'Recording Gate Exit...') : t.confirmExit}</span>
                    </button>
                  </div>
                )}

              </div>
            ) : (
              <div className="py-20 text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/40 text-[#061B3A] dark:text-[#D9A441] flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-8 h-8 text-[#061B3A] dark:text-[#D9A441]" />
                </div>
                <div className="text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
                  {language === 'ar' ? 'بانتظار مسح رمز QR من هاتف الطالب' : 'Awaiting QR code scan from student phone'}
                </div>
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-xs mx-auto">
                  {language === 'ar'
                    ? 'قم بتشغيل الكاميرا من النافذة المجاورة أو أدخل الرمز يدوياً للتحقق من الأذونات'
                    : 'Activate camera in the left pane or enter token manually to verify authorization'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE APPROVED PERMISSIONS FOR TODAY (Manual Search Fallback) */}
      {activeTab === 'active_permissions' && (
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'الطلاب المصرح لهم بالخروج اليوم (معتمد رسمياً)' : 'Approved Permissions for Today'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {language === 'ar' ? 'قائمة جاهزة للبحث اليدوي والتحقق المباشر في حال تعذر مسح QR' : 'Quick manual verification list if student device is unavailable'}
              </p>
            </div>

            <div className="relative w-full sm:w-64">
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

          {activePermissions.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لا توجد أذونات خروج معتمدة لليوم حالياً' : 'No approved exit permissions for today'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {activePermissions
                .filter(p =>
                  !searchQuery ||
                  p.student_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  p.student_name_ar.includes(searchQuery) ||
                  p.student_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  p.request_number.toLowerCase().includes(searchQuery.toLowerCase())
                )
                .map(perm => (
                  <div
                    key={perm.id}
                    className="p-5 rounded-2xl glass-card space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/50 overflow-hidden flex-shrink-0 flex items-center justify-center">
                        {perm.student_photo ? (
                          <img
                            src={perm.student_photo}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-6 h-6 text-[#061B3A] dark:text-[#D9A441]" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-[#061B3A] dark:text-white truncate">
                          {language === 'ar' ? perm.student_name_ar : perm.student_name}
                        </div>
                        <div className="text-xs font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">
                          {perm.student_code} • فصل {perm.class_code}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs p-3 rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/15 dark:border-[#D9A441]/25">
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'وقت الخروج:' : 'Exit Time:'}</span>
                        <span className="font-bold text-[#061B3A] dark:text-[#D9A441]">{perm.exit_time}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السبب:' : 'Reason:'}</span>
                        <span className="font-medium text-[#334155] dark:text-[#CBD5E1] truncate max-w-[150px]">
                          {language === 'ar' ? perm.reason_ar || perm.reason : perm.reason}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        handleVerifyToken(perm.qr_token || perm.request_number);
                        setActiveTab('scanner');
                      }}
                      className="w-full py-2.5 rounded-xl btn-theme-primary text-xs font-bold"
                    >
                      {language === 'ar' ? 'فتح سجل التحقق وتأكيد الخروج' : 'Verify & Authorize Exit'}
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TODAY'S EXIT LOGS */}
      {activeTab === 'exit_logs' && (
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="border-b border-[#D9A441]/30 pb-3">
            <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'سجل الطلاب الذين غادروا المدرسة اليوم فعلياً' : 'Official Student Departure Log'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {language === 'ar' ? 'سجل زمني لتوثيق وقت الخروج من البوابات واسم مسؤول الأمن' : 'Timestamped gate departure audit record'}
            </p>
          </div>

          {exitLogs.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لم يتم تسجيل خروج أي طالب حتى الآن اليوم' : 'No student exits recorded yet today'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
              <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
                <thead>
                  <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                    <th className="py-3.5 px-3">#</th>
                    <th className="py-3.5 px-3">{language === 'ar' ? 'اسم الطالب' : 'Student Name'}</th>
                    <th className="py-3.5 px-3">{language === 'ar' ? 'كود الطالب' : 'ID'}</th>
                    <th className="py-3.5 px-3">{language === 'ar' ? 'الفصل' : 'Class'}</th>
                    <th className="py-3.5 px-3">{language === 'ar' ? 'وقت الخروج الفعلي' : 'Actual Departure'}</th>
                    <th className="py-3.5 px-3">{language === 'ar' ? 'البوابة' : 'Gate'}</th>
                    <th className="py-3.5 px-3">{language === 'ar' ? 'ضابط الأمن' : 'Officer'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
                  {exitLogs.map((log, idx) => (
                    <tr key={log.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                      <td className="py-3 px-3 text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                      <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">
                        {language === 'ar' ? log.student_name_ar : log.student_name}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">
                        {log.student_code}
                      </td>
                      <td className="py-3 px-3">{log.class_code}</td>
                      <td className="py-3 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {new Date(log.exit_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-3 px-3">{language === 'ar' ? log.gate_number_ar || log.gate_number : log.gate_number}</td>
                      <td className="py-3 px-3 text-[#334155] dark:text-[#CBD5E1]">{log.security_officer_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
