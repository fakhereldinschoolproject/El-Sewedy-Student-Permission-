import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import BrandLogos from '../components/BrandLogos';
import {
  Lock, Eye, EyeOff, CheckCircle2, AlertCircle, ShieldAlert,
  LogOut, Sun, Moon, Globe, Loader2, KeyRound
} from 'lucide-react';

export default function ForcePasswordChangePage() {
  const { user, token, logout } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const { toggleTheme, isDark } = useTheme();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Enforce locked URL path so direct URL editing / refresh keeps user on password creation
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/create-new-password') {
      window.history.replaceState({}, '', '/create-new-password');
    }
    const handlePop = () => {
      if (window.location.pathname !== '/create-new-password') {
        window.history.replaceState({}, '', '/create-new-password');
      }
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const hasMinLength = newPassword.length >= 12;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(newPassword);
  const isMatch = Boolean(newPassword) && newPassword === confirmPassword;
  const allValid = hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial && isMatch;

  const requirementsList = [
    { ok: hasMinLength, ar: '12 حرفاً على الأقل', en: 'At least 12 characters' },
    { ok: hasUpper, ar: 'حرف إنجليزي كبير واحد على الأقل (A-Z)', en: 'At least one uppercase English letter (A-Z)' },
    { ok: hasLower, ar: 'حرف إنجليزي صغير واحد على الأقل (a-z)', en: 'At least one lowercase English letter (a-z)' },
    { ok: hasNumber, ar: 'رقم واحد على الأقل (0-9)', en: 'At least one number (0-9)' },
    { ok: hasSpecial, ar: 'رمز خاص واحد على الأقل (!@#$...)', en: 'At least one special symbol (!@#$...)' },
    { ok: isMatch, ar: 'تطابق كلمة المرور وتأكيدها', en: 'Confirmation password matches' }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (!allValid) {
      setError(
        language === 'ar'
          ? 'يرجى استيفاء جميع شروط كلمة المرور الشخصية الجديدة ومطابقة التأكيد.'
          : 'Please meet all password complexity requirements and ensure confirmation matches.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/force-change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          new_password: newPassword,
          confirm_password: confirmPassword
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (language === 'ar' ? 'تعذر حفظ كلمة المرور الجديدة.' : 'Failed to save new password.'));
        setSubmitting(false);
        return;
      }

      // Invalidate session client-side too & return to login for fresh authentication
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/');
      }
      logout(
        data.message ||
        (language === 'ar'
          ? 'تم إنشاء وحفظ كلمة المرور الشخصية الجديدة بنجاح. يرجى تسجيل الدخول بكلمة المرور الجديدة.'
          : 'Your new personal password has been saved. Please sign in with your new password.')
      );
    } catch (err) {
      setError(err.message || (language === 'ar' ? 'خطأ في الاتصال بالخادم.' : 'Network error.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between app-ambient-canvas text-[#061B3A] dark:text-white transition-colors duration-300 relative overflow-x-hidden">
      {/* Top Institutional Bar */}
      <header className="w-full bg-[#061B3A] text-white border-b-2 border-[#D9A441] shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogos onDarkSurface={true} compact={true} />
            <div className="hidden md:flex flex-col min-w-0">
              <span className="text-xs font-extrabold text-white truncate">{t.schoolName}</span>
              <span className="text-[11px] font-bold text-[#D9A441] truncate">{t.projectName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0B2854] hover:bg-[#13386F] text-white border border-[#D9A441]/40 transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-[#0B2854] hover:bg-[#13386F] text-white border border-[#D9A441]/40 transition-colors"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#D9A441]" /> : <Moon className="w-4 h-4 text-[#D9A441]" />}
            </button>

            <button
              type="button"
              onClick={() => logout('')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0B2854] hover:bg-red-900/60 text-white border border-[#D9A441]/30 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>{t.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Mandatory Password Creation Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg animate-enter">
          <div className="glass-panel glass-panel-glow rounded-3xl overflow-hidden">
            <div className="bg-[#061B3A] px-6 py-5 border-b-2 border-[#D9A441] text-white flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#D9A441]/15 border border-[#D9A441]/50 flex items-center justify-center flex-shrink-0">
                <KeyRound className="w-5 h-5 text-[#D9A441]" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-black">
                  {language === 'ar' ? 'إنشاء كلمة مرور شخصية جديدة' : 'Create New Password'}
                </h1>
                <p className="text-[11px] text-[#EAF1FA]/85 mt-0.5">
                  {language === 'ar'
                    ? `الحساب: ${user?.full_name_ar || user?.full_name}`
                    : `Account: ${user?.full_name || user?.username}`}
                </p>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              {/* Required Security Message */}
              <div className="p-4 rounded-2xl bg-[#EAF1FA] dark:bg-[#061B3A]/70 border border-[#D9A441]/50 text-[#061B3A] dark:text-[#EAF1FA] text-xs flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-[#D9A441] flex-shrink-0 mt-0.5" />
                <div className="space-y-1 font-bold leading-relaxed">
                  <p>
                    {language === 'ar'
                      ? 'تم تحديث كلمة المرور الخاصة بك من قِبل مدير النظام. لأمان حسابك، يرجى إنشاء كلمة مرور شخصية جديدة قبل المتابعة.'
                      : 'Your password has been updated by the administrator. For your account security, please create a new personal password before continuing.'}
                  </p>
                </div>
              </div>

              {error && (
                <div role="alert" className="p-3.5 rounded-2xl bg-red-500/12 border border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div>
                  <label htmlFor="force-new-password" className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#EAF1FA]">
                    {language === 'ar' ? 'كلمة المرور الجديدة' : 'New Password'} *
                  </label>
                  <div className="relative">
                    <input
                      id="force-new-password"
                      type={showPasswords ? 'text' : 'password'}
                      dir="ltr"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="12+ chars (A-Z, a-z, 0-9, symbol)"
                      className="w-full h-11 px-4 rounded-xl input-futuristic font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="force-confirm-password" className="block font-bold mb-1.5 text-[#061B3A] dark:text-[#EAF1FA]">
                    {language === 'ar' ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'} *
                  </label>
                  <div className="relative">
                    <input
                      id="force-confirm-password"
                      type={showPasswords ? 'text' : 'password'}
                      dir="ltr"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full h-11 px-4 rounded-xl input-futuristic font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowPasswords(!showPasswords)}
                    className="inline-flex items-center gap-1.5 font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline"
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>
                      {showPasswords
                        ? (language === 'ar' ? 'إخفاء كلمة المرور' : 'Hide Password')
                        : (language === 'ar' ? 'إظهار كلمة المرور' : 'Show Password')}
                    </span>
                  </button>
                </div>

                {/* Live Password Requirements Box */}
                <div className="p-4 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A]/80 border border-[#061B3A]/10 dark:border-[#D9A441]/25 space-y-2">
                  <div className="font-extrabold text-[#061B3A] dark:text-[#D9A441] mb-1">
                    {language === 'ar' ? 'متطلبات كلمة المرور الإلزامية:' : 'Mandatory Password Requirements:'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {requirementsList.map((req, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center gap-1.5 text-[11px] font-bold ${
                          req.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-[#EAF1FA]/60'
                        }`}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 flex-shrink-0 ${req.ok ? 'opacity-100' : 'opacity-35'}`} />
                        <span>{language === 'ar' ? req.ar : req.en}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 rounded-xl btn-theme-primary font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4 text-[#D9A441]" />}
                  <span>
                    {submitting
                      ? (language === 'ar' ? 'جاري الحفظ...' : 'Saving Password...')
                      : (language === 'ar' ? 'حفظ كلمة المرور الجديدة' : 'Save New Password')}
                  </span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-3 text-center text-[11px] font-semibold text-slate-500 dark:text-[#EAF1FA]/65">
        {t.schoolName} © 2026
      </footer>
    </div>
  );
}
