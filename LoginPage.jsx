import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  Lock, Mail, Phone, CreditCard, Eye, EyeOff, Sun, Moon, Globe,
  LogIn, KeyRound, AlertCircle, Loader2, UserPlus, CheckCircle2, Shield
} from 'lucide-react';
import ActivationPage from './ActivationPage';
import SuperAdminSetupPage from './SuperAdminSetupPage';
import BrandLogos from '../components/BrandLogos';
import {
  validateEmailAddress,
  validateEgyptianPhone,
  validateEgyptianNationalId
} from '../utils/validation';

const GENERIC_LOGIN_ERROR = 'البيانات غير صحيحة، يرجى التأكد من البيانات';

function resolvePathView(pathname) {
  const p = String(pathname || '').toLowerCase();
  if (p === '/signup' || p === '/register' || p === '/activate') return 'activation';
  if (p === '/super-admin-setup') return 'super_admin_setup';
  return 'login';
}

export default function LoginPage() {
  const { login, authNotice, clearAuthNotice } = useAuth();
  const { t, language, toggleLanguage } = useLanguage();
  const { toggleTheme, isDark } = useTheme();

  const [view, setView] = useState(() => resolvePathView(window.location.pathname));
  const [setupRequired, setSetupRequired] = useState(false);

  // Always start empty on initial load & refresh
  const [loginMethod, setLoginMethod] = useState('email'); // 'email' | 'phone' | 'national_id'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');

  // Forgot / Reset Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  useEffect(() => {
    const handlePopState = () => {
      setView(resolvePathView(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);

    fetch('/api/auth/super-admin-setup/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.requiresSetup) setSetupRequired(true);
      })
      .catch(() => {});

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateView = (target, notice = '') => {
    setView(target);
    setError('');
    if (target === 'login') {
      if (typeof notice === 'string' && notice) {
        setIdentifier('');
        setPassword('');
        setSuccessNotice(notice);
        setSetupRequired(false);
      }
    } else {
      setSuccessNotice('');
    }
    const nextPath =
      target === 'activation'
        ? '/signup'
        : target === 'super_admin_setup'
        ? '/super-admin-setup'
        : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const handleMethodSwitch = (method) => {
    if (method === loginMethod) return;
    setLoginMethod(method);
    setIdentifier('');
    setError('');
  };

  const handleIdentifierChange = (val) => {
    if (loginMethod === 'phone') {
      const digitsOnly = val.replace(/[^0-9]/g, '').slice(0, 11);
      setIdentifier(digitsOnly);
    } else if (loginMethod === 'national_id') {
      const digitsOnly = val.replace(/[^0-9]/g, '').slice(0, 14);
      setIdentifier(digitsOnly);
    } else {
      setIdentifier(val);
    }
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setSuccessNotice('');

    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setError(GENERIC_LOGIN_ERROR);
      return;
    }

    // Strict frontend validation per selected login method without revealing which field failed
    let invalidFormat = false;
    if (loginMethod === 'email' && validateEmailAddress(cleanId, language)) {
      invalidFormat = true;
    } else if (loginMethod === 'phone' && validateEgyptianPhone(cleanId, 'رقم الهاتف', language)) {
      invalidFormat = true;
    } else if (loginMethod === 'national_id' && validateEgyptianNationalId(cleanId, language)) {
      invalidFormat = true;
    }

    if (invalidFormat) {
      setError(GENERIC_LOGIN_ERROR);
      return;
    }

    setLoading(true);
    if (authNotice) clearAuthNotice?.();
    try {
      await login(cleanId, password, loginMethod, rememberMe);
    } catch {
      setError(GENERIC_LOGIN_ERROR);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetToken = async (e) => {
    e.preventDefault();
    if (forgotLoading) return;
    setForgotError('');
    setForgotLoading(true);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: forgotIdentifier.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'فشل طلب الاستعادة');

      setForgotSuccess(data.message);
      setForgotStep(2);
    } catch (err) {
      setForgotError(err.message || 'حدث خطأ أثناء معالجة الطلب');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCompleteReset = async (e) => {
    e.preventDefault();
    if (forgotLoading) return;
    setForgotError('');
    setForgotLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          new_password: newPassword,
          confirm_password: confirmNewPassword
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'فشل إعادة التعيين');

      setForgotSuccess(data.message);
      setTimeout(() => {
        setShowForgotModal(false);
        setForgotStep(1);
        setForgotSuccess('');
        setForgotIdentifier('');
        setNewPassword('');
        setConfirmNewPassword('');
        setResetToken('');
      }, 1500);
    } catch (err) {
      setForgotError(err.message || 'حدث خطأ أثناء إعادة تعيين كلمة المرور');
    } finally {
      setForgotLoading(false);
    }
  };

  if (view === 'activation') {
    return <ActivationPage onBackToLogin={(notice) => navigateView('login', typeof notice === 'string' ? notice : '')} />;
  }

  if (view === 'super_admin_setup') {
    return <SuperAdminSetupPage onBackToLogin={(notice) => navigateView('login', typeof notice === 'string' ? notice : '')} />;
  }

  const methodOptions = [
    {
      id: 'email',
      label: language === 'ar' ? 'البريد الإلكتروني' : 'Email',
      icon: Mail
    },
    {
      id: 'phone',
      label: language === 'ar' ? 'رقم الهاتف' : 'Phone Number',
      icon: Phone
    },
    {
      id: 'national_id',
      label: language === 'ar' ? 'الرقم القومي' : 'National ID',
      icon: CreditCard
    }
  ];

  const getFieldMeta = () => {
    if (loginMethod === 'phone') {
      return {
        label: language === 'ar' ? 'رقم الهاتف' : 'Phone Number',
        type: 'tel',
        inputMode: 'numeric',
        maxLength: 11,
        placeholder: '010XXXXXXXX',
        Icon: Phone
      };
    }
    if (loginMethod === 'national_id') {
      return {
        label: language === 'ar' ? 'الرقم القومي' : 'National ID',
        type: 'text',
        inputMode: 'numeric',
        maxLength: 14,
        placeholder: language === 'ar' ? 'الرقم القومي (14 رقم)' : '14-digit National ID',
        Icon: CreditCard
      };
    }
    return {
      label: language === 'ar' ? 'البريد الإلكتروني' : 'Email Address',
      type: 'email',
      inputMode: 'email',
      maxLength: 120,
      placeholder: 'name@example.com',
      Icon: Mail
    };
  };

  const fieldMeta = getFieldMeta();
  const ActiveFieldIcon = fieldMeta.Icon;

  return (
    <div className="min-h-screen flex flex-col justify-between app-ambient-canvas text-[#061B3A] dark:text-white transition-colors duration-300 relative overflow-hidden">

      {/* Subtle Institutional Decorative Glow */}
      <div className="absolute -top-24 -right-24 w-[420px] h-[420px] bg-[#D9A441]/10 dark:bg-[#D9A441]/12 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-[420px] h-[420px] bg-[#0B2854]/8 dark:bg-[#0B2854]/30 rounded-full blur-3xl pointer-events-none" />

      {/* Top Royal Navy Institutional Bar with Official Logos */}
      <header className="w-full bg-[#061B3A] text-white border-b-2 border-[#D9A441] shadow-md z-10">
        <nav className="w-full max-w-7xl mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0 min-w-0">
            <BrandLogos onDarkSurface={true} compact={true} />
            <div className="hidden md:flex flex-col min-w-0">
              <span className="text-xs font-extrabold text-white truncate">
                {t.schoolName}
              </span>
              <span className="text-[11px] font-bold text-[#D9A441] truncate">
                {t.projectName}
              </span>
            </div>
          </div>

          {/* Navigation Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => navigateView('activation')}
              className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold border border-[#D9A441] text-[#061B3A] bg-[#D9A441] hover:bg-[#E5B85B] transition-all shadow-sm whitespace-nowrap flex-shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>{language === 'ar' ? 'تسجيل حساب' : 'Sign Up'}</span>
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/35 shadow-sm whitespace-nowrap flex-shrink-0"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D9A441]" />
              <span>{language === 'ar' ? 'EN' : 'ع'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 sm:p-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/35 shadow-sm flex-shrink-0"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#D9A441]" /> : <Moon className="w-4 h-4 text-[#D9A441]" />}
            </button>
          </div>
        </nav>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex-1 flex items-center justify-center p-3 sm:p-6 z-10">
        <div className="w-full max-w-[495px] animate-enter">
          <div className="glass-panel glass-panel-glow rounded-3xl overflow-hidden">
            {/* Deep Navy Brand Header inside Card */}
            <div className="bg-[#061B3A] px-5 sm:px-8 py-6 border-b-2 border-[#D9A441] text-center space-y-1.5">
              <h1 className="text-base sm:text-lg font-extrabold text-white leading-snug tracking-tight">
                {t.schoolName}
              </h1>
              <p className="text-xs sm:text-sm font-bold text-[#D9A441]">
                {t.projectName}
              </p>
            </div>

            <div className="p-5 sm:p-8">
              {/* Success Confirmation Banner (Registration OR Mandatory Password Reset completion) */}
              {(authNotice || successNotice) && (
                <div
                  id="registration-success-alert"
                  role="status"
                  className="mb-5 p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 text-center shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{authNotice || successNotice}</span>
                </div>
              )}

              {/* Generic Error Alert */}
              {error && (
                <div
                  role="alert"
                  className="mb-5 p-3.5 rounded-2xl bg-red-500/12 border border-red-500/40 text-red-700 dark:text-red-300 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 text-center shadow-sm"
                >
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleSubmit} autoComplete="off" className="space-y-5">

                {/* 1. Segmented Login Method Selector */}
                <div
                  role="tablist"
                  aria-label="Login Method"
                  className="grid grid-cols-3 gap-1 sm:gap-1.5 p-1.5 rounded-2xl bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#061B3A]/10 dark:border-[#D9A441]/30"
                >
                  {methodOptions.map((opt) => {
                    const Icon = opt.icon;
                    const active = loginMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleMethodSwitch(opt.id)}
                        className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 sm:py-2.5 px-1 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap ${
                          active
                            ? 'bg-[#061B3A] dark:bg-[#D9A441] text-white dark:text-[#061B3A] shadow-sm border border-[#D9A441]/60'
                            : 'text-slate-600 dark:text-[#EAF1FA]/80 hover:text-[#061B3A] dark:hover:text-white border border-transparent'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${active ? 'text-[#D9A441] dark:text-[#061B3A]' : ''}`} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 2. Dynamic Identifier Input */}
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-2"
                  >
                    {fieldMeta.label}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 right-0 rtl:right-0 ltr:right-auto ltr:left-0 pr-3.5 rtl:pr-3.5 ltr:pr-0 ltr:pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <ActiveFieldIcon className="w-4 h-4" />
                    </div>
                    <input
                      id="login-identifier"
                      name={`identifier_${loginMethod}`}
                      type={fieldMeta.type}
                      inputMode={fieldMeta.inputMode}
                      maxLength={fieldMeta.maxLength}
                      dir="ltr"
                      autoComplete="off"
                      value={identifier}
                      onChange={(e) => handleIdentifierChange(e.target.value)}
                      placeholder={fieldMeta.placeholder}
                      className="w-full h-12 pr-10 rtl:pr-10 ltr:pr-4 ltr:pl-10 pl-4 rounded-2xl input-futuristic text-sm font-medium"
                    />
                  </div>
                </div>

                {/* 3. Password Input */}
                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-2"
                  >
                    {language === 'ar' ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 right-0 rtl:right-0 ltr:right-auto ltr:left-0 pr-3.5 rtl:pr-3.5 ltr:pr-0 ltr:pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="login-password"
                      name="login_password_input"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="••••••••••••"
                      className="w-full h-12 pr-10 pl-11 rounded-2xl input-futuristic text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? t.hidePassword : t.showPassword}
                      className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 pl-3.5 rtl:pl-3.5 ltr:pl-0 ltr:pr-3.5 flex items-center text-slate-400 hover:text-[#0B2854] dark:hover:text-[#D9A441] transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* 4. Remember Me Checkbox & 5. Forgot Password Link */}
                <div className="space-y-3 pt-0.5">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-xs font-semibold text-slate-600 dark:text-[#EAF1FA]/85">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#061B3A] dark:accent-[#D9A441] border-slate-300 bg-white dark:bg-[#0B2854] cursor-pointer"
                    />
                    <span>{t.rememberMe}</span>
                  </label>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setShowForgotModal(true);
                        setForgotStep(1);
                        setForgotError('');
                        setForgotSuccess('');
                        setForgotIdentifier('');
                        setNewPassword('');
                        setConfirmNewPassword('');
                      }}
                      className="text-xs font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline"
                    >
                      {t.forgotPassword}
                    </button>
                  </div>
                </div>

                {/* 6. Primary Sign In Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 px-5 rounded-2xl btn-theme-primary font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4 text-[#D9A441] dark:text-[#061B3A]" />
                  )}
                  <span>Sign In</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>

      {/* Clean Footer */}
      <footer className="w-full text-center py-4 text-xs text-slate-500 dark:text-[#EAF1FA]/70 border-t border-[#061B3A]/10 dark:border-[#D9A441]/25 z-10 space-y-1.5">
        <p>© 2026 {t.schoolName}</p>
        {setupRequired && (
          <button
            type="button"
            onClick={() => navigateView('super_admin_setup')}
            className="text-[11px] font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline"
          >
            {language === 'ar' ? 'الإعداد الأولي لحساب السوبر أدمن' : 'Super Admin First-Time Setup'}
          </button>
        )}
      </footer>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-md w-full p-6 sm:p-7 rounded-3xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#061B3A]/10 dark:border-[#D9A441]/25">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#EAF1FA] dark:bg-[#061B3A] text-[#061B3A] dark:text-[#D9A441] border border-[#D9A441]/45">
                  <KeyRound className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? 'استعادة كلمة المرور' : 'Reset Password'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="text-xs text-slate-400 hover:text-[#D9A441] font-bold transition-colors"
              >
                {t.close}
              </button>
            </div>

            {forgotError && (
              <div className="my-3 p-3 rounded-xl bg-red-500/12 border border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold text-center">
                {forgotError}
              </div>
            )}

            {forgotSuccess && (
              <div className="my-3 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold text-center">
                {forgotSuccess}
              </div>
            )}

            {forgotStep === 1 ? (
              <form onSubmit={handleRequestResetToken} autoComplete="off" className="space-y-4 pt-4">
                <div>
                  <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1.5">
                    {language === 'ar' ? 'البريد الإلكتروني أو رقم الهاتف أو الرقم القومي' : 'Registered Email, Phone, or National ID'}
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    placeholder={language === 'ar' ? 'أدخل بياناتك المسجلة' : 'Enter registered identifier'}
                    className="w-full h-11 px-3.5 rounded-xl input-futuristic text-xs"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="flex-1 py-2.5 rounded-xl btn-theme-primary font-bold text-xs"
                  >
                    {forgotLoading ? (language === 'ar' ? 'جاري التحقق...' : 'Checking...') : (language === 'ar' ? 'متابعة' : 'Continue')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-bold"
                  >
                    {t.close}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForgotError('');
                    setForgotSuccess('');
                    setForgotStep(2);
                  }}
                  className="w-full text-center text-[11px] font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline pt-1"
                >
                  {language === 'ar'
                    ? 'لديك رمز استعادة صادر من السوبر أدمن؟ أدخله مباشرة'
                    : 'Already have an Admin-issued reset token? Enter it now'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleCompleteReset} autoComplete="off" className="space-y-4 pt-4">
                <div>
                  <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1">
                    {language === 'ar' ? 'رمز الاستعادة الصادر من الإدارة' : 'Admin-Issued Reset Token'}
                  </label>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="rst_..."
                    className="w-full px-3.5 py-2 rounded-xl input-futuristic text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1">
                    {language === 'ar' ? 'كلمة المرور الجديدة' : 'New Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="12+ chars"
                      className="w-full h-11 px-3.5 rounded-xl input-futuristic text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 px-3 flex items-center text-slate-400 hover:text-[#D9A441]"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1">
                    {language === 'ar' ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}
                  </label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="12+ chars"
                    className="w-full h-11 px-3.5 rounded-xl input-futuristic text-xs"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="flex-1 py-2.5 rounded-xl btn-theme-primary font-bold text-xs"
                  >
                    {forgotLoading ? (language === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (language === 'ar' ? 'حفظ' : 'Save')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForgotStep(1)}
                    className="px-4 py-2.5 rounded-xl btn-theme-secondary text-xs font-bold"
                  >
                    {language === 'ar' ? 'رجوع' : 'Back'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
