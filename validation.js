// Shared validation helpers for Registration & Authentication

const VALID_EGYPTIAN_GOVERNORATES = new Set([
  '01', '02', '03', '04',
  '11', '12', '13', '14', '15', '16', '17', '18', '19',
  '21', '22', '23', '24', '25', '26', '27', '28', '29',
  '31', '32', '33', '34', '35',
  '88'
]);

export function validateArabicFullName(value, language = 'ar') {
  const clean = (value || '').trim().replace(/\s+/g, ' ');
  if (!clean) {
    return language === 'ar' ? 'الاسم بالكامل (بالعربية) مطلوب.' : 'Arabic full name is required.';
  }
  if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(clean)) {
    return language === 'ar' ? 'يجب ألا يحتوي الاسم بالعربية على أرقام.' : 'Arabic name must not contain numbers.';
  }
  if (/[A-Za-z]/.test(clean)) {
    return language === 'ar' ? 'يجب إدخال الاسم بحروف عربية فقط دون حروف إنجليزية.' : 'Arabic name must contain Arabic letters only.';
  }
  if (!/^[\u0621-\u064A\u0671]+(?:\s+[\u0621-\u064A\u0671]+)*$/.test(clean)) {
    return language === 'ar' ? 'يرجى إدخال اسم صحيح بحروف عربية فقط دون رموز.' : 'Please enter a valid Arabic name without symbols.';
  }
  if (clean.replace(/\s+/g, '').length < 3) {
    return language === 'ar' ? 'يرجى إدخال الاسم بالكامل بشكل صحيح.' : 'Please enter full Arabic name.';
  }
  return '';
}

export function validateEnglishFullName(value, language = 'ar') {
  const clean = (value || '').trim().replace(/\s+/g, ' ');
  if (!clean) {
    return language === 'ar' ? 'الاسم بالكامل (بالإنجليزية) مطلوب.' : 'English full name is required.';
  }
  if (/[0-9]/.test(clean)) {
    return language === 'ar' ? 'يجب ألا يحتوي الاسم بالإنجليزية على أرقام.' : 'English name must not contain numbers.';
  }
  if (/[\u0600-\u06FF]/.test(clean)) {
    return language === 'ar' ? 'يجب إدخال الاسم بحروف إنجليزية فقط دون حروف عربية.' : 'English name must contain English letters only.';
  }
  if (!/^[A-Za-z]+(?:\s+[A-Za-z]+)*$/.test(clean)) {
    return language === 'ar' ? 'يرجى إدخال اسم صحيح بحروف إنجليزية فقط دون رموز.' : 'Please enter a valid English name without symbols.';
  }
  if (clean.replace(/\s+/g, '').length < 3) {
    return language === 'ar' ? 'يرجى إدخال الاسم بالإنجليزية بشكل صحيح.' : 'Please enter full English name.';
  }
  return '';
}

export function validateEgyptianPhone(value, fieldLabelAr = 'رقم الهاتف', language = 'ar') {
  const clean = (value || '').trim();
  if (!clean) {
    return language === 'ar' ? `${fieldLabelAr} مطلوب.` : 'Phone number is required.';
  }
  if (!/^[0-9]+$/.test(clean)) {
    return language === 'ar' ? `${fieldLabelAr} يجب أن يحتوي على أرقام فقط دون حروف أو رموز.` : 'Phone number must contain digits only.';
  }
  if (clean.length !== 11) {
    return language === 'ar' ? `${fieldLabelAr} يجب أن يتكون من 11 رقماً بالضبط.` : 'Phone number must be exactly 11 digits.';
  }
  if (!/^01[0125][0-9]{8}$/.test(clean)) {
    return language === 'ar' ? `${fieldLabelAr} يجب أن يبدأ بـ 010 أو 011 أو 012 أو 015.` : 'Egyptian mobile number must start with 010, 011, 012, or 015.';
  }
  return '';
}

export function validateEgyptianNationalId(value, language = 'ar') {
  const clean = (value || '').trim();
  if (!clean) {
    return language === 'ar' ? 'الرقم القومي مطلوب.' : 'National ID is required.';
  }
  if (!/^[0-9]+$/.test(clean)) {
    return language === 'ar' ? 'الرقم القومي يجب أن يحتوي على أرقام فقط.' : 'National ID must contain numbers only.';
  }
  if (clean.length !== 14) {
    return language === 'ar' ? 'الرقم القومي يجب أن يتكون من 14 رقماً بالضبط.' : 'National ID must be exactly 14 digits.';
  }

  const centuryDigit = clean[0];
  if (centuryDigit !== '2' && centuryDigit !== '3') {
    return language === 'ar' ? 'صيغة الرقم القومي المصري غير صحيحة (رقم القرن).' : 'Invalid Egyptian National ID century digit.';
  }

  const yearPrefix = centuryDigit === '2' ? 1900 : 2000;
  const year = yearPrefix + parseInt(clean.slice(1, 3), 10);
  const month = parseInt(clean.slice(3, 5), 10);
  const day = parseInt(clean.slice(5, 7), 10);
  const govCode = clean.slice(7, 9);

  if (month < 1 || month > 12) {
    return language === 'ar' ? 'الرقم القومي يحتوي على شهر ميلاد غير صحيح.' : 'Invalid birth month in National ID.';
  }

  const maxDaysInMonth = new Date(year, month, 0).getDate();
  if (day < 1 || day > maxDaysInMonth) {
    return language === 'ar' ? 'الرقم القومي يحتوي على يوم ميلاد غير صحيح.' : 'Invalid birth day in National ID.';
  }

  const birthDate = new Date(year, month - 1, day);
  if (birthDate > new Date()) {
    return language === 'ar' ? 'تاريخ الميلاد في الرقم القومي غير صحيح.' : 'Invalid future birth date in National ID.';
  }

  if (!VALID_EGYPTIAN_GOVERNORATES.has(govCode)) {
    return language === 'ar' ? 'كود المحافظة في الرقم القومي المصري غير صحيح.' : 'Invalid Egyptian governorate code in National ID.';
  }

  return '';
}

export function validateEmailAddress(value, language = 'ar') {
  const clean = (value || '').trim();
  if (!clean) {
    return language === 'ar' ? 'البريد الإلكتروني مطلوب.' : 'Email address is required.';
  }
  if (/\s/.test(clean) || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(clean)) {
    return language === 'ar' ? 'صيغة البريد الإلكتروني غير صحيحة.' : 'Invalid email address format.';
  }
  return '';
}

export function normalizeArabicName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

export function validateStudentIdFormat(value, language = 'ar') {
  const raw = value === null || value === undefined ? '' : String(value);
  const clean = raw.trim();
  if (!clean) {
    return language === 'ar' ? 'كود الطالب مطلوب.' : 'Student code is required.';
  }
  if (!/^[0-9]+$/.test(clean)) {
    return language === 'ar'
      ? 'كود الطالب يجب أن يتكون من أرقام إنجليزية فقط.'
      : 'Student code must contain numeric digits only.';
  }
  if (clean.length !== 6) {
    return language === 'ar'
      ? 'كود الطالب يجب أن يتكون من 6 أرقام بالضبط.'
      : 'Student code must consist of exactly 6 digits.';
  }
  return '';
}
