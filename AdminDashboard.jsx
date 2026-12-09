import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BarChart3, Users, FileText, CheckCircle2, Clock, XCircle,
  GraduationCap, ShieldCheck, ArrowUpRight, TrendingUp, Sparkles,
  Calendar, Layers, Filter, Search
} from 'lucide-react';

export default function AdminDashboard() {
  const { user, token } = useAuth();
  const { language, t } = useLanguage();

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        setLoading(true);
        const res = await fetch('/api/stats/dashboard', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          setStats(await res.json());
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, [token]);

  if (loading || !stats) {
    return (
      <div className="py-20 text-center space-y-3">
        <div className="w-12 h-12 border-4 border-[#061B3A] dark:border-[#D9A441] border-t-transparent rounded-full animate-spin mx-auto"></div>
        <div className="text-xs font-bold text-[#5A677D] dark:text-[#94A3B8]">
          {language === 'ar' ? 'جاري تحميل إحصائيات النظام الشاملة...' : 'Loading comprehensive analytics...'}
        </div>
      </div>
    );
  }

  const m = stats.metrics;

  return (
    <div className="space-y-6 animate-enter">
      
      {/* Admin Executive Header */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'لوحة القيادة الإدارية والتحليلات المركزية' : 'Executive Administrative Command Center'}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'مؤشرات الأداء وإدارة المنظومة' : 'School System Metrics & Operations'}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
              {language === 'ar'
                ? 'رصد فوري لجميع أذونات الخروج، عمليات التحقق، ومتابعة الفصول الـ 11 والدفعات الـ 3'
                : 'Real-time monitoring across all 11 classes, 3 batches, and exit gate verifications'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8] px-3 py-1.5 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/30">
              {language === 'ar' ? 'تاريخ التقرير:' : 'Date:'} <strong className="text-[#061B3A] dark:text-[#D9A441]">{new Date().toLocaleDateString()}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 8 Primary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total Students */}
        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-[#061B3A] dark:border-t-[#D9A441]">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.totalStudents}</span>
            <Users className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalStudents}</div>
          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">100% {language === 'ar' ? 'مقيد بالدفاتر' : 'Enrolled'}</div>
        </div>

        {/* Total Permission Requests */}
        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-[#0B2854]">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.totalRequests}</span>
            <FileText className="w-4 h-4 text-[#0B2854] dark:text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalRequests}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-1">{language === 'ar' ? 'مرفوع بالموقع' : 'Digitally logged'}</div>
        </div>

        {/* Approved Permissions */}
        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-emerald-600">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.approvedRequests}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{m.approvedRequests}</div>
          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">{language === 'ar' ? 'مكتمل الموافقات' : '4/4 Approvals'}</div>
        </div>

        {/* Students Exited Today */}
        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-[#061B3A] dark:border-t-[#D9A441]">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.exitedToday}</span>
            <ShieldCheck className="w-4 h-4 text-[#061B3A] dark:text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.exitedToday}</div>
          <div className="text-[10px] text-[#0B2854] dark:text-[#D9A441] font-bold mt-1">{language === 'ar' ? 'عبر البوابة اليوم' : 'Gate exits today'}</div>
        </div>

        {/* Pending Permissions */}
        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-[#D9A441]">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.pendingRequests}</span>
            <Clock className="w-4 h-4 text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#D9A441]">{m.pendingRequests}</div>
          <div className="text-[10px] text-[#9A6E1B] dark:text-[#D9A441] font-bold mt-1">{language === 'ar' ? 'بانتظار الموافقات' : 'In review'}</div>
        </div>

        {/* Rejected Permissions */}
        <div className="glass-card p-4 rounded-2xl border-t-2 border-t-rose-600">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.rejectedRequests}</span>
            <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{m.rejectedRequests}</div>
          <div className="text-[10px] text-rose-600 dark:text-rose-400 font-bold mt-1">{language === 'ar' ? 'محجوب الـ QR' : 'Blocked QR'}</div>
        </div>

        {/* Total Academic Batches */}
        <div className="glass-card p-4 rounded-2xl">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.totalBatches}</span>
            <Layers className="w-4 h-4 text-[#0B2854] dark:text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalBatches}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-1">Junior, Wheeler, Sunior</div>
        </div>

        {/* Total Classes */}
        <div className="glass-card p-4 rounded-2xl">
          <div className="flex items-center justify-between text-[#64748B] dark:text-[#94A3B8] mb-2">
            <span className="text-xs font-bold">{t.totalClasses}</span>
            <GraduationCap className="w-4 h-4 text-[#0B2854] dark:text-[#D9A441]" />
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalClasses}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-1">J1-J4, W1-W4, S1-S3</div>
        </div>

      </div>

      {/* Staff & Official Activity Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'إجمالي الموظفين النشطين' : 'Active Staff Members'}
          </div>
          <div className="text-2xl font-black text-[#061B3A] dark:text-white">{m.totalEmployees ?? 0}</div>
        </div>
        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'أذونات العاملين الشهرية' : 'Employee Permissions'}
          </div>
          <div className="text-2xl font-black text-[#D9A441]">{m.employeePermissionsTotal ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === 'ar' ? `بانتظار HR: ${m.employeePermissionsPendingHR ?? 0}` : `Pending HR: ${m.employeePermissionsPendingHR ?? 0}`}
          </div>
        </div>
        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'مأموريات الأنشطة الرسمية' : 'Official School Activities'}
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{m.officialActivitiesTotal ?? 0}</div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === 'ar' ? `معتمد: ${m.officialActivitiesApproved ?? 0}` : `Approved: ${m.officialActivitiesApproved ?? 0}`}
          </div>
        </div>
        <div className="glass-card p-4 rounded-2xl">
          <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-1">
            {language === 'ar' ? 'الحصص المسجلة بالجداول' : 'Scheduled Class Sessions'}
          </div>
          <div className="text-2xl font-black text-[#0B2854] dark:text-[#D9A441]">{m.schedulesCount ?? 0}</div>
        </div>
      </div>

      {/* Visual Analytics & Distribution Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Monthly Permission Trend */}
        <div className="lg:col-span-8 glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#D9A441]/30">
            <div>
              <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'معدل طلبات أذونات الخروج شهرياً' : 'Monthly Permission Requests Trend'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'ar' ? 'مقارنة الطلبات المرفوعة والمعتمدة والمرفوضة' : 'Comparison of submitted, approved, and rejected permits'}
              </p>
            </div>
            <TrendingUp className="w-5 h-5 text-[#061B3A] dark:text-[#D9A441]" />
          </div>

          {/* Interactive Bar Chart Representation */}
          <div className="space-y-3 pt-2">
            {(() => {
              const maxVal = Math.max(1, ...stats.monthlyStats.map(i => i.requests || 0));
              return stats.monthlyStats.map((item) => {
                const appWidth = Math.min(100, (item.approved / maxVal) * 100);
                const rejWidth = Math.min(100, (item.rejected / maxVal) * 100);

                return (
                  <div key={item.monthKey || item.month} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-[#061B3A] dark:text-[#CBD5E1]">
                      <span>{language === 'ar' ? item.monthAr : item.month}</span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {item.requests} {language === 'ar' ? 'طلب' : 'reqs'} ({item.approved} معتمد / {item.rejected} مرفوض)
                      </span>
                    </div>
                    <div className="w-full h-3 bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#0B2854]/15 dark:border-[#D9A441]/25 rounded-full overflow-hidden flex">
                      <div style={{ width: `${appWidth}%` }} className="h-full bg-emerald-500 rounded-full" title="Approved"></div>
                      <div style={{ width: `${rejWidth}%` }} className="h-full bg-rose-600 rounded-full" title="Rejected"></div>
                    </div>
                  </div>
                );
              });
            })()}
          </div>

          <div className="flex items-center justify-center gap-6 pt-2 text-xs font-bold">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
              <span className="text-[#334155] dark:text-[#CBD5E1]">{language === 'ar' ? 'الأذونات المعتمدة' : 'Approved'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-rose-600"></span>
              <span className="text-[#334155] dark:text-[#CBD5E1]">{language === 'ar' ? 'الأذونات المرفوضة' : 'Rejected'}</span>
            </div>
          </div>
        </div>

        {/* Distribution by Academic Batch */}
        <div className="lg:col-span-4 glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="pb-3 border-b border-[#D9A441]/30">
            <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
              {language === 'ar' ? 'التوزيع حسب الدفعة' : 'Distribution by Batch'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === 'ar' ? 'الدفعات الدراسية الثلاث المعتمدة' : 'Official 3 Academic Batches'}
            </p>
          </div>

          <div className="space-y-4 pt-2">
            {stats.batchStats.map((b) => (
              <div key={b.code} className="p-4 rounded-2xl glass-card space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? b.name_ar : b.name}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/35 font-mono">
                    {b.code}
                  </span>
                </div>
                <div className="text-xl font-black text-[#061B3A] dark:text-white">
                  {b.count} <span className="text-xs font-normal text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'إذن خروج' : 'permits'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Distribution Across All 11 Classes Grid */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
        <div className="border-b border-[#D9A441]/30 pb-3">
          <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
            {language === 'ar' ? 'إحصائيات أذونات الخروج عبر الفصول الدراسية الـ 11' : 'Permission Requests Across All 11 Classes'}
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'Junior (J1..J4) • Wheeler (W1..W4) • Sunior (S1..S3)' : 'Junior (4) • Wheeler (4) • Sunior (3)'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-2">
          {stats.classStats.map(c => (
            <div
              key={c.code}
              className="p-3.5 rounded-2xl glass-card text-center"
            >
              <div className="text-base font-black text-[#061B3A] dark:text-white">{c.code}</div>
              <div className="text-xs text-[#0B2854] dark:text-[#D9A441] font-extrabold mt-1">
                {c.count} {language === 'ar' ? 'إذن' : 'permits'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
        <div className="border-b border-[#D9A441]/30 pb-3">
          <h2 className="text-base font-bold text-[#061B3A] dark:text-white">
            {language === 'ar' ? 'أحدث طلبات أذونات الخروج المسجلة بالمنظومة' : 'Recent Exit Permission Requests'}
          </h2>
        </div>

        {stats.recentRequests.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'ar' ? 'لا توجد طلبات أذونات خروج مسجلة في قاعدة البيانات حتى الآن' : 'No student exit permission requests recorded yet'}
          </div>
        ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#0B2854]/15 dark:border-[#D9A441]/25">
          <table className="w-full text-right rtl:text-right ltr:text-left text-xs">
            <thead>
              <tr className="bg-[#EAF1FA] dark:bg-[#061B3A] border-b border-[#0B2854]/20 dark:border-[#D9A441]/30 text-[#061B3A] dark:text-[#D9A441] font-bold">
                <th className="py-3.5 px-3">{language === 'ar' ? 'رقم الإذن' : 'Permit #'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'اسم الطالب' : 'Student Name'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'الفصل' : 'Class'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'السبب' : 'Reason'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'تاريخ ووقت الخروج' : 'Exit Time'}</th>
                <th className="py-3.5 px-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0B2854]/10 dark:divide-white/10 font-medium">
              {stats.recentRequests.map(r => (
                <tr key={r.id} className="hover:bg-[#EAF1FA]/60 dark:hover:bg-[#0B2854]/75 transition-colors">
                  <td className="py-3 px-3 font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{r.request_number}</td>
                  <td className="py-3 px-3 font-bold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? r.student_name_ar : r.student_name}
                  </td>
                  <td className="py-3 px-3">{r.class_code}</td>
                  <td className="py-3 px-3 max-w-[200px] truncate">{language === 'ar' ? r.reason_ar || r.reason : r.reason}</td>
                  <td className="py-3 px-3">{r.exit_date} ({r.exit_time})</td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                        r.status === 'Approved'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : r.status === 'Used'
                          ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                          : r.status === 'Rejected'
                          ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

    </div>
  );
}
