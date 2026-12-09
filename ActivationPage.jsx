import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import BrandLogos from '../components/BrandLogos';
import {
  ShieldCheck, Lock, Eye, EyeOff, KeyRound, GraduationCap,
  Check, AlertCircle, ArrowLeft, ArrowRight, BookOpen, Laptop,
  Users, Building2, CheckCircle2, Sun, Moon, Globe, Loader2, ClipboardList
} from 'lucide-react';
import {
  validateArabicFullName,
  validateEnglishFullName,
  validateEgyptianPhone,
  validateEgyptianNationalId,
  validateEmailAddress,
  validateStudentIdFormat,
  normalizeArabicName
} from '../utils/validation';

const FALLBACK_SUBJECTS = [
  { id: 'sub_ar_rel', name: 'Arabic & Religion', name_ar: 'اللغة العربية والدين' },
  { id: 'sub_math', name: 'Math', name_ar: 'الرياضيات (Math)' },
  { id: 'sub_phys', name: 'Physics', name_ar: 'الفيزياء (Physics)' },
  { id: 'sub_eng', name: 'English', name_ar: 'اللغة الإنجليزية (English)' },
  { id: 'sub_soc', name: 'Social Studies', name_ar: 'الدراسات الاجتماعية (الدراسات)' },
  { id: 'sub_mech', name: 'Mechanics', name_ar: 'الميكانيكا (Mechanics)' },
  { id: 'sub_games', name: 'Games', name_ar: 'التربية الرياضية (Games)' },
  { id: 'sub_drama', name: 'Drama', name_ar: 'المسرح (Drama)' },
  { id: 'sub_art', name: 'Art', name_ar: 'التربية الفنية (Art)' },
  { id: 'sub_music', name: 'Music', name_ar: 'الموسيقى (Music)' }
];

