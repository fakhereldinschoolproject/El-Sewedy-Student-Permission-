import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import BrandLogos from './BrandLogos';
import {
  Bell, Sun, Moon, Globe, LogOut, User, CheckCircle2,
  Clock, Shield, ChevronDown, Check, AlertTriangle, Menu, X, Lock, Eye, EyeOff, Settings
} from 'lucide-react';

export default function Header({ toggleSidebar, isSidebarOpen, onOpenSettings }) {
  const { user, token, student, logout, notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useAuth();
  const { language, toggleLanguage, t, isRtl } = useLanguage();
  const { theme, toggleTheme, isDark } = useTheme();

  const [showNotifications, setShowNotifications] = useState(false);
  const [notifCoords, setNotifCoords] = useState({ top: 76, left: 16, width: 340 });
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const notifRef = useRef(null);
  const notifPanelRef = useRef(null);
  const userMenuRef = useRef(null);

  const computeNotifPosition = useCallback(() => {
    const btnEl = notifRef.current;
    if (!btnEl || typeof window === 'undefined') return;
    const rect = btnEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelWidth = Math.min(368, Math.max(260, vw - 24));
    const preferredLeft = isRtl ? rect.left : rect.right - panelWidth;
    const clampedLeft = Math.max(12, Math.min(preferredLeft, vw - panelWidth - 12));
    const top = Math.max(60, Math.min(rect.bottom + 8, vh - 220));
    setNotifCoords({ top, left: clampedLeft, width: panelWidth });
  }, [isRtl]);

  useEffect(() => {
    if (!showNotifications) return;
    computeNotifPosition();
    const onResizeOrScroll = () => computeNotifPosition();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowNotifications(false);
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showNotifications, computeNotifPosition]);

  const getRoleDisplayName = (role) => {
    if (language !== 'ar') {
      if (role === 'Class Engineers') return 'Engineer';
      if (role === 'Security Team') return 'Gate Security';
      return role;
    }
    const map = {
      'Super Admin': 'السوبر أدمن',
      'School Principal': 'مدير المدرسة',
      'Human Resources': 'شئون العاملين',
      Student: 'طالب',
      'Class Teacher': 'معلم',
      Teacher: 'معلم',
      'Student Affairs': 'شئون الطلاب',
      'Class Engineers': 'المهندس',
      'Social Worker': 'الأخصائي الاجتماعي',
      'Psychological Specialist': 'الأخصائي النفسي',
      'Security Team': 'أمن البوابة',
      Admin: 'مدير المدرسة'
    };
    return map[role] || role;
  };

  // Close dropdowns on outside click (respecting Portal panel)
  useEffect(() => {
    function handleClickOutside(event) {
      const clickedInsideBell = notifRef.current && notifRef.current.contains(event.target);
      const clickedInsidePanel = notifPanelRef.current && notifPanelRef.current.contains(event.target);
      if (!clickedInsideBell && !clickedInsidePanel) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#061B3A] text-white border-b-2 border-[#D9A441] shadow-[0_8px_28px_rgba(6,27,58,0.28)] transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20 gap-3">
          
          {/* Left / Start: Mobile Menu Toggle & Official School Logos */}
          <div className="flex items-center gap-2.5 md:gap-4 flex-shrink-0 min-w-0">
            {user && (
              <button
                onClick={toggleSidebar}
                className="lg:hidden p-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/35 transition-colors"
                title="القائمة"
              >
                {isSidebarOpen ? <X className="w-5 h-5 text-[#D9A441]" /> : <Menu className="w-5 h-5 text-[#D9A441]" />}
              </button>
            )}

            <BrandLogos onDarkSurface={true} compact={true} />

            {/* Institutional Name on Desktop */}
            <div className="hidden xl:flex flex-col border-r rtl:border-r rtl:border-l-0 ltr:border-r-0 ltr:border-l border-[#D9A441]/35 pr-4 rtl:pr-4 ltr:pr-0 ltr:pl-4 mr-1 min-w-0">
              <span className="text-xs font-extrabold text-white tracking-tight truncate">
                {t.schoolName}
              </span>
              <span className="text-[11px] font-bold text-[#D9A441] truncate">
                {t.projectName}
              </span>
            </div>
          </div>

          {/* Right / End: Controls (Language, Theme, Notifications, User) */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
            
            {/* Language Switcher */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/35 transition-colors shadow-sm"
              title={language === 'ar' ? 'Switch to English' : 'التحويل إلى اللغة العربية'}
            >
              <Globe className="w-4 h-4 text-[#D9A441]" />
              <span>{language === 'ar' ? 'English' : 'العربية'}</span>
            </button>

            {/* Dark / Light Mode Switcher */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/35 transition-colors shadow-sm"
              title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              {isDark ? <Sun className="w-4 h-4 text-[#D9A441]" /> : <Moon className="w-4 h-4 text-[#D9A441]" />}
            </button>

            {/* Notifications Bell Button (Portal Popover anchored below) */}
            {user && (
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setShowUserMenu(false);
                    setShowNotifications(!showNotifications);
                  }}
                  aria-expanded={showNotifications}
                  aria-label={t.navNotifications}
                  className="relative p-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/35 transition-colors shadow-sm"
                  title={t.navNotifications}
                >
                  <Bell className="w-4 h-4 text-white" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center min-w-5 h-5 px-1 text-[10px] font-black text-[#061B3A] bg-[#D9A441] rounded-full shadow-[0_0_10px_rgba(217,164,65,0.65)]">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && typeof document !== 'undefined' && createPortal(
                  <div
                    ref={notifPanelRef}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    style={{
                      position: 'fixed',
                      top: `${notifCoords.top}px`,
                      left: `${notifCoords.left}px`,
                      width: `${notifCoords.width}px`,
                      zIndex: 9999
                    }}
                    className="animate-enter glass-panel glass-panel-glow rounded-2xl p-3 shadow-2xl border border-[#D9A441]/40"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#061B3A]/10 dark:border-[#D9A441]/25">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-extrabold text-[#061B3A] dark:text-white truncate">{t.navNotifications}</span>
                        {unreadCount > 0 && (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#D9A441]/20 text-[#061B3A] dark:text-[#D9A441] border border-[#D9A441]/50 flex-shrink-0">
                            {unreadCount} {language === 'ar' ? 'جديد' : 'new'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            className="text-[11px] font-bold text-[#0B2854] dark:text-[#D9A441] hover:underline"
                          >
                            {language === 'ar' ? 'تحديد الكل' : 'Mark all'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNotifications(false)}
                          className="p-1 rounded-lg hover:bg-[#EAF1FA] dark:hover:bg-[#10356C] text-slate-400 hover:text-[#061B3A] dark:hover:text-[#D9A441]"
                          aria-label={t.close}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#061B3A]/10 dark:divide-[#D9A441]/15 py-1">
                      {notifications.length === 0 ? (
                        <div className="py-6 text-center text-xs text-slate-500 dark:text-[#EAF1FA]/60">
                          {language === 'ar' ? 'لا توجد إشعارات حالياً' : 'No notifications'}
                        </div>
                      ) : (
                        notifications.map(n => (
                          <div
                            key={n.id}
                            onClick={() => markNotificationRead(n.id)}
                            className={`p-2.5 rounded-xl text-xs cursor-pointer transition-colors my-0.5 ${
                              n.is_read
                                ? 'opacity-75 hover:bg-[#EAF1FA]/70 dark:hover:bg-[#10356C]/60'
                                : 'bg-[#EAF1FA] dark:bg-[#061B3A] hover:bg-[#EAF1FA]/90 border border-[#D9A441]/45 font-semibold'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[#061B3A] dark:text-white font-bold break-words">
                                {language === 'ar' ? n.title_ar : n.title}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-[#D9A441] whitespace-nowrap flex-shrink-0">
                                {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-[#EAF1FA]/80 mt-1 line-clamp-2 break-words">
                              {language === 'ar' ? n.message_ar : n.message}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>,
                  document.body
                )}
              </div>
            )}

            {/* User Profile Dropdown */}
            {user ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    setShowUserMenu(!showUserMenu);
                  }}
                  className="flex items-center gap-2 p-1.5 sm:px-3 sm:py-1.5 rounded-xl bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/35 transition-colors shadow-sm"
                >
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#E5B85B] to-[#D9A441] text-[#061B3A] font-black flex items-center justify-center text-xs overflow-hidden shadow-sm">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      user.full_name?.charAt(0) || 'U'
                    )}
                  </div>
                  <div className="hidden sm:flex flex-col text-right rtl:text-right ltr:text-left">
                    <span className="text-xs font-bold leading-tight truncate max-w-[120px] text-white">
                      {language === 'ar' ? (user.full_name_ar || user.full_name) : user.full_name}
                    </span>
                    <span className="text-[10px] text-[#D9A441] font-bold leading-tight">
                      {getRoleDisplayName(user.role)}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#D9A441]" />
                </button>

                {showUserMenu && (
                  <div className={`animate-enter absolute top-full mt-2 ${isRtl ? 'left-0' : 'right-0'} w-64 max-w-[calc(100vw-24px)] glass-panel glass-panel-glow rounded-2xl p-2 z-50 text-[#061B3A] dark:text-white`}>
                    <div className="p-3 border-b border-[#061B3A]/10 dark:border-[#D9A441]/25">
                      <div className="font-bold text-xs text-[#061B3A] dark:text-white">
                        {language === 'ar' ? (user.full_name_ar || user.full_name) : user.full_name}
                      </div>
                      <div className="text-[11px] text-[#B88427] dark:text-[#D9A441] font-extrabold mt-0.5">
                        {getRoleDisplayName(user.role)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-[#EAF1FA]/70 truncate mt-0.5">
                        {user.email || user.username}
                      </div>
                    </div>

                    <div className="py-1 space-y-1">
                      {onOpenSettings && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false);
                            onOpenSettings();
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-[#061B3A] dark:text-white hover:bg-[#EAF1FA] dark:hover:bg-[#10356C] rounded-xl transition-colors"
                        >
                          <Settings className="w-4 h-4 text-[#D9A441]" />
                          <span>{language === 'ar' ? 'الإعدادات الشخصية' : 'Personal Settings'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setShowUserMenu(false);
                          setCurrentPassword('');
                          setNewPassword('');
                          setConfirmNewPassword('');
                          setPwError('');
                          setPwSuccess('');
                          setShowChangePasswordModal(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-[#061B3A] dark:text-white hover:bg-[#EAF1FA] dark:hover:bg-[#10356C] rounded-xl transition-colors"
                      >
                        <Lock className="w-4 h-4 text-[#D9A441]" />
                        <span>{language === 'ar' ? 'تغيير كلمة المرور الخاصة بي' : 'Change Own Password'}</span>
                      </button>

                      <button
                        onClick={logout}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-xl transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{t.logout}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}

          </div>

        </div>
      </div>

      {/* Secure Self Password Change Modal (Current User Only) */}
      {showChangePasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061B3A]/75 backdrop-blur-md">
          <div className="animate-enter glass-panel glass-panel-glow max-w-md w-full p-6 rounded-3xl space-y-4 text-xs text-[#061B3A] dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-[#061B3A]/10 dark:border-[#D9A441]/25">
              <h3 className="text-sm font-black text-[#061B3A] dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#D9A441]" />
                <span>{language === 'ar' ? 'تغيير كلمة المرور الشخصية' : 'Change Own Password'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowChangePasswordModal(false)}
                className="text-slate-400 hover:text-[#D9A441]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pwError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/35 text-red-600 dark:text-red-400 font-bold">
                {pwError}
              </div>
            )}
            {pwSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-400 font-bold">
                {pwSuccess}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (pwBusy) return;
                setPwError('');
                setPwSuccess('');
                setPwBusy(true);
                try {
                  const res = await fetch('/api/auth/change-password', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                      current_password: currentPassword,
                      new_password: newPassword,
                      confirm_password: confirmNewPassword
                    })
                  });
                  const d = await res.json();
                  if (!res.ok) {
                    setPwError(d.error || 'Failed to update password');
                  } else {
                    setPwSuccess(d.message || (language === 'ar' ? 'تم التحديث بنجاح' : 'Password updated'));
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmNewPassword('');
                  }
                } catch (err) {
                  setPwError(err.message);
                } finally {
                  setPwBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'كلمة المرور الحالية' : 'Current Password'}</label>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  dir="ltr"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl input-futuristic"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'كلمة المرور الجديدة (12+ حرف/رقم/رمز)' : 'New Password (12+ chars strong)'}</label>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  dir="ltr"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl input-futuristic"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">{language === 'ar' ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}</label>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  dir="ltr"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl input-futuristic"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPwFields(!showPwFields)}
                className="text-[11px] font-bold text-[#64748B] hover:text-[#FF152D] flex items-center gap-1"
              >
                {showPwFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPwFields ? (language === 'ar' ? 'إخفاء الأحرف' : 'Hide') : (language === 'ar' ? 'إظهار الأحرف' : 'Show')}</span>
              </button>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#AEB8CC]/20">
                <button
                  type="button"
                  onClick={() => setShowChangePasswordModal(false)}
                  className="px-4 py-2 rounded-xl btn-theme-secondary font-bold"
                >
                  {t.close}
                </button>
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="px-5 py-2 rounded-xl btn-theme-primary font-extrabold disabled:opacity-50"
                >
                  {pwBusy ? (language === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (language === 'ar' ? 'حفظ كلمة المرور' : 'Update Password')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}