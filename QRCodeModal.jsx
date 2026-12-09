import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { X, Maximize2, Minimize2, Printer, ShieldCheck, User } from 'lucide-react';

export default function QRCodeModal({ isOpen, onClose, request, qrDataUrl, token }) {
  const { language, t } = useLanguage();
  const { isDark } = useTheme();
  const [isFullScreen, setIsFullScreen] = useState(false);

  if (!isOpen || !request) return null;

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center bg-[#061B3A]/85 backdrop-blur-md transition-all ${
      isFullScreen ? 'p-0' : 'p-4'
    }`}>
      <div className={`animate-enter glass-panel glass-panel-glow rounded-3xl flex flex-col overflow-hidden transition-all ${
        isFullScreen ? 'w-full h-full rounded-none' : 'max-w-md w-full max-h-[92vh]'
      }`}>
        
        {/* Header without logos */}
        <div className="p-4 bg-gradient-to-r from-[#061B3A] via-[#0B2854] to-[#061B3A] text-white flex items-center justify-between border-b-2 border-[#D9A441]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D9A441]/20 border border-[#D9A441]/50 flex items-center justify-center text-[#D9A441]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-right rtl:text-right ltr:text-left">
              <div className="text-xs font-extrabold text-[#D9A441]">تصريح خروج إلكتروني رسمي</div>
              <div className="text-[10px] text-[#EAF1FA]">Official Student Exit Pass</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="p-1.5 rounded-lg hover:bg-white/10 text-[#EAF1FA] hover:text-white transition-colors"
              title={isFullScreen ? 'تصغير' : 'ملء الشاشة'}
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-[#EAF1FA] hover:text-[#D9A441] transition-colors"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex flex-col items-center text-center space-y-4">
          
          {/* Student Header */}
          <div className="flex items-center gap-3 w-full p-3.5 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854] border border-[#0B2854]/15 dark:border-[#D9A441]/30 text-right rtl:text-right ltr:text-left">
            <div className="w-14 h-14 rounded-2xl overflow-hidden bg-[#EAF1FA] dark:bg-[#061B3A] border-2 border-[#D9A441] flex-shrink-0 shadow-md flex items-center justify-center">
              {request.student_photo ? (
                <img
                  src={request.student_photo}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-[#061B3A] dark:text-[#D9A441]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-extrabold text-[#061B3A] dark:text-white truncate">
                {language === 'ar' ? request.student_name_ar : request.student_name}
              </div>
              <div className="text-xs font-bold text-[#0B2854] dark:text-[#D9A441] font-mono">
                {request.student_code}
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {request.batch_name} • {language === 'ar' ? `فصل ${request.class_code}` : `Class ${request.class_code}`}
              </div>
            </div>
          </div>

          {/* QR Code Container */}
          <div className="p-4 bg-white rounded-3xl shadow-lg border-2 border-[#D9A441]/60 relative group">
            <img
              src={qrDataUrl || `/api/qr/render/${encodeURIComponent(token || request.qr_token || 'TOKEN')}`}
              alt="Verification QR Code"
              className={`w-auto object-contain ${isFullScreen ? 'h-72' : 'h-52'}`}
            />
            <div className="text-[10px] font-mono text-slate-500 mt-2 truncate max-w-[200px]">
              {token || request.qr_token || 'TOKEN-ACTIVE'}
            </div>
          </div>

          {/* Verification Badge */}
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold border border-emerald-500/35">
            <ShieldCheck className="w-4 h-4" />
            <span>{language === 'ar' ? 'معتمد ومكتمل الموافقات الأربع' : 'Fully Approved (4/4 Approvals)'}</span>
          </div>

          {/* Details Table */}
          <div className="w-full text-xs space-y-2 p-3.5 rounded-2xl bg-[#F5F7FB] dark:bg-[#0B2854]/85 border border-[#0B2854]/15 dark:border-[#D9A441]/25 text-right rtl:text-right ltr:text-left">
            <div className="flex justify-between">
              <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'رقم الإذن:' : 'Permit No:'}</span>
              <span className="font-bold text-[#061B3A] dark:text-white font-mono">{request.request_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'تاريخ الخروج:' : 'Exit Date:'}</span>
              <span className="font-bold text-[#061B3A] dark:text-white">{request.exit_date}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الوقت المسموح:' : 'Allowed Time:'}</span>
              <span className="font-extrabold text-[#0B2854] dark:text-[#D9A441] text-sm">{request.exit_time}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'السبب:' : 'Reason:'}</span>
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1] truncate max-w-[200px]">
                {language === 'ar' ? request.reason_ar || request.reason : request.reason}
              </span>
            </div>
          </div>

        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-[#F5F7FB] dark:bg-[#061B3A] border-t border-[#D9A441]/30 flex items-center justify-between gap-3">
          <button
            onClick={() => window.print()}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl btn-theme-primary font-bold text-xs"
          >
            <Printer className="w-4 h-4 text-[#D9A441]" />
            <span>{language === 'ar' ? 'طباعة التصريح' : 'Print Pass'}</span>
          </button>
          
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl btn-theme-secondary font-bold text-xs"
          >
            {t.close}
          </button>
        </div>

      </div>
    </div>
  );
}