export default function ActivationPage({ onBackToLogin }) {
  const { language, toggleLanguage, isRtl } = useLanguage();
  const { toggleTheme, isDark } = useTheme();

  // Page 1: Role Selection (empty by default); Page 2: Personal Info & Activation
  const [step, setStep] = useState(1);
  const [role, setRole] = useState('');

  // Personal & Academic Fields (all strictly empty on initial load)
  const [fullNameAr, setFullNameAr] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nationalId, setNationalId] = useState('');

  // Teacher Subject (Class Teacher only)
  const [subjectsList, setSubjectsList] = useState(FALLBACK_SUBJECTS);
  const [selectedSubject, setSelectedSubject] = useState('');

  // Academic Year & Class (Student only)
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState('');
  const [selectedClass, setSelectedClass] = useState('');

  // Student-only fields & official school DB verification state
  const [studentId, setStudentId] = useState('');
  const [studentVerified, setStudentVerified] = useState(false);
  const [verifyingStudent, setVerifyingStudent] = useState(false);
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');

  // Activation Code & Password
  const [activationCode, setActivationCode] = useState('');
  const [showActivationCode, setShowActivationCode] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Validation & Submission States
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [scrollTarget, setScrollTarget] = useState(null);
  const generalErrorRef = useRef(null);

  const VERIFY_FIELD_DOM_ORDER = [
    ['full_name_ar', 'verify-student-name-ar'],
    ['student_id', 'verify-student-code']
  ];

  const STEP2_FIELD_DOM_ORDER = [
    ['full_name_ar', 'signup-name-ar'],
    ['full_name', 'signup-name-en'],
    ['email', 'signup-email'],
    ['phone', 'signup-phone'],
    ['national_id', 'signup-national-id'],
    ['student_id', 'signup-student-id'],
    ['parent_name', 'signup-parent-name'],
    ['parent_phone', 'signup-parent-phone'],
    ['batch_id', 'signup-batch'],
    ['class_id', 'signup-class'],
    ['subject', 'signup-subject'],
    ['activation_code', 'signup-activation-code'],
    ['password', 'signup-password'],
    ['confirm_password', 'signup-confirm-password']
  ];

  const triggerErrorScroll = (errs = {}, hasGeneralError = true) => {
    setScrollTarget({
      seq: Date.now() + Math.random(),
      fieldErrors: errs || {},
      hasGeneralError
    });
  };

  useEffect(() => {
    if (!scrollTarget) return;
    const rafId = window.requestAnimationFrame(() => {
      const order = step === 'student_verify' ? VERIFY_FIELD_DOM_ORDER : STEP2_FIELD_DOM_ORDER;
      const errKeys = scrollTarget.fieldErrors || {};
      let targetEl = null;

      for (const [fieldKey, domId] of order) {
        if (errKeys[fieldKey]) {
          const candidate = document.getElementById(domId);
          if (candidate) {
            targetEl = candidate;
            break;
          }
        }
      }

      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        if (!targetEl.readOnly && typeof targetEl.focus === 'function') {
          try {
            targetEl.focus({ preventScroll: true });
          } catch (_) {
            targetEl.focus();
          }
        }
      } else if (scrollTarget.hasGeneralError && generalErrorRef.current) {
        generalErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        if (typeof generalErrorRef.current.focus === 'function') {
          try {
            generalErrorRef.current.focus({ preventScroll: true });
          } catch (_) {
            generalErrorRef.current.focus();
          }
        }
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [scrollTarget, step]);

  useEffect(() => {
    async function loadMetadata() {
      try {
        const [subRes, batchRes] = await Promise.all([
          fetch('/api/metadata/subjects'),
          fetch('/api/metadata/batches')
        ]);
        if (subRes.ok) {
          const subs = await subRes.json();
          if (Array.isArray(subs) && subs.length > 0) {
            setSubjectsList(subs);
          }
        }
        if (batchRes.ok) {
          const b = await batchRes.json();
          if (Array.isArray(b)) {
            setBatches(b);
          }
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadMetadata();
  }, []);

  // Official self-registration roles (Class Teacher unified into Teacher)
  const rolesList = [
    { id: 'Student', labelAr: 'طالب', labelEn: 'Student', icon: GraduationCap },
    { id: 'Teacher', labelAr: 'معلم', labelEn: 'Teacher', icon: BookOpen },
    { id: 'Student Affairs', labelAr: 'شئون الطلاب', labelEn: 'Student Affairs', icon: Building2 },
    { id: 'Class Engineers', labelAr: 'المهندس', labelEn: 'Engineer', icon: Laptop },
    { id: 'Social Worker', labelAr: 'الأخصائي الاجتماعي', labelEn: 'Social Worker', icon: Users },
    { id: 'Psychological Specialist', labelAr: 'الأخصائي النفسي', labelEn: 'Psychological Specialist', icon: Users },
    { id: 'Security Team', labelAr: 'أمن البوابة', labelEn: 'Gate Security', icon: ShieldCheck },
    { id: 'School Principal', labelAr: 'مدير المدرسة', labelEn: 'School Principal', icon: ShieldCheck },
    { id: 'Human Resources', labelAr: 'شئون العاملين', labelEn: 'HR', icon: ClipboardList }
  ];

  const selectedRoleObj = rolesList.find((r) => r.id === role);

  // Password complexity indicators
  const hasMinLength = password.length >= 12;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password);
  const isMatch = Boolean(password) && password === confirmPassword;
  const validCount = [hasMinLength, hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;
  const strengthPercent = (validCount / 5) * 100;

  const fallbackBatches = [
    {
      id: 'b_junior',
      name: 'First Year – Junior',
      name_ar: 'الصف الأول – جونيور',
      classes: [
        { id: 'c_j1', code: 'J1', name_ar: 'فصل J1' },
        { id: 'c_j2', code: 'J2', name_ar: 'فصل J2' },
        { id: 'c_j3', code: 'J3', name_ar: 'فصل J3' },
        { id: 'c_j4', code: 'J4', name_ar: 'فصل J4' }
      ]
    },
    {
      id: 'b_wheeler',
      name: 'Second Year – Wheeler',
      name_ar: 'الصف الثاني – ويلر',
      classes: [
        { id: 'c_w1', code: 'W1', name_ar: 'فصل W1' },
        { id: 'c_w2', code: 'W2', name_ar: 'فصل W2' },
        { id: 'c_w3', code: 'W3', name_ar: 'فصل W3' },
        { id: 'c_w4', code: 'W4', name_ar: 'فصل W4' }
      ]
    },
    {
      id: 'b_sunior',
      name: 'Third Year – Sunior',
      name_ar: 'الصف الثالث – سنيور',
      classes: [
        { id: 'c_s1', code: 'S1', name_ar: 'فصل S1' },
        { id: 'c_s2', code: 'S2', name_ar: 'فصل S2' },
        { id: 'c_s3', code: 'S3', name_ar: 'فصل S3' }
      ]
    }
  ];

  const availableBatches = batches.length > 0 ? batches : fallbackBatches;
  const activeBatchObj = availableBatches.find((b) => b.id === selectedBatch);
  const currentBatchClasses = activeBatchObj?.classes || [];
  const activeClassObj = currentBatchClasses.find((c) => c.id === selectedClass);
  const activeSubjectObj = subjectsList.find((s) => s.name === selectedSubject);

  const phoneFieldLabelAr = role === 'Student' ? 'رقم الهاتف الطالب' : 'رقم الهاتف';
  const phoneFieldLabelEn = role === 'Student' ? 'Student Phone Number' : 'Phone Number';

  const clearFieldError = (field) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validateSingleField = (field, val) => {
    let msg = '';
    switch (field) {
      case 'full_name_ar':
        msg = validateArabicFullName(val, language);
        break;
      case 'full_name':
        msg = validateEnglishFullName(val, language);
        break;
      case 'email':
        msg = validateEmailAddress(val, language);
        break;
      case 'phone':
        msg = validateEgyptianPhone(val, phoneFieldLabelAr, language);
        break;
      case 'national_id':
        msg = validateEgyptianNationalId(val, language);
        break;
      case 'student_id':
        if (role === 'Student') msg = validateStudentIdFormat(val, language);
        break;
      case 'parent_name':
        if (role === 'Student' && !String(val || '').trim()) {
          msg = language === 'ar' ? 'اسم ولي الأمر مطلوب.' : 'Guardian name is required.';
        }
        break;
      case 'parent_phone':
        if (role === 'Student') msg = validateEgyptianPhone(val, 'هاتف ولي الأمر', language);
        break;
      case 'batch_id':
        if (role === 'Student' && !val) {
          msg = language === 'ar' ? 'يرجى اختيار السنة الدراسية.' : 'Please select academic year.';
        }
        break;
      case 'class_id':
        if (role === 'Student' && !val) {
          msg = language === 'ar' ? 'يرجى اختيار الفصل الدراسي.' : 'Please select class.';
        }
        break;
      case 'subject':
        if (role === 'Teacher' && !val) {
          msg = language === 'ar' ? 'يرجى اختيار المادة الدراسية.' : 'Please select teaching subject.';
        }
        break;
      case 'activation_code':
        if (!String(val || '').trim()) {
          msg = language === 'ar' ? 'كود التفعيل مطلوب.' : 'Activation code is required.';
        }
        break;
      case 'password':
        if (!val || val.length < 12 || !/[A-Z]/.test(val) || !/[a-z]/.test(val) || !/[0-9]/.test(val) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(val)) {
          msg = language === 'ar'
            ? 'كلمة المرور يجب أن لا تقل عن 12 حرفاً وتستوفي كافة شروط التعقيد.'
            : 'Password must be 12+ characters with uppercase, lowercase, number, and symbol.';
        }
        break;
      case 'confirm_password':
        if (val !== password) {
          msg = language === 'ar' ? 'تأكيد كلمة المرور غير متطابق.' : 'Passwords do not match.';
        }
        break;
      default:
        break;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (msg) next[field] = msg;
      else delete next[field];
      return next;
    });
    return msg;
  };

  const validateAllFields = () => {
    const errors = {};
    const fieldsToCheck = [
      ['full_name_ar', fullNameAr],
      ['full_name', fullName],
      ['email', email],
      ['phone', phone],
      ['national_id', nationalId],
      ['activation_code', activationCode],
      ['password', password],
      ['confirm_password', confirmPassword]
    ];

    if (role === 'Student') {
      fieldsToCheck.push(
        ['student_id', studentId],
        ['parent_name', parentName],
        ['parent_phone', parentPhone],
        ['batch_id', selectedBatch],
        ['class_id', selectedClass]
      );
    } else if (role === 'Teacher') {
      fieldsToCheck.push(['subject', selectedSubject]);
    }

    for (const [k, v] of fieldsToCheck) {
      let msg = '';
      if (k === 'full_name_ar') msg = validateArabicFullName(v, language);
      else if (k === 'full_name') msg = validateEnglishFullName(v, language);
      else if (k === 'email') msg = validateEmailAddress(v, language);
      else if (k === 'phone') msg = validateEgyptianPhone(v, phoneFieldLabelAr, language);
      else if (k === 'national_id') msg = validateEgyptianNationalId(v, language);
      else if (k === 'student_id') msg = validateStudentIdFormat(v, language);
      else if (k === 'parent_name' && !String(v || '').trim()) {
        msg = language === 'ar' ? 'اسم ولي الأمر مطلوب.' : 'Guardian name is required.';
      } else if (k === 'parent_phone') msg = validateEgyptianPhone(v, 'هاتف ولي الأمر', language);
      else if (k === 'batch_id' && !v) {
        msg = language === 'ar' ? 'يرجى اختيار السنة الدراسية.' : 'Please select academic year.';
      } else if (k === 'class_id' && !v) {
        msg = language === 'ar' ? 'يرجى اختيار الفصل الدراسي.' : 'Please select class.';
      } else if (k === 'subject' && !v) {
        msg = language === 'ar' ? 'يرجى اختيار المادة الدراسية.' : 'Please select teaching subject.';
      } else if (k === 'activation_code' && !String(v || '').trim()) {
        msg = language === 'ar' ? 'كود التفعيل مطلوب.' : 'Activation code is required.';
      } else if (k === 'password' && validCount < 5) {
        msg = language === 'ar'
          ? 'كلمة المرور يجب أن لا تقل عن 12 حرفاً وتحتوي على حرف كبير وصغير ورقم ورمز خاص.'
          : 'Password does not meet complexity requirements.';
      } else if (k === 'confirm_password' && v !== password) {
        msg = language === 'ar' ? 'تأكيد كلمة المرور غير متطابق.' : 'Passwords do not match.';
      }
      if (msg) errors[k] = msg;
    }

    setFieldErrors(errors);
    return errors;
  };

  const handleContinueFromRole = () => {
    if (!role) return;
    setError('');
    setFieldErrors({});
    if (role === 'Student' && !studentVerified) {
      setStep('student_verify');
    } else {
      setStep(2);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleVerifyStudent = async (e) => {
    e.preventDefault();
    if (verifyingStudent) return;
    setError('');
    setSuccessMsg('');

    const verifyErrs = {};
    const arErr = validateArabicFullName(fullNameAr, language);
    if (arErr) verifyErrs.full_name_ar = arErr;
    const codeErr = validateStudentIdFormat(studentId, language);
    if (codeErr) verifyErrs.student_id = codeErr;

    if (Object.keys(verifyErrs).length > 0) {
      setFieldErrors(verifyErrs);
      setError(Object.values(verifyErrs)[0]);
      triggerErrorScroll(verifyErrs, true);
      return;
    }

    setVerifyingStudent(true);
    try {
      const res = await fetch('/api/auth/verify-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name_ar: normalizeArabicName(fullNameAr),
          student_id: String(studentId).trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.verified) {
        const srvFieldErrors = data.fieldErrors || {};
        setFieldErrors(srvFieldErrors);
        setStudentVerified(false);
        setSuccessMsg('');
        setError(
          data.error ||
          'بيانات الطالب غير صحيحة أو غير مسجلة على سيستم المدرسة، يرجى مراجعة شئون الطلاب.'
        );
        triggerErrorScroll(srvFieldErrors, true);
        return;
      }

      // Auto-populate verified official identity fields from database
      setFullNameAr(data.student.full_name_ar);
      setStudentId(String(data.student.student_id));
      setStudentVerified(true);
      setFieldErrors({});
      setError('');
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setStudentVerified(false);
      setSuccessMsg('');
      setError(err.message || 'تعذر التحقق من بيانات الطالب، يرجى المحاولة مرة أخرى.');
      triggerErrorScroll({}, true);
    } finally {
      setVerifyingStudent(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setSuccessMsg('');

    const validationErrors = validateAllFields();
    if (Object.keys(validationErrors).length > 0) {
      setError(Object.values(validationErrors)[0]);
      triggerErrorScroll(validationErrors, true);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        role,
        activation_code: activationCode.trim(),
        full_name: fullName.trim().replace(/\s+/g, ' '),
        full_name_ar: fullNameAr.trim().replace(/\s+/g, ' '),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        national_id: nationalId.trim(),
        password,
        confirm_password: confirmPassword
      };

      if (role === 'Student') {
        payload.student_id = studentId.trim();
        payload.parent_name = parentName.trim();
        payload.parent_phone = parentPhone.trim();
        payload.batch_id = selectedBatch;
        payload.class_id = selectedClass;
      } else if (role === 'Teacher') {
        payload.subject = selectedSubject;
      }

      const res = await fetch('/api/auth/register-activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const srvFieldErrors = data.fieldErrors || {};
        if (data.fieldErrors) {
          setFieldErrors((prev) => ({ ...prev, ...data.fieldErrors }));
        }
        setSuccessMsg('');
        setError(data.error || 'فشل تفعيل الحساب.');
        triggerErrorScroll(srvFieldErrors, true);
        return;
      }

      try {
        localStorage.removeItem('elsewedy_token');
        sessionStorage.removeItem('elsewedy_token');
      } catch (_) {}

      const loginRedirectMsg =
        language === 'ar'
          ? (data.message || 'تم إنشاء وتفعيل الحساب بنجاح. يرجى تسجيل الدخول باستخدام بياناتك.')
          : 'Account created and activated successfully. Please sign in with your credentials.';

      setError('');
      setFieldErrors({});
      if (typeof onBackToLogin === 'function') {
        onBackToLogin(loginRedirectMsg);
      } else {
        setSuccessMsg(loginRedirectMsg);
      }
    } catch (err) {
      setSuccessMsg('');
      setError(err.message || 'حدث خطأ أثناء تفعيل الحساب.');
      triggerErrorScroll({}, true);
    } finally {
      setLoading(false);
    }
  };

  const renderFieldError = (key) => {
    if (!fieldErrors[key]) return null;
    return (
      <p id={`error-${key}`} role="alert" className="mt-1.5 text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
        <span>{fieldErrors[key]}</span>
      </p>
    );
  };

  const inputClass = (hasErr) =>
    `w-full h-11 px-3.5 rounded-xl input-futuristic text-xs sm:text-sm font-medium scroll-mt-24 ${
      hasErr
        ? '!border-red-500 focus:!ring-red-500/25'
        : ''
    }`;

  return (
    <div className="min-h-screen flex flex-col justify-between app-ambient-canvas text-[#061B3A] dark:text-white transition-colors duration-300 relative overflow-x-hidden">

      {/* Controlled Institutional Ambient Glow */}
      <div className="absolute -top-24 -right-24 w-[420px] h-[420px] bg-[#D9A441]/10 dark:bg-[#D9A441]/12 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-[380px] h-[380px] bg-[#0B2854]/8 dark:bg-[#0B2854]/30 rounded-full blur-3xl pointer-events-none" />

      {/* Royal Navy Institutional Top Header */}
      <header className="w-full bg-[#061B3A] text-white border-b-2 border-[#D9A441] shadow-md z-10">
        <nav className="w-full max-w-6xl mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-shrink-0 min-w-0">
            <BrandLogos onDarkSurface={true} compact={true} />
            <span className="hidden sm:inline text-xs font-extrabold text-white truncate">
              {language === 'ar' ? 'نظام إدارة الأذونات المدرسية' : 'School Permission System'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onBackToLogin}
              className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/40 shadow-sm whitespace-nowrap flex-shrink-0"
            >
              {isRtl ? <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D9A441]" /> : <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D9A441]" />}
              <span>{language === 'ar' ? 'تسجيل الدخول' : 'Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/40 shadow-sm whitespace-nowrap flex-shrink-0"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D9A441]" />
              <span>{language === 'ar' ? 'EN' : 'ع'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 sm:p-2 rounded-xl bg-[#0B2854] hover:bg-[#10356C] text-white border border-[#D9A441]/40 shadow-sm flex-shrink-0"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#D9A441]" /> : <Moon className="w-4 h-4 text-[#D9A441]" />}
            </button>
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-5 px-3 sm:px-6 lg:px-8 z-10">
        <div className="max-w-3xl mx-auto space-y-5 animate-enter">

          {error && (
            <div
              id="error-alert"
              ref={generalErrorRef}
              tabIndex={-1}
              role="alert"
              className="scroll-mt-24 p-4 rounded-2xl bg-red-500/12 border border-red-500/40 text-red-700 dark:text-red-300 text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm focus:outline-none"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* PAGE 1: ROLE SELECTION PAGE */}
          {step === 1 && (
            <div className="glass-panel glass-panel-glow rounded-3xl overflow-hidden">
              <div className="bg-[#061B3A] px-6 py-5 border-b-2 border-[#D9A441] text-center space-y-1">
                <h1 className="text-lg sm:text-xl font-extrabold text-white">
                  {language === 'ar' ? 'تفعيل حساب جديد' : 'Create & Activate Account'}
                </h1>
                <p className="text-xs font-semibold text-[#D9A441]">
                  {language === 'ar' ? 'اختر الدور الخاص بك للمتابعة' : 'Select your role to continue'}
                </p>
              </div>
              <div className="p-5 sm:p-8 space-y-6">

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {rolesList.map((r) => {
                    const Icon = r.icon;
                    const isSelected = role === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          if (r.id !== role) {
                            setStudentVerified(false);
                          }
                          setRole(r.id);
                        }}
                        className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-[#D9A441] bg-[#061B3A] text-white shadow-[0_8px_22px_rgba(6,27,58,0.28)]'
                            : 'border-[#061B3A]/15 dark:border-[#D9A441]/25 bg-[#F5F7FB] dark:bg-[#0B2854] hover:border-[#D9A441]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-xl ${isSelected ? 'bg-[#D9A441] text-[#061B3A]' : 'bg-white dark:bg-[#061B3A] text-[#0B2854] dark:text-[#D9A441] border border-[#061B3A]/12 dark:border-[#D9A441]/30'}`}>
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className={`text-sm font-bold ${isSelected ? 'text-white' : 'text-[#061B3A] dark:text-white'}`}>
                            {language === 'ar' ? r.labelAr : r.labelEn}
                          </span>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-[#D9A441] flex-shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={!role}
                    onClick={handleContinueFromRole}
                    className="w-full h-12 rounded-2xl btn-theme-primary font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span>{language === 'ar' ? 'التالي' : 'Continue'}</span>
                    {isRtl ? <ArrowLeft className="w-4 h-4 text-[#D9A441] dark:text-[#061B3A]" /> : <ArrowRight className="w-4 h-4 text-[#D9A441] dark:text-[#061B3A]" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 1.5 (STUDENT ONLY): OFFICIAL DATABASE VERIFICATION */}
          {step === 'student_verify' && role === 'Student' && (
            <form
              onSubmit={handleVerifyStudent}
              noValidate
              autoComplete="off"
              className="glass-panel glass-panel-glow rounded-3xl overflow-hidden"
            >
              <div className="gold-divider" />
              <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#061B3A]/10 dark:border-[#D9A441]/25">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#061B3A] text-[#D9A441] text-xs font-extrabold border border-[#D9A441]/50 shadow-sm">
                  <GraduationCap className="w-4 h-4" />
                  <span>{language === 'ar' ? 'طالب' : 'Student'}</span>
                </span>
                <div className="flex items-center gap-3">
                  {role === 'Student' && studentVerified && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentVerified(false);
                        setStep('student_verify');
                        setError('');
                        setFieldErrors({});
                      }}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{language === 'ar' ? 'تعديل بيانات التحقق' : 'Edit Verification'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setError('');
                      setFieldErrors({});
                    }}
                    className="text-xs font-bold text-slate-500 dark:text-[#EAF1FA]/80 hover:text-[#061B3A] dark:hover:text-[#D9A441] transition-colors flex items-center gap-1"
                  >
                    {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                    <span>{language === 'ar' ? 'تغيير الدور' : 'Change Role'}</span>
                  </button>
                </div>
              </div>

              {role === 'Student' && studentVerified && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>
                    {language === 'ar'
                      ? 'تم تأكيد قيد الطالب رسمياً من سجلات شئون الطلاب. يرجى استكمال باقي بيانات إنشاء الحساب.'
                      : 'Student official record verified by Student Affairs. Please complete your registration details.'}
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#10172A] dark:text-white">
                  {language === 'ar' ? 'التحقق من السجل الرسمي للطالب' : 'Official Student Record Verification'}
                </h2>
                <p className="text-xs sm:text-sm font-medium text-[#64748B] dark:text-[#929BAD]">
                  {language === 'ar'
                    ? 'يرجى إدخال اسم الطالب باللغة العربية وكود الطالب المكوّن من 6 أرقام كما هو مسجل لدى شئون الطلاب للمتابعة.'
                    : 'Enter your official Arabic name and 6-digit Student Code registered by Student Affairs to continue.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="verify-student-name-ar" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                    {language === 'ar' ? 'اسم الطالب باللغة العربية' : 'Student Arabic Full Name'} <span className="text-[#FF152D]">*</span>
                  </label>
                  <input
                    id="verify-student-name-ar"
                    type="text"
                    value={fullNameAr}
                    onChange={(e) => {
                      setFullNameAr(e.target.value);
                      setStudentVerified(false);
                      clearFieldError('full_name_ar');
                      if (error) setError('');
                    }}
                    placeholder="الاسم الكامل باللغة العربية"
                    className={inputClass(fieldErrors.full_name_ar)}
                  />
                  {renderFieldError('full_name_ar')}
                </div>

                <div>
                  <label htmlFor="verify-student-code" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                    {language === 'ar' ? 'كود الطالب' : 'Student Code'} <span className="text-[#FF152D]">*</span>
                  </label>
                  <input
                    id="verify-student-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    dir="ltr"
                    value={studentId}
                    onChange={(e) => {
                      setStudentId(e.target.value);
                      setStudentVerified(false);
                      clearFieldError('student_id');
                      if (error) setError('');
                    }}
                    placeholder={language === 'ar' ? 'كود الطالب من 6 أرقام (مثال: 001234)' : '6-digit code (e.g. 001234)'}
                    className={`${inputClass(fieldErrors.student_id)} font-mono placeholder:font-sans placeholder:tracking-normal`}
                  />
                  {renderFieldError('student_id')}
                </div>
              </div>

              <button
                type="submit"
                disabled={verifyingStudent}
                className="w-full h-12 rounded-2xl btn-theme-primary font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {verifyingStudent ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{language === 'ar' ? 'جاري التحقق من بيانات الطالب...' : 'Verifying Student Record...'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{language === 'ar' ? 'التحقق والمتابعة' : 'Verify & Continue'}</span>
                  </>
                )}
              </button>
              </div>
            </form>
          )}

          {/* PAGE 2: PERSONAL INFO, ACTIVATION CODE & PASSWORD SETUP */}
          {step === 2 && (
            <form onSubmit={handleSubmit} noValidate autoComplete="off" className="glass-panel glass-panel-glow rounded-3xl overflow-hidden">
              <div className="gold-divider" />
              <div className="p-6 sm:p-8 space-y-7">

              {/* Top Role Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#061B3A]/10 dark:border-[#D9A441]/25">
                <div className="flex items-center gap-2.5">
                  {selectedRoleObj && (
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#061B3A] text-[#D9A441] text-xs font-extrabold border border-[#D9A441]/55 shadow-sm">
                      <selectedRoleObj.icon className="w-4 h-4" />
                      <span>{language === 'ar' ? selectedRoleObj.labelAr : selectedRoleObj.labelEn}</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {role === 'Student' && studentVerified && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentVerified(false);
                        setStep('student_verify');
                        setError('');
                        setFieldErrors({});
                      }}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{language === 'ar' ? 'تعديل بيانات التحقق' : 'Edit Verification'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setError('');
                      setFieldErrors({});
                    }}
                    className="text-xs font-bold text-slate-500 dark:text-[#EAF1FA]/80 hover:text-[#061B3A] dark:hover:text-[#D9A441] transition-colors flex items-center gap-1"
                  >
                    {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                    <span>{language === 'ar' ? 'تغيير الدور' : 'Change Role'}</span>
                  </button>
                </div>
              </div>

              {role === 'Student' && studentVerified && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>
                    {language === 'ar'
                      ? 'تم تأكيد قيد الطالب رسمياً من سجلات شئون الطلاب. يرجى استكمال باقي بيانات إنشاء الحساب.'
                      : 'Student official record verified by Student Affairs. Please complete your registration details.'}
                  </span>
                </div>
              )}

              {/* SECTION: البيانات الشخصية (Exact Required Title, No Number 2) */}
              <div className="space-y-4">
                <h2 className="text-base font-extrabold text-[#10172A] dark:text-white">
                  {language === 'ar' ? 'البيانات الشخصية' : 'Personal Information'}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Arabic Full Name */}
                  <div>
                    <label htmlFor="signup-name-ar" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                      {language === 'ar' ? 'الاسم بالكامل (بالعربية)' : 'Full Name (Arabic)'} <span className="text-[#FF152D]">*</span>
                    </label>
                    <input
                      id="signup-name-ar"
                      type="text"
                      readOnly={role === 'Student' && studentVerified}
                      value={fullNameAr}
                      onChange={(e) => {
                        if (role === 'Student' && studentVerified) return;
                        setFullNameAr(e.target.value);
                        clearFieldError('full_name_ar');
                      }}
                      onBlur={() => validateSingleField('full_name_ar', fullNameAr)}
                      placeholder={language === 'ar' ? 'الاسم بالكامل بالعربية' : 'Full Name in Arabic'}
                      className={`${inputClass(fieldErrors.full_name_ar)} ${
                        role === 'Student' && studentVerified
                          ? 'opacity-85 cursor-not-allowed bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-500/40'
                          : ''
                      }`}
                    />
                    {renderFieldError('full_name_ar')}
                  </div>

                  {/* English Full Name */}
                  <div>
                    <label htmlFor="signup-name-en" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                      {language === 'ar' ? 'الاسم بالكامل (بالإنجليزية)' : 'Full Name (English)'} <span className="text-[#FF152D]">*</span>
                    </label>
                    <input
                      id="signup-name-en"
                      type="text"
                      dir="ltr"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        clearFieldError('full_name');
                      }}
                      onBlur={() => validateSingleField('full_name', fullName)}
                      placeholder="Full Name in English"
                      className={inputClass(fieldErrors.full_name)}
                    />
                    {renderFieldError('full_name')}
                  </div>

                  {/* البريد الإلكتروني */}
                  <div>
                    <label htmlFor="signup-email" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                      {language === 'ar' ? 'البريد الإلكتروني' : 'Email Address'} <span className="text-[#FF152D]">*</span>
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError('email');
                      }}
                      onBlur={() => validateSingleField('email', email)}
                      placeholder="name@example.com"
                      className={inputClass(fieldErrors.email)}
                    />
                    {renderFieldError('email')}
                  </div>

                  {/* رقم الهاتف الطالب / رقم الهاتف */}
                  <div>
                    <label htmlFor="signup-phone" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                      {language === 'ar' ? phoneFieldLabelAr : phoneFieldLabelEn} <span className="text-[#FF152D]">*</span>
                    </label>
                    <input
                      id="signup-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={11}
                      dir="ltr"
                      value={phone}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 11);
                        setPhone(val);
                        clearFieldError('phone');
                      }}
                      onBlur={() => validateSingleField('phone', phone)}
                      placeholder="01XXXXXXXXX"
                      className={inputClass(fieldErrors.phone)}
                    />
                    {renderFieldError('phone')}
                  </div>

                  {/* الرقم القومي */}
                  <div className={role !== 'Student' && role !== 'Teacher' ? 'sm:col-span-2' : ''}>
                    <label htmlFor="signup-national-id" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                      {language === 'ar' ? 'الرقم القومي' : 'National ID'} <span className="text-[#FF152D]">*</span>
                    </label>
                    <input
                      id="signup-national-id"
                      type="text"
                      inputMode="numeric"
                      maxLength={14}
                      dir="ltr"
                      value={nationalId}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 14);
                        setNationalId(val);
                        clearFieldError('national_id');
                      }}
                      onBlur={() => validateSingleField('national_id', nationalId)}
                      placeholder={language === 'ar' ? '14 رقماً' : '14 digits'}
                      className={inputClass(fieldErrors.national_id)}
                    />
                    {renderFieldError('national_id')}
                  </div>

                  {/* Student-only Fields */}
                  {role === 'Student' && (
                    <>
                      {/* كود الطالب */}
                      <div>
                        <label htmlFor="signup-student-id" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                          {language === 'ar' ? 'كود الطالب' : 'Student Code'} <span className="text-[#FF152D]">*</span>
                        </label>
                        <input
                          id="signup-student-id"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          dir="ltr"
                          readOnly={studentVerified}
                          value={studentId}
                          onChange={(e) => {
                            if (studentVerified) return;
                            const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
                            setStudentId(val);
                            clearFieldError('student_id');
                          }}
                          onBlur={() => validateSingleField('student_id', studentId)}
                          placeholder={language === 'ar' ? '6 أرقام' : '6 digits'}
                          className={`${inputClass(fieldErrors.student_id)} font-mono ${
                            studentVerified
                              ? 'opacity-85 cursor-not-allowed bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-500/40'
                              : ''
                          }`}
                        />
                        {renderFieldError('student_id')}
                      </div>

                      {/* اسم ولي الأمر */}
                      <div>
                        <label htmlFor="signup-parent-name" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                          {language === 'ar' ? 'اسم ولي الأمر' : 'Guardian Name'} <span className="text-[#FF152D]">*</span>
                        </label>
                        <input
                          id="signup-parent-name"
                          type="text"
                          value={parentName}
                          onChange={(e) => {
                            setParentName(e.target.value);
                            clearFieldError('parent_name');
                          }}
                          onBlur={() => validateSingleField('parent_name', parentName)}
                          placeholder={language === 'ar' ? 'اسم ولي الأمر الكامل' : 'Guardian Full Name'}
                          className={inputClass(fieldErrors.parent_name)}
                        />
                        {renderFieldError('parent_name')}
                      </div>

                      {/* هاتف ولي الأمر */}
                      <div>
                        <label htmlFor="signup-parent-phone" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                          {language === 'ar' ? 'هاتف ولي الأمر' : 'Guardian Phone'} <span className="text-[#FF152D]">*</span>
                        </label>
                        <input
                          id="signup-parent-phone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={11}
                          dir="ltr"
                          value={parentPhone}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 11);
                            setParentPhone(val);
                            clearFieldError('parent_phone');
                          }}
                          onBlur={() => validateSingleField('parent_phone', parentPhone)}
                          placeholder="01XXXXXXXXX"
                          className={inputClass(fieldErrors.parent_phone)}
                        />
                        {renderFieldError('parent_phone')}
                      </div>

                      {/* السنة الدراسية */}
                      <div>
                        <label htmlFor="signup-batch" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                          {language === 'ar' ? 'السنة الدراسية' : 'Academic Year'} <span className="text-[#FF152D]">*</span>
                        </label>
                        <select
                          id="signup-batch"
                          value={selectedBatch}
                          onChange={(e) => {
                            setSelectedBatch(e.target.value);
                            setSelectedClass('');
                            clearFieldError('batch_id');
                            clearFieldError('class_id');
                          }}
                          onBlur={() => validateSingleField('batch_id', selectedBatch)}
                          className={inputClass(fieldErrors.batch_id)}
                        >
                          <option value="">{language === 'ar' ? '-- اختر السنة الدراسية --' : '-- Select Academic Year --'}</option>
                          {availableBatches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {language === 'ar' ? b.name_ar : b.name}
                            </option>
                          ))}
                        </select>
                        {renderFieldError('batch_id')}
                      </div>

                      {/* الفصل الدراسي */}
                      <div>
                        <label htmlFor="signup-class" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                          {language === 'ar' ? 'الفصل الدراسي' : 'Class'} <span className="text-[#FF152D]">*</span>
                        </label>
                        <select
                          id="signup-class"
                          value={selectedClass}
                          disabled={!selectedBatch}
                          onChange={(e) => {
                            setSelectedClass(e.target.value);
                            clearFieldError('class_id');
                          }}
                          onBlur={() => validateSingleField('class_id', selectedClass)}
                          className={`${inputClass(fieldErrors.class_id)} disabled:opacity-50`}
                        >
                          <option value="">{language === 'ar' ? '-- اختر الفصل الدراسي --' : '-- Select Class --'}</option>
                          {currentBatchClasses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {language === 'ar' ? c.name_ar : `Class ${c.code}`}
                            </option>
                          ))}
                        </select>
                        {renderFieldError('class_id')}
                      </div>
                    </>
                  )}

                  {/* Teacher Subject Field (Teacher — No Academic Year / Class) */}
                  {role === 'Teacher' && (
                    <div>
                      <label htmlFor="signup-subject" className="block text-xs font-bold text-[#10172A] dark:text-[#C7CAD4] mb-1.5">
                        {language === 'ar' ? 'المادة الدراسية' : 'Subject'} <span className="text-[#FF152D]">*</span>
                      </label>
                      <select
                        id="signup-subject"
                        value={selectedSubject}
                        onChange={(e) => {
                          setSelectedSubject(e.target.value);
                          clearFieldError('subject');
                        }}
                        onBlur={() => validateSingleField('subject', selectedSubject)}
                        className={inputClass(fieldErrors.subject)}
                      >
                        <option value="">{language === 'ar' ? '-- اختر المادة الدراسية --' : '-- Select Subject --'}</option>
                        {subjectsList.map((s) => (
                          <option key={s.id} value={s.name}>
                            {language === 'ar' ? s.name_ar : s.name}
                          </option>
                        ))}
                      </select>
                      {(selectedSubject === 'Arabic & Religion' || selectedSubject === 'Arabic') && (
                        <p className="mt-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {language === 'ar'
                            ? 'يشمل تدريس اللغة العربية والتربية الدينية معاً'
                            : 'Includes both Arabic Language and Religion'}
                        </p>
                      )}
                      {renderFieldError('subject')}
                    </div>
                  )}
                </div>
              </div>

              {/* ACTIVATION CODE CARD */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[#EAF1FA] dark:bg-[#061B3A]/85 border border-[#D9A441]/55 shadow-sm space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#061B3A] dark:bg-[#0B2854] border border-[#D9A441]/55 text-[#D9A441] shadow-sm">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <label htmlFor="signup-activation-code" className="text-sm font-extrabold text-[#061B3A] dark:text-white">
                    كود التفعيل
                  </label>
                </div>

                <div className="relative">
                  <input
                    id="signup-activation-code"
                    type={showActivationCode ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    value={activationCode}
                    onChange={(e) => {
                      setActivationCode(e.target.value);
                      clearFieldError('activation_code');
                    }}
                    onBlur={() => validateSingleField('activation_code', activationCode)}
                    placeholder={language === 'ar' ? 'أدخل كود التفعيل' : 'Enter activation code'}
                    className={`w-full h-12 px-4 pl-11 rounded-xl input-futuristic text-sm font-bold tracking-wide ${
                      fieldErrors.activation_code
                        ? '!border-red-500 focus:!ring-red-500/25'
                        : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowActivationCode(!showActivationCode)}
                    className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 px-3.5 flex items-center text-slate-400 hover:text-[#061B3A] dark:hover:text-[#D9A441]"
                  >
                    {showActivationCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {renderFieldError('activation_code')}
              </div>

              {/* SECTION: إنشاء كلمة المرور الشخصية */}
              <div className="space-y-4">
                <h2 className="text-base font-extrabold text-[#061B3A] dark:text-white">
                  {language === 'ar' ? 'إنشاء كلمة المرور الشخصية' : 'Create Personal Password'}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="signup-password" className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1.5">
                      {language === 'ar' ? 'كلمة المرور' : 'Password'} <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 right-0 rtl:right-0 ltr:right-auto ltr:left-0 pr-3.5 rtl:pr-3.5 ltr:pr-0 ltr:pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError('password');
                        }}
                        onBlur={() => validateSingleField('password', password)}
                        placeholder="••••••••••••"
                        className={`${inputClass(fieldErrors.password)} pr-10 pl-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 px-3 flex items-center text-slate-400 hover:text-[#D9A441]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {renderFieldError('password')}
                  </div>

                  <div>
                    <label htmlFor="signup-confirm-password" className="block text-xs font-bold text-[#061B3A] dark:text-[#EAF1FA] mb-1.5">
                      {language === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm Password'} <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 right-0 rtl:right-0 ltr:right-auto ltr:left-0 pr-3.5 rtl:pr-3.5 ltr:pr-0 ltr:pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="signup-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        dir="ltr"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          clearFieldError('confirm_password');
                        }}
                        onBlur={() => validateSingleField('confirm_password', confirmPassword)}
                        placeholder="••••••••••••"
                        className={`${inputClass(fieldErrors.confirm_password)} pr-10 pl-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute inset-y-0 left-0 rtl:left-0 ltr:left-auto ltr:right-0 px-3 flex items-center text-slate-400 hover:text-[#D9A441]"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {renderFieldError('confirm_password')}
                  </div>
                </div>

                {/* Password Strength Indicator */}
                <div className="p-4 rounded-2xl bg-[#F5F7FB] dark:bg-[#061B3A] border border-[#061B3A]/10 dark:border-[#D9A441]/25 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-600 dark:text-[#EAF1FA]/80">
                      {language === 'ar' ? 'قوة كلمة المرور' : 'Password Strength'}
                    </span>
                    <span className={validCount === 5 ? 'text-emerald-500' : validCount >= 3 ? 'text-[#D9A441]' : 'text-red-500'}>
                      {validCount}/5
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${strengthPercent}%` }}
                      className={`h-full transition-all duration-300 ${
                        validCount === 5 ? 'bg-emerald-500' : validCount >= 3 ? 'bg-[#D9A441]' : 'bg-red-500'
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className={`flex items-center gap-1.5 ${hasMinLength ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                      <Check className={`w-3.5 h-3.5 ${hasMinLength ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{language === 'ar' ? '12 حرفاً على الأقل' : '12+ characters'}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasUpper ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                      <Check className={`w-3.5 h-3.5 ${hasUpper ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{language === 'ar' ? 'حرف كبير (A-Z)' : 'Uppercase (A-Z)'}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasLower ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                      <Check className={`w-3.5 h-3.5 ${hasLower ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{language === 'ar' ? 'حرف صغير (a-z)' : 'Lowercase (a-z)'}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasNumber ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                      <Check className={`w-3.5 h-3.5 ${hasNumber ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{language === 'ar' ? 'رقم (0-9)' : 'Number (0-9)'}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasSpecial ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                      <Check className={`w-3.5 h-3.5 ${hasSpecial ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{language === 'ar' ? 'رمز خاص (!@#$)' : 'Symbol (!@#$)'}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${isMatch ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}`}>
                      <Check className={`w-3.5 h-3.5 ${isMatch ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{language === 'ar' ? 'تطابق كلمة المرور' : 'Passwords match'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Registration Summary Card */}
              <div className="p-4 rounded-2xl bg-[#EAF1FA] dark:bg-[#061B3A] border border-[#061B3A]/10 dark:border-[#D9A441]/30 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-[#061B3A] dark:text-white">
                  <ClipboardList className="w-4 h-4 text-[#D9A441]" />
                  <span>{language === 'ar' ? 'ملخص التسجيل' : 'Registration Summary'}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[11px]">
                  <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'الدور: ' : 'Role: '}</span><span className="font-bold">{selectedRoleObj ? (language === 'ar' ? selectedRoleObj.labelAr : selectedRoleObj.labelEn) : '—'}</span></div>
                  <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'البريد الإلكتروني: ' : 'Email: '}</span><span className="font-mono font-semibold">{email || '—'}</span></div>
                  <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? `${phoneFieldLabelAr}: ` : `${phoneFieldLabelEn}: `}</span><span className="font-mono font-semibold">{phone || '—'}</span></div>
                  <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'الرقم القومي: ' : 'National ID: '}</span><span className="font-mono font-semibold">{nationalId || '—'}</span></div>
                  {role === 'Student' && (
                    <>
                      <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'كود الطالب: ' : 'Student ID: '}</span><span className="font-mono font-bold text-[#0B2854] dark:text-[#D9A441]">{studentId || '—'}</span></div>
                      <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'هاتف ولي الأمر: ' : 'Guardian Phone: '}</span><span className="font-mono font-semibold">{parentPhone || '—'}</span></div>
                      <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'السنة الدراسية: ' : 'Academic Year: '}</span><span className="font-bold">{activeBatchObj ? (language === 'ar' ? activeBatchObj.name_ar : activeBatchObj.name) : '—'}</span></div>
                      <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'الفصل الدراسي: ' : 'Class: '}</span><span className="font-bold">{activeClassObj ? (language === 'ar' ? activeClassObj.name_ar : activeClassObj.code) : '—'}</span></div>
                    </>
                  )}
                  {(role === 'Class Teacher' || role === 'Teacher') && (
                    <div><span className="text-slate-500 dark:text-[#EAF1FA]/70">{language === 'ar' ? 'المادة الدراسية: ' : 'Subject: '}</span><span className="font-bold">{activeSubjectObj ? (language === 'ar' ? activeSubjectObj.name_ar : activeSubjectObj.name) : '—'}</span></div>
                  )}
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-2xl btn-theme-primary font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#D9A441] dark:text-[#061B3A]" />
                )}
                <span>{language === 'ar' ? 'تفعيل الحساب' : 'Activate Account'}</span>
              </button>
              </div>
            </form>
          )}
        </div>
      </main>

      <footer className="w-full text-center py-4 text-xs text-slate-500 dark:text-[#EAF1FA]/70 border-t border-[#061B3A]/10 dark:border-[#D9A441]/25 z-10">
        <p>© 2026 {language === 'ar' ? 'مدرسة السويدي الدولية للتكنولوجيا التطبيقية والبرمجيات' : 'El Sewedy International School'}</p>
      </footer>
    </div>
  );
}
