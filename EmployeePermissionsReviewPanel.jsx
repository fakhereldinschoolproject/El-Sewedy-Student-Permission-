import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Users, CheckCircle2, XCircle, Clock, Ban, Search,
  AlertCircle, Loader2, ShieldCheck, BarChart3
} from 'lucide-react';

function getCurrentMonthStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function EmployeePermissionsReviewPanel({ stageMode = 'hr' }) {
  const { user, token } = useAuth();
  const { language } = useLanguage();

  const [subTab, setSubTab] = useState('requests'); // 'requests' | 'balances'
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [requests, setRequests] = useState([]);
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(true);

  // Decision Modal
  const [modalReq, setModalReq] = useState(null); // { req, targetStage }
  const [decision, setDecision] = useState('Approved');
  const [comments, setComments] = useState('');
  const [processing, setProcessing] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [reqRes, balRes] = await Promise.all([
        fetch(`/api/employee-permissions?month=${encodeURIComponent(selectedMonth)}`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`/api/employee-permissions/balances?month=${encodeURIComponent(selectedMonth)}`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      if (reqRes.ok) {
        const list = await reqRes.json();
        setRequests(Array.isArray(list) ? list : []);
      }
      if (balRes.ok) {
        const bd = await balRes.json();
        setBalances(Array.isArray(bd.employees) ? bd.employees : []);
      }
    } catch (err) {
      console.error('Error loading employee permission reviews:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConfirmDecision = async () => {
    if (!modalReq || processing) return;
    if (decision === 'Rejected' && !comments.trim()) {
      setActionError(language === 'ar' ? 'يرجى كتابة سبب الرفض قبل تأكيد القرار.' : 'Rejection comment is required.');
      return;
    }
    setProcessing(true);
    setActionError('');
    setActionMsg('');

    try {
      const endpoint =
        modalReq.targetStage === 'principal'
          ? `/api/employee-permissions/${modalReq.req.id}/principal-decide`
          : `/api/employee-permissions/${modalReq.req.id}/hr-decide`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ decision, comments: comments.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Decision failed');
      } else {
        setActionMsg(
          language === 'ar'
            ? `تم تسجيل القرار (${decision}) للطلب ${modalReq.req.request_number}.`
            : `Decision (${decision}) recorded for ${modalReq.req.request_number}.`
        );
        setModalReq(null);
        setComments('');
        await loadData();
      }
    } catch (err) {
      setActionError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleCancel = async (reqItem) => {
    setActionError('');
    setActionMsg('');
    try {
      const res = await fetch(`/api/employee-permissions/${reqItem.id}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          reason: language === 'ar' ? `إلغاء إداري (${user?.role})` : `Cancelled by ${user?.role}`
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Cancellation failed');
      } else {
        setActionMsg(
          language === 'ar'
            ? `تم إلغاء الطلب ${reqItem.request_number} واسترجاع الرصيد الشهري إن كان مخصوماً.`
            : `Request ${reqItem.request_number} cancelled and balance restored if previously deducted.`
        );
        await loadData();
      }
    } catch (err) {
      setActionError(err.message);
    }
  };

  const filteredRequests = requests.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (r.employee_name && r.employee_name.toLowerCase().includes(q)) ||
      (r.employee_name_ar && r.employee_name_ar.includes(searchQuery.trim())) ||
      (r.request_number && r.request_number.toLowerCase().includes(q))
    );
  });

  const filteredBalances = balances.filter((b) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (b.full_name && b.full_name.toLowerCase().includes(q)) ||
      (b.full_name_ar && b.full_name_ar.includes(searchQuery.trim())) ||
      (b.role && b.role.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 animate-enter">
      {/* Header & Sub-Tabs */}
      <div className="glass-panel rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#D9A441]" />
            <span>
              {stageMode === 'hr'
                ? (language === 'ar' ? 'مراجعة أذونات العاملين الشهرية (HR)' : 'Employee Monthly Permissions (HR Review)')
                : stageMode === 'principal'
                ? (language === 'ar' ? 'الاعتماد النهائي لأذونات العاملين (مدير المدرسة)' : 'Employee Permissions Final Approval')
                : (language === 'ar' ? 'جميع أذونات العاملين والأرصدة الشهرية' : 'All Employee Permissions & Monthly Balances')}
            </span>
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'متابعة الحد الشهري (3 أذونات / 180 دقيقة) لكل موظف — يُخصم الرصيد فقط بعد الاعتماد النهائي من HR ومدير المدرسة معاً.'
              : 'Monthly allowance review (3 permissions / 180 mins independent caps). Deducted only upon final Principal approval.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthStr())}
            className="px-3 py-2 rounded-xl input-futuristic text-xs font-mono font-bold"
          />

          <div className="flex rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25 p-1">
            <button
              type="button"
              onClick={() => setSubTab('requests')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                subTab === 'requests' ? 'btn-theme-primary' : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              {language === 'ar' ? `الطلبات (${requests.length})` : `Requests (${requests.length})`}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('balances')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                subTab === 'balances' ? 'btn-theme-primary' : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              {language === 'ar' ? 'الأرصدة الشهرية' : 'Monthly Balances'}
            </button>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {actionMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#94A3B8] absolute inset-y-0 right-3 rtl:right-3 ltr:right-auto ltr:left-3 my-auto" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === 'ar' ? 'ابحث باسم الموظف أو رقم الطلب...' : 'Search employee name or request number...'}
            className="w-full h-9 pr-9 pl-9 rounded-xl input-futuristic"
          />
        </div>

        {subTab === 'requests' && (
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', ar: 'الكل', en: 'All' },
              { id: 'Pending HR', ar: 'بانتظار HR', en: 'Pending HR' },
              { id: 'Pending Principal', ar: 'بانتظار المدير', en: 'Pending Principal' },
              { id: 'Approved', ar: 'معتمد نهائياً', en: 'Approved' },
              { id: 'Rejected', ar: 'مرفوض', en: 'Rejected' },
              { id: 'Cancelled', ar: 'ملغى', en: 'Cancelled' }
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-xl font-bold ${
                  statusFilter === st.id ? 'btn-theme-primary' : 'btn-theme-secondary'
                }`}
              >
                {language === 'ar' ? st.ar : st.en}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="glass-panel rounded-3xl py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          {language === 'ar' ? 'جاري التحميل...' : 'Loading...'}
        </div>
      ) : subTab === 'requests' ? (
        filteredRequests.length === 0 ? (
          <div className="glass-panel rounded-3xl py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا توجد طلبات أذونات عاملين مطابقة لهذا الشهر' : 'No matching employee permissions for this month'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRequests.map((req) => {
              const isSelf = req.employee_user_id === user?.id;
              const canDoHR = !isSelf && (stageMode === 'hr' || stageMode === 'super_admin') && req.status === 'Pending HR';
              const canDoPrincipal = !isSelf && (stageMode === 'principal' || stageMode === 'super_admin') && req.status === 'Pending Principal';
              const canCancel = ['Pending HR', 'Pending Principal', 'Approved'].includes(req.status);

              return (
                <div key={req.id} className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B2854]/12 dark:border-white/10 pb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-[#0B2854] dark:text-[#D9A441]">{req.request_number}</span>
                        <span className="font-black text-sm text-[#061B3A] dark:text-white">
                          {language === 'ar' ? req.employee_name_ar : req.employee_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF1FA] text-[#061B3A] dark:bg-[#0B2854] dark:text-[#D9A441] font-bold">
                          {req.employee_role}
                        </span>
                      </div>
                      <div className="text-[#64748B] dark:text-[#94A3B8] mt-1 font-mono">
                        {req.request_date} • {req.departure_time} → {req.expected_return_time} ({req.duration_minutes} {language === 'ar' ? 'دقيقة' : 'mins'})
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-3 py-1 rounded-full font-extrabold border ${
                        req.status === 'Approved'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : req.status === 'Rejected'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                          : req.status === 'Cancelled'
                          ? 'bg-slate-500/15 text-slate-500 border-slate-500/30'
                          : 'bg-[#D9A441]/15 text-[#9A6E1B] dark:text-[#D9A441] border-[#D9A441]/35'
                      }`}>
                        {req.status}
                      </span>

                      {canDoHR && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalReq({ req, targetStage: 'hr' });
                            setDecision('Approved');
                            setComments('');
                          }}
                          className="px-3.5 py-1.5 rounded-xl btn-theme-primary font-bold"
                        >
                          {language === 'ar' ? 'مراجعة شئون العاملين' : 'HR Review'}
                        </button>
                      )}

                      {canDoPrincipal && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalReq({ req, targetStage: 'principal' });
                            setDecision('Approved');
                            setComments('');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          {language === 'ar' ? 'الاعتماد النهائي' : 'Final Approval'}
                        </button>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancel(req)}
                          className="px-3 py-1.5 rounded-xl border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 font-bold flex items-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{language === 'ar' ? 'إلغاء' : 'Cancel'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-[#334155] dark:text-[#CBD5E1] space-y-1">
                    <div>
                      <span className="font-bold">{language === 'ar' ? 'السبب: ' : 'Reason: '}</span>
                      <span>{req.reason}</span>
                      {req.additional_notes && <span className="text-[#64748B] dark:text-[#94A3B8]"> • {req.additional_notes}</span>}
                    </div>
                    {(req.hr_comments || req.principal_comments) && (
                      <div className="flex flex-wrap gap-3 text-[11px] text-[#64748B] dark:text-[#94A3B8] pt-1">
                        {req.hr_comments && (
                          <span>
                            <strong>HR ({req.hr_name || req.hr_status}):</strong> "{req.hr_comments}"
                          </span>
                        )}
                        {req.principal_comments && (
                          <span>
                            <strong>{language === 'ar' ? 'المدير:' : 'Principal:'}</strong> "{req.principal_comments}"
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Monthly Balances Table */
        <div className="glass-panel rounded-3xl p-6 overflow-x-auto">
          {filteredBalances.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'لا توجد أرصدة عاملين للعرض' : 'No employee balance records'}
            </div>
          ) : (
            <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
              <thead>
                <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                  <th className="py-3 px-3">{language === 'ar' ? 'الموظف' : 'Employee'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الدور' : 'Role'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الأذونات (مستخدم / متبقي)' : 'Permissions (Used / Rem)'}</th>
                  <th className="py-3 px-3">{language === 'ar' ? 'الدقائق (مستخدم / متبقي)' : 'Minutes (Used / Rem)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10">
                {filteredBalances.map((b) => (
                  <tr key={b.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75">
                    <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">
                      {language === 'ar' ? b.full_name_ar : b.full_name}
                    </td>
                    <td className="py-3 px-3 text-[#64748B] dark:text-[#94A3B8]">{b.role}</td>
                    <td className="py-3 px-3 font-mono font-bold">
                      <span className="text-[#9A6E1B] dark:text-[#D9A441]">{b.used_permissions}</span>
                      {' / '}
                      <span className="text-emerald-600 dark:text-emerald-400">{b.remaining_permissions}</span>
                      <span className="text-[#94A3B8]"> ({b.max_permissions})</span>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold">
                      <span className="text-[#9A6E1B] dark:text-[#D9A441]">{b.used_minutes}</span>
                      {' / '}
                      <span className="text-emerald-600 dark:text-emerald-400">{b.remaining_minutes}</span>
                      <span className="text-[#94A3B8]"> ({b.max_minutes} {language === 'ar' ? 'د' : 'm'})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Review Decision Modal */}
      {modalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-md w-full p-6 rounded-3xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
              <h3 className="text-sm font-black text-[#061B3A] dark:text-white">
                {modalReq.targetStage === 'principal'
                  ? (language === 'ar' ? 'قرار مدير المدرسة النهائي' : 'School Principal Final Decision')
                  : (language === 'ar' ? 'قرار شئون العاملين (HR)' : 'HR Decision')}
              </h3>
              <button type="button" onClick={() => setModalReq(null)} className="text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-white">✕</button>
            </div>

            <div className="p-3 rounded-xl bg-[#F5F7FB] dark:bg-[#0B2854] border border-[#D9A441]/25 space-y-1">
              <div className="font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? modalReq.req.employee_name_ar : modalReq.req.employee_name}
              </div>
              <div className="font-mono text-[#0B2854] dark:text-[#D9A441]">
                {modalReq.req.request_date} • {modalReq.req.departure_time} → {modalReq.req.expected_return_time} ({modalReq.req.duration_minutes} min)
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDecision('Approved')}
                className={`flex-1 py-2.5 rounded-xl font-bold border ${decision === 'Approved' ? 'bg-emerald-600 text-white border-emerald-600' : 'btn-theme-secondary'}`}
              >
                ✓ {language === 'ar' ? 'موافقة' : 'Approve'}
              </button>
              <button
                type="button"
                onClick={() => setDecision('Rejected')}
                className={`flex-1 py-2.5 rounded-xl font-bold border ${decision === 'Rejected' ? 'bg-rose-600 text-white border-rose-600' : 'btn-theme-secondary'}`}
              >
                ✕ {language === 'ar' ? 'رفض' : 'Reject'}
              </button>
            </div>

            <div>
              <label className="block font-bold mb-1">
                {decision === 'Rejected'
                  ? (language === 'ar' ? 'سبب الرفض (إلزامي)' : 'Rejection Reason (Required)')
                  : (language === 'ar' ? 'ملاحظات (اختياري)' : 'Comments (Optional)')}
              </label>
              <textarea
                rows="3"
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                className="w-full p-3 rounded-xl input-futuristic"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalReq(null)} className="px-4 py-2 rounded-xl btn-theme-secondary font-bold">
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={handleConfirmDecision}
                className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold flex items-center gap-1.5"
              >
                {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{language === 'ar' ? 'تأكيد القرار' : 'Confirm Decision'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
