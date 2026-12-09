import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  User, Mail, Phone, Lock, Shield, CheckCircle2, AlertCircle,
  Loader2, Camera, Eye, EyeOff, Save, BookOpen, GraduationCap
} from 'lucide-react';

export default function PersonalSettingsSection() {
  const { user, student, token, updateUserSession } = useAuth();
  const { language } = useLanguage();

  const isStudent = user?.role === 'Student';
  const isTeacher = user?.role === 'Teacher' || user?.role === 'Class Teacher';

  const [fullNameAr, setFullNameAr] = useState(user?.full_name_ar || '');
  const [fullNameEn, setFullNameEn] = useState(user?.full_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  // Personal password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setFullNameAr(user.full_name_ar || '');
      setFullNameEn(user.full_name || '');
      setEmail(user.email || '');
      setPhone(user.phone || '');
      setDepartment(user.department || '');
      setAvatarUrl(user.avatar_url || '');
    }
  }, [user]);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setProfileError('');
    try {
      const fd = new FormData();
      fd.append('files', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const data = await res.json();
      if (!res.ok || !data.files?.[0]?.url) {
        throw new Error(data.error || (language === 'ar' ? 'فشل رفع الصورة' : 'Image upload failed'));
      }
      setAvatarUrl(data.files[0].url);
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileError('');
    setProfileSuccess('');
    setSavingProfile(true);

    try {
      const payload = isStudent
        ? {
            email: email.trim(),
            phone: phone.trim(),
            avatar_url: avatarUrl || null
          }
        : {
            full_name_ar: fullNameAr.trim(),
            full_name: fullNameEn.trim(),
            email: email.trim(),
            phone: phone.trim(),
            ...(isTeacher ? {} : { department: department.trim() }),
            avatar_url: avatarUrl || null
          };

      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileError(data.error || (language === 'ar' ? 'تعذر حفظ الإعدادات الشخصية.' : 'Failed to save settings.'));
      } else {
        updateUserSession(data.user, data.student ?? student);
        setProfileSuccess(data.message || (language === 'ar' ? 'تم تحديث الإعدادات بنجاح.' : 'Personal settings updated successfully.'));
      }
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (savingPassword) return;
    setPwError('');
    setPwSuccess('');
    setSavingPassword(true);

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
          confirm_password: confirmPassword
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || (language === 'ar' ? 'تعذر تحديث كلمة المرور.' : 'Failed to update password.'));
      } else {
        setPwSuccess(data.message || (language === 'ar' ? 'تم تغيير كلمة المرور بنجاح.' : 'Password updated successfully.'));
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setPwError(err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6 animate-enter max-w-4xl mx-auto">
      {/* Banner Header */}
      <div className="glass-panel glass-panel-glow rounded-3xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF1FA] dark:bg-[#0B2854] border-2 border-[#D9A441] overflow-hidden flex items-center justify-center flex-shrink-0">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <User className="w-7 h-7 text-[#061B3A] dark:text-[#D9A441]" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black text-[#061B3A] dark:text-white truncate">
              {language === 'ar' ? 'الإعدادات الشخصية والحساب' : 'Personal Account Settings'}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {isStudent
                ? (language === 'ar'
                    ? 'يمكنك تحديث بيانات التواصل الشخصية وكلمة المرور؛ السجلات المدرسية والأكاديمية محمية.'
                    : 'Update your personal contact information and password. Official student records remain system-protected.')
                : (language === 'ar'
                    ? 'إدارة البيانات الشخصية المسموح بها وتحديث كلمة المرور الخاصة بحسابك.'
                    : 'Manage your permitted personal profile information and account password.')}
            </p>
          </div>
        </div>

        <span className="self-start sm:self-center px-3 py-1 rounded-full text-xs font-extrabold bg-[#061B3A] text-[#D9A441] border border-[#D9A441]/40 whitespace-nowrap">
          {user?.role}
        </span>
      </div>

      {/* System-Protected Read-Only Identity Summary */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-extrabold text-[#061B3A] dark:text-white border-b border-[#D9A441]/30 pb-2.5">
          <Shield className="w-4 h-4 text-[#D9A441]" />
          <span>{language === 'ar' ? 'البيانات النظامية المحمية (للقراءة فقط)' : 'Protected System Identity (Read-Only)'}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/12 dark:border-[#D9A441]/20">
            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'اسم المستخدم' : 'Username'}</div>
            <div className="font-mono font-bold text-[#061B3A] dark:text-white mt-0.5 truncate">{user?.username}</div>
          </div>

          <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/12 dark:border-[#D9A441]/20">
            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الرقم القومي' : 'National ID'}</div>
            <div className="font-mono font-bold text-[#061B3A] dark:text-white mt-0.5">{user?.national_id || '—'}</div>
          </div>

          {isStudent && student && (
            <>
              <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/12 dark:border-[#D9A441]/20">
                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
                  <GraduationCap className="w-3 h-3" />
                  <span>{language === 'ar' ? 'كود الطالب الرسمي' : 'Student Code'}</span>
                </div>
                <div className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441] mt-0.5">{student.student_id}</div>
              </div>
              <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/12 dark:border-[#D9A441]/20">
                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{language === 'ar' ? 'الصف والفصل' : 'Batch & Class'}</div>
                <div className="font-bold text-[#061B3A] dark:text-white mt-0.5">
                  {student.class_code} — {student.batch_name_ar || student.batch_name}
                </div>
              </div>
            </>
          )}

          {isTeacher && (
            <div className="p-3 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A]/70 border border-[#0B2854]/12 dark:border-[#D9A441]/20">
              <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
                <BookOpen className="w-3 h-3" />
                <span>{language === 'ar' ? 'المادة / التخصص المعتمد' : 'Assigned Subject'}</span>
              </div>
              <div className="font-bold text-[#0B2854] dark:text-[#D9A441] mt-0.5">{user?.subject || '—'}</div>
            </div>
          )}
        </div>
      </div>

      {/* Form 1: Profile & Contact Settings */}
      <form onSubmit={handleSaveProfile} className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D9A441]/30 pb-3">
          <h2 className="text-sm font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
            <User className="w-4 h-4 text-[#D9A441]" />
            <span>{language === 'ar' ? 'تحديث البيانات الشخصية والتواصل' : 'Personal & Contact Information'}</span>
          </h2>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-theme-secondary font-bold cursor-pointer self-start sm:self-center">
            {uploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5 text-[#061B3A] dark:text-[#D9A441]" />}
            <span>{language === 'ar' ? 'تحديث الصورة الشخصية' : 'Update Photo'}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAvatarUpload} />
          </label>
        </div>

        {profileError && (
          <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{profileError}</span>
          </div>
        )}
        {profileSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{profileSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">
              {language === 'ar' ? 'الاسم الكامل بالعربية' : 'Full Name (Arabic)'}
            </label>
            <input
              type="text"
              value={fullNameAr}
              disabled={isStudent}
              onChange={(e) => setFullNameAr(e.target.value)}
              className={`w-full h-10 px-3 rounded-xl input-futuristic ${isStudent ? 'opacity-60 cursor-not-allowed' : ''}`}
            />
          </div>

          <div>
            <label className="block font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">
              {language === 'ar' ? 'الاسم الكامل بالإنجليزية' : 'Full Name (English)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={fullNameEn}
              disabled={isStudent}
              onChange={(e) => setFullNameEn(e.target.value)}
              className={`w-full h-10 px-3 rounded-xl input-futuristic ${isStudent ? 'opacity-60 cursor-not-allowed' : ''}`}
            />
          </div>

          <div>
            <label className="block font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1] flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'البريد الإلكتروني الشخصي' : 'Email Address'}</span>
            </label>
            <input
              type="email"
              dir="ltr"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-xl input-futuristic"
            />
          </div>

          <div>
            <label className="block font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1] flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>{language === 'ar' ? 'رقم الهاتف (11 رقماً مصرياً)' : 'Phone Number (11 digits)'}</span>
            </label>
            <input
              type="tel"
              dir="ltr"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01012345678"
              className="w-full h-10 px-3 rounded-xl input-futuristic font-mono"
            />
          </div>

          {!isStudent && !isTeacher && (
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1 text-[#061B3A] dark:text-[#CBD5E1]">
                {language === 'ar' ? 'القسم / التخصص الإداري' : 'Department / Unit'}
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-10 px-3 rounded-xl input-futuristic"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingProfile}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl btn-theme-primary font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 text-[#D9A441]" />}
            <span>{savingProfile ? (language === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (language === 'ar' ? 'حفظ الإعدادات' : 'Save Settings')}</span>
          </button>
        </div>
      </form>

      {/* Form 2: Personal Password Update */}
      <form onSubmit={handleChangePassword} className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-[#D9A441]/30 pb-3">
          <h2 className="text-sm font-extrabold text-[#061B3A] dark:text-white flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D9A441]" />
            <span>{language === 'ar' ? 'تغيير كلمة المرور الشخصية' : 'Change Personal Password'}</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowPasswords(!showPasswords)}
            className="text-[11px] font-bold text-[#64748B] hover:text-[#061B3A] dark:text-[#94A3B8] dark:hover:text-[#D9A441] flex items-center gap-1"
          >
            {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPasswords ? (language === 'ar' ? 'إخفاء' : 'Hide') : (language === 'ar' ? 'إظهار' : 'Show')}</span>
          </button>
        </div>

        {pwError && (
          <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{pwError}</span>
          </div>
        )}
        {pwSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{pwSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold mb-1">{language === 'ar' ? 'كلمة المرور الحالية' : 'Current Password'}</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              dir="ltr"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-xl input-futuristic"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">{language === 'ar' ? 'الجديدة (12+ حرف/رقم/رمز)' : 'New (12+ strong chars)'}</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-xl input-futuristic"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">{language === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm New'}</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-xl input-futuristic"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingPassword}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl btn-theme-secondary font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {savingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4 text-[#D9A441]" />}
            <span>{savingPassword ? (language === 'ar' ? 'جاري التحديث...' : 'Updating...') : (language === 'ar' ? 'تحديث كلمة المرور' : 'Update Password')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
