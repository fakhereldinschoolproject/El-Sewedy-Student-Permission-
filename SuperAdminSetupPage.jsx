import React, { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import BrandLogos from '../components/BrandLogos';
import {
  Shield, KeyRound, Mail, Lock, Eye, EyeOff, CheckCircle2, AlertCircle,
  Loader2, Sun, Moon, Globe, ArrowRight, ArrowLeft
} from 'lucide-react';

export default function SuperAdminSetupPage({ onBackToLogin }) {
  const { language, toggleLanguage, isRtl } = useLanguage();
  const { toggleTheme, isDark } = useTheme();

  const [statusLoading, setStatusLoading] = useState(true);
  const [setupStatus, setSetupStatus] = useState(null);
  const [email, setEmail] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      try {
        const res = await fetch('/api/auth/super-admin-setup/status');
        const data = await res.json();
        if (!active) return;
        setSetupStatus(data);
        if (data?.emailHint && !email) {
          setEmail(data.emailHint);
        }
      } catch (_) {
        if (active) {
          setError(
            language === 'ar'
              ? 'تعذر التحقق من حالة الإعداد الأولي للسوبر أدمن.'
              : 'Unable to check Super Admin setup status.'
          );
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    }
    loadStatus();
    return () => { active = false; };
  }, []);

  const hasMinLength = password.length >= 12;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password);
  const isMatch = Boolean(password) && password === confirmPassword;
  const validCount = [hasMinLength, hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');

    if (!email.trim() || !setupToken.trim()) {
      setError(
        language === 'ar'
          ? 'البريد الإلكتروني ورمز الإعداد الأولي مطلوبان.'
          : 'Super Admin email and server setup token are required.'
      );
      return;
    }

    if (validCount < 5) {
      setError(
        language === 'ar'
          ? 'كلمة المرور يجب ألا تقل عن 12 حرفاً وتحتوي على حرف كبير وصغير ورقم ورمز خاص.'
          : 'Password must be at least 12 characters with uppercase, lowercase, number, and special character.'
      );
      return;
    }

    if (!isMatch) {
      setError(language === 'ar' ? 'تأكيد كلمة المرور غير متطابق.' : 'Password confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/super-admin-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          setup_token: setupToken.trim(),
          password,
          confirm_password: confirmPassword
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (language === 'ar' ? 'فشل إتمام الإعداد الأولي.' : 'Setup failed.'));
        setSubmitting(false);
        return;
      }

      setSuccess(
        data.message ||
        (language === 'ar'
          ? 'تم تعيين كلمة المرور الأولية بنجاح. يمكنك تسجيل الدخول الآن.'
          : 'Initial Super Admin password configured successfully.')
      );
      setSetupToken('');
      setPassword('');
      setConfirmPassword('');
      setSetupStatus((prev) => ({ ...(prev || {}), requiresSetup: false }));
    } catch (_) {
      setError(language === 'ar' ? 'خطأ في الاتصال بالخادم.' : 'Server connection error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen app-ambient-canvas text-[#061B3A] dark:text-white flex flex-col justify-between overflow-x-hidden transition-colors duration-300 relative">
      <header className="w-full bg-[#061B3A] text-white border-b-2 border-[#D9A441] shadow-md z-10">
        <nav className="w-full max-w-6xl mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogos onDarkSurface={true} compact={true} />
            <span className="hidden sm:inline text-xs sm:text-sm font-extrabold text-white truncate">
              {language === 'ar' ? 'الإعداد الآمن لحساب السوبر أدمن' : 'Secure Super Admin First-Time Setup'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => onBackToLogin('')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] border border-[#D9A441]/40 text-xs font-extrabold text-white transition-all"
            >
              {isRtl ? <ArrowRight className="w-3.5 h-3.5 text-[#D9A441]" /> : <ArrowLeft className="w-3.5 h-3.5 text-[#D9A441]" />}
              <span>{language === 'ar' ? 'العودة لتسجيل الدخول' : 'Back to Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] border border-[#D9A441]/40 text-white"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#D9A441]" /> : <Moon className="w-4 h-4 text-[#D9A441]" />}
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] border border-[#D9A441]/40 text-xs font-bold text-white"
            >
              <Globe className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>
          </div>
        </nav>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 z-10">
        <div className="w-full max-w-md glass-panel glass-panel-glow rounded-3xl overflow-hidden">
          <div className="gold-divider" />
          <div className="p-6 sm:p-8 space-y-5">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#061B3A] border border-[#D9A441]/55 text-[#D9A441] flex items-center justify-center shadow-sm">
                <KeyRound className="w-6 h-6" />
              </div>
              <h1 className="text-lg font-black text-[#061B3A] dark:text-white">
                {language === 'ar' ? 'الإعداد الأولي للسوبر أدمن' : 'Super Admin First-Time Setup'}
              </h1>
              <p className="text-xs font-medium text-slate-600 dark:text-[#EAF1FA]/75">
                {language === 'ar'
                  ? 'آلية إعداد أحادية الاستخدام لتعيين كلمة المرور الأولية الآمنة.'
                  : 'Single-use secure setup to establish the initial Super Admin password.'}
              </p>
            </div>

            {statusLoading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-slate-500 dark:text-[#EAF1FA]/70">
                <Loader2 className="w-6 h-6 animate-spin text-[#D9A441]" />
                <span>{language === 'ar' ? 'جاري فحص حالة الإعداد...' : 'Checking setup status...'}</span>
              </div>
            ) : (
              <>
                {error && (
                  <div className="p-3.5 rounded-2xl bg-red-500/12 border border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {success && (
                  <div className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold space-y-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                      <span>{success}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBackToLogin(success)}
                      className="w-full py-2.5 rounded-xl btn-theme-primary font-bold text-xs"
                    >
                      {language === 'ar' ? 'الانتقال لتسجيل الدخول' : 'Proceed to Sign In'}
                    </button>
                  </div>
                )}

                {!success && setupStatus && !setupStatus.requiresSetup && (
                  <div className="p-4 rounded-2xl bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#D9A441]/35 text-xs space-y-3 text-center">
                    <p className="font-bold text-[#061B3A] dark:text-white">
                      {language === 'ar'
                        ? 'تم إتمام الإعداد الأولي لحساب السوبر أدمن مسبقاً.'
                        : 'Super Admin initial password setup has already been completed.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onBackToLogin('')}
                      className="w-full py-2.5 rounded-xl btn-theme-primary font-bold text-xs"
                    >
                      {language === 'ar' ? 'تسجيل الدخول الآن' : 'Go to Sign In'}
                    </button>
                  </div>
                )}

                {!success && setupStatus?.requiresSetup && setupStatus.isExpired && (
                  <div className="p-4 rounded-2xl bg-amber-500/12 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold text-center">
                    {language === 'ar'
                      ? 'انتهت صلاحية نافذة الإعداد الأولي للسوبر أدمن. يرجى إعادة ضبطها من بيئة الخادم.'
                      : 'The Super Admin initial setup window has expired. Please renew setup on the server.'}
                  </div>
                )}

                {!success && setupStatus?.requiresSetup && !setupStatus.isExpired && (
                  <>
                    {!setupStatus.tokenConfigured && (
                      <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold">
                        {language === 'ar'
                          ? 'ملاحظة: يجب تهيئة متغير SUPER_ADMIN_SETUP_TOKEN في إعدادات الخادم قبل الإتمام.'
                          : 'Note: SUPER_ADMIN_SETUP_TOKEN must be configured in the server environment before completion.'}
                      </div>
                    )}

                    <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1.5">
                          {language === 'ar' ? 'البريد الإلكتروني للسوبر أدمن' : 'Super Admin Email'}
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 right-0 rtl:right-0 ltr:right-auto ltr:left-0 px-3 flex items-center pointer-events-none text-slate-400">
                            <Mail className="w-4 h-4" />
                          </div>
                          <input
                            type="email"
                            dir="ltr"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="w-full h-11 pr-10 pl-10 rounded-xl input-futuristic text-xs font-medium"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1.5">
                          {language === 'ar' ? 'رمز الإعداد الآمن من الخادم' : 'Server Setup Token'}
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 right-0 rtl:right-0 ltr:right-auto ltr:left-0 px-3 flex items-center pointer-events-none text-slate-400">
                            <KeyRound className="w-4 h-4" />
                          </div>
                          <input
                            type={showToken ? 'text' : 'password'}
                            dir="ltr"
                            required
                            autoComplete="new-password"
                            value={setupToken}
                            onChange={(e) => setSetupToken(e.target.value)}
                            placeholder="SUPER_ADMIN_SETUP_TOKEN"
                            className="w-full h-11 pr-10 pl-10 rounded-xl input-futuristic text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setShowToken(!showToken)}
                            className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 px-3 flex items-center text-slate-400 hover:text-[#D9A441]"
                          >
                            {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1.5">
                          {language === 'ar' ? 'كلمة المرور المؤقتة الأولية' : 'Initial Temporary Password'}
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 right-0 rtl:right-0 ltr:right-auto ltr:left-0 px-3 flex items-center pointer-events-none text-slate-400">
                            <Lock className="w-4 h-4" />
                          </div>
                          <input
                            type={showPassword ? 'text' : 'password'}
                            dir="ltr"
                            required
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="12+ chars (A-Z, a-z, 0-9, symbol)"
                            className="w-full h-11 pr-10 pl-10 rounded-xl input-futuristic text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 px-3 flex items-center text-slate-400 hover:text-[#D9A441]"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                          <span className={`px-2 py-0.5 rounded-md ${hasMinLength ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-[#EAF1FA] dark:bg-[#061B3A] text-slate-500'}`}>12+</span>
                          <span className={`px-2 py-0.5 rounded-md ${hasUpper ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-[#EAF1FA] dark:bg-[#061B3A] text-slate-500'}`}>A-Z</span>
                          <span className={`px-2 py-0.5 rounded-md ${hasLower ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-[#EAF1FA] dark:bg-[#061B3A] text-slate-500'}`}>a-z</span>
                          <span className={`px-2 py-0.5 rounded-md ${hasNumber ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-[#EAF1FA] dark:bg-[#061B3A] text-slate-500'}`}>0-9</span>
                          <span className={`px-2 py-0.5 rounded-md ${hasSpecial ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-[#EAF1FA] dark:bg-[#061B3A] text-slate-500'}`}>!@#</span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1.5">
                          {language === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                        </label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          dir="ltr"
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full h-11 px-3.5 rounded-xl input-futuristic text-xs"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full h-11 rounded-2xl btn-theme-primary font-extrabold text-xs flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-[#D9A441] dark:text-[#061B3A]" />}
                        <span>
                          {language === 'ar' ? 'إتمام إعداد السوبر أدمن' : 'Complete Super Admin Setup'}
                        </span>
                      </button>
                    </form>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="w-full text-center py-4 text-xs text-slate-500 dark:text-[#EAF1FA]/70 border-t border-[#061B3A]/10 dark:border-[#D9A441]/25 z-10">
        <p>© 2026 El Sewedy International School for Applied Technology & Software</p>
      </footer>
    </div>
  );
}
