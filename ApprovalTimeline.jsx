import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { CheckCircle2, Clock, XCircle, AlertCircle, ShieldCheck } from 'lucide-react';

export default function ApprovalTimeline({ approvals = [], requestStatus }) {
  const { language } = useLanguage();

  const standardStages = [
    { key: 'Class Teacher', nameEn: 'Class Teacher', nameAr: 'معلم الفصل', icon: '👨‍🏫' },
    { key: 'Student Affairs', nameEn: 'Student Affairs', nameAr: 'شئون الطلاب', icon: '📋' },
    { key: 'Social Worker', nameEn: 'Social Worker', nameAr: 'الأخصائي الاجتماعي', icon: '🤝' },
    { key: 'Psychological Specialist', nameEn: 'Psychological Specialist', nameAr: 'الأخصائي النفسي', icon: '🧠' }
  ];

  const getApprovalForStage = (stageKey) => {
    return approvals.find(a => a.stage === stageKey) || {
      stage: stageKey,
      status: 'Pending',
      approver_name: null,
      comments: null
    };
  };

  const allApproved = standardStages.every(s => getApprovalForStage(s.key).status === 'Approved');
  const hasRejection = standardStages.some(s => getApprovalForStage(s.key).status === 'Rejected');

  return (
    <div className="w-full">
      {/* Banner status */}
      {allApproved ? (
        <div className="mb-4 flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold shadow-sm">
          <ShieldCheck className="w-5 h-5 flex-shrink-0 text-emerald-500" />
          <span>
            {language === 'ar'
              ? 'اكتملت الموافقات الأربع الإلزامية بنجاح! تم إصدار وتفعيل رمز QR الرسمي للخروج.'
              : 'All 4 mandatory approvals successfully completed! Official QR pass is generated & active.'}
          </span>
        </div>
      ) : hasRejection ? (
        <div className="mb-4 flex items-center gap-2.5 p-3 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold shadow-sm">
          <XCircle className="w-5 h-5 flex-shrink-0" />
          <span>
            {language === 'ar'
              ? 'تم رفض الطلب خلال مسار الموافقات. تم حجب وإلغاء إصدار رمز QR.'
              : 'Permission request was rejected during the approval workflow. QR generation is blocked.'}
          </span>
        </div>
      ) : (
        <div className="mb-4 flex items-center gap-2.5 p-3 rounded-xl bg-[#EAF1FA] dark:bg-[#0B2854] border border-[#D9A441]/35 text-[#9A6E1B] dark:text-[#D9A441] text-xs font-bold shadow-sm">
          <Clock className="w-5 h-5 flex-shrink-0 animate-spin" />
          <span>
            {language === 'ar'
              ? 'الطلب قيد استيفاء الموافقات الأربع الإلزامية قبل السماح بالخروج.'
              : 'Request is progressing through the 4 mandatory approval stages.'}
          </span>
        </div>
      )}

      {/* Grid of the 4 Stages */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {standardStages.map((stageItem, index) => {
          const approval = getApprovalForStage(stageItem.key);
          const isApproved = approval.status === 'Approved';
          const isRejected = approval.status === 'Rejected';
          const isPending = !isApproved && !isRejected;

          return (
            <div
              key={stageItem.key}
              className={`p-3.5 rounded-2xl border transition-all ${
                isApproved
                  ? 'bg-emerald-500/10 border-emerald-500/35 shadow-sm'
                  : isRejected
                  ? 'bg-rose-500/10 border-rose-500/40 shadow-sm'
                  : 'bg-[#F5F7FB] dark:bg-[#0B2854]/85 border-[#0B2854]/15 dark:border-[#D9A441]/25'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">{stageItem.icon}</span>
                  <span className="text-xs font-bold text-[#061B3A] dark:text-white">
                    {language === 'ar' ? stageItem.nameAr : stageItem.nameEn}
                  </span>
                </div>
                
                {isApproved && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                )}
                {isRejected && (
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                )}
                {isPending && (
                  <Clock className="w-4 h-4 text-[#D9A441]" />
                )}
              </div>

              {/* Status Badge */}
              <div className="mb-2">
                <span
                  className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                    isApproved
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : isRejected
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {isApproved
                    ? (language === 'ar' ? 'تمت الموافقة' : 'Approved')
                    : isRejected
                    ? (language === 'ar' ? 'مرفوض' : 'Rejected')
                    : (language === 'ar' ? 'بانتظار الاعتماد' : 'Pending')}
                </span>
              </div>

              {/* Approver Details */}
              {isApproved && (
                <div className="text-[11px] text-[#334155] dark:text-[#CBD5E1] space-y-0.5">
                  <div className="font-semibold text-[#061B3A] dark:text-white truncate">
                    {approval.approver_name}
                  </div>
                  <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    {approval.decision_date} • {approval.decision_time}
                  </div>
                  {approval.comments && (
                    <div className="text-[10px] italic text-[#64748B] dark:text-[#94A3B8] mt-1 line-clamp-2">
                      "{approval.comments}"
                    </div>
                  )}
                </div>
              )}

              {isRejected && (
                <div className="text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5">
                  <div className="font-bold">{approval.approver_name || 'Approver'}</div>
                  <div className="text-[10px]">{approval.decision_date}</div>
                  {approval.comments && (
                    <div className="text-[10px] font-medium mt-1">
                      {language === 'ar' ? 'سبب الرفض: ' : 'Reason: '}{approval.comments}
                    </div>
                  )}
                </div>
              )}

              {isPending && (
                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] italic">
                  {language === 'ar' ? 'في انتظار اتخاذ القرار...' : 'Awaiting decision...'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
