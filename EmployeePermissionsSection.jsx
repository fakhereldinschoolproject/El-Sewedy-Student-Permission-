import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Clock, Calendar, Send, CheckCircle2, XCircle, AlertCircle,
  Loader2, Ban, History, Timer, ShieldCheck, Info
} from 'lucide-react';

function getCurrentMonthStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getTodayStr() {
  return new Date().toISOString().split('T')[0];
}

function calcMinutesBetween(startHHMM, endHHMM) {
  if (!startHHMM || !endHHMM) return '';
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return '';
  const diff = (eh * 60 + em) - (sh * 60 + sm);
  return diff > 0 ? String(diff) : '';
}

export default function EmployeePermissionsSection() {
  const { user, token } = useAuth();
  const { language } = useLanguage();

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr);
  const [balance, setBalance] = useState({
    calendarMonth: getCurrentMonthStr(),
    maxPermissions: 3,
    usedPermissions: 0,
    remainingPermissions: 3,
    maxMinutes: 180,
    usedMinutes: 0,
    remainingMinutes: 180
  });
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [historyScope, setHistoryScope] = useState('month'); // 'month' | 'all'

  // Form state
  const [requestDate, setRequestDate] = useState(getTodayStr);
  const [departureTime, setDepartureTime] = useState('12:00');
  const [expectedReturnTime, setExpectedReturnTime] = useState('13:00');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [reason, setReason] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  const [cancellingId, setCancellingId] = useState(null);

  const loadPermissions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/employee-permissions/my?month=${encodeURIComponent(selectedMonth)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.balance) setBalance(data.balance);
        setRequests(Array.isArray(data.requests) ? data.requests : []);
      }
    } catch (err) {
      console.error('Failed to load employee permissions:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, token]);

  useEffect(() => {
    loadPermissions();
  }, [loadPermissions]);

  const handleTimeChange = (nextDep, nextRet) => {
    setDepartureTime(nextDep);
    setExpectedReturnTime(nextRet);
    const computed = calcMinutesBetween(nextDep, nextRet);
    if (computed) setDurationMinutes(computed);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');
    setSubmitSuccess('');

    const dur = Number(durationMinutes);
    if (!requestDate || !departureTime || !expectedReturnTime || !reason.trim()) {
      setSubmitError(
        language === 'ar'
          ? 'يرجى استكمال التاريخ ووقت المغادرة والعودة والسبب.'
          : 'Please complete date, departure time, expected return time, and reason.'
      );
      return;
    }
    if (!Number.isInteger(dur) || dur <= 0 || dur > 180) {
      setSubmitError(
        language === 'ar'
          ? 'المدة المطلوبة بالدقائق يجب أن تكون عدداً صحيحاً بين 1 و 180 دقيقة.'
          : 'Requested duration must be a whole number between 1 and 180 minutes.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/employee-permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          request_date: requestDate,
          departure_time: departureTime,
          expected_return_time: expectedReturnTime,
          duration_minutes: dur,
          reason: reason.trim(),
          additional_notes: additionalNotes.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || (language === 'ar' ? 'تعذر إرسال طلب الإذن.' : 'Failed to submit request.'));
        setSubmitting(false);
        return;
      }

      setSubmitSuccess(
        language === 'ar'
          ? 'تم إرسال طلب الإذن بنجاح وإحالته إلى شئون العاملين (HR) للمراجعة.'
          : 'Permission request submitted and routed to HR for review.'
      );
      setReason('');
      setAdditionalNotes('');
      await loadPermissions();
    } catch (_) {
      setSubmitError(language === 'ar' ? 'حدث خطأ في الاتصال بالخادم.' : 'Network error submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (reqId) => {
    if (cancellingId) return;
    setCancellingId(reqId);
    setSubmitError('');
    setSubmitSuccess('');
    try {
      const res = await fetch(`/api/employee-permissions/${reqId}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          reason: language === 'ar' ? 'إلغاء بواسطة صاحب الطلب' : 'Cancelled by requester'
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || (language === 'ar' ? 'تعذر إلغاء الطلب.' : 'Could not cancel request.'));
      } else {
        setSubmitSuccess(
          language === 'ar'
            ? 'تم إلغاء الطلب بنجاح وتحديث الرصيد المتبقي إن وُجد.'
            : 'Request cancelled successfully and any deducted balance restored.'
        );
        await loadPermissions();
      }
    } catch (_) {
      setSubmitError(language === 'ar' ? 'خطأ أثناء إلغاء الطلب.' : 'Error cancelling request.');
    } finally {
      setCancellingId(null);
    }
  };

  const getStatusBadge = (status) => {
    if (status === 'Approved') {
      return {
        cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        label: language === 'ar' ? 'معتمد نهائياً' : 'Approved'
      };
    }
    if (status === 'Rejected') {
      return {
        cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        label: language === 'ar' ? 'مرفوض' : 'Rejected'
      };
    }
    if (status === 'Cancelled') {
      return {
        cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30',
        label: language === 'ar' ? 'ملغى' : 'Cancelled'
      };
    }
    if (status === 'Pending Principal') {
      return {
        cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
        label: language === 'ar' ? 'بانتظار مدير المدرسة' : 'Pending School Principal'
      };
    }
    return {
      cls: 'bg-[#D9A441]/15 text-[#9A6E1B] dark:text-[#D9A441] border-[#D9A441]/35',
      label: language === 'ar' ? 'بانتظار شئون العاملين (HR)' : 'Pending HR'
    };
  };

  const filteredRequests = requests.filter((r) => {
    const rowMonth = r.calendar_month || (r.request_date ? String(r.request_date).slice(0, 7) : '');
    if (historyScope === 'month' && rowMonth !== selectedMonth) return false;
    if (statusFilter === 'all') return true;
    if (statusFilter === 'Pending') return r.status === 'Pending HR' || r.status === 'Pending Principal';
    return r.status === statusFilter;
  });

  const usedCountPct = Math.min(100, Math.round((balance.usedPermissions / (balance.maxPermissions || 3)) * 100));
  const usedMinsPct = Math.min(100, Math.round((balance.usedMinutes / (balance.maxMinutes || 180)) * 100));

  return (
    <div className="space-y-6 animate-enter">
      {/* Header & Month Selector */}
      <div className="glass-panel rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white flex items-center gap-2">
            <Timer className="w-5 h-5 text-[#D9A441]" />
            <span>{language === 'ar' ? 'أذوناتي الشهرية (My Permissions)' : 'My Monthly Permissions'}</span>
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {user?.full_name_ar || user?.full_name} • {language === 'ar' ? 'الحد الشهري المستقل: 3 أذونات / 180 دقيقة' : 'Independent monthly limits: 3 permissions / 180 minutes'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'الشهر:' : 'Month:'}
          </label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthStr())}
            className="px-3 py-2 rounded-xl input-futuristic text-xs font-mono font-bold"
          />
        </div>
      </div>

      {/* Independent Allowance Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass-panel rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'عدد الأذونات الشهري (الحد الأقصى 3)' : 'Monthly Permissions Count (Max 3)'}
            </span>
            <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-[#061B3A] text-[#D9A441]">
              {balance.calendarMonth}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854]">
              <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'المسموح' : 'Allowed'}</div>
              <div className="text-xl font-black text-[#061B3A] dark:text-white">{balance.maxPermissions}</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854]">
              <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'المستخدم' : 'Used'}</div>
              <div className="text-xl font-black text-[#9A6E1B] dark:text-[#D9A441]">{balance.usedPermissions}</div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
              <div className="text-[10px] text-emerald-700 dark:text-emerald-300">{language === 'ar' ? 'المتبقي' : 'Remaining'}</div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">{balance.remainingPermissions}</div>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#EAF1FA] dark:bg-[#061B3A] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#061B3A] to-[#D9A441] transition-all duration-300" style={{ width: `${usedCountPct}%` }} />
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'رصيد الدقائق الشهري (الحد الأقصى 180 دقيقة)' : 'Monthly Duration Balance (Max 180 mins)'}
            </span>
            <Clock className="w-4 h-4 text-[#D9A441]" />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854]">
              <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الإجمالي' : 'Total'}</div>
              <div className="text-xl font-black text-[#061B3A] dark:text-white">{balance.maxMinutes}<span className="text-[10px] mr-0.5">د</span></div>
            </div>
            <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854]">
              <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'المستخدم' : 'Used'}</div>
              <div className="text-xl font-black text-[#9A6E1B] dark:text-[#D9A441]">{balance.usedMinutes}<span className="text-[10px] mr-0.5">د</span></div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
              <div className="text-[10px] text-emerald-700 dark:text-emerald-300">{language === 'ar' ? 'المتبقي' : 'Remaining'}</div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">{balance.remainingMinutes}<span className="text-[10px] mr-0.5">د</span></div>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#EAF1FA] dark:bg-[#061B3A] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#0B2854] to-[#D9A441] transition-all duration-300" style={{ width: `${usedMinsPct}%` }} />
          </div>
        </div>
      </div>

      {/* Submit New Permission Form */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <h2 className="text-sm sm:text-base font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2 border-b border-[#D9A441]/30 pb-3">
          <Send className="w-4 h-4 text-[#D9A441]" />
          <span>{language === 'ar' ? 'تقديم طلب إذن خروج شهري' : 'Submit Employee Permission Request'}</span>
        </h2>

        {submitError && (
          <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {submitSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{submitSuccess}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#CBD5E1]">
                {language === 'ar' ? 'التاريخ' : 'Date'} *
              </label>
              <input
                type="date"
                required
                value={requestDate}
                onChange={(e) => setRequestDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl input-futuristic font-mono"
              />
            </div>

            <div>
              <label className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#CBD5E1]">
                {language === 'ar' ? 'وقت المغادرة' : 'Departure Time'} *
              </label>
              <input
                type="time"
                required
                value={departureTime}
                onChange={(e) => handleTimeChange(e.target.value, expectedReturnTime)}
                className="w-full h-10 px-3 rounded-xl input-futuristic font-mono"
              />
            </div>

            <div>
              <label className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#CBD5E1]">
                {language === 'ar' ? 'وقت العودة المتوقع' : 'Expected Return Time'} *
              </label>
              <input
                type="time"
                required
                value={expectedReturnTime}
                onChange={(e) => handleTimeChange(departureTime, e.target.value)}
                className="w-full h-10 px-3 rounded-xl input-futuristic font-mono"
              />
            </div>

            <div>
              <label className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#CBD5E1]">
                {language === 'ar' ? 'المدة المطلوبة (دقيقة)' : 'Duration (Minutes)'} *
              </label>
              <input
                type="number"
                min="1"
                max="180"
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full h-10 px-3 rounded-xl input-futuristic font-mono font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#CBD5E1]">
                {language === 'ar' ? 'سبب الإذن' : 'Permission Reason'} *
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={language === 'ar' ? 'اكتب سبب طلب الإذن بوضوح...' : 'Specify reason for exit permission...'}
                className="w-full h-10 px-3.5 rounded-xl input-futuristic"
              />
            </div>

            <div>
              <label className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#CBD5E1]">
                {language === 'ar' ? 'ملاحظات إضافية (اختياري)' : 'Additional Notes (Optional)'}
              </label>
              <input
                type="text"
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder={language === 'ar' ? 'أي تفاصيل إضافية...' : 'Optional additional context...'}
                className="w-full h-10 px-3.5 rounded-xl input-futuristic"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || balance.remainingPermissions <= 0 || balance.remainingMinutes <= 0}
              className="px-6 py-2.5 rounded-xl btn-theme-primary font-extrabold text-xs flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-[#D9A441]" />}
              <span>{language === 'ar' ? 'إرسال طلب الإذن' : 'Submit Permission Request'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Requests History */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D9A441]/30 pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm sm:text-base font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-[#D9A441]" />
              <span>
                {historyScope === 'month'
                  ? (language === 'ar' ? `سجل أذونات شهر ${selectedMonth}` : `Permissions for ${selectedMonth}`)
                  : (language === 'ar' ? 'السجل التاريخي الكامل للأذونات' : 'All Historical Permissions')}
              </span>
            </h2>
            <div className="flex rounded-xl bg-[#EAF1FA] dark:bg-[#061B3A] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setHistoryScope('month')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  historyScope === 'month' ? 'bg-white dark:bg-[#0B2854] text-[#061B3A] dark:text-[#D9A441] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {language === 'ar' ? 'الشهر المحدد' : 'Selected Month'}
              </button>
              <button
                type="button"
                onClick={() => setHistoryScope('all')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  historyScope === 'all' ? 'bg-white dark:bg-[#0B2854] text-[#061B3A] dark:text-[#D9A441] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {language === 'ar' ? 'الأرشيف الكامل' : 'All History'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', ar: 'الكل', en: 'All' },
              { id: 'Pending', ar: 'قيد المراجعة', en: 'Pending' },
              { id: 'Approved', ar: 'معتمدة', en: 'Approved' },
              { id: 'Rejected', ar: 'مرفوضة', en: 'Rejected' },
              { id: 'Cancelled', ar: 'ملغاة', en: 'Cancelled' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  statusFilter === tab.id ? 'btn-theme-primary' : 'btn-theme-secondary'
                }`}
              >
                {language === 'ar' ? tab.ar : tab.en}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#929BAD]">
            {language === 'ar' ? 'جاري تحميل السجل...' : 'Loading requests...'}
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#929BAD]">
            {historyScope === 'month'
              ? (language === 'ar' ? `لا توجد أذونات مسجلة في شهر ${selectedMonth} بالتصفية المختارة` : `No permission requests recorded for ${selectedMonth}`)
              : (language === 'ar' ? 'لا توجد أي أذونات تاريخية مطابقة للتصفية المختارة' : 'No historical permission requests match the selected filter')}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRequests.map((req) => {
              const badge = getStatusBadge(req.status);
              const canCancel = ['Pending HR', 'Pending Principal', 'Approved'].includes(req.status);
              return (
                <div key={req.id} className="p-4 rounded-2xl glass-card space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-[#0B2854] dark:text-[#D9A441]">{req.request_number}</span>
                      <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">{req.request_date}</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#EAF1FA] dark:bg-[#0B2854] font-mono font-bold text-[#061B3A] dark:text-[#D9A441]">
                        {req.departure_time} → {req.expected_return_time} ({req.duration_minutes} {language === 'ar' ? 'د' : 'min'})
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-full font-bold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {canCancel && (
                        <button
                          type="button"
                          disabled={cancellingId === req.id}
                          onClick={() => handleCancelRequest(req.id)}
                          className="px-2.5 py-1 rounded-xl border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 font-bold flex items-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{language === 'ar' ? 'إلغاء' : 'Cancel'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-[#334155] dark:text-[#CBD5E1]">
                    <span className="font-bold">{language === 'ar' ? 'السبب: ' : 'Reason: '}</span>
                    <span>{req.reason}</span>
                    {req.additional_notes && (
                      <span className="text-[#64748B] dark:text-[#94A3B8]"> • {req.additional_notes}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#0B2854]/12 dark:border-white/10 text-[11px]">
                    <div className="p-2 rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A]/70">
                      <span className="font-bold text-[#64748B] dark:text-[#94A3B8]">
                        {language === 'ar' ? 'قرار شئون العاملين (HR): ' : 'HR Decision: '}
                      </span>
                      <span className="font-extrabold text-[#061B3A] dark:text-white">{req.hr_status || 'Pending'}</span>
                      {req.hr_comments && <div className="text-[#64748B] dark:text-[#94A3B8] mt-0.5">{req.hr_comments}</div>}
                    </div>
                    <div className="p-2 rounded-xl bg-[#F5F7FB] dark:bg-[#061B3A]/70">
                      <span className="font-bold text-[#64748B] dark:text-[#94A3B8]">
                        {language === 'ar' ? 'قرار مدير المدرسة: ' : 'Principal Decision: '}
                      </span>
                      <span className="font-extrabold text-[#061B3A] dark:text-white">{req.principal_status || 'Pending'}</span>
                      {req.principal_comments && <div className="text-[#64748B] dark:text-[#94A3B8] mt-0.5">{req.principal_comments}</div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
