import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { History, Shield, Search, RefreshCw, Clock } from 'lucide-react';

export default function AuditLogsPage() {
  const { token } = useAuth();
  const { language, t } = useLanguage();

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/audit-logs?limit=150', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setLogs(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [token]);

  const filteredLogs = logs.filter(l =>
    !search ||
    l.user_name.toLowerCase().includes(search.toLowerCase()) ||
    l.action.toLowerCase().includes(search.toLowerCase()) ||
    l.details.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-enter">
      
      {/* Header */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
            {t.navAuditLogs}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === 'ar'
              ? 'سجل الأمان والتدقيق الإداري الشامل لجميع العمليات والموافقات والقرارات'
              : 'Chronological security and administrative audit trail of all transactions'}
          </p>
        </div>

        <button
          onClick={fetchLogs}
          className="flex items-center gap-2 px-4 py-2 rounded-xl btn-theme-primary text-xs font-bold"
        >
          <RefreshCw className="w-4 h-4 text-[#D9A441]" />
          <span>{language === 'ar' ? 'تحديث السجل' : 'Refresh'}</span>
        </button>
      </div>

      {/* Logs Table */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D9A441]/30">
          <span className="text-xs font-bold text-[#061B3A] dark:text-white">
            {filteredLogs.length} {language === 'ar' ? 'عملية مسجلة' : 'logged events'}
          </span>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.search}
            className="px-3.5 py-2 rounded-xl input-futuristic text-xs w-full sm:w-64"
          />
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
          <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
            <thead>
              <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                <th className="py-3.5 px-3">{language === 'ar' ? 'الوقت والتاريخ' : 'Timestamp'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'المستخدم' : 'User'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'الدور' : 'Role'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'نوع العملية' : 'Action'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'التفاصيل' : 'Details'}</th>
                <th className="py-3.5 px-3 font-mono">{language === 'ar' ? 'عنوان IP' : 'IP Address'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'ar' ? 'لا توجد سجلات مطابقة لمعايير البحث الحالية' : 'No audit log entries match the current filter'}
                  </td>
                </tr>
              ) : filteredLogs.map(l => (
                <tr key={l.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                  <td className="py-3 px-3 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">{l.user_name}</td>
                  <td className="py-3 px-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/35">
                      {l.user_role}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-[#061B3A] dark:text-white">{l.action}</td>
                  <td className="py-3 px-3 text-[#334155] dark:text-[#CBD5E1] max-w-sm truncate">{l.details}</td>
                  <td className="py-3 px-3 font-mono text-[#64748B] dark:text-[#94A3B8] text-[10px]">{l.ip_address}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
