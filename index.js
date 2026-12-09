import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import multer from 'multer';
import { getSchoolActivationCode } from './env.js';
import { db, initDatabase } from './db.js';
import { findScheduledEmployees } from './utils/scheduleMatcher.js';
import { createTargetedNotification, getActiveUserIdsByRoles } from './utils/notifications.js';
import { registerSuperAdminRoutes } from './routes/superAdminRoutes.js';
import { registerEmployeePermissionRoutes } from './routes/employeePermissionRoutes.js';
import { registerActivityPermissionRoutes } from './routes/activityPermissionRoutes.js';
import { registerScheduleRoutes } from './routes/scheduleRoutes.js';
import { registerActivityRotationRoutes } from './routes/activityRotationRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize DB schema & seed data
initDatabase();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'elsewedy_ultra_secure_jwt_token_2026_school_auth';

// Ensure uploads directory exists
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Multer storage configuration for supporting images & documents
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'doc-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB per file
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('الملفات المسموح برفعها هي: JPG, JPEG, PNG, WEBP, PDF فقط'));
    }
  }
});

app.disable('x-powered-by');
app.use(cors());
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-XSS-Protection', '0');
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve built frontend bundle (dist/) and static public folder
const DIST_DIR = path.join(__dirname, '..', 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  }));
}
app.use(express.static(path.join(__dirname, '..', 'public')));

// Serve uploaded supporting files strictly to authorized authenticated users
app.get('/api/uploads/:filename', authenticateToken, (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || safeName !== req.params.filename || !/^doc-[A-Za-z0-9._-]+$/.test(safeName)) {
    return res.status(400).json({ error: 'Invalid attachment filename.' });
  }

  const targetUrl = `/api/uploads/${safeName}`;
  const role = req.user.role;

  if (role === 'Security Team') {
    return res.status(403).json({ error: 'Access denied: Security Team cannot view supporting attachments.' });
  }

  if (!['Super Admin', 'School Principal', 'Human Resources', 'Student Affairs', 'Social Worker', 'Psychological Specialist'].includes(role)) {
    const requests = db.prepare(`
      SELECT pr.class_id, s.user_id as student_user_id, pr.supporting_documents
      FROM permission_requests pr
      JOIN students s ON pr.student_id = s.id
      WHERE pr.supporting_documents LIKE ?
    `).all(`%${safeName}%`);

    const activities = db.prepare(`
      SELECT employee_user_id, supporting_documents
      FROM official_activity_permissions
      WHERE supporting_documents LIKE ?
    `).all(`%${safeName}%`);

    const matching = requests.filter((r) => {
      try {
        const docs = JSON.parse(r.supporting_documents || '[]');
        return Array.isArray(docs) && docs.some((d) => d && (d.filename === safeName || d.url === targetUrl));
      } catch (_) {
        return false;
      }
    });

    const matchingActivity = activities.some((a) => {
      try {
        const docs = JSON.parse(a.supporting_documents || '[]');
        return a.employee_user_id === req.user.id && Array.isArray(docs) && docs.some((d) => d && (d.filename === safeName || d.url === targetUrl));
      } catch (_) {
        return false;
      }
    });

    if (role === 'Student') {
      if (!matching.some((r) => r.student_user_id === req.user.id)) {
        return res.status(403).json({ error: 'Access denied: Students can only access files from their own requests.' });
      }
    } else if (role === 'Class Teacher' || role === 'Class Engineers' || role === 'Teacher') {
      const assignedIds = getUserAssignedClasses(req.user).map((c) => c.id);
      if (!matchingActivity && (assignedIds.length === 0 || !matching.some((r) => assignedIds.includes(r.class_id)))) {
        return res.status(403).json({ error: 'Access denied: You are not authorized to view this attachment.' });
      }
    } else {
      return res.status(403).json({ error: 'Access denied.' });
    }
  }

  const resolvedUploadsDir = path.resolve(UPLOADS_DIR);
  const filePath = path.resolve(resolvedUploadsDir, safeName);
  if (!filePath.startsWith(resolvedUploadsDir + path.sep) || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Attachment file not found.' });
  }

  return res.sendFile(filePath);
});

// Serve Vite build distribution if present
app.use(express.static(path.join(__dirname, '..', 'dist')));

// Helper: JWT authentication middleware (verifies live DB user status and authoritative role)
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const headerToken = authHeader && authHeader.split(' ')[1];
  const queryToken = req.path.startsWith('/api/uploads/') && typeof req.query?.token === 'string'
    ? req.query.token
    : null;
  const token = headerToken || queryToken;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err || !decoded?.id) {
      return res.status(403).json({ error: 'Invalid or expired session token' });
    }

    const dbUser = db.prepare(`
      SELECT id, username, full_name, full_name_ar, email, phone, national_id, subject, department, role, account_status, requires_initial_setup,
             COALESCE(must_change_password, 0) AS must_change_password,
             COALESCE(token_version, 0) AS token_version
      FROM users
      WHERE id = ?
    `).get(decoded.id);

    if (
      !dbUser ||
      dbUser.requires_initial_setup === 1 ||
      (dbUser.account_status && dbUser.account_status !== 'active') ||
      dbUser.role === 'Class Leader' ||
      dbUser.role === 'Other Teachers'
    ) {
      return res.status(403).json({ error: 'Account is inactive or not authorized' });
    }

    if ((decoded.token_version ?? 0) !== dbUser.token_version) {
      return res.status(401).json({ error: 'انتهت صلاحية الجلسة بعد تحديث بيانات الأمان. يرجى تسجيل الدخول مجدداً.', code: 'SESSION_INVALIDATED' });
    }

    const ALLOWED_WHEN_FORCE_PASSWORD_PATHS = new Set([
      '/api/auth/me',
      '/api/auth/force-change-password',
      '/api/auth/logout'
    ]);
    if (dbUser.must_change_password === 1 && !ALLOWED_WHEN_FORCE_PASSWORD_PATHS.has(req.path)) {
      return res.status(403).json({
        error: 'تم تحديث كلمة المرور من قبل الإدارة. لأمان حسابك، يرجى إنشاء كلمة مرور شخصية جديدة قبل المتابعة.',
        code: 'PASSWORD_CHANGE_REQUIRED',
        must_change_password: true
      });
    }

    req.user = {
      ...decoded,
      id: dbUser.id,
      username: dbUser.username,
      full_name: dbUser.full_name,
      full_name_ar: dbUser.full_name_ar,
      email: dbUser.email,
      phone: dbUser.phone,
      national_id: dbUser.national_id,
      subject: dbUser.subject,
      department: dbUser.department,
      role: dbUser.role,
      must_change_password: Boolean(dbUser.must_change_password)
    };
    next();
  });
}

// Helper: Role authorization middleware
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Role '${req.user?.role || 'Guest'}' is not authorized for this action.`
      });
    }
    next();
  };
}

// Helper: Safe synchronous SQLite transaction wrapper (node:sqlite compatible)
function runInTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch (_) {
      // Ignore rollback errors if transaction already aborted
    }
    throw err;
  }
}

// Helper: Log audit action
function logAudit(userId, userName, userRole, action, entityType, entityId, details, req) {
  try {
    const id = 'log_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const ip = req?.ip || req?.socket?.remoteAddress || '127.0.0.1';
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, user_name, user_role, action, entity_type, entity_id, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, userName, userRole, action, entityType, entityId, details, ip);
  } catch (err) {
    console.error('[Audit Log Error]', err);
  }
}

// ==========================================
// VALIDATION & RATE LIMITING HELPERS
// ==========================================

const VALID_EGYPTIAN_GOVERNORATES = new Set([
  '01', '02', '03', '04',
  '11', '12', '13', '14', '15', '16', '17', '18', '19',
  '21', '22', '23', '24', '25', '26', '27', '28', '29',
  '31', '32', '33', '34', '35',
  '88'
]);

const GENERIC_LOGIN_ERROR = 'البيانات غير صحيحة، يرجى التأكد من البيانات';
const STUDENT_VERIFICATION_ERROR = 'بيانات الطالب غير صحيحة أو غير مسجلة على سيستم المدرسة، يرجى مراجعة شئون الطلاب.';
const STUDENT_ALREADY_REGISTERED_ERROR = 'هذا الطالب لديه حساب مسجل بالفعل على النظام، يرجى تسجيل الدخول مباشرة.';

// In-memory rate limit trackers for sensitive auth endpoints (per IP)
function createIpRateLimiter(maxAttempts = 10, windowMs = 15 * 60 * 1000) {
  const attempts = new Map();
  return {
    check(ip) {
      const now = Date.now();
      const entry = attempts.get(ip);
      if (!entry || now - entry.windowStart > windowMs) {
        return { blocked: false };
      }
      if (entry.count >= maxAttempts) {
        return { blocked: true };
      }
      return { blocked: false };
    },
    record(ip) {
      const now = Date.now();
      const entry = attempts.get(ip);
      if (!entry || now - entry.windowStart > windowMs) {
        attempts.set(ip, { count: 1, windowStart: now });
      } else {
        entry.count += 1;
      }
    },
    reset(ip) {
      attempts.delete(ip);
    }
  };
}

const activationLimiter = createIpRateLimiter(10, 15 * 60 * 1000);
const loginLimiter = createIpRateLimiter(15, 15 * 60 * 1000);
const superAdminSetupLimiter = createIpRateLimiter(5, 15 * 60 * 1000);
const forgotPasswordLimiter = createIpRateLimiter(10, 15 * 60 * 1000);
const resetPasswordLimiter = createIpRateLimiter(10, 15 * 60 * 1000);

function checkActivationRateLimit(ip) {
  return activationLimiter.check(ip);
}
function recordFailedActivation(ip) {
  activationLimiter.record(ip);
}

function normalizeEgyptianPhone11(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('20') && digits.length === 12) {
    return '0' + digits.slice(2);
  }
  return digits;
}

function normalizeArabicName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function validateArabicFullName(value) {
  const clean = normalizeArabicName(value);
  if (!clean) return 'الاسم بالكامل (بالعربية) مطلوب.';
  if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(clean)) return 'يجب ألا يحتوي الاسم بالعربية على أرقام.';
  if (/[A-Za-z]/.test(clean)) return 'يجب إدخال الاسم بحروف عربية فقط دون حروف إنجليزية.';
  if (!/^[\u0621-\u064A\u0671]+(?:\s+[\u0621-\u064A\u0671]+)*$/.test(clean) || clean.replace(/\s+/g, '').length < 3) {
    return 'يرجى إدخال اسم صحيح بحروف عربية فقط دون رموز.';
  }
  return '';
}

function validateStudentCode6(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const clean = raw.trim();
  if (!clean) return 'كود الطالب مطلوب.';
  if (!/^[0-9]+$/.test(clean)) return 'كود الطالب يجب أن يتكون من أرقام إنجليزية فقط.';
  if (clean.length !== 6) return 'كود الطالب يجب أن يتكون من 6 أرقام بالضبط.';
  return '';
}

function validateEnglishFullName(value) {
  const clean = String(value || '').trim().replace(/\s+/g, ' ');
  if (!clean) return 'الاسم بالكامل (بالإنجليزية) مطلوب.';
  if (/[0-9]/.test(clean)) return 'يجب ألا يحتوي الاسم بالإنجليزية على أرقام.';
  if (/[\u0600-\u06FF]/.test(clean)) return 'يجب إدخال الاسم بحروف إنجليزية فقط دون حروف عربية.';
  if (!/^[A-Za-z]+(?:\s+[A-Za-z]+)*$/.test(clean) || clean.replace(/\s+/g, '').length < 3) {
    return 'يرجى إدخال اسم صحيح بحروف إنجليزية فقط دون رموز.';
  }
  return '';
}

function validateEgyptianPhone(value, label = 'رقم الهاتف') {
  const clean = String(value || '').trim();
  if (!clean) return `${label} مطلوب.`;
  if (!/^[0-9]+$/.test(clean)) return `${label} يجب أن يحتوي على أرقام فقط دون حروف أو رموز.`;
  if (clean.length !== 11 || !/^01[0125][0-9]{8}$/.test(clean)) {
    return `${label} يجب أن يتكون من 11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015.`;
  }
  return '';
}

function validateEgyptianNationalId(value) {
  const clean = String(value || '').trim();
  if (!clean) return 'الرقم القومي مطلوب.';
  if (!/^[0-9]{14}$/.test(clean)) return 'الرقم القومي يجب أن يتكون من 14 رقماً فقط.';
  const centuryDigit = clean[0];
  if (centuryDigit !== '2' && centuryDigit !== '3') return 'صيغة الرقم القومي المصري غير صحيحة.';
  const yearPrefix = centuryDigit === '2' ? 1900 : 2000;
  const year = yearPrefix + parseInt(clean.slice(1, 3), 10);
  const month = parseInt(clean.slice(3, 5), 10);
  const day = parseInt(clean.slice(5, 7), 10);
  const govCode = clean.slice(7, 9);
  if (month < 1 || month > 12) return 'الرقم القومي يحتوي على شهر ميلاد غير صحيح.';
  const maxDays = new Date(year, month, 0).getDate();
  if (day < 1 || day > maxDays) return 'الرقم القومي يحتوي على يوم ميلاد غير صحيح.';
  if (new Date(year, month - 1, day) > new Date()) return 'تاريخ الميلاد في الرقم القومي غير صحيح.';
  if (!VALID_EGYPTIAN_GOVERNORATES.has(govCode)) return 'كود المحافظة في الرقم القومي المصري غير صحيح.';
  return '';
}

function validateEmailAddress(value) {
  const clean = String(value || '').trim();
  if (!clean || /\s/.test(clean) || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(clean)) {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  return '';
}

function normalizeSubjectAssignment(rawSubject) {
  const clean = String(rawSubject || '').trim();
  const normalizedMap = {
    'Arabic': 'Arabic & Religion',
    'Arabic Language': 'Arabic & Religion',
    'اللغة العربية': 'Arabic & Religion',
    'Religion': 'Arabic & Religion',
    'الدين': 'Arabic & Religion',
    'Arabic & Religion': 'Arabic & Religion',
    'اللغة العربية والدين': 'Arabic & Religion',
    'Math': 'Math',
    'Mathematics': 'Math',
    'الرياضيات (Math)': 'Math',
    'Physics': 'Physics',
    'الفيزياء (Physics)': 'Physics',
    'English': 'English',
    'English Language': 'English',
    'اللغة الإنجليزية (English)': 'English',
    'Social Studies': 'Social Studies',
    'الدراسات': 'Social Studies',
    'الدراسات الاجتماعية (الدراسات)': 'Social Studies',
    'Mechanics': 'Mechanics',
    'الميكانيكا (Mechanics)': 'Mechanics',
    'Games': 'Games',
    'التربية الرياضية': 'Games',
    'التربية الرياضية (Games)': 'Games',
    'الألعاب': 'Games',
    'Drama': 'Drama',
    'المسرح': 'Drama',
    'المسرح (Drama)': 'Drama',
    'Art': 'Art',
    'التربية الفنية': 'Art',
    'التربية الفنية (Art)': 'Art',
    'الرسم': 'Art',
    'Music': 'Music',
    'الموسيقى': 'Music',
    'الموسيقى (Music)': 'Music'
  };
  return normalizedMap[clean] || null;
}

function getAssignedSubjectsArray(subjectValue) {
  if (!subjectValue) return [];
  if (subjectValue === 'Arabic & Religion' || subjectValue === 'Arabic' || subjectValue === 'Religion') {
    return ['Arabic', 'Religion'];
  }
  return [subjectValue];
}

function getUserAssignedClasses(user) {
  let assignedClasses = [];
  if (user.role === 'Teacher' || user.role === 'Class Teacher') {
    assignedClasses = db.prepare(`
      SELECT c.* FROM classes c
      JOIN class_teachers ct ON c.id = ct.class_id
      WHERE ct.user_id = ?
      ORDER BY c.code ASC
    `).all(user.id);
  } else if (user.role === 'Class Engineers') {
    assignedClasses = db.prepare(`
      SELECT c.* FROM classes c
      JOIN class_engineers ce ON c.id = ce.class_id
      WHERE ce.user_id = ?
      ORDER BY c.code ASC
    `).all(user.id);
  }
  return assignedClasses;
}

// ==========================================
// 1. AUTHENTICATION & SESSIONS
// ==========================================

// Login endpoint: Authenticates strictly via the selected login_method (email, phone, or national_id)
app.post('/api/auth/login', (req, res) => {
  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  if (loginLimiter.check(clientIp).blocked) {
    return res.status(429).json({ error: 'تم تجاوز الحد الأقصى لمحاولات تسجيل الدخول الفاشلة. يرجى المحاولة بعد 15 دقيقة.' });
  }

  const rawIdentifier = req.body.identifier ?? req.body.username ?? req.body.email ?? req.body.phone;
  const password = req.body.password;
  const loginMethod = req.body.login_method; // 'email' | 'phone' | 'national_id'
  const rememberMe = Boolean(req.body.remember_me);

  if (!rawIdentifier || !password) {
    loginLimiter.record(clientIp);
    return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
  }

  const trimmed = String(rawIdentifier).trim();
  let user = null;

  if (loginMethod === 'email') {
    if (validateEmailAddress(trimmed)) {
      return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
    }
    user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE LIMIT 1').get(trimmed);
    if (!user) {
      const studentMatch = db.prepare('SELECT user_id FROM students WHERE student_email = ? COLLATE NOCASE LIMIT 1').get(trimmed);
      if (studentMatch?.user_id) {
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(studentMatch.user_id);
      }
    }
  } else if (loginMethod === 'phone') {
    if (validateEgyptianPhone(trimmed)) {
      return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
    }
    const targetPhone11 = normalizeEgyptianPhone11(trimmed);
    const allUsers = db.prepare('SELECT * FROM users WHERE phone IS NOT NULL').all();
    user = allUsers.find(u => normalizeEgyptianPhone11(u.phone) === targetPhone11) || null;
    if (!user) {
      const studentsWithPhone = db.prepare('SELECT user_id, student_phone FROM students WHERE student_phone IS NOT NULL AND user_id IS NOT NULL').all();
      const matchedStd = studentsWithPhone.find(s => normalizeEgyptianPhone11(s.student_phone) === targetPhone11);
      if (matchedStd?.user_id) {
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(matchedStd.user_id) || null;
      }
    }
  } else if (loginMethod === 'national_id') {
    if (validateEgyptianNationalId(trimmed)) {
      return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
    }
    user = db.prepare('SELECT * FROM users WHERE national_id = ? LIMIT 1').get(trimmed);
    if (!user) {
      const studentMatch = db.prepare('SELECT user_id FROM students WHERE national_id = ? AND user_id IS NOT NULL LIMIT 1').get(trimmed);
      if (studentMatch?.user_id) {
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(studentMatch.user_id);
      }
    }
  } else {
    // Fallback if login_method omitted in direct API calls
    const normalizedPhone = normalizeEgyptianPhone11(trimmed);
    user = db.prepare(`
      SELECT * FROM users
      WHERE email = ? COLLATE NOCASE
         OR national_id = ?
         OR phone = ?
      LIMIT 1
    `).get(trimmed, trimmed, trimmed);
    if (!user && /^01[0125][0-9]{8}$/.test(normalizedPhone)) {
      const allUsers = db.prepare('SELECT * FROM users WHERE phone IS NOT NULL').all();
      user = allUsers.find(u => normalizeEgyptianPhone11(u.phone) === normalizedPhone) || null;
    }
    if (!user) {
      const studentMatch = db.prepare(`
        SELECT user_id FROM students
        WHERE (national_id = ? OR student_email = ? COLLATE NOCASE) AND user_id IS NOT NULL
        LIMIT 1
      `).get(trimmed, trimmed);
      if (studentMatch?.user_id) {
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(studentMatch.user_id);
      }
    }
  }

  if (!user || user.role === 'Class Leader' || user.role === 'Other Teachers') {
    loginLimiter.record(clientIp);
    return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
  }

  if (user.requires_initial_setup === 1 || user.account_status === 'pending_setup') {
    return res.status(403).json({ error: 'الحساب يتطلب إكمال التهيئة الأولية لكلمة المرور عبر مسار إعداد السوبر أدمن (/super-admin-setup).' });
  }

  const isMatch = bcrypt.compareSync(password, user.password_hash);
  if (!isMatch) {
    loginLimiter.record(clientIp);
    logAudit(user.id, user.full_name, user.role, 'LOGIN_FAILED', 'Auth', user.id, `Failed password attempt for ${user.username}`, req);
    return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
  }

  loginLimiter.reset(clientIp);

  if (user.account_status && user.account_status !== 'active') {
    return res.status(403).json({ error: 'الحساب معلق أو غير نشط. يرجى التواصل مع إدارة المدرسة.' });
  }

  let studentRecord = null;
  if (user.role === 'Student') {
    studentRecord = db.prepare(`
      SELECT s.*, b.name as batch_name, b.name_ar as batch_name_ar, c.name as class_name, c.name_ar as class_name_ar, c.code as class_code
      FROM students s
      JOIN batches b ON s.batch_id = b.id
      JOIN classes c ON s.class_id = c.id
      WHERE s.user_id = ?
    `).get(user.id);
  }

  const assignedClasses = getUserAssignedClasses(user);
  const mustChangePassword = Boolean(user.must_change_password);
  const tokenPayload = {
    id: user.id,
    username: user.username,
    role: user.role,
    full_name: user.full_name,
    full_name_ar: user.full_name_ar,
    email: user.email,
    phone: user.phone,
    national_id: user.national_id || studentRecord?.national_id || null,
    subject: user.subject,
    assigned_subjects: getAssignedSubjectsArray(user.subject),
    avatar_url: user.avatar_url,
    student_id: studentRecord?.student_id,
    assigned_class_ids: assignedClasses.map(c => c.id),
    token_version: user.token_version || 0,
    must_change_password: mustChangePassword
  };

  const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: rememberMe ? '30d' : '8h' });

  logAudit(user.id, user.full_name, user.role, 'LOGIN_SUCCESS', 'Auth', user.id, `User ${user.username} logged in (${loginMethod || 'standard'}, must_change_password=${mustChangePassword})`, req);

  res.json({
    token,
    user: tokenPayload,
    student: studentRecord,
    assignedClasses,
    must_change_password: mustChangePassword
  });
});

// VERIFY OFFICIAL STUDENT RECORD PRIOR TO STUDENT SIGN UP
app.post('/api/auth/verify-student', (req, res) => {
  const { full_name_ar, student_id } = req.body || {};
  const fieldErrors = {};

  const arErr = validateArabicFullName(full_name_ar);
  if (arErr) fieldErrors.full_name_ar = arErr;

  const codeErr = validateStudentCode6(student_id);
  if (codeErr) fieldErrors.student_id = codeErr;

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({
      error: Object.values(fieldErrors)[0],
      fieldErrors
    });
  }

  const cleanNameAr = normalizeArabicName(full_name_ar);
  const cleanCode = String(student_id).trim();

  const student = db.prepare('SELECT * FROM students WHERE student_id = ? LIMIT 1').get(cleanCode);
  if (!student || normalizeArabicName(student.full_name_ar) !== cleanNameAr) {
    return res.status(404).json({
      error: STUDENT_VERIFICATION_ERROR
    });
  }

  if (student.status && student.status !== 'active') {
    return res.status(403).json({
      error: 'حالة سجل الطالب غير نشطة حالياً، يرجى مراجعة شئون الطلاب.'
    });
  }

  if (student.user_id) {
    const linkedUser = db.prepare('SELECT id FROM users WHERE id = ?').get(student.user_id);
    if (linkedUser) {
      return res.status(409).json({
        error: STUDENT_ALREADY_REGISTERED_ERROR,
        alreadyRegistered: true
      });
    }
  }

  return res.json({
    verified: true,
    message: 'تم التحقق من بيانات الطالب الرسمية بنجاح.',
    student: {
      id: student.id,
      student_id: student.student_id,
      full_name_ar: student.full_name_ar
    }
  });
});

// FIRST-TIME ACCOUNT ACTIVATION & REGISTRATION
app.post('/api/auth/register-activate', (req, res) => {
  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  if (checkActivationRateLimit(clientIp).blocked) {
    return res.status(429).json({ error: 'تم تجاوز الحد الأقصى لمحاولات التفعيل الفاشلة. يرجى المحاولة بعد 15 دقيقة.' });
  }

  const {
    role,
    activation_code,
    full_name,
    full_name_ar,
    email,
    phone,
    national_id,
    password,
    confirm_password,
    subject,
    batch_id,
    class_id,
    student_id,
    parent_name,
    parent_phone
  } = req.body;

  // 1. Role validation (Strict backend allowlist; Super Admin and deprecated/forged roles strictly blocked from self-registration)
  if (role === 'Super Admin' || role === 'Admin') {
    return res.status(403).json({ error: 'غير مصرح بإنشاء هذا الدور الإداري عبر صفحة التسجيل والتفعيل.' });
  }
  if (role === 'Class Teacher') {
    return res.status(400).json({ error: 'تم توحيد دور معلم الفصل ضمن دور المعلم (Teacher). يرجى اختيار المعلم للمتابعة.' });
  }
  const allowedRegistrationRoles = [
    'Student', 'Teacher', 'Student Affairs', 'Class Engineers',
    'Social Worker', 'Psychological Specialist', 'Security Team',
    'School Principal', 'Human Resources'
  ];
  if (!role || typeof role !== 'string' || !allowedRegistrationRoles.includes(role)) {
    return res.status(400).json({ error: 'يرجى اختيار دور وظيفي مصرح به للتسجيل والتفعيل.' });
  }

  // 2. Strict Field Validations (Backend enforcement)
  const fieldErrors = {};

  const arErr = validateArabicFullName(full_name_ar);
  if (arErr) fieldErrors.full_name_ar = arErr;

  const enErr = validateEnglishFullName(full_name);
  if (enErr) fieldErrors.full_name = enErr;

  const emailErr = validateEmailAddress(email);
  if (emailErr) fieldErrors.email = emailErr;

  const phoneErr = validateEgyptianPhone(phone, role === 'Student' ? 'رقم الهاتف الطالب' : 'رقم الهاتف');
  if (phoneErr) fieldErrors.phone = phoneErr;

  const natErr = validateEgyptianNationalId(national_id);
  if (natErr) fieldErrors.national_id = natErr;

  let normalizedSubject = null;
  let existingStudentRecord = null;
  let cleanStudentId = null;

  if (role === 'Student') {
    cleanStudentId = String(student_id || '').trim();
    const codeErr = validateStudentCode6(cleanStudentId);
    if (codeErr) {
      fieldErrors.student_id = codeErr;
    } else if (!arErr) {
      existingStudentRecord = db.prepare(
        'SELECT * FROM students WHERE student_id = ? LIMIT 1'
      ).get(cleanStudentId);

      if (!existingStudentRecord || normalizeArabicName(existingStudentRecord.full_name_ar) !== normalizeArabicName(full_name_ar)) {
        fieldErrors.verification = STUDENT_VERIFICATION_ERROR;
      } else if (existingStudentRecord.status && existingStudentRecord.status !== 'active') {
        fieldErrors.verification = 'حالة سجل الطالب غير نشطة حالياً، يرجى مراجعة شئون الطلاب.';
      } else if (existingStudentRecord.user_id) {
        const linkedUser = db.prepare('SELECT id FROM users WHERE id = ?').get(existingStudentRecord.user_id);
        if (linkedUser) {
          fieldErrors.verification = STUDENT_ALREADY_REGISTERED_ERROR;
        }
      }
    }

    if (!parent_name || !String(parent_name).trim()) {
      fieldErrors.parent_name = 'اسم ولي الأمر مطلوب.';
    }

    const parentPhoneErr = validateEgyptianPhone(parent_phone, 'هاتف ولي الأمر');
    if (parentPhoneErr) fieldErrors.parent_phone = parentPhoneErr;

    if (!batch_id || !db.prepare('SELECT id FROM batches WHERE id = ?').get(batch_id)) {
      fieldErrors.batch_id = 'يرجى اختيار السنة الدراسية.';
    }
    if (!class_id || !db.prepare('SELECT id FROM classes WHERE id = ? AND batch_id = ?').get(class_id, batch_id || '')) {
      fieldErrors.class_id = 'يرجى اختيار الفصل الدراسي الصحيح.';
    }
  } else if (role === 'Class Teacher' || role === 'Teacher') {
    normalizedSubject = normalizeSubjectAssignment(subject);
    if (!normalizedSubject) {
      fieldErrors.subject = 'يرجى اختيار المادة الدراسية المعتمدة.';
    }
  }

  // 3. Password validation
  if (!password || password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password)) {
    fieldErrors.password = 'كلمة المرور يجب أن لا تقل عن 12 حرفاً وتحتوي على حرف كبير وصغير ورقم ورمز خاص.';
  }
  if (password !== confirm_password) {
    fieldErrors.confirm_password = 'تأكيد كلمة المرور غير متطابق مع كلمة المرور الجديدة.';
  }

  // 4. Activation code check
  if (!activation_code || typeof activation_code !== 'string' || !activation_code.trim()) {
    fieldErrors.activation_code = 'كود التفعيل مطلوب.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMsg = Object.values(fieldErrors)[0];
    return res.status(400).json({ error: firstMsg, fieldErrors });
  }

  const cleanCode = activation_code.trim();
  const configuredEnvCode = getSchoolActivationCode();
  const isLegacyCode = cleanCode === 'fakherdina@2010';
  const codeRecord = !isLegacyCode
    ? db.prepare("SELECT * FROM activation_codes WHERE code = ? AND is_active = 1 AND code != 'fakherdina@2010'").get(cleanCode)
    : null;
  const matchesConfiguredEnv = Boolean(configuredEnvCode) && cleanCode === configuredEnvCode && !isLegacyCode;

  if (isLegacyCode || !codeRecord || (!matchesConfiguredEnv && codeRecord.created_by === 'System Environment') || codeRecord.used_count >= codeRecord.max_uses) {
    recordFailedActivation(clientIp);
    return res.status(400).json({
      error: 'كود التفعيل غير صحيح أو غير مفعل.',
      fieldErrors: { activation_code: 'كود التفعيل غير صحيح أو غير مفعل.' }
    });
  }

  // 5. Uniqueness checks (email, phone, national_id)
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = normalizeEgyptianPhone11(phone);
  const cleanNationalId = national_id.trim();
  const cleanNameEn = full_name.trim().replace(/\s+/g, ' ');
  const cleanNameAr = role === 'Student' && existingStudentRecord
    ? existingStudentRecord.full_name_ar
    : normalizeArabicName(full_name_ar);
  const officialStudentId = role === 'Student' && existingStudentRecord
    ? existingStudentRecord.student_id
    : cleanStudentId;

  const dupEmail = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(cleanEmail);
  if (dupEmail) {
    return res.status(400).json({
      error: 'البريد الإلكتروني مسجل بالفعل مسبقاً في المنظومة.',
      fieldErrors: { email: 'البريد الإلكتروني مسجل بالفعل مسبقاً.' }
    });
  }

  const allPhones = db.prepare('SELECT id, phone FROM users WHERE phone IS NOT NULL').all();
  if (allPhones.some(u => normalizeEgyptianPhone11(u.phone) === cleanPhone)) {
    return res.status(400).json({
      error: 'رقم الهاتف مسجل بالفعل مسبقاً في المنظومة.',
      fieldErrors: { phone: 'رقم الهاتف مسجل بالفعل مسبقاً.' }
    });
  }

  const dupNatId = db.prepare('SELECT id FROM users WHERE national_id = ?').get(cleanNationalId);
  if (dupNatId) {
    return res.status(400).json({
      error: 'الرقم القومي مسجل بالفعل لحساب آخر في المنظومة.',
      fieldErrors: { national_id: 'الرقم القومي مسجل بالفعل مسبقاً.' }
    });
  }

  // 6. Generate unique username & create user
  const cleanEmailPrefix = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'user';
  let username = role === 'Student' ? officialStudentId : cleanEmailPrefix;
  if (db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username)) {
    username = `${username}_${Date.now().toString().slice(-4)}`;
  }

  const userId = 'u_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const passwordHash = bcrypt.hashSync(password, 10);

  // Note: Teachers & Engineers do NOT get locked to a single batch/class during registration
  const savedBatchId = role === 'Student' ? batch_id : null;
  const savedClassId = role === 'Student' ? class_id : null;

  try {
    runInTransaction(() => {
      if (role === 'Student' && existingStudentRecord) {
        const latestStudent = db.prepare('SELECT user_id FROM students WHERE id = ?').get(existingStudentRecord.id);
        if (latestStudent?.user_id) {
          const linked = db.prepare('SELECT id FROM users WHERE id = ?').get(latestStudent.user_id);
          if (linked) {
            const dupErr = new Error(STUDENT_ALREADY_REGISTERED_ERROR);
            dupErr.status = 409;
            throw dupErr;
          }
        }
      }

      db.prepare(`
        INSERT INTO users (
          id, username, password_hash, full_name, full_name_ar, email, phone, role,
          national_id, subject, specialization, activation_code_used, account_status,
          assigned_batch_id, assigned_class_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'active', ?, ?)
      `).run(
        userId, username, passwordHash, cleanNameEn, cleanNameAr,
        cleanEmail, cleanPhone, role, cleanNationalId,
        normalizedSubject, cleanCode, savedBatchId, savedClassId
      );

      db.prepare('UPDATE activation_codes SET used_count = used_count + 1 WHERE id = ?').run(codeRecord.id);

      // 7. Role-specific relational linking (links immutable existing student record via id -> user_id)
      if (role === 'Student' && existingStudentRecord) {
        db.prepare(`
          UPDATE students
          SET user_id = ?,
              full_name = ?,
              full_name_ar = ?,
              batch_id = ?,
              class_id = ?,
              parent_name = ?,
              parent_phone = ?,
              national_id = ?,
              student_phone = ?,
              student_email = ?,
              updated_at = ?
          WHERE id = ?
        `).run(
          userId, cleanNameEn, cleanNameAr, batch_id, class_id,
          parent_name.trim(), normalizeEgyptianPhone11(parent_phone),
          cleanNationalId, cleanPhone, cleanEmail, new Date().toISOString(), existingStudentRecord.id
        );
      }
    });
  } catch (err) {
    if (err.status === 409 || /UNIQUE constraint failed/i.test(err.message)) {
      return res.status(409).json({
        error: STUDENT_ALREADY_REGISTERED_ERROR,
        alreadyRegistered: true
      });
    }
    throw err;
  }

  logAudit(userId, cleanNameEn, role, 'REGISTER_ACTIVATE', 'Auth', userId, `New account activated for role ${role}`, req);

  return res.status(201).json({
    success: true,
    requiresLogin: true,
    message: 'تم إنشاء وتفعيل الحساب بنجاح. يرجى تسجيل الدخول باستخدام بياناتك.',
    role
  });
});

// FORGOT PASSWORD REQUEST (Secure administrative escalation: never exposes tokens or account existence)
const UNIFORM_FORGOT_PASSWORD_MSG = 'تم استلام طلبك. لإتمام استعادة كلمة المرور بأمان، يرجى التواصل مع إدارة النظام (السوبر أدمن) للحصول على رمز استعادة صالح لمرة واحدة.';

app.post('/api/auth/forgot-password', (req, res) => {
  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  if (forgotPasswordLimiter.check(clientIp).blocked) {
    return res.status(429).json({ error: 'تم تجاوز الحد الأقصى لطلبات استعادة كلمة المرور. يرجى المحاولة بعد 15 دقيقة.' });
  }
  forgotPasswordLimiter.record(clientIp);

  const { identifier } = req.body || {};
  if (!identifier) {
    return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف أو الرقم القومي.' });
  }

  const clean = String(identifier).trim();
  const normalizedPhone = normalizeEgyptianPhone11(clean);
  let user = db.prepare(`
    SELECT id, full_name, full_name_ar, role, email FROM users
    WHERE email = ? COLLATE NOCASE OR national_id = ? OR phone = ? OR username = ? COLLATE NOCASE
    LIMIT 1
  `).get(clean, clean, clean, clean);
  if (!user && /^01[0125][0-9]{8}$/.test(normalizedPhone)) {
    const allUsers = db.prepare('SELECT id, full_name, full_name_ar, role, email, phone FROM users WHERE phone IS NOT NULL').all();
    user = allUsers.find(u => normalizeEgyptianPhone11(u.phone) === normalizedPhone) || null;
  }

  if (!user) {
    return res.json({ message: UNIFORM_FORGOT_PASSWORD_MSG });
  }

  // Block unauthenticated self-service reset attempts on privileged administrative accounts
  if (['Super Admin', 'School Principal', 'Human Resources'].includes(user.role)) {
    logAudit(user.id, user.full_name, user.role, 'FORGOT_PASSWORD_PRIVILEGED_BLOCKED', 'Auth', user.id, `Blocked unauthenticated reset request on privileged role (${user.role})`, req);
    return res.json({ message: UNIFORM_FORGOT_PASSWORD_MSG });
  }

  logAudit(user.id, user.full_name, user.role, 'PASSWORD_RESET_REQUESTED', 'Auth', user.id, `User requested password reset token from login modal (${user.role})`, req);

  const superAdminIds = getActiveUserIdsByRoles(db, ['Super Admin']);
  for (const adminId of superAdminIds) {
    createTargetedNotification(db, {
      userId: adminId,
      category: 'security',
      title: 'Password Reset Request',
      titleAr: 'طلب إعادة تعيين كلمة مرور',
      message: `${user.full_name} (${user.role}) requested an administrative password reset.`,
      messageAr: `طلب المستخدم ${user.full_name_ar || user.full_name} (${user.role}) إصدار رمز إعادة تعيين لكلمة المرور.`
    });
  }

  res.json({ message: UNIFORM_FORGOT_PASSWORD_MSG });
});

// RESET PASSWORD WITH TOKEN (Tokens generated exclusively by authenticated Super Admin)
app.post('/api/auth/reset-password', (req, res) => {
  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  if (resetPasswordLimiter.check(clientIp).blocked) {
    return res.status(429).json({ error: 'تم تجاوز الحد الأقصى لمحاولات إدخال رمز الاستعادة. يرجى المحاولة بعد 15 دقيقة.' });
  }

  const { token, new_password, confirm_password } = req.body || {};
  if (!token || !new_password) {
    resetPasswordLimiter.record(clientIp);
    return res.status(400).json({ error: 'رمز الاستعادة وكلمة المرور الجديدة مطلوبان.' });
  }

  const tokenRecord = db.prepare(`
    SELECT * FROM password_reset_tokens
    WHERE token = ? AND used = 0 AND datetime(expires_at) > datetime('now')
  `).get(String(token).trim());

  if (!tokenRecord) {
    resetPasswordLimiter.record(clientIp);
    return res.status(400).json({ error: 'رمز استعادة كلمة المرور غير صالح أو منتهي الصلاحية.' });
  }

  if (new_password.length < 12 || !/[A-Z]/.test(new_password) || !/[a-z]/.test(new_password) || !/[0-9]/.test(new_password) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(new_password)) {
    return res.status(400).json({ error: 'كلمة المرور يجب أن لا تقل عن 12 حرفاً وتحتوي على حرف كبير وصغير ورقم ورمز خاص.' });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({ error: 'تأكيد كلمة المرور غير متطابق.' });
  }

  resetPasswordLimiter.reset(clientIp);
  const hash = bcrypt.hashSync(new_password, 12);
  db.prepare(`
    UPDATE users
    SET password_hash = ?,
        must_change_password = 0,
        token_version = COALESCE(token_version, 0) + 1,
        last_password_change = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(hash, tokenRecord.user_id);
  db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(tokenRecord.id);

  logAudit(tokenRecord.user_id, 'Password Reset', 'Auth', 'PASSWORD_RESET_COMPLETED', 'Auth', tokenRecord.user_id, 'Password updated using single-use reset token', req);

  res.json({ message: 'تم إعادة تعيين كلمة المرور بنجاح. يمكنك تسجيل الدخول بكلمة المرور الجديدة الآن.' });
});

// METADATA: TEACHING SUBJECTS (Searchable subjects for teachers)
app.get('/api/metadata/subjects', (req, res) => {
  const subjects = db.prepare('SELECT * FROM teaching_subjects WHERE is_active = 1 ORDER BY name_ar ASC').all();
  res.json(subjects);
});

// METADATA: BATCHES & CLASSES (For activation & registration)
app.get('/api/metadata/batches', (req, res) => {
  const batches = db.prepare('SELECT * FROM batches ORDER BY order_num ASC').all();
  const classes = db.prepare('SELECT * FROM classes ORDER BY code ASC').all();
  const result = batches.map(b => ({
    ...b,
    classes: classes.filter(c => c.batch_id === b.id)
  }));
  res.json(result);
});

// SUPPORTING DOCUMENTS & IMAGES MULTI-UPLOAD
app.post('/api/upload', authenticateToken, authorizeRoles('Super Admin', 'Student Affairs', 'Social Worker'), upload.any(), (req, res) => {
  try {
    const files = req.files || (req.file ? [req.file] : []);
    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'لم يتم تحديد أي ملفات للرفع.' });
    }

    const uploadedFiles = files.map(f => ({
      id: 'att_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      filename: f.filename,
      original_name: f.originalname,
      originalName: f.originalname,
      mimetype: f.mimetype,
      size: f.size,
      url: `/api/uploads/${f.filename}`,
      type: f.mimetype.startsWith('image/') ? 'image' : 'document'
    }));

    res.json({
      files: uploadedFiles,
      url: uploadedFiles[0]?.url,
      filename: uploadedFiles[0]?.filename,
      originalName: uploadedFiles[0]?.originalName,
      original_name: uploadedFiles[0]?.original_name,
      mimetype: uploadedFiles[0]?.mimetype,
      size: uploadedFiles[0]?.size
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'فشل رفع الملفات.' });
  }
});

// Current User Me
app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = db.prepare(`
    SELECT id, username, full_name, full_name_ar, email, phone, national_id, subject, department, role, avatar_url,
           COALESCE(must_change_password, 0) AS must_change_password
    FROM users WHERE id = ?
  `).get(req.user.id);
  if (!user || user.role === 'Class Leader' || user.role === 'Other Teachers') {
    return res.status(404).json({ error: 'User not found' });
  }

  let studentRecord = null;
  if (user.role === 'Student') {
    studentRecord = db.prepare(`
      SELECT s.*, b.name as batch_name, b.name_ar as batch_name_ar, c.name as class_name, c.name_ar as class_name_ar, c.code as class_code
      FROM students s
      JOIN batches b ON s.batch_id = b.id
      JOIN classes c ON s.class_id = c.id
      WHERE s.user_id = ?
    `).get(user.id);
  }

  const assignedClasses = getUserAssignedClasses(user);
  const mustChangePassword = Boolean(user.must_change_password);
  res.json({
    user: {
      ...user,
      must_change_password: mustChangePassword,
      national_id: user.national_id || studentRecord?.national_id || null,
      student_id: studentRecord?.student_id || null,
      assigned_subjects: getAssignedSubjectsArray(user.subject)
    },
    student: studentRecord,
    assignedClasses,
    must_change_password: mustChangePassword
  });
});

// Update Own Permitted Personal Settings / Profile (NEVER allows changing role, subject, academic records, or identity)
app.put('/api/auth/profile', authenticateToken, (req, res) => {
  const body = req.body || {};
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!current) {
    return res.status(404).json({ error: 'المستخدم غير موجود.' });
  }

  // Strictly block mass-assignment / privilege escalation / academic record tampering
  const alwaysForbiddenKeys = ['role', 'id', 'username', 'subject', 'national_id', 'student_id', 'batch_id', 'class_id', 'account_status', 'requires_initial_setup'];
  for (const key of alwaysForbiddenKeys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      return res.status(403).json({ error: `غير مصرح بتعديل الحقل المقيد (${key}) من الإعدادات الشخصية.` });
    }
  }

  const isStudent = current.role === 'Student';
  if (isStudent && (
    Object.prototype.hasOwnProperty.call(body, 'full_name') ||
    Object.prototype.hasOwnProperty.call(body, 'full_name_ar') ||
    Object.prototype.hasOwnProperty.call(body, 'department') ||
    Object.prototype.hasOwnProperty.call(body, 'parent_name') ||
    Object.prototype.hasOwnProperty.call(body, 'status')
  )) {
    return res.status(403).json({ error: 'لا يُسمح للطلاب بتعديل السجلات الرسمية أو الاسم أو بيانات الدراسة؛ متاح فقط تحديث بيانات التواصل الشخصية وكلمة المرور.' });
  }

  let nextEmail = current.email;
  if (body.email !== undefined) {
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const emErr = validateEmailAddress(cleanEmail);
    if (emErr) return res.status(400).json({ error: emErr });
    const dupEmail = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?').get(cleanEmail, current.id);
    if (dupEmail) return res.status(400).json({ error: 'البريد الإلكتروني مستخدم لحساب آخر بالفعل.' });
    nextEmail = cleanEmail;
  }

  let nextPhone = current.phone;
  if (body.phone !== undefined) {
    const rawPhone = String(body.phone || '').trim();
    if (!rawPhone) {
      return res.status(400).json({ error: 'رقم الهاتف مطلوب بصيغة مصرية صحيحة (11 رقماً).' });
    }
    const phErr = validateEgyptianPhone(rawPhone, 'رقم الهاتف');
    if (phErr) return res.status(400).json({ error: phErr });
    const normalizedPhone = normalizeEgyptianPhone11(rawPhone);
    const otherPhones = db.prepare('SELECT id, phone FROM users WHERE id != ? AND phone IS NOT NULL').all(current.id);
    if (otherPhones.some(u => normalizeEgyptianPhone11(u.phone) === normalizedPhone)) {
      return res.status(400).json({ error: 'رقم الهاتف مسجل لحساب آخر بالفعل.' });
    }
    nextPhone = normalizedPhone;
  }

  let nextNameEn = current.full_name;
  let nextNameAr = current.full_name_ar;
  let nextDepartment = current.department;

  if (!isStudent) {
    if (body.full_name !== undefined) {
      const enErr = validateEnglishFullName(body.full_name);
      if (enErr) return res.status(400).json({ error: enErr });
      nextNameEn = String(body.full_name).trim().replace(/\s+/g, ' ');
    }
    if (body.full_name_ar !== undefined) {
      const arErr = validateArabicFullName(body.full_name_ar);
      if (arErr) return res.status(400).json({ error: arErr });
      nextNameAr = normalizeArabicName(body.full_name_ar);
    }
    if (body.department !== undefined && !['Teacher', 'Class Teacher'].includes(current.role)) {
      nextDepartment = String(body.department || '').trim().slice(0, 80) || null;
    }
  }

  let nextAvatarUrl = current.avatar_url;
  if (body.avatar_url !== undefined) {
    if (body.avatar_url === null || String(body.avatar_url).trim() === '') {
      nextAvatarUrl = null;
    } else {
      const av = String(body.avatar_url).trim();
      const isSafePath = /^\/api\/uploads\/doc-[A-Za-z0-9._-]+$/.test(av);
      if (!isSafePath) {
        return res.status(400).json({ error: 'مسار الصورة الشخصية غير صالح.' });
      }
      nextAvatarUrl = av;
    }
  }

  runInTransaction(() => {
    db.prepare(`
      UPDATE users
      SET full_name = ?,
          full_name_ar = ?,
          email = ?,
          phone = ?,
          department = ?,
          avatar_url = ?
      WHERE id = ?
    `).run(nextNameEn, nextNameAr, nextEmail, nextPhone, nextDepartment, nextAvatarUrl, current.id);

    if (isStudent) {
      db.prepare(`
        UPDATE students
        SET student_phone = ?,
            student_email = ?,
            photo_url = COALESCE(?, photo_url),
            updated_at = ?
        WHERE user_id = ?
      `).run(nextPhone, nextEmail, nextAvatarUrl, new Date().toISOString(), current.id);
    }
  });

  logAudit(current.id, nextNameEn, current.role, 'SELF_UPDATE_PROFILE', 'Auth', current.id, `User updated allowed personal profile/contact settings (${nextEmail})`, req);

  const updatedUser = db.prepare(`
    SELECT id, username, full_name, full_name_ar, email, phone, national_id, subject, department, role, avatar_url
    FROM users WHERE id = ?
  `).get(current.id);
  const studentRecord = isStudent
    ? db.prepare(`
        SELECT s.*, b.name as batch_name, b.name_ar as batch_name_ar, c.name as class_name, c.name_ar as class_name_ar, c.code as class_code
        FROM students s
        JOIN batches b ON s.batch_id = b.id
        JOIN classes c ON s.class_id = c.id
        WHERE s.user_id = ?
      `).get(current.id)
    : null;

  res.json({
    success: true,
    message: 'تم حفظ تحديثات الإعدادات الشخصية بنجاح.',
    user: {
      ...updatedUser,
      national_id: updatedUser.national_id || studentRecord?.national_id || null,
      student_id: studentRecord?.student_id || null,
      assigned_subjects: getAssignedSubjectsArray(updatedUser.subject)
    },
    student: studentRecord
  });
});

// Change Own Password (Authenticated user updates strictly their OWN password; never touches other accounts)
app.post('/api/auth/change-password', authenticateToken, (req, res) => {
  const { current_password, new_password, confirm_password } = req.body || {};

  if (!current_password || !new_password || !confirm_password) {
    return res.status(400).json({ error: 'كلمة المرور الحالية والجديدة وتأكيدها مطلوبة.' });
  }

  const userRow = db.prepare('SELECT id, password_hash, full_name, role FROM users WHERE id = ?').get(req.user.id);
  if (!userRow || !bcrypt.compareSync(String(current_password), userRow.password_hash)) {
    logAudit(req.user.id, req.user.full_name, req.user.role, 'SELF_CHANGE_PASSWORD_FAILED', 'Auth', req.user.id, 'Invalid current password during self password update', req);
    return res.status(403).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
  }

  if (
    typeof new_password !== 'string' ||
    new_password.length < 12 ||
    !/[A-Z]/.test(new_password) ||
    !/[a-z]/.test(new_password) ||
    !/[0-9]/.test(new_password) ||
    !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(new_password)
  ) {
    return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن لا تقل عن 12 حرفاً وتحتوي على حرف كبير وصغير ورقم ورمز خاص.' });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({ error: 'تأكيد كلمة المرور الجديدة غير متطابق.' });
  }

  if (bcrypt.compareSync(new_password, userRow.password_hash)) {
    return res.status(400).json({ error: 'يجب اختيار كلمة مرور جديدة مختلفة عن كلمة المرور الحالية.' });
  }

  const hash = bcrypt.hashSync(new_password, 12);
  db.prepare(`
    UPDATE users
    SET password_hash = ?,
        last_password_change = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(hash, req.user.id);

  logAudit(req.user.id, req.user.full_name, req.user.role, 'SELF_CHANGE_PASSWORD', 'Auth', req.user.id, 'User updated their own password securely', req);

  res.json({ success: true, message: 'تم تحديث كلمة المرور الخاصة بك بنجاح.' });
});

// Mandatory First-Time Password Change after Super Admin Password Reset
app.post('/api/auth/force-change-password', authenticateToken, (req, res) => {
  const { new_password, confirm_password } = req.body || {};

  if (!new_password || !confirm_password) {
    return res.status(400).json({ error: 'كلمة المرور الجديدة وتأكيدها مطلوبان.' });
  }

  if (
    typeof new_password !== 'string' ||
    new_password.length < 12 ||
    !/[A-Z]/.test(new_password) ||
    !/[a-z]/.test(new_password) ||
    !/[0-9]/.test(new_password) ||
    !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(new_password)
  ) {
    return res.status(400).json({
      error: 'كلمة المرور الجديدة يجب أن لا تقل عن 12 حرفاً وتحتوي على حرف إنجليزي كبير وصغير ورقم ورمز خاص.'
    });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({ error: 'تأكيد كلمة المرور الجديدة غير متطابق.' });
  }

  const userRow = db.prepare(`
    SELECT id, password_hash, full_name, role, COALESCE(must_change_password, 0) AS must_change_password
    FROM users WHERE id = ?
  `).get(req.user.id);

  if (!userRow) {
    return res.status(404).json({ error: 'الحساب غير موجود.' });
  }

  if (bcrypt.compareSync(new_password, userRow.password_hash)) {
    return res.status(400).json({
      error: 'يجب اختيار كلمة مرور شخصية جديدة مختلفة عن كلمة المرور المؤقتة الحالية.'
    });
  }

  const hash = bcrypt.hashSync(new_password, 12);
  db.prepare(`
    UPDATE users
    SET password_hash = ?,
        must_change_password = 0,
        token_version = COALESCE(token_version, 0) + 1,
        last_password_change = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(hash, userRow.id);

  logAudit(
    userRow.id,
    userRow.full_name,
    userRow.role,
    'MANDATORY_PASSWORD_CHANGED',
    'Auth',
    userRow.id,
    'User completed mandatory personal password creation and invalidated previous session token',
    req
  );

  res.json({
    success: true,
    requiresLogin: true,
    must_change_password: false,
    message: 'تم إنشاء وحفظ كلمة المرور الشخصية الجديدة بنجاح. يرجى تسجيل الدخول باستخدام كلمة المرور الجديدة.'
  });
});

// Explicit Logout endpoint
app.post('/api/auth/logout', authenticateToken, (req, res) => {
  res.json({ success: true });
});

// Super Admin Staff Roster (Used by SchoolManagement & user admin views)
app.get('/api/auth/demo-accounts', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
  const accounts = db.prepare(`
    SELECT id, username, full_name, full_name_ar, role, email, subject, avatar_url, account_status
    FROM users
    WHERE role NOT IN ('Class Leader', 'Other Teachers')
    ORDER BY
      CASE role
        WHEN 'Super Admin' THEN 1
        WHEN 'School Principal' THEN 2
        WHEN 'Human Resources' THEN 3
        WHEN 'Student Affairs' THEN 4
        WHEN 'Social Worker' THEN 5
        WHEN 'Psychological Specialist' THEN 6
        WHEN 'Class Teacher' THEN 7
        WHEN 'Teacher' THEN 8
        WHEN 'Class Engineers' THEN 9
        WHEN 'Security Team' THEN 10
        WHEN 'Student' THEN 11
        ELSE 12
      END, username ASC
  `).all();
  res.json(accounts);
});

// ==========================================
// 2. ACADEMIC BATCHES & 11 CLASSES
// ==========================================

// Get batches and classes (restricted to authorized roles; Class Teacher scoped to assigned classes)
app.get('/api/batches', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Human Resources', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Security Team', 'Class Teacher'), (req, res) => {
  const batches = db.prepare('SELECT * FROM batches ORDER BY order_num ASC').all();
  let classes = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM students WHERE class_id = c.id) as student_count,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id) as total_permissions,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id AND status = 'Approved') as approved_permissions,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id AND status = 'Pending') as pending_permissions,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id AND status = 'Rejected') as rejected_permissions
    FROM classes c
    ORDER BY c.code ASC
  `).all();

  if (req.user.role === 'Class Teacher' || req.user.role === 'Teacher') {
    const assignedIds = getUserAssignedClasses(req.user).map(c => c.id);
    classes = classes.filter(c => assignedIds.includes(c.id));
  } else if (req.user.role === 'Security Team') {
    classes = classes.map(c => ({
      ...c,
      pending_permissions: 0,
      rejected_permissions: 0,
      total_permissions: c.approved_permissions
    }));
  }

  const result = batches.map(b => ({
    ...b,
    classes: classes.filter(c => c.batch_id === b.id)
  }));

  res.json(result);
});

// Get classes with assigned teachers and engineers (scoped for Teacher / Class Engineers)
app.get('/api/classes', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Human Resources', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Class Teacher', 'Teacher', 'Class Engineers', 'Security Team'), (req, res) => {
  let classes = db.prepare(`
    SELECT c.*, b.name as batch_name, b.name_ar as batch_name_ar, b.code as batch_code,
      (SELECT COUNT(*) FROM students WHERE class_id = c.id) as student_count,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id) as total_permissions,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id AND status = 'Approved') as approved_permissions,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id AND status = 'Pending') as pending_permissions,
      (SELECT COUNT(*) FROM permission_requests WHERE class_id = c.id AND status = 'Rejected') as rejected_permissions
    FROM classes c
    JOIN batches b ON c.batch_id = b.id
    ORDER BY b.order_num ASC, c.code ASC
  `).all();

  if (req.user.role === 'Class Teacher' || req.user.role === 'Teacher' || req.user.role === 'Class Engineers') {
    const assignedIds = getUserAssignedClasses(req.user).map(c => c.id);
    if (assignedIds.length === 0) {
      return res.json([]);
    }
    classes = classes.filter(c => assignedIds.includes(c.id));
  } else if (req.user.role === 'Security Team') {
    classes = classes.map(c => ({
      ...c,
      pending_permissions: 0,
      rejected_permissions: 0,
      total_permissions: c.approved_permissions
    }));
  }

  const includeStaffContact = ['Super Admin', 'School Principal', 'Human Resources'].includes(req.user.role);
  const teachers = db.prepare(`
    SELECT ct.class_id, u.id as user_id, u.full_name, u.full_name_ar, u.email, u.phone
    FROM class_teachers ct
    JOIN users u ON ct.user_id = u.id
  `).all().map(t => includeStaffContact ? t : {
    class_id: t.class_id,
    user_id: t.user_id,
    full_name: t.full_name,
    full_name_ar: t.full_name_ar
  });

  const engineers = db.prepare(`
    SELECT ce.class_id, u.id as user_id, u.full_name, u.full_name_ar, u.email, u.phone, ce.role_title, ce.role_title_ar
    FROM class_engineers ce
    JOIN users u ON ce.user_id = u.id
  `).all().map(e => includeStaffContact ? e : {
    class_id: e.class_id,
    user_id: e.user_id,
    full_name: e.full_name,
    full_name_ar: e.full_name_ar,
    role_title: e.role_title,
    role_title_ar: e.role_title_ar
  });

  const response = classes.map(cls => ({
    ...cls,
    teachers: teachers.filter(t => t.class_id === cls.id),
    engineers: engineers.filter(e => e.class_id === cls.id)
  }));

  res.json(response);
});

// Get single class details with all its students
app.get('/api/classes/:id', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Class Teacher', 'Teacher', 'Class Engineers'), (req, res) => {
  const cls = db.prepare(`
    SELECT c.*, b.name as batch_name, b.name_ar as batch_name_ar, b.code as batch_code
    FROM classes c
    JOIN batches b ON c.batch_id = b.id
    WHERE c.id = ? OR c.code = ?
  `).get(req.params.id, req.params.id);

  if (!cls) {
    return res.status(404).json({ error: 'Class not found' });
  }

  if (req.user.role === 'Class Teacher' || req.user.role === 'Teacher' || req.user.role === 'Class Engineers') {
    const assignedIds = getUserAssignedClasses(req.user).map(c => c.id);
    if (!assignedIds.includes(cls.id)) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to this class.' });
    }
  }

  const rawStudents = db.prepare(`
    SELECT s.*,
      (SELECT COUNT(*) FROM permission_requests WHERE student_id = s.id) as permission_count,
      (SELECT COUNT(*) FROM permission_requests WHERE student_id = s.id AND status = 'Approved') as approved_count,
      (SELECT COUNT(*) FROM permission_requests WHERE student_id = s.id AND status = 'Pending') as pending_count,
      (SELECT COUNT(*) FROM permission_requests WHERE student_id = s.id AND status = 'Rejected') as rejected_count
    FROM students s
    WHERE s.class_id = ?
    ORDER BY s.student_id ASC
  `).all(cls.id);

  const isTeacherOrEngineer = req.user.role === 'Class Teacher' || req.user.role === 'Teacher' || req.user.role === 'Class Engineers';
  const students = isTeacherOrEngineer
    ? rawStudents.map(({ national_id, birth_date, address, ...rest }) => rest)
    : rawStudents;

  const rawTeachers = db.prepare(`
    SELECT u.id, u.full_name, u.full_name_ar, u.email, u.phone, ct.is_primary
    FROM class_teachers ct
    JOIN users u ON ct.user_id = u.id
    WHERE ct.class_id = ?
  `).all(cls.id);

  const rawEngineers = db.prepare(`
    SELECT u.id, u.full_name, u.full_name_ar, u.email, u.phone, ce.role_title, ce.role_title_ar
    FROM class_engineers ce
    JOIN users u ON ce.user_id = u.id
    WHERE ce.class_id = ?
  `).all(cls.id);

  const includeStaffContact = ['Super Admin', 'School Principal'].includes(req.user.role);
  const teachers = includeStaffContact
    ? rawTeachers
    : rawTeachers.map(({ email, phone, ...rest }) => rest);

  const engineers = includeStaffContact
    ? rawEngineers
    : rawEngineers.map(({ email, phone, ...rest }) => rest);

  res.json({
    class: cls,
    students,
    teachers,
    engineers
  });
});

// Super Admin: Assign teacher or engineer to class
app.post('/api/classes/:id/assign', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
  const classId = req.params.id;
  const { type, userId, roleTitle, roleTitleAr } = req.body || {};

  const cls = db.prepare('SELECT id, code FROM classes WHERE id = ? OR code = ?').get(classId, classId);
  if (!cls) {
    return res.status(404).json({ error: 'Class not found.' });
  }

  if (!['teacher', 'engineer'].includes(type)) {
    return res.status(400).json({ error: "Assignment type must be 'teacher' or 'engineer'." });
  }

  if (!userId) {
    return res.status(400).json({ error: 'Staff userId is required.' });
  }

  const expectedRoles = type === 'teacher' ? ['Teacher', 'Class Teacher'] : ['Class Engineers'];
  const targetUser = db.prepare('SELECT id, role, account_status FROM users WHERE id = ?').get(userId);
  if (!targetUser || !expectedRoles.includes(targetUser.role) || (targetUser.account_status && targetUser.account_status !== 'active')) {
    return res.status(400).json({ error: `Target user must be an active '${expectedRoles[0]}'.` });
  }

  if (type === 'teacher') {
    const id = 'ct_' + Date.now();
    db.prepare(`
      INSERT OR REPLACE INTO class_teachers (id, class_id, user_id, is_primary)
      VALUES (?, ?, ?, 1)
    `).run(id, cls.id, userId);
  } else {
    const id = 'ce_' + Date.now();
    db.prepare(`
      INSERT OR REPLACE INTO class_engineers (id, class_id, user_id, role_title, role_title_ar)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, cls.id, userId, roleTitle || 'Software Engineer', roleTitleAr || 'مهندس برمجيات');
  }

  logAudit(req.user.id, req.user.full_name, req.user.role, 'ASSIGN_CLASS_STAFF', 'Class', cls.id, `Assigned ${type} ${userId} to class ${cls.code}`, req);
  res.json({ success: true, message: 'Class staff assigned successfully.' });
});

// ==========================================
// 3. STUDENTS & RECORDS
// ==========================================

// Search & list students (strictly role- and class-scoped; Security Team and unassigned Teachers see none)
app.get('/api/students', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Class Teacher', 'Teacher', 'Class Engineers', 'Student'), (req, res) => {
  const { query, batch_id, class_id, limit = 50, page = 1 } = req.query;

  // Student role restriction: Students can only see their own profile
  if (req.user.role === 'Student') {
    const std = db.prepare(`
      SELECT s.*, b.name as batch_name, b.name_ar as batch_name_ar, c.name as class_name, c.name_ar as class_name_ar, c.code as class_code
      FROM students s
      JOIN batches b ON s.batch_id = b.id
      JOIN classes c ON s.class_id = c.id
      WHERE s.user_id = ?
    `).get(req.user.id);
    return res.json({ students: std ? [std] : [], total: std ? 1 : 0 });
  }

  const isTeacherOrEngineer = req.user.role === 'Class Teacher' || req.user.role === 'Teacher' || req.user.role === 'Class Engineers';
  let assignedClassIds = [];
  if (isTeacherOrEngineer) {
    assignedClassIds = getUserAssignedClasses(req.user).map(c => c.id);
    if (assignedClassIds.length === 0) {
      return res.json({ students: [], total: 0, page: parseInt(page), limit: parseInt(limit) });
    }
    if (class_id && !assignedClassIds.includes(class_id)) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to this class.' });
    }
  }

  let sql = `
    SELECT s.*, b.name as batch_name, b.name_ar as batch_name_ar, b.code as batch_code,
           c.name as class_name, c.name_ar as class_name_ar, c.code as class_code,
           (SELECT COUNT(*) FROM permission_requests WHERE student_id = s.id) as permission_count,
           (SELECT COUNT(*) FROM permission_requests WHERE student_id = s.id AND status = 'Approved') as approved_count
    FROM students s
    JOIN batches b ON s.batch_id = b.id
    JOIN classes c ON s.class_id = c.id
    WHERE 1=1
  `;
  const params = [];

  if (isTeacherOrEngineer) {
    sql += ` AND s.class_id IN (${assignedClassIds.map(() => '?').join(',')})`;
    params.push(...assignedClassIds);
  }

  if (query) {
    if (isTeacherOrEngineer) {
      sql += ` AND (s.full_name LIKE ? OR s.full_name_ar LIKE ? OR s.student_id LIKE ?)`;
      const q = `%${query}%`;
      params.push(q, q, q);
    } else {
      sql += ` AND (s.full_name LIKE ? OR s.full_name_ar LIKE ? OR s.student_id LIKE ? OR s.national_id LIKE ?)`;
      const q = `%${query}%`;
      params.push(q, q, q, q);
    }
  }

  if (batch_id) {
    sql += ` AND s.batch_id = ?`;
    params.push(batch_id);
  }

  if (class_id) {
    sql += ` AND s.class_id = ?`;
    params.push(class_id);
  }

  sql += ` ORDER BY s.student_id ASC LIMIT ? OFFSET ?`;
  const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500);
  const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (parsedPage - 1) * parsedLimit;
  params.push(parsedLimit, offset);

  const rawStudents = db.prepare(sql).all(...params);
  const students = isTeacherOrEngineer
    ? rawStudents.map(({ national_id, birth_date, address, ...rest }) => rest)
    : rawStudents;

  // Count total for pagination
  let countSql = `SELECT COUNT(*) as cnt FROM students s WHERE 1=1`;
  const countParams = [];
  if (isTeacherOrEngineer) {
    countSql += ` AND s.class_id IN (${assignedClassIds.map(() => '?').join(',')})`;
    countParams.push(...assignedClassIds);
  }
  if (query) {
    if (isTeacherOrEngineer) {
      countSql += ` AND (s.full_name LIKE ? OR s.full_name_ar LIKE ? OR s.student_id LIKE ?)`;
      const q = `%${query}%`;
      countParams.push(q, q, q);
    } else {
      countSql += ` AND (s.full_name LIKE ? OR s.full_name_ar LIKE ? OR s.student_id LIKE ? OR s.national_id LIKE ?)`;
      const q = `%${query}%`;
      countParams.push(q, q, q, q);
    }
  }
  if (batch_id) { countSql += ` AND s.batch_id = ?`; countParams.push(batch_id); }
  if (class_id) { countSql += ` AND s.class_id = ?`; countParams.push(class_id); }
  const total = db.prepare(countSql).get(...countParams).cnt;

  res.json({ students, total, page: parsedPage, limit: parsedLimit });
});

// Single student profile with full permission history
app.get('/api/students/:id', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Class Teacher', 'Teacher', 'Class Engineers', 'Student'), (req, res) => {
  const rawStudent = db.prepare(`
    SELECT s.*, b.name as batch_name, b.name_ar as batch_name_ar, b.code as batch_code,
           c.name as class_name, c.name_ar as class_name_ar, c.code as class_code
    FROM students s
    JOIN batches b ON s.batch_id = b.id
    JOIN classes c ON s.class_id = c.id
    WHERE s.id = ? OR s.student_id = ?
  `).get(req.params.id, req.params.id);

  if (!rawStudent) {
    return res.status(404).json({ error: 'Student not found' });
  }

  // If role is Student, prevent viewing other students
  if (req.user.role === 'Student' && rawStudent.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Access denied: Students can only view their own requests.' });
  }

  const isTeacherOrEngineer = req.user.role === 'Class Teacher' || req.user.role === 'Teacher' || req.user.role === 'Class Engineers';
  if (isTeacherOrEngineer) {
    const assignedClassIds = getUserAssignedClasses(req.user).map(c => c.id);
    if (!assignedClassIds.includes(rawStudent.class_id)) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to this student class.' });
    }
  }

  let student = rawStudent;
  if (isTeacherOrEngineer) {
    const { national_id, birth_date, address, ...safeStudent } = rawStudent;
    student = safeStudent;
  }

  // Fetch full permission history
  const permissions = db.prepare(`
    SELECT pr.*,
           (SELECT json_group_array(json_object(
              'stage', pa.stage,
              'stage_ar', pa.stage_ar,
              'status', pa.status,
              'approver_name', pa.approver_name,
              'decision_date', pa.decision_date,
              'decision_time', pa.decision_time,
              'comments', pa.comments
           )) FROM permission_approvals pa WHERE pa.request_id = pr.id) as approvals_json,
           (SELECT token FROM qr_verification_tokens WHERE request_id = pr.id) as qr_token,
           (SELECT exit_timestamp FROM student_exit_records WHERE request_id = pr.id) as exit_timestamp,
           (SELECT security_officer_name FROM student_exit_records WHERE request_id = pr.id) as exit_officer
    FROM permission_requests pr
    WHERE pr.student_id = ?
    ORDER BY pr.submission_time DESC
  `).all(student.id);

  const formattedPermissions = permissions.map(p => ({
    ...p,
    approvals: p.approvals_json ? JSON.parse(p.approvals_json) : []
  }));

  res.json({
    student,
    permissions: formattedPermissions
  });
});

// ==========================================
// 3B. STUDENT AFFAIRS OFFICIAL REGISTRATION & 6-DIGIT CODE MANAGEMENT
// ==========================================

// List / Search official student registration records (Student Affairs & Super Admin ONLY)
app.get('/api/student-affairs/students', authenticateToken, authorizeRoles('Student Affairs', 'Super Admin'), (req, res) => {
  const { query = '' } = req.query;
  const cleanQ = String(query || '').trim();

  let sql = `
    SELECT
      s.id,
      s.student_id,
      s.full_name_ar,
      s.full_name,
      s.user_id,
      s.status,
      s.created_at,
      s.updated_at,
      CASE WHEN s.user_id IS NOT NULL AND u.id IS NOT NULL THEN 1 ELSE 0 END AS is_registered,
      u.email AS account_email
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    WHERE 1=1
  `;
  const params = [];
  if (cleanQ) {
    sql += ` AND (s.full_name_ar LIKE ? OR s.student_id LIKE ? OR s.full_name LIKE ?)`;
    const qLike = `%${cleanQ}%`;
    params.push(qLike, qLike, qLike);
  }
  sql += ` ORDER BY COALESCE(s.updated_at, s.created_at) DESC, s.student_id ASC`;

  const students = db.prepare(sql).all(...params).map((row) => ({
    ...row,
    is_registered: Boolean(row.is_registered)
  }));

  res.json({ students, total: students.length });
});

// Add official student record (Student Affairs & Super Admin ONLY)
app.post('/api/student-affairs/students', authenticateToken, authorizeRoles('Student Affairs', 'Super Admin'), (req, res) => {
  const { full_name_ar, student_id } = req.body || {};
  const fieldErrors = {};

  const arErr = validateArabicFullName(full_name_ar);
  if (arErr) fieldErrors.full_name_ar = arErr;

  const codeErr = validateStudentCode6(student_id);
  if (codeErr) fieldErrors.student_id = codeErr;

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({ error: Object.values(fieldErrors)[0], fieldErrors });
  }

  const cleanNameAr = normalizeArabicName(full_name_ar);
  const cleanCode = String(student_id).trim();

  const existing = db.prepare('SELECT id FROM students WHERE student_id = ?').get(cleanCode);
  if (existing) {
    return res.status(400).json({
      error: 'كود الطالب مسجل بالفعل لطالب آخر في النظام.',
      fieldErrors: { student_id: 'كود الطالب مسجل بالفعل لطالب آخر.' }
    });
  }

  const defaultBatch = db.prepare('SELECT id FROM batches ORDER BY order_num ASC LIMIT 1').get();
  const defaultClass = db.prepare('SELECT id FROM classes WHERE batch_id = ? ORDER BY code ASC LIMIT 1').get(defaultBatch?.id || 'b_junior');
  const batchId = defaultBatch?.id || 'b_junior';
  const classId = defaultClass?.id || 'c_j1';

  const id = 'std_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO students (
      id, user_id, student_id, full_name, full_name_ar, batch_id, class_id,
      parent_name, parent_phone, status, created_at, updated_at
    ) VALUES (?, NULL, ?, '', ?, ?, ?, 'غير محدد', '01000000000', 'active', ?, ?)
  `).run(id, cleanCode, cleanNameAr, batchId, classId, now, now);

  logAudit(
    req.user.id,
    req.user.full_name_ar || req.user.full_name,
    req.user.role,
    'CREATE_OFFICIAL_STUDENT',
    'Student',
    id,
    `شئون الطلاب: إضافة طالب رسمي (${cleanNameAr}) بكود (${cleanCode})`,
    req
  );

  const created = db.prepare(`
    SELECT id, student_id, full_name_ar, full_name, user_id, status, created_at, updated_at
    FROM students WHERE id = ?
  `).get(id);

  res.status(201).json({
    success: true,
    message: 'تم إضافة الطالب بنجاح إلى السجل الرسمي.',
    student: { ...created, is_registered: false }
  });
});

// Edit existing official student record via immutable id (Student Affairs & Super Admin ONLY)
app.put('/api/student-affairs/students/:id', authenticateToken, authorizeRoles('Student Affairs', 'Super Admin'), (req, res) => {
  const internalId = req.params.id;
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(internalId);
  if (!existing) {
    return res.status(404).json({ error: 'سجل الطالب غير موجود.' });
  }

  const { full_name_ar, student_id } = req.body || {};
  const fieldErrors = {};

  const arErr = validateArabicFullName(full_name_ar);
  if (arErr) fieldErrors.full_name_ar = arErr;

  const codeErr = validateStudentCode6(student_id);
  if (codeErr) fieldErrors.student_id = codeErr;

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({ error: Object.values(fieldErrors)[0], fieldErrors });
  }

  const cleanNameAr = normalizeArabicName(full_name_ar);
  const cleanCode = String(student_id).trim();

  const duplicateCode = db.prepare('SELECT id FROM students WHERE student_id = ? AND id != ?').get(cleanCode, internalId);
  if (duplicateCode) {
    return res.status(400).json({
      error: 'كود الطالب الجديد مسجل بالفعل لطالب آخر.',
      fieldErrors: { student_id: 'كود الطالب مسجل بالفعل لطالب آخر.' }
    });
  }

  const oldNameAr = existing.full_name_ar;
  const oldCode = existing.student_id;
  const now = new Date().toISOString();

  runInTransaction(() => {
    db.prepare(`
      UPDATE students
      SET full_name_ar = ?,
          student_id = ?,
          updated_at = ?
      WHERE id = ?
    `).run(cleanNameAr, cleanCode, now, internalId);

    if (existing.user_id) {
      const linkedUser = db.prepare('SELECT id, username FROM users WHERE id = ?').get(existing.user_id);
      if (linkedUser) {
        const conflictingUsername = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(cleanCode, linkedUser.id);
        const nextUsername = conflictingUsername ? linkedUser.username : cleanCode;
        db.prepare(`
          UPDATE users
          SET full_name_ar = ?,
              username = ?
          WHERE id = ?
        `).run(cleanNameAr, nextUsername, linkedUser.id);
      }
    }
  });

  logAudit(
    req.user.id,
    req.user.full_name_ar || req.user.full_name,
    req.user.role,
    'UPDATE_OFFICIAL_STUDENT',
    'Student',
    internalId,
    `شئون الطلاب: تعديل سجل الطالب [${internalId}] من الاسم (${oldNameAr}) والكود (${oldCode}) إلى الاسم (${cleanNameAr}) والكود (${cleanCode})`,
    req
  );

  const updated = db.prepare(`
    SELECT
      s.id,
      s.student_id,
      s.full_name_ar,
      s.full_name,
      s.user_id,
      s.status,
      s.created_at,
      s.updated_at,
      CASE WHEN s.user_id IS NOT NULL AND u.id IS NOT NULL THEN 1 ELSE 0 END AS is_registered,
      u.email AS account_email
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    WHERE s.id = ?
  `).get(internalId);

  res.json({
    success: true,
    message: 'تم تحديث بيانات الطالب بنجاح.',
    student: { ...updated, is_registered: Boolean(updated.is_registered) }
  });
});

// Add new student (Student Affairs & Super Admin ONLY - enforces official 6-digit student code)
app.post('/api/students', authenticateToken, authorizeRoles('Student Affairs', 'Super Admin'), (req, res) => {
  const {
    student_id, full_name, full_name_ar, batch_id, class_id,
    parent_name, parent_phone, parent_relationship, parent_relationship_ar,
    national_id, birth_date, address, photo_url
  } = req.body || {};

  if (!student_id || !full_name || !full_name_ar || !batch_id || !class_id || !parent_name || !parent_phone) {
    return res.status(400).json({ error: 'All mandatory student and guardian fields are required.' });
  }

  const arErr = validateArabicFullName(full_name_ar);
  if (arErr) return res.status(400).json({ error: arErr });

  const enErr = validateEnglishFullName(full_name);
  if (enErr) return res.status(400).json({ error: enErr });

  const phoneErr = validateEgyptianPhone(parent_phone, 'رقم هاتف ولي الأمر');
  if (phoneErr) return res.status(400).json({ error: phoneErr });

  const cleanNationalId = national_id ? String(national_id).trim() : null;
  if (cleanNationalId) {
    const natErr = validateEgyptianNationalId(cleanNationalId);
    if (natErr) return res.status(400).json({ error: natErr });
  }

  const cleanNumericStudentId = String(student_id).trim();
  const codeErr = validateStudentCode6(cleanNumericStudentId);
  if (codeErr) {
    return res.status(400).json({ error: codeErr });
  }

  const batchRow = db.prepare('SELECT id FROM batches WHERE id = ?').get(batch_id);
  if (!batchRow) {
    return res.status(400).json({ error: 'الصف الدراسي المحدد غير موجود.' });
  }
  const classRow = db.prepare('SELECT id FROM classes WHERE id = ? AND batch_id = ?').get(class_id, batch_id);
  if (!classRow) {
    return res.status(400).json({ error: 'الفصل الدراسي المحدد غير مرتبط بالصف المختار.' });
  }

  const existing = db.prepare('SELECT id FROM students WHERE student_id = ?').get(cleanNumericStudentId);
  if (existing) {
    return res.status(400).json({ error: 'كود الطالب مسجل بالفعل في النظام.' });
  }

  const id = 'std_' + Date.now();
  const cleanNameEn = String(full_name).trim().replace(/\s+/g, ' ');
  const cleanNameAr = normalizeArabicName(full_name_ar);
  const cleanParentPhone = normalizeEgyptianPhone11(parent_phone);
  const cleanParentName = String(parent_name).trim().replace(/\s+/g, ' ');
  const now = new Date().toISOString();

  // Store official student record without pre-creating hardcoded password accounts;
  // Student completes Sign Up securely using the server activation code.
  db.prepare(`
    INSERT INTO students (
      id, user_id, student_id, full_name, full_name_ar, batch_id, class_id, photo_url,
      parent_name, parent_phone, parent_relationship, parent_relationship_ar, national_id, birth_date, address, status, created_at, updated_at
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `).run(
    id, cleanNumericStudentId, cleanNameEn, cleanNameAr, batch_id, class_id, photo_url || null,
    cleanParentName, cleanParentPhone, parent_relationship || 'Father', parent_relationship_ar || 'الأب',
    cleanNationalId, birth_date || null, address || null, now, now
  );

  logAudit(req.user.id, req.user.full_name, req.user.role, 'CREATE_STUDENT', 'Student', id, `Registered new student ${cleanNameEn} (${cleanNumericStudentId}) in class ${class_id}`, req);

  res.status(201).json({ success: true, student_id: id, message: 'تم حفظ سجل الطالب الرسمي بنجاح. يمكن للطالب تفعيل حسابه عبر صفحة التسجيل.' });
});

// Edit student (Student Affairs & Super Admin ONLY)
app.put('/api/students/:id', authenticateToken, authorizeRoles('Student Affairs', 'Super Admin'), (req, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Student not found' });
  }

  const {
    student_id, full_name, full_name_ar, batch_id, class_id,
    parent_name, parent_phone, parent_relationship, parent_relationship_ar,
    national_id, birth_date, address, photo_url, status
  } = req.body;

  let nextCode = existing.student_id;
  if (student_id !== undefined) {
    const cleanCode = String(student_id).trim();
    const codeErr = validateStudentCode6(cleanCode);
    if (codeErr) return res.status(400).json({ error: codeErr });
    const dup = db.prepare('SELECT id FROM students WHERE student_id = ? AND id != ?').get(cleanCode, id);
    if (dup) return res.status(400).json({ error: 'كود الطالب مسجل بالفعل لطالب آخر.' });
    nextCode = cleanCode;
  }

  let nextNameAr = existing.full_name_ar;
  if (full_name_ar !== undefined) {
    const arErr = validateArabicFullName(full_name_ar);
    if (arErr) return res.status(400).json({ error: arErr });
    nextNameAr = normalizeArabicName(full_name_ar);
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE students
    SET student_id = ?,
        full_name = coalesce(?, full_name),
        full_name_ar = ?,
        batch_id = coalesce(?, batch_id),
        class_id = coalesce(?, class_id),
        parent_name = coalesce(?, parent_name),
        parent_phone = coalesce(?, parent_phone),
        parent_relationship = coalesce(?, parent_relationship),
        parent_relationship_ar = coalesce(?, parent_relationship_ar),
        national_id = coalesce(?, national_id),
        birth_date = coalesce(?, birth_date),
        address = coalesce(?, address),
        photo_url = coalesce(?, photo_url),
        status = coalesce(?, status),
        updated_at = ?
    WHERE id = ?
  `).run(
    nextCode, full_name, nextNameAr, batch_id, class_id, parent_name, parent_phone,
    parent_relationship, parent_relationship_ar, national_id, birth_date,
    address, photo_url, status, now, id
  );

  if (existing.user_id) {
    db.prepare('UPDATE users SET full_name_ar = coalesce(?, full_name_ar) WHERE id = ?').run(nextNameAr, existing.user_id);
  }

  logAudit(req.user.id, req.user.full_name, req.user.role, 'UPDATE_STUDENT', 'Student', id, `Updated student record ${id}`, req);
  res.json({ success: true, message: 'Student record updated successfully.' });
});

// ==========================================
// 4. STUDENT EXIT PERMISSION REQUESTS
// ==========================================

// List permission requests according to role (with schedule-targeted visibility)
app.get('/api/permissions', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Class Teacher', 'Teacher', 'Class Engineers', 'Student'), (req, res) => {
  const { status, query, class_id } = req.query;

  let sql = `
    SELECT pr.*,
           s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code, s.photo_url as student_photo,
           s.parent_name, s.parent_phone,
           b.name as batch_name, b.name_ar as batch_name_ar, b.code as batch_code,
           c.name as class_name, c.name_ar as class_name_ar, c.code as class_code,
           (SELECT token FROM qr_verification_tokens WHERE request_id = pr.id) as qr_token,
           (SELECT exit_timestamp FROM student_exit_records WHERE request_id = pr.id) as exit_timestamp
    FROM permission_requests pr
    JOIN students s ON pr.student_id = s.id
    JOIN batches b ON pr.batch_id = b.id
    JOIN classes c ON pr.class_id = c.id
    WHERE 1=1
  `;
  const params = [];

  // Role-based visibility
  if (req.user.role === 'Student') {
    sql += ` AND s.user_id = ?`;
    params.push(req.user.id);
  } else if (req.user.role === 'Teacher' || req.user.role === 'Class Teacher' || req.user.role === 'Class Engineers') {
    const assignedClassIds = getUserAssignedClasses(req.user).map(r => r.id);
    if (class_id && !assignedClassIds.includes(class_id)) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to this class.' });
    }
    if (assignedClassIds.length > 0) {
      sql += ` AND (pr.class_id IN (${assignedClassIds.map(() => '?').join(',')}) OR EXISTS (
        SELECT 1 FROM notifications n
        WHERE n.recipient_user_id = ? AND n.entity_type = 'student_permission' AND n.entity_id = pr.id
      ))`;
      params.push(...assignedClassIds, req.user.id);
    } else {
      sql += ` AND EXISTS (
        SELECT 1 FROM notifications n
        WHERE n.recipient_user_id = ? AND n.entity_type = 'student_permission' AND n.entity_id = pr.id
      )`;
      params.push(req.user.id);
    }
  }

  if (status && status !== 'all') {
    sql += ` AND pr.status = ?`;
    params.push(status);
  }

  if (class_id) {
    sql += ` AND pr.class_id = ?`;
    params.push(class_id);
  }

  if (query) {
    sql += ` AND (s.full_name LIKE ? OR s.full_name_ar LIKE ? OR s.student_id LIKE ? OR pr.request_number LIKE ?)`;
    const q = `%${query}%`;
    params.push(q, q, q, q);
  }

  sql += ` ORDER BY pr.submission_time DESC`;
  const requests = db.prepare(sql).all(...params);

  // Attach 4 approval states to each request
  const approvalStmt = db.prepare(`
    SELECT stage, stage_ar, status, approver_name, approver_role, decision_date, decision_time, comments
    FROM permission_approvals
    WHERE request_id = ?
    ORDER BY
      CASE stage
        WHEN 'Class Teacher' THEN 1
        WHEN 'Student Affairs' THEN 2
        WHEN 'Social Worker' THEN 3
        WHEN 'Psychological Specialist' THEN 4
      END
  `);

  const enrichedRequests = requests.map(r => ({
    ...r,
    approvals: approvalStmt.all(r.id),
    supporting_documents: r.supporting_documents ? JSON.parse(r.supporting_documents) : []
  }));

  res.json(enrichedRequests);
});

// Single permission details
app.get('/api/permissions/:id', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Class Teacher', 'Teacher', 'Class Engineers', 'Student'), (req, res) => {
  const reqId = req.params.id;

  const pr = db.prepare(`
    SELECT pr.*,
           s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code, s.photo_url as student_photo,
           s.parent_name, s.parent_phone, s.parent_relationship, s.parent_relationship_ar, s.national_id as student_national_id,
           b.name as batch_name, b.name_ar as batch_name_ar, b.code as batch_code,
           c.name as class_name, c.name_ar as class_name_ar, c.code as class_code,
           u.full_name as submitter_full_name, u.role as submitter_role
    FROM permission_requests pr
    JOIN students s ON pr.student_id = s.id
    JOIN batches b ON pr.batch_id = b.id
    JOIN classes c ON pr.class_id = c.id
    JOIN users u ON pr.submitted_by_user_id = u.id
    WHERE pr.id = ? OR pr.request_number = ?
  `).get(reqId, reqId);

  if (!pr) {
    return res.status(404).json({ error: 'Permission request not found' });
  }

  // Student / Teacher / Class Engineer access check
  if (req.user.role === 'Student') {
    const studentUser = db.prepare('SELECT user_id FROM students WHERE id = ?').get(pr.student_id);
    if (studentUser?.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: Students can only view their own requests.' });
    }
  } else if (req.user.role === 'Teacher' || req.user.role === 'Class Teacher' || req.user.role === 'Class Engineers') {
    const assignedClassIds = getUserAssignedClasses(req.user).map(c => c.id);
    const notified = db.prepare(`
      SELECT id FROM notifications
      WHERE recipient_user_id = ? AND entity_type = 'student_permission' AND entity_id = ?
      LIMIT 1
    `).get(req.user.id, pr.id);
    if (!assignedClassIds.includes(pr.class_id) && !notified) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to this student class.' });
    }
  }

  const responsePr = (req.user.role === 'Class Teacher' || req.user.role === 'Class Engineers' || req.user.role === 'Teacher')
    ? (() => { const { student_national_id, ...rest } = pr; return rest; })()
    : pr;

  // Approvals list
  const approvals = db.prepare(`
    SELECT * FROM permission_approvals
    WHERE request_id = ?
    ORDER BY
      CASE stage
        WHEN 'Class Teacher' THEN 1
        WHEN 'Student Affairs' THEN 2
        WHEN 'Social Worker' THEN 3
        WHEN 'Psychological Specialist' THEN 4
      END
  `).all(pr.id);

  // QR Token if generated
  const qrToken = db.prepare('SELECT * FROM qr_verification_tokens WHERE request_id = ?').get(pr.id);

  // Exit record if used
  const exitRecord = db.prepare('SELECT * FROM student_exit_records WHERE request_id = ?').get(pr.id);

  res.json({
    ...responsePr,
    approvals,
    qrToken,
    exitRecord,
    supporting_documents: responsePr.supporting_documents ? JSON.parse(responsePr.supporting_documents) : []
  });
});

// SUBMIT NEW PERMISSION REQUEST (Core Feature)
// Only school staff (Student Affairs, Social Worker, or Super Admin) can officially submit!
app.post('/api/permissions', authenticateToken, authorizeRoles('Super Admin', 'Student Affairs', 'Social Worker'), async (req, res) => {
  const {
    student_id, reason, reason_ar, reason_details,
    request_date, exit_date, exit_time, expected_return_time,
    parent_guardian_info, parent_contact_phone, additional_notes,
    supporting_documents
  } = req.body;

  if (!student_id || !reason || !exit_date || !exit_time || !parent_guardian_info) {
    return res.status(400).json({ error: 'Student, reason, exit date, exit time, and parent information are mandatory.' });
  }

  const student = db.prepare(`
    SELECT s.*, b.name as batch_name, b.name_ar as batch_name_ar, c.name as class_name, c.name_ar as class_name_ar, c.code as class_code
    FROM students s
    JOIN batches b ON s.batch_id = b.id
    JOIN classes c ON s.class_id = c.id
    WHERE s.id = ? OR s.student_id = ?
  `).get(student_id, student_id);

  if (!student) {
    return res.status(404).json({ error: 'Selected student does not exist.' });
  }

  let sanitizedDocs = [];
  if (Array.isArray(supporting_documents)) {
    sanitizedDocs = supporting_documents
      .filter(d => d && typeof d === 'object')
      .map(d => {
        const rawName = path.basename(String(d.filename || d.url || ''));
        if (!/^doc-[A-Za-z0-9._-]+$/.test(rawName)) return null;
        return {
          id: typeof d.id === 'string' ? d.id : 'att_' + Date.now(),
          filename: rawName,
          original_name: String(d.original_name || d.originalName || rawName),
          originalName: String(d.originalName || d.original_name || rawName),
          mimetype: String(d.mimetype || ''),
          size: Number(d.size) || 0,
          url: `/api/uploads/${rawName}`,
          type: d.type === 'image' ? 'image' : 'document'
        };
      })
      .filter(Boolean);
  }

  const requestId = `req_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const currentDate = new Date().toISOString().split('T')[0];

  const { requestNumber, scheduleRouting } = runInTransaction(() => {
    const requestCount = db.prepare('SELECT COUNT(*) as cnt FROM permission_requests').get().cnt + 1;
    const reqNum = `PERM-2026-${String(requestCount).padStart(4, '0')}`;

    // 1. Insert Request into permission_requests
    db.prepare(`
      INSERT INTO permission_requests (
        id, request_number, student_id, batch_id, class_id, reason, reason_ar, reason_details,
        request_date, exit_date, exit_time, expected_return_time, parent_guardian_info, parent_contact_phone,
        additional_notes, supporting_documents, submitted_by_user_id, submitted_by_name, submitted_by_role,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
    `).run(
      requestId, reqNum, student.id, student.batch_id, student.class_id,
      reason, reason_ar || reason, reason_details || '',
      request_date || currentDate, exit_date, exit_time, expected_return_time || 'Next Academic Day',
      parent_guardian_info, parent_contact_phone || student.parent_phone,
      additional_notes || '', JSON.stringify(sanitizedDocs),
      req.user.id, req.user.full_name, req.user.role
    );

    // 2. Initialize 4 Mandatory Approval Records in Pending state
    const insertApproval = db.prepare(`
      INSERT INTO permission_approvals (id, request_id, stage, stage_ar, status)
      VALUES (?, ?, ?, ?, 'Pending')
    `);

    insertApproval.run('app_' + requestId + '_1', requestId, 'Class Teacher', 'معلم الفصل');
    insertApproval.run('app_' + requestId + '_2', requestId, 'Student Affairs', 'شئون الطلاب');
    insertApproval.run('app_' + requestId + '_3', requestId, 'Social Worker', 'الأخصائي الاجتماعي');
    insertApproval.run('app_' + requestId + '_4', requestId, 'Psychological Specialist', 'الأخصائي النفسي');

    // 3. AUTOMATIC SCHEDULE-BASED TEACHER / ENGINEER IDENTIFICATION & NOTIFICATION ENGINE
    const { dayOfWeek, periodResolution, matches } = findScheduledEmployees(db, student.class_id, exit_date, exit_time);
    const matchedEmployeeIds = matches.map(m => m.employee_user_id);

    const recipientUserIds = new Set();
    if (matchedEmployeeIds.length > 0) {
      // Strictly notify ONLY the teacher(s)/engineer(s) matching class + date + period (incl. Break->Period 4/7 rule)
      matchedEmployeeIds.forEach(uid => recipientUserIds.add(uid));
    } else {
      // No schedule matched: never guess; notify Student Affairs for manual review + assigned Class Teacher
      const assignedClassTeachers = db.prepare('SELECT user_id FROM class_teachers WHERE class_id = ?').all(student.class_id);
      assignedClassTeachers.forEach(t => recipientUserIds.add(t.user_id));
    }

    // Preserve existing student approval workflow authorities
    const studentAffairsStaff = getActiveUserIdsByRoles(db, ['Student Affairs']);
    const socialWorkers = getActiveUserIdsByRoles(db, ['Social Worker']);
    const psychologicalSpecialists = getActiveUserIdsByRoles(db, ['Psychological Specialist']);

    studentAffairsStaff.forEach(uid => recipientUserIds.add(uid));
    socialWorkers.forEach(uid => recipientUserIds.add(uid));
    psychologicalSpecialists.forEach(uid => recipientUserIds.add(uid));

    const matchDetails = matches.map(m => `${m.full_name_ar || m.full_name} (${m.subject}${m.period_number ? `, P${m.period_number}` : ''}, ${m.start_time}-${m.end_time}${m.location ? `, ${m.location}` : ''})`).join(' | ');
    const breakNoteEn = periodResolution?.isBreak
      ? ` Exit falls in ${periodResolution.breakInfo.name_en} (${periodResolution.breakInfo.start_time}-${periodResolution.breakInfo.end_time}), routed to Period ${periodResolution.targetPeriod}.`
      : '';
    const breakNoteAr = periodResolution?.isBreak
      ? ` وقت الخروج يقع خلال ${periodResolution.breakInfo.name_ar} (${periodResolution.breakInfo.start_time}-${periodResolution.breakInfo.end_time}) وتم التوجيه إلى معلم الحصة ${periodResolution.targetPeriod}.`
      : '';
    const scheduleNoticeEn = matches.length > 0
      ? `Scheduled staff identified for Class ${student.class_code} (${dayOfWeek} at ${exit_time}): ${matchDetails}.${breakNoteEn}`
      : `No employee schedule matched Class ${student.class_code} on ${dayOfWeek || exit_date} at ${exit_time}.${breakNoteEn} Manual review assigned to Student Affairs and Class Teacher.`;
    const scheduleNoticeAr = matches.length > 0
      ? `تم تحديد المسؤول من الجدول الفعلي لفصل ${student.class_code}: ${matchDetails}.${breakNoteAr}`
      : `لم يتم العثور على جدول مطابق لفصل ${student.class_code} في هذا الموعد (${exit_date} ${exit_time}).${breakNoteAr} يلزم المراجعة اليدوية من شئون الطلاب ومعلم الفصل.`;

    for (const recipientId of recipientUserIds) {
      const isScheduleMatch = matchedEmployeeIds.includes(recipientId);
      createTargetedNotification(db, {
        recipientUserId: recipientId,
        entityType: 'student_permission',
        entityId: requestId,
        studentPermissionRequestId: requestId,
        title: `New Student Exit Request: ${student.full_name} (${student.class_code})`,
        titleAr: `طلب إذن خروج طالب: ${student.full_name_ar} (فصل ${student.class_code})`,
        message: `Exit request ${reqNum} for ${student.full_name} (${student.student_id}, Class ${student.class_code}) on ${exit_date} at ${exit_time}. ${scheduleNoticeEn}`,
        messageAr: `طلب إذن خروج ${reqNum} للطالب ${student.full_name_ar} (فصل ${student.class_code}) بتاريخ ${exit_date} الساعة ${exit_time}. ${scheduleNoticeAr}`,
        type: 'request_submitted',
        metadata: {
          requestId,
          requestNumber: reqNum,
          requestType: 'student_permission',
          requestingUser: req.user.full_name_ar || req.user.full_name,
          studentName: student.full_name,
          studentNameAr: student.full_name_ar,
          studentId: student.student_id,
          classCode: student.class_code,
          batchName: student.batch_name,
          reason: reason_ar || reason,
          date: exit_date,
          time: exit_time,
          status: 'Pending',
          scheduleMatched: matches.length > 0,
          notifiedBecauseScheduled: isScheduleMatch,
          breakRoutedToPeriod: periodResolution?.isBreak ? periodResolution.targetPeriod : null,
          manualReviewNeeded: matches.length === 0,
          availableActions: ['view_details', 'approve_stage', 'reject_stage']
        }
      });
    }

    return {
      requestNumber: reqNum,
      scheduleRouting: {
        dayOfWeek,
        targetPeriod: periodResolution?.targetPeriod || null,
        isBreak: Boolean(periodResolution?.isBreak),
        matched: matches.length > 0,
        matchedEmployees: matches.map(m => ({
          id: m.employee_user_id,
          name: m.full_name_ar || m.full_name,
          role: m.role,
          subject: m.subject,
          periodNumber: m.period_number || periodResolution?.targetPeriod || null,
          location: m.location || '',
          room: m.location || m.room || '',
          time: `${m.start_time}-${m.end_time}`
        }))
      }
    };
  });

  // 4. Log Audit
  logAudit(
    req.user.id, req.user.full_name, req.user.role,
    'SUBMIT_PERMISSION_REQUEST', 'Request', requestId,
    `Officially submitted permission request ${requestNumber} for student ${student.full_name} (Class ${student.class_code}); scheduleMatched=${scheduleRouting.matched}`,
    req
  );

  res.status(201).json({
    success: true,
    requestId,
    requestNumber,
    scheduleRouting,
    message: scheduleRouting.matched
      ? 'تم رفع طلب إذن الطالب وتوجيه الإشعار تلقائياً للمعلم/المهندس المسؤول طبقاً للجدول الفعلي وسلطات الاعتماد.'
      : 'تم رفع طلب إذن الطالب وإخطار شئون الطلاب ومعلم الفصل للمراجعة اليدوية لعدم تطابق جدول دراسي في هذا الموعد.'
  });
});

// ==========================================
// 5. FOUR-STAGE APPROVAL WORKFLOW ENGINE
// ==========================================

app.post('/api/approvals/:id/decide', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Class Teacher', 'Teacher', 'Student Affairs', 'Social Worker', 'Psychological Specialist'), async (req, res) => {
  const approvalId = req.params.id; // Or request_id with stage in body
  const { request_id, stage, decision, comments } = req.body;

  if (!decision || !['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Valid decision ("Approved" or "Rejected") is required.' });
  }

  // Lookup approval record
  let approval = null;
  if (approvalId && approvalId.startsWith('app_')) {
    approval = db.prepare('SELECT * FROM permission_approvals WHERE id = ?').get(approvalId);
  } else if (request_id && stage) {
    approval = db.prepare('SELECT * FROM permission_approvals WHERE request_id = ? AND stage = ?').get(request_id, stage);
  }

  if (!approval) {
    return res.status(404).json({ error: 'Approval stage record not found.' });
  }

  const request = db.prepare(`
    SELECT pr.*, s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code, s.photo_url as student_photo,
           s.user_id as student_user_id, c.code as class_code, b.name as batch_name
    FROM permission_requests pr
    JOIN students s ON pr.student_id = s.id
    JOIN classes c ON pr.class_id = c.id
    JOIN batches b ON pr.batch_id = b.id
    WHERE pr.id = ?
  `).get(approval.request_id);

  if (!request) {
    return res.status(404).json({ error: 'Associated permission request not found.' });
  }

  if (request.status !== 'Pending') {
    return res.status(400).json({ error: `Cannot modify approvals for a request with status '${request.status}'.` });
  }

  if (approval.status !== 'Pending') {
    return res.status(409).json({ error: `Approval stage '${approval.stage}' has already been decided (${approval.status}).` });
  }

  // AUTHORIZATION VALIDATION FOR EACH STAGE (Strict Least Privilege; deny by default):
  const isHighestOrPrincipal = req.user.role === 'Super Admin' || req.user.role === 'School Principal';
  if (approval.stage === 'Class Teacher') {
    if (!isHighestOrPrincipal) {
      if (!['Teacher', 'Class Teacher'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Only Teachers assigned to this class can approve the Class Teacher stage.' });
      }
      const teacherAssignments = db.prepare('SELECT class_id FROM class_teachers WHERE user_id = ?').all(req.user.id);
      if (!teacherAssignments.some(a => a.class_id === request.class_id)) {
        return res.status(403).json({ error: `You are not assigned as the Class Teacher for class ${request.class_code}.` });
      }
    }
  } else if (approval.stage === 'Student Affairs') {
    if (!isHighestOrPrincipal && req.user.role !== 'Student Affairs') {
      return res.status(403).json({ error: 'Only Student Affairs staff can complete this approval stage.' });
    }
  } else if (approval.stage === 'Social Worker') {
    if (!isHighestOrPrincipal && req.user.role !== 'Social Worker') {
      return res.status(403).json({ error: 'Only Social Workers can complete this approval stage.' });
    }
  } else if (approval.stage === 'Psychological Specialist') {
    if (!isHighestOrPrincipal && req.user.role !== 'Psychological Specialist') {
      return res.status(403).json({ error: 'Only Psychological Specialists can complete this approval stage.' });
    }
  } else {
    return res.status(403).json({ error: `Unauthorized approval stage '${approval.stage}'.` });
  }

  const now = new Date();
  const decisionDate = now.toISOString().split('T')[0];
  const decisionTime = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  // Pre-generate candidate QR payload outside synchronous SQLite transaction if approving
  let precomputedToken = null;
  let precomputedQrDataUrl = null;
  if (decision === 'Approved') {
    precomputedToken = `ESW-VERIFY-${crypto.randomBytes(8).toString('hex').toUpperCase()}-${request.class_code}-${request.student_code}`;
    precomputedQrDataUrl = await QRCode.toDataURL(precomputedToken, {
      width: 400,
      margin: 2,
      color: {
        dark: '#101B35', // Royal Navy
        light: '#FFFFFF'
      }
    });
  }

  let outcome;
  try {
    outcome = runInTransaction(() => {
      const latestApproval = db.prepare('SELECT status FROM permission_approvals WHERE id = ?').get(approval.id);
      const latestRequest = db.prepare('SELECT status FROM permission_requests WHERE id = ?').get(request.id);
      if (!latestRequest || latestRequest.status !== 'Pending') {
        const err = new Error(`Cannot modify approvals for a request with status '${latestRequest?.status || 'Unknown'}'.`);
        err.status = 400;
        throw err;
      }
      if (!latestApproval || latestApproval.status !== 'Pending') {
        const err = new Error(`Approval stage '${approval.stage}' has already been decided.`);
        err.status = 409;
        throw err;
      }

      // Update Approval record
      db.prepare(`
        UPDATE permission_approvals
        SET status = ?,
            approver_user_id = ?,
            approver_name = ?,
            approver_role = ?,
            decision_date = ?,
            decision_time = ?,
            comments = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        decision,
        req.user.id,
        req.user.full_name,
        req.user.role,
        decisionDate,
        decisionTime,
        comments || (decision === 'Approved' ? 'Approved officially.' : 'Request rejected.'),
        approval.id
      );

      // If REJECTED:
      if (decision === 'Rejected') {
        db.prepare(`
          UPDATE permission_requests
          SET status = 'Rejected',
              rejection_reason = ?,
              rejection_stage = ?,
              rejection_by_user_id = ?
          WHERE id = ?
        `).run(comments || 'Request rejected during approval stage.', approval.stage, req.user.id, request.id);

        db.prepare('UPDATE qr_verification_tokens SET is_revoked = 1, revoked_reason = ? WHERE request_id = ?')
          .run('Permission rejected by ' + req.user.full_name, request.id);

        const notifMsg = `Exit permission ${request.request_number} was rejected at the ${approval.stage} stage. Reason: ${comments || 'No comment provided'}`;
        const notifMsgAr = `تم رفض إذن الخروج ${request.request_number} في مرحلة ${approval.stage_ar}. السبب: ${comments || 'لم يتم ذكر سبب'}`;

        if (request.student_user_id) {
          createTargetedNotification(db, {
            recipientUserId: request.student_user_id,
            entityType: 'student_permission',
            entityId: request.id,
            studentPermissionRequestId: request.id,
            title: 'Exit Permission Rejected',
            titleAr: 'تم رفض طلب إذن الخروج',
            message: notifMsg,
            messageAr: notifMsgAr,
            type: 'request_rejected',
            metadata: {
              requestId: request.id,
              requestNumber: request.request_number,
              requestType: 'student_permission',
              date: request.exit_date,
              time: request.exit_time,
              status: 'Rejected'
            }
          });
        }

        return { rejected: true };
      }

      // If APPROVED: Check if ALL 4 stages are now Approved
      const allApprovals = db.prepare('SELECT stage, status FROM permission_approvals WHERE request_id = ?').all(request.id);
      const allApproved = allApprovals.length === 4 && allApprovals.every(a => a.status === 'Approved');

      if (allApproved) {
        const tokenId = 'token_' + Date.now();
        const expiresAt = `${request.exit_date} 23:59:59`;

        db.prepare(`
          INSERT OR REPLACE INTO qr_verification_tokens (id, request_id, token, qr_image_data, expires_at, is_revoked)
          VALUES (?, ?, ?, ?, ?, 0)
        `).run(tokenId, request.id, precomputedToken, precomputedQrDataUrl, expiresAt);

        db.prepare(`
          UPDATE permission_requests
          SET status = 'Approved', qr_token_id = ?
          WHERE id = ?
        `).run(tokenId, request.id);

        const securityUserIds = getActiveUserIdsByRoles(db, ['Security Team']);
        const approverNames = db.prepare('SELECT approver_name, stage_ar FROM permission_approvals WHERE request_id = ?').all(request.id)
          .map(a => `${a.stage_ar}: ${a.approver_name}`).join(' | ');

        for (const secId of securityUserIds) {
          createTargetedNotification(db, {
            recipientUserId: secId,
            entityType: 'student_permission',
            entityId: request.id,
            studentPermissionRequestId: request.id,
            title: `Authorized Student Exit: ${request.student_name} (${request.class_code})`,
            titleAr: `طالب مصرح له بالخروج: ${request.student_name_ar} (فصل ${request.class_code})`,
            message: `Student ${request.student_name} (${request.student_code}) has completed all 4 mandatory approvals. Authorized for exit at ${request.exit_time}.`,
            messageAr: `اكتملت الموافقات الأربع للطالب ${request.student_name_ar} (${request.student_code}، فصل ${request.class_code}). مصرح بالخروج في تمام ${request.exit_time}.`,
            type: 'request_approved_security',
            metadata: {
              requestId: request.id,
              requestNumber: request.request_number,
              requestType: 'student_permission',
              token: precomputedToken,
              studentName: request.student_name,
              studentNameAr: request.student_name_ar,
              studentId: request.student_code,
              classCode: request.class_code,
              date: request.exit_date,
              time: request.exit_time,
              status: 'Approved',
              approvers: approverNames
            }
          });
        }

        if (request.student_user_id) {
          createTargetedNotification(db, {
            recipientUserId: request.student_user_id,
            entityType: 'student_permission',
            entityId: request.id,
            studentPermissionRequestId: request.id,
            title: 'Exit Permission Approved! QR Code Ready',
            titleAr: 'تمت الموافقة على إذن الخروج! رمز QR متاح الآن',
            message: `Your exit permission for ${request.exit_time} has received all 4 required approvals. View your official QR code in your portal.`,
            messageAr: `تم اعتماد إذن الخروج الخاص بك لموعد ${request.exit_time} بعد اكتمال الموافقات الأربع. يمكنك الآن عرض رمز QR واستخدامه عند البوابة.`,
            type: 'request_approved_student',
            metadata: {
              requestId: request.id,
              requestNumber: request.request_number,
              requestType: 'student_permission',
              date: request.exit_date,
              time: request.exit_time,
              status: 'Approved',
              token: precomputedToken
            }
          });
        }

        return { allApproved: true, secureToken: precomputedToken };
      }

      const pendingStages = allApprovals.filter(a => a.status === 'Pending').map(a => a.stage);
      return { allApproved: false, pendingStages };
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }

  logAudit(
    req.user.id, req.user.full_name, req.user.role,
    decision === 'Approved' ? 'APPROVE_STAGE' : 'REJECT_STAGE',
    'Approval', approval.id,
    `${req.user.role} recorded decision: ${decision} for request ${request.request_number} (Stage: ${approval.stage})`,
    req
  );

  if (outcome.rejected) {
    return res.json({
      success: true,
      decision: 'Rejected',
      status: 'Rejected',
      message: `Request ${request.request_number} has been rejected at ${approval.stage} stage.`
    });
  }

  if (outcome.allApproved) {
    logAudit(
      req.user.id, req.user.full_name, req.user.role,
      'PERMISSION_FULLY_APPROVED', 'Request', request.id,
      `All 4 mandatory approvals completed for ${request.request_number}. QR token ${outcome.secureToken} issued. Security notified.`,
      req
    );

    return res.json({
      success: true,
      decision: 'Approved',
      allApproved: true,
      status: 'Approved',
      qrToken: outcome.secureToken,
      message: 'All four mandatory approvals completed! Official QR Code generated and security team notified.'
    });
  }

  return res.json({
    success: true,
    decision: 'Approved',
    allApproved: false,
    status: 'Pending',
    pendingStages: outcome.pendingStages,
    message: `Stage '${approval.stage}' approved. Still awaiting approval from: ${outcome.pendingStages.join(', ')}.`
  });
});

// ==========================================
// 6. QR CODE VERIFICATION & SECURITY OPERATIONS
// ==========================================

// Direct QR Code Image Generator Endpoint (Pure server-side rendering, zero client failure)
app.get('/api/qr/render/:token', async (req, res) => {
  try {
    const token = req.params.token;
    const dataUrl = await QRCode.toDataURL(token, {
      width: 400,
      margin: 2,
      color: {
        dark: '#101B35',
        light: '#FFFFFF'
      }
    });
    const imgBuffer = Buffer.from(dataUrl.split(',')[1], 'base64');
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': imgBuffer.length
    });
    res.end(imgBuffer);
  } catch (err) {
    console.error('QR Render Error:', err);
    res.status(500).send('Error generating QR image');
  }
});

// Verify QR Token (Used exclusively by Security Team & Super Admin)
app.get('/api/qr/verify/:token', authenticateToken, authorizeRoles('Super Admin', 'Security Team'), (req, res) => {
  const tokenStr = req.params.token.trim();

  // Find token record or match request number / token string
  const tokenRec = db.prepare(`
    SELECT qt.*, pr.id as req_id, pr.request_number, pr.status as req_status, pr.reason, pr.reason_ar,
           pr.exit_date, pr.exit_time, pr.parent_guardian_info, pr.parent_contact_phone,
           s.id as student_id, s.full_name as student_name, s.full_name_ar as student_name_ar,
           s.student_id as student_code, s.photo_url as student_photo, s.national_id as student_national_id,
           b.name as batch_name, b.name_ar as batch_name_ar, c.name as class_name, c.name_ar as class_name_ar, c.code as class_code
    FROM qr_verification_tokens qt
    JOIN permission_requests pr ON qt.request_id = pr.id
    JOIN students s ON pr.student_id = s.id
    JOIN batches b ON pr.batch_id = b.id
    JOIN classes c ON pr.class_id = c.id
    WHERE qt.token = ? OR pr.request_number = ?
  `).get(tokenStr, tokenStr);

  if (!tokenRec) {
    return res.status(404).json({
      verificationState: 'INVALID',
      stateColor: 'RED',
      title: 'Invalid QR Code',
      titleAr: 'رمز QR غير صالح أو غير مسجل',
      message: 'This QR Code token does not exist in the school verification database.'
    });
  }

  // Fetch all 4 approvals
  const approvals = db.prepare(`
    SELECT stage, stage_ar, status, approver_name, approver_role, decision_date, decision_time, comments
    FROM permission_approvals
    WHERE request_id = ?
  `).all(tokenRec.req_id);

  // Check exit record if already used
  const exitRecord = db.prepare('SELECT * FROM student_exit_records WHERE request_id = ?').get(tokenRec.req_id);

  // Determine Verification State:
  // GREEN: VERIFIED – APPROVED
  // RED: INVALID / REJECTED / CANCELLED
  // ORANGE: EXPIRED
  // YELLOW: PENDING
  // BLUE/GRAY: ALREADY_USED

  let verificationState = 'VERIFIED_APPROVED';
  let stateColor = 'GREEN';
  let stateTitle = 'VERIFIED – APPROVED';
  let stateTitleAr = 'تم التحقق – إذن معتمد ومصرح بالخروج';

  const now = new Date();
  const expiresAt = new Date(tokenRec.expires_at);

  if (tokenRec.is_revoked) {
    verificationState = 'REVOKED';
    stateColor = 'RED';
    stateTitle = 'INVALID – REVOKED';
    stateTitleAr = 'لاغي – تم إلغاء الإذن من قبل الإدارة';
  } else if (tokenRec.req_status === 'Rejected') {
    verificationState = 'REJECTED';
    stateColor = 'RED';
    stateTitle = 'INVALID – REJECTED';
    stateTitleAr = 'مرفوض – تم رفض طلب الإذن';
  } else if (tokenRec.req_status === 'Used' || exitRecord) {
    verificationState = 'ALREADY_USED';
    stateColor = 'BLUE';
    stateTitle = 'ALREADY USED – EXIT PREVIOUSLY RECORDED';
    stateTitleAr = 'مستخدم سابقاً – تم تسجيل خروج الطالب بالفعل';
  } else if (now > expiresAt) {
    verificationState = 'EXPIRED';
    stateColor = 'ORANGE';
    stateTitle = 'EXPIRED PERMISSION';
    stateTitleAr = 'منتهي الصلاحية – انقضى الوقت المحدد للخروج';
  } else if (tokenRec.req_status === 'Pending') {
    verificationState = 'PENDING';
    stateColor = 'YELLOW';
    stateTitle = 'PENDING APPROVAL';
    stateTitleAr = 'قيد المراجعة – لم تكتمل الموافقات بعد';
  }

  res.json({
    verificationState,
    stateColor,
    stateTitle,
    stateTitleAr,
    token: tokenRec.token,
    requestId: tokenRec.req_id,
    requestNumber: tokenRec.request_number,
    status: tokenRec.req_status,
    reason: tokenRec.reason,
    reasonAr: tokenRec.reason_ar,
    exitDate: tokenRec.exit_date,
    exitTime: tokenRec.exit_time,
    parentInfo: tokenRec.parent_guardian_info,
    parentPhone: tokenRec.parent_contact_phone,
    student: {
      id: tokenRec.student_id,
      name: tokenRec.student_name,
      nameAr: tokenRec.student_name_ar,
      studentId: tokenRec.student_code,
      photoUrl: tokenRec.student_photo,
      nationalId: tokenRec.student_national_id,
      classCode: tokenRec.class_code,
      className: tokenRec.class_name,
      classNameAr: tokenRec.class_name_ar,
      batchName: tokenRec.batch_name,
      batchNameAr: tokenRec.batch_name_ar
    },
    approvals,
    exitRecord
  });
});

// Security: Confirm Student Exit (Records official gate exit timestamp and transitions status to 'Used')
app.post('/api/security/confirm-exit', authenticateToken, authorizeRoles('Super Admin', 'Security Team'), (req, res) => {
  const { request_id, gate_number, gate_number_ar, verification_method, notes } = req.body;

  if (!request_id) {
    return res.status(400).json({ error: 'Request ID is required to record student exit.' });
  }

  const exitId = 'exit_' + Date.now();
  const officerName = req.user.full_name;
  const officerId = req.user.id;

  let request;
  try {
    request = runInTransaction(() => {
      const reqRow = db.prepare(`
        SELECT pr.*, s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code, c.code as class_code
        FROM permission_requests pr
        JOIN students s ON pr.student_id = s.id
        JOIN classes c ON pr.class_id = c.id
        WHERE pr.id = ?
      `).get(request_id);

      if (!reqRow) {
        const err = new Error('Permission request not found.');
        err.status = 404;
        throw err;
      }

      if (reqRow.status === 'Used') {
        const err = new Error('Student exit has ALREADY been recorded for this permission. Cannot reuse.');
        err.status = 400;
        throw err;
      }

      if (reqRow.status !== 'Approved') {
        const err = new Error(`Cannot authorize exit for a request with status '${reqRow.status}'. Request must be fully 'Approved'.`);
        err.status = 400;
        throw err;
      }

      // 1. Insert Exit record
      db.prepare(`
        INSERT INTO student_exit_records (
          id, request_id, student_id, security_officer_id, security_officer_name,
          exit_timestamp, gate_number, gate_number_ar, verification_method, notes
        ) VALUES (?, ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?)
      `).run(
        exitId, reqRow.id, reqRow.student_id, officerId, officerName,
        gate_number || 'Main Gate (Gate 1)', gate_number_ar || 'البوابة الرئيسية (بوابة 1)',
        verification_method || 'QR_SCANNER', notes || 'Exit confirmed and verified by gate security officer.'
      );

      // 2. Transition request status to 'Used'
      db.prepare("UPDATE permission_requests SET status = 'Used' WHERE id = ?").run(reqRow.id);

      // 3. Mark token as used / revoked to prevent reuse
      db.prepare("UPDATE qr_verification_tokens SET is_revoked = 1, revoked_reason = 'Used for exit' WHERE request_id = ?").run(reqRow.id);

      // 4. Send notification to Student Affairs, Social Worker & School Principal that student exited
      const notifyStaffIds = getActiveUserIdsByRoles(db, ['Student Affairs', 'Social Worker', 'School Principal']);
      for (const staffId of notifyStaffIds) {
        createTargetedNotification(db, {
          recipientUserId: staffId,
          studentPermissionRequestId: reqRow.id,
          entityType: 'student_permission',
          entityId: reqRow.id,
          title: 'Student Exited School Gate',
          titleAr: 'تم تسجيل خروج الطالب من البوابة',
          message: `Student ${reqRow.student_name} (${reqRow.student_code}, Class ${reqRow.class_code}) exited school via ${gate_number || 'Main Gate'}.`,
          messageAr: `تم تسجيل خروج الطالب ${reqRow.student_name_ar} (${reqRow.student_code}، فصل ${reqRow.class_code}) عبر ${gate_number_ar || 'البوابة الرئيسية'}.`,
          type: 'student_exited',
          metadata: { requestId: reqRow.id, requestNumber: reqRow.request_number }
        });
      }

      return reqRow;
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }

  // 5. Log in audit logs
  logAudit(
    officerId, officerName, req.user.role,
    'CONFIRM_STUDENT_EXIT', 'Exit', exitId,
    `Security officer ${officerName} confirmed and recorded exit for student ${request.student_name} (${request.request_number})`,
    req
  );

  res.json({
    success: true,
    exitId,
    status: 'Used',
    exitTimestamp: new Date().toISOString(),
    message: `Student exit officially recorded and permission status updated to 'Used'. Reuse prevented.`
  });
});

// Security: Get all active approved permissions for today (for manual fallback search)
app.get('/api/security/active-permissions', authenticateToken, authorizeRoles('Super Admin', 'Security Team'), (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const list = db.prepare(`
    SELECT pr.*, s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code, s.photo_url as student_photo,
           c.code as class_code, b.name as batch_name, qt.token as qr_token
    FROM permission_requests pr
    JOIN students s ON pr.student_id = s.id
    JOIN classes c ON pr.class_id = c.id
    JOIN batches b ON pr.batch_id = b.id
    LEFT JOIN qr_verification_tokens qt ON pr.id = qt.request_id
    WHERE pr.status = 'Approved' AND pr.exit_date = ?
    ORDER BY pr.exit_time ASC
  `).all(today);

  res.json(list);
});

// Security: Get fully approved Employee Monthly Permissions & Official School Activities for Security Gate verification
app.get('/api/security/authorized-staff-passes', authenticateToken, authorizeRoles('Super Admin', 'Security Team'), (req, res) => {
  const targetDate = String(req.query.date || new Date().toISOString().split('T')[0]).trim();

  const employeePermissions = db.prepare(`
    SELECT ep.id, ep.request_number, ep.employee_user_id, ep.employee_name, ep.employee_name_ar,
           ep.employee_role, u.department, ep.request_date, ep.departure_time, ep.expected_return_time,
           ep.duration_minutes, ep.reason, ep.status, ep.principal_decision_at
    FROM employee_permissions ep
    JOIN users u ON ep.employee_user_id = u.id
    WHERE ep.status = 'Approved' AND ep.request_date = ?
    ORDER BY ep.departure_time ASC
  `).all(targetDate);

  const officialActivities = db.prepare(`
    SELECT oap.id, oap.request_number, oap.employee_user_id, oap.employee_name, u.full_name_ar AS employee_name_ar,
           oap.employee_role, oap.department, oap.activity_category, oap.activity_name, oap.destination,
           oap.departure_date, oap.departure_time, oap.expected_return_time, oap.expected_duration_minutes,
           oap.student_count, oap.status
    FROM official_activity_permissions oap
    JOIN users u ON oap.employee_user_id = u.id
    WHERE oap.status = 'Approved' AND oap.departure_date = ?
    ORDER BY oap.departure_time ASC
  `).all(targetDate).map((act) => {
    const students = db.prepare(`
      SELECT student_code, student_name, student_name_ar, class_code
      FROM official_activity_students
      WHERE activity_permission_id = ?
      ORDER BY class_code ASC, student_name_ar ASC
    `).all(act.id);
    return { ...act, students };
  });

  res.json({
    date: targetDate,
    employeePermissions,
    officialActivities
  });
});

// Security: Get exit logs for today
app.get('/api/security/exit-logs', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Security Team', 'Student Affairs'), (req, res) => {
  const logs = db.prepare(`
    SELECT er.*, s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code,
           c.code as class_code, pr.request_number, pr.reason, pr.reason_ar
    FROM student_exit_records er
    JOIN students s ON er.student_id = s.id
    JOIN permission_requests pr ON er.request_id = pr.id
    JOIN classes c ON pr.class_id = c.id
    ORDER BY er.exit_timestamp DESC
    LIMIT 100
  `).all();

  res.json(logs);
});

// ==========================================
// 7. NOTIFICATIONS SYSTEM
// ==========================================

// Get user notifications
app.get('/api/notifications', authenticateToken, (req, res) => {
  const notifications = db.prepare(`
    SELECT * FROM notifications
    WHERE recipient_user_id = ?
    ORDER BY created_at DESC
    LIMIT 50
  `).all(req.user.id);

  const unreadCount = db.prepare(`
    SELECT COUNT(*) as cnt FROM notifications
    WHERE recipient_user_id = ? AND is_read = 0
  `).get(req.user.id).cnt;

  res.json({
    notifications: notifications.map(n => ({
      ...n,
      metadata: n.metadata ? JSON.parse(n.metadata) : null
    })),
    unreadCount
  });
});

// Mark notification as read
app.put('/api/notifications/:id/read', authenticateToken, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_user_id = ?')
    .run(req.params.id, req.user.id);
  res.json({ success: true });
});

// Mark all as read
app.put('/api/notifications/read-all', authenticateToken, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_user_id = ?')
    .run(req.user.id);
  res.json({ success: true });
});

// ==========================================
// 8. DASHBOARD STATISTICS & CHARTS
// ==========================================

app.get('/api/stats/dashboard', authenticateToken, authorizeRoles('Super Admin', 'School Principal'), (req, res) => {
  const today = new Date().toISOString().split('T')[0];

  const totalStudents = db.prepare("SELECT COUNT(*) as cnt FROM students WHERE status = 'active'").get().cnt;
  const totalEmployees = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role != 'Student' AND role NOT IN ('Class Leader', 'Other Teachers') AND COALESCE(account_status, 'active') = 'active' AND COALESCE(requires_initial_setup, 0) = 0").get().cnt;
  const totalTeachers = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role IN ('Teacher', 'Class Teacher') AND COALESCE(account_status, 'active') = 'active'").get().cnt;
  const totalEngineers = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'Class Engineers' AND COALESCE(account_status, 'active') = 'active'").get().cnt;
  const totalRequests = db.prepare('SELECT COUNT(*) as cnt FROM permission_requests').get().cnt;
  const approvedRequests = db.prepare("SELECT COUNT(*) as cnt FROM permission_requests WHERE status IN ('Approved', 'Used')").get().cnt;
  const pendingRequests = db.prepare("SELECT COUNT(*) as cnt FROM permission_requests WHERE status = 'Pending'").get().cnt;
  const rejectedRequests = db.prepare("SELECT COUNT(*) as cnt FROM permission_requests WHERE status = 'Rejected'").get().cnt;
  const exitedToday = db.prepare('SELECT COUNT(*) as cnt FROM student_exit_records WHERE date(exit_timestamp) = ?').get(today).cnt;
  const totalClasses = db.prepare('SELECT COUNT(*) as cnt FROM classes').get().cnt;
  const totalBatches = db.prepare('SELECT COUNT(*) as cnt FROM batches').get().cnt;

  const distinctStudentsRequested = db.prepare('SELECT COUNT(DISTINCT student_id) as cnt FROM permission_requests').get().cnt;
  const distinctEmployeesRequested = db.prepare('SELECT COUNT(DISTINCT employee_user_id) as cnt FROM employee_permissions').get().cnt;

  const employeePermissionsTotal = db.prepare('SELECT COUNT(*) as cnt FROM employee_permissions').get().cnt;
  const employeePermissionsPendingHR = db.prepare("SELECT COUNT(*) as cnt FROM employee_permissions WHERE status = 'Pending HR'").get().cnt;
  const employeePermissionsPendingPrincipal = db.prepare("SELECT COUNT(*) as cnt FROM employee_permissions WHERE status = 'Pending Principal'").get().cnt;
  const employeePermissionsApproved = db.prepare("SELECT COUNT(*) as cnt FROM employee_permissions WHERE status = 'Approved'").get().cnt;
  const employeePermissionsRejected = db.prepare("SELECT COUNT(*) as cnt FROM employee_permissions WHERE status = 'Rejected'").get().cnt;
  const officialActivitiesTotal = db.prepare('SELECT COUNT(*) as cnt FROM official_activity_permissions').get().cnt;
  const officialActivitiesPending = db.prepare("SELECT COUNT(*) as cnt FROM official_activity_permissions WHERE status = 'Pending'").get().cnt;
  const officialActivitiesPendingHR = db.prepare("SELECT COUNT(*) as cnt FROM official_activity_permissions WHERE status = 'Pending' AND hr_status = 'Pending'").get().cnt;
  const officialActivitiesPendingPrincipal = db.prepare("SELECT COUNT(*) as cnt FROM official_activity_permissions WHERE status = 'Pending' AND principal_status = 'Pending'").get().cnt;
  const officialActivitiesApproved = db.prepare("SELECT COUNT(*) as cnt FROM official_activity_permissions WHERE status = 'Approved'").get().cnt;
  const officialActivitiesRejected = db.prepare("SELECT COUNT(*) as cnt FROM official_activity_permissions WHERE status = 'Rejected'").get().cnt;
  const schedulesCount = db.prepare('SELECT COUNT(*) as cnt FROM employee_schedules').get().cnt;

  const combinedApproved = approvedRequests + employeePermissionsApproved + officialActivitiesApproved;
  const combinedRejected = rejectedRequests + employeePermissionsRejected + officialActivitiesRejected;
  const combinedPending = pendingRequests + employeePermissionsPendingHR + employeePermissionsPendingPrincipal + officialActivitiesPending;

  // Distribution by batch
  const batchStats = db.prepare(`
    SELECT b.name, b.name_ar, b.code, COUNT(pr.id) as count
    FROM batches b
    LEFT JOIN permission_requests pr ON b.id = pr.batch_id
    GROUP BY b.id
    ORDER BY b.order_num ASC
  `).all();

  // Distribution by class (all 11 classes)
  const classStats = db.prepare(`
    SELECT c.code, c.name, COUNT(pr.id) as count
    FROM classes c
    LEFT JOIN permission_requests pr ON c.id = pr.class_id
    GROUP BY c.id
    ORDER BY c.code ASC
  `).all();

  // Monthly requests chart (real DB counts for the past 6 calendar months)
  const MONTH_NAMES = [
    { en: 'Jan', ar: 'يناير' }, { en: 'Feb', ar: 'فبراير' }, { en: 'Mar', ar: 'مارس' },
    { en: 'Apr', ar: 'أبريل' }, { en: 'May', ar: 'مايو' }, { en: 'Jun', ar: 'يونيو' },
    { en: 'Jul', ar: 'يوليو' }, { en: 'Aug', ar: 'أغسطس' }, { en: 'Sep', ar: 'سبتمبر' },
    { en: 'Oct', ar: 'أكتوبر' }, { en: 'Nov', ar: 'نوفمبر' }, { en: 'Dec', ar: 'ديسمبر' }
  ];
  const nowDate = new Date();
  const monthlyStats = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() - offset, 1));
    const mIdx = d.getUTCMonth();
    const monthKey = `${d.getUTCFullYear()}-${String(mIdx + 1).padStart(2, '0')}`;
    const row = db.prepare(`
      SELECT
        COUNT(*) as requests,
        SUM(CASE WHEN status IN ('Approved', 'Used') THEN 1 ELSE 0 END) as approved,
        SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejected
      FROM permission_requests
      WHERE substr(COALESCE(exit_date, date(submission_time)), 1, 7) = ?
    `).get(monthKey);
    monthlyStats.push({
      monthKey,
      month: MONTH_NAMES[mIdx].en,
      monthAr: MONTH_NAMES[mIdx].ar,
      requests: row?.requests || 0,
      approved: row?.approved || 0,
      rejected: row?.rejected || 0
    });
  }

  // Daily exit counts over the past 7 calendar days (real DB counts only)
  const WEEKDAY_NAMES = [
    { en: 'Sun', ar: 'الأحد' }, { en: 'Mon', ar: 'الإثنين' }, { en: 'Tue', ar: 'الثلاثاء' },
    { en: 'Wed', ar: 'الأربعاء' }, { en: 'Thu', ar: 'الخميس' }, { en: 'Fri', ar: 'الجمعة' },
    { en: 'Sat', ar: 'السبت' }
  ];
  const dailyExits = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() - offset));
    const dateKey = d.toISOString().split('T')[0];
    const wd = WEEKDAY_NAMES[d.getUTCDay()];
    const row = db.prepare(`
      SELECT COUNT(*) as exits FROM student_exit_records WHERE date(exit_timestamp) = ?
    `).get(dateKey);
    dailyExits.push({
      date: dateKey,
      day: wd.en,
      dayAr: wd.ar,
      exits: row?.exits || 0
    });
  }

  // Recent 6 student permission requests
  const recentRequests = db.prepare(`
    SELECT pr.*, s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code, c.code as class_code
    FROM permission_requests pr
    JOIN students s ON pr.student_id = s.id
    JOIN classes c ON pr.class_id = c.id
    ORDER BY pr.submission_time DESC
    LIMIT 6
  `).all();

  const recentEmployeeRequests = db.prepare(`
    SELECT ep.*
    FROM employee_permissions ep
    ORDER BY ep.created_at DESC
    LIMIT 6
  `).all();

  const recentOfficialActivities = db.prepare(`
    SELECT oap.*, u.full_name_ar AS employee_name_ar
    FROM official_activity_permissions oap
    LEFT JOIN users u ON oap.employee_user_id = u.id
    ORDER BY oap.created_at DESC
    LIMIT 6
  `).all();

  res.json({
    metrics: {
      totalStudents,
      totalEmployees,
      totalTeachers,
      totalEngineers,
      totalRequests,
      approvedRequests,
      pendingRequests,
      rejectedRequests,
      exitedToday,
      totalClasses,
      totalBatches,
      distinctStudentsRequested,
      distinctEmployeesRequested,
      employeePermissionsTotal,
      employeePermissionsPendingHR,
      employeePermissionsPendingPrincipal,
      employeePermissionsApproved,
      employeePermissionsRejected,
      officialActivitiesTotal,
      officialActivitiesPending,
      officialActivitiesPendingHR,
      officialActivitiesPendingPrincipal,
      officialActivitiesApproved,
      officialActivitiesRejected,
      combinedApproved,
      combinedRejected,
      combinedPending,
      schedulesCount
    },
    batchStats,
    classStats,
    monthlyStats,
    dailyExits,
    recentRequests,
    recentEmployeeRequests,
    recentOfficialActivities
  });
});

// Unified Read-Only Permissions Monitoring Overview for School Principal & Super Admin
app.get('/api/principal/permissions-overview', authenticateToken, authorizeRoles('Super Admin', 'School Principal'), (req, res) => {
  const { audience = 'all', status = 'all', date = '', month = '', query = '' } = req.query;

  const studentRows = db.prepare(`
    SELECT
      pr.id,
      pr.request_number,
      'student_permission' AS permission_type,
      s.full_name AS person_name,
      s.full_name_ar AS person_name_ar,
      'Student' AS person_role,
      c.code AS class_or_department,
      pr.exit_date AS request_date,
      pr.exit_time AS departure_time,
      COALESCE(pr.expected_return_time, '—') AS expected_return_time,
      NULL AS duration_minutes,
      pr.reason,
      pr.reason_ar,
      pr.status,
      'N/A' AS hr_status,
      (SELECT status FROM permission_approvals WHERE request_id = pr.id AND stage = 'Student Affairs' LIMIT 1) AS student_affairs_status,
      pr.submitted_by_name AS student_affairs_info,
      pr.submission_time AS sort_ts,
      EXISTS (
        SELECT 1 FROM notifications n
        JOIN users nu ON n.recipient_user_id = nu.id
        WHERE n.entity_id = pr.id AND nu.role = 'Security Team'
      ) AS security_notified,
      (SELECT exit_timestamp FROM student_exit_records WHERE request_id = pr.id LIMIT 1) AS gate_exit_at
    FROM permission_requests pr
    JOIN students s ON pr.student_id = s.id
    JOIN classes c ON pr.class_id = c.id
  `).all();

  const employeeRows = db.prepare(`
    SELECT
      ep.id,
      ep.request_number,
      'employee_permission' AS permission_type,
      ep.employee_name AS person_name,
      ep.employee_name_ar AS person_name_ar,
      ep.employee_role AS person_role,
      COALESCE(NULLIF(u.department, ''), NULLIF(u.subject, ''), ep.employee_role) AS class_or_department,
      ep.request_date,
      ep.departure_time,
      ep.expected_return_time,
      ep.duration_minutes,
      ep.reason,
      ep.reason AS reason_ar,
      ep.status,
      ep.hr_status,
      ep.principal_status,
      ep.hr_name,
      ep.hr_comments,
      ep.principal_comments,
      'N/A' AS student_affairs_status,
      NULL AS student_affairs_info,
      ep.created_at AS sort_ts,
      EXISTS (
        SELECT 1 FROM notifications n
        JOIN users nu ON n.recipient_user_id = nu.id
        WHERE n.entity_id = ep.id AND nu.role = 'Security Team'
      ) AS security_notified,
      NULL AS gate_exit_at
    FROM employee_permissions ep
    LEFT JOIN users u ON ep.employee_user_id = u.id
  `).all();

  const activityRows = db.prepare(`
    SELECT
      oap.id,
      oap.request_number,
      'official_activity' AS permission_type,
      COALESCE(u.full_name, oap.employee_name) AS person_name,
      COALESCE(u.full_name_ar, oap.employee_name) AS person_name_ar,
      oap.employee_role AS person_role,
      oap.department AS class_or_department,
      oap.departure_date AS request_date,
      oap.departure_time,
      oap.expected_return_time,
      oap.expected_duration_minutes AS duration_minutes,
      (oap.activity_name || ' — ' || oap.destination) AS reason,
      (oap.activity_name || ' — ' || oap.destination) AS reason_ar,
      oap.status,
      oap.hr_status,
      oap.principal_status,
      oap.hr_name,
      oap.hr_comments,
      oap.principal_comments,
      'Created' AS student_affairs_status,
      COALESCE(creator.full_name_ar, creator.full_name, 'Student Affairs') AS student_affairs_info,
      oap.created_at AS sort_ts,
      oap.student_count,
      EXISTS (
        SELECT 1 FROM notifications n
        JOIN users nu ON n.recipient_user_id = nu.id
        WHERE n.entity_id = oap.id AND nu.role = 'Security Team'
      ) AS security_notified,
      NULL AS gate_exit_at
    FROM official_activity_permissions oap
    LEFT JOIN users u ON oap.employee_user_id = u.id
    LEFT JOIN users creator ON oap.created_by_user_id = creator.id
  `).all();

  let combined = [...studentRows, ...employeeRows, ...activityRows].map((row) => ({
    ...row,
    security_notified: Boolean(row.security_notified)
  }));

  if (audience === 'students') {
    combined = combined.filter((r) => r.person_role === 'Student');
  } else if (audience === 'teachers') {
    combined = combined.filter((r) => r.person_role === 'Teacher' || r.person_role === 'Class Teacher');
  } else if (audience === 'engineers') {
    combined = combined.filter((r) => r.person_role === 'Class Engineers');
  } else if (audience === 'employees') {
    combined = combined.filter((r) => r.person_role !== 'Student');
  }

  if (status === 'Pending') {
    combined = combined.filter((r) => ['Pending', 'Pending HR', 'Pending Principal'].includes(r.status));
  } else if (status === 'Approved') {
    combined = combined.filter((r) => ['Approved', 'Used'].includes(r.status));
  } else if (status === 'Rejected') {
    combined = combined.filter((r) => r.status === 'Rejected');
  } else if (status && status !== 'all') {
    combined = combined.filter((r) => r.status === status);
  }

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date).trim())) {
    const cleanDate = String(date).trim();
    combined = combined.filter((r) => String(r.request_date || '') === cleanDate);
  }

  if (month && /^\d{4}-\d{2}$/.test(String(month).trim())) {
    const cleanMonth = String(month).trim();
    combined = combined.filter((r) => String(r.request_date || '').slice(0, 7) === cleanMonth);
  }

  if (query && String(query).trim()) {
    const qRaw = String(query).trim();
    const qLower = qRaw.toLowerCase();
    combined = combined.filter((r) =>
      (r.person_name && r.person_name.toLowerCase().includes(qLower)) ||
      (r.person_name_ar && r.person_name_ar.includes(qRaw)) ||
      (r.request_number && r.request_number.toLowerCase().includes(qLower)) ||
      (r.class_or_department && r.class_or_department.toLowerCase().includes(qLower)) ||
      (r.reason && r.reason.toLowerCase().includes(qLower))
    );
  }

  combined.sort((a, b) => String(b.request_date || b.sort_ts || '').localeCompare(String(a.request_date || a.sort_ts || '')));
  res.json({
    count: combined.length,
    records: combined
  });
});

// Employee Permissions & Official Activities Reports (Authorized for HR, School Principal, and Super Admin)
app.get('/api/reports/staff', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Human Resources'), (req, res) => {
  const { scope = 'all', status = 'all', from_date = '', to_date = '', month = '' } = req.query;

  let empPermSql = `
    SELECT ep.*, COALESCE(NULLIF(u.department, ''), NULLIF(u.subject, ''), ep.employee_role) AS department_label
    FROM employee_permissions ep
    LEFT JOIN users u ON ep.employee_user_id = u.id
    WHERE 1=1
  `;
  const empParams = [];
  if (status === 'Pending') {
    empPermSql += ` AND ep.status IN ('Pending HR', 'Pending Principal')`;
  } else if (status && status !== 'all') {
    empPermSql += ` AND ep.status = ?`;
    empParams.push(status);
  }
  if (month && /^\d{4}-\d{2}$/.test(month)) { empPermSql += ` AND ep.calendar_month = ?`; empParams.push(month); }
  if (from_date) { empPermSql += ` AND ep.request_date >= ?`; empParams.push(from_date); }
  if (to_date) { empPermSql += ` AND ep.request_date <= ?`; empParams.push(to_date); }
  empPermSql += ` ORDER BY ep.request_date DESC, ep.created_at DESC`;

  let actSql = `
    SELECT oap.*, COALESCE(u.full_name_ar, oap.employee_name) AS employee_name_ar
    FROM official_activity_permissions oap
    LEFT JOIN users u ON oap.employee_user_id = u.id
    WHERE 1=1
  `;
  const actParams = [];
  if (status && status !== 'all') { actSql += ` AND oap.status = ?`; actParams.push(status); }
  if (month && /^\d{4}-\d{2}$/.test(month)) { actSql += ` AND substr(oap.departure_date, 1, 7) = ?`; actParams.push(month); }
  if (from_date) { actSql += ` AND oap.departure_date >= ?`; actParams.push(from_date); }
  if (to_date) { actSql += ` AND oap.departure_date <= ?`; actParams.push(to_date); }
  actSql += ` ORDER BY oap.departure_date DESC, oap.created_at DESC`;

  const employeePermissions = scope === 'official_activities' ? [] : db.prepare(empPermSql).all(...empParams);
  const officialActivities = scope === 'employee_permissions' ? [] : db.prepare(actSql).all(...actParams);

  res.json({
    generatedAt: new Date().toISOString(),
    employeePermissions,
    officialActivities
  });
});

// ==========================================
// 9. REPORTS & ANALYTICS DATA
// ==========================================

app.get('/api/reports/query', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Student Affairs', 'Social Worker', 'Psychological Specialist', 'Security Team', 'Class Teacher', 'Teacher'), (req, res) => {
  const { report_type, batch_id, class_id, status, from_date, to_date } = req.query;

  let sql = `
    SELECT pr.*,
           s.full_name as student_name, s.full_name_ar as student_name_ar, s.student_id as student_code,
           s.parent_name, s.parent_phone, s.national_id as student_national_id,
           b.name as batch_name, b.name_ar as batch_name_ar, b.code as batch_code,
           c.name as class_name, c.name_ar as class_name_ar, c.code as class_code,
           er.exit_timestamp, er.security_officer_name, er.gate_number
    FROM permission_requests pr
    JOIN students s ON pr.student_id = s.id
    JOIN batches b ON pr.batch_id = b.id
    JOIN classes c ON pr.class_id = c.id
    LEFT JOIN student_exit_records er ON pr.id = er.request_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'Class Teacher' || req.user.role === 'Teacher') {
    const assignedClassIds = getUserAssignedClasses(req.user).map(c => c.id);
    if (assignedClassIds.length === 0) {
      return res.json({ count: 0, generatedAt: new Date().toISOString(), records: [] });
    }
    if (class_id && !assignedClassIds.includes(class_id)) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to this class.' });
    }
    sql += ` AND pr.class_id IN (${assignedClassIds.map(() => '?').join(',')})`;
    params.push(...assignedClassIds);
  } else if (req.user.role === 'Security Team') {
    sql += ` AND pr.status IN ('Approved', 'Used')`;
  }

  if (batch_id) { sql += ` AND pr.batch_id = ?`; params.push(batch_id); }
  if (class_id) { sql += ` AND pr.class_id = ?`; params.push(class_id); }
  if (status && status !== 'all') { sql += ` AND pr.status = ?`; params.push(status); }
  if (from_date) { sql += ` AND pr.exit_date >= ?`; params.push(from_date); }
  if (to_date) { sql += ` AND pr.exit_date <= ?`; params.push(to_date); }

  if (report_type === 'exits_only') {
    sql += ` AND pr.status = 'Used' AND er.id IS NOT NULL`;
  }

  sql += ` ORDER BY pr.exit_date DESC, pr.exit_time DESC`;
  const rawRows = db.prepare(sql).all(...params);
  const omitNationalId = req.user.role === 'Class Teacher' || req.user.role === 'Security Team';
  const rows = omitNationalId
    ? rawRows.map(({ student_national_id, ...rest }) => rest)
    : rawRows;

  res.json({
    count: rows.length,
    generatedAt: new Date().toISOString(),
    records: rows
  });
});

// ==========================================
// 10. AUDIT LOGS
// ==========================================

app.get('/api/audit-logs', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
  const safeLimit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
  const logs = db.prepare(`
    SELECT * FROM audit_logs
    ORDER BY created_at DESC
    LIMIT ?
  `).all(safeLimit);
  res.json(logs);
});

// Register modular domain route groups (Super Admin, Employee Permissions, Official Activities, Schedules)
const routeDeps = {
  db,
  authenticateToken,
  authorizeRoles,
  runInTransaction,
  logAudit,
  getUserAssignedClasses,
  superAdminSetupLimiter,
  validators: {
    normalizeArabicName,
    validateArabicFullName,
    validateEnglishFullName,
    validateEgyptianPhone,
    validateEgyptianNationalId,
    validateEmailAddress,
    validateStudentCode6,
    normalizeEgyptianPhone11,
    normalizeSubjectAssignment
  }
};

registerSuperAdminRoutes(app, routeDeps);
registerEmployeePermissionRoutes(app, routeDeps);
registerActivityPermissionRoutes(app, routeDeps);
registerScheduleRoutes(app, routeDeps);
registerActivityRotationRoutes(app, routeDeps);

// Unknown API or built-asset routes must return real 404 (never fall back to index.html)
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});
app.get('/assets/*', (req, res) => {
  res.status(404).send('Asset not found');
});

// SPA catch-all route: sends index.html
app.get('*', (req, res) => {
  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
  if (fs.existsSync(indexPath)) {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexPath);
  } else {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>El Sewedy Student Permission Management System</title>
          <meta charset="utf-8" />
        </head>
        <body style="font-family: sans-serif; text-align: center; padding: 50px; background: #0B1224; color: white;">
          <h1>El Sewedy Student Permission Management System API is Running</h1>
          <p>Frontend bundle is currently building.</p>
        </body>
      </html>
    `);
  }
});

// Global error handler (sanitizes unexpected runtime/upload/JSON parse errors)
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'تنسيق البيانات المرسلة غير صالح (JSON).' });
  }
  const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  const message = status < 500 ? (err.message || 'طلب غير صالح.') : 'حدث خطأ داخلي في الخادم. يرجى المحاولة لاحقاً.';
  if (status >= 500) {
    console.error('[EXPRESS_ERROR]', err?.message || err);
  }
  res.status(status).json({ error: message });
});

export { app };

// Start Express Server (dual-stack localhost + 127.0.0.1 support on Windows)
if (process.env.NO_AUTO_LISTEN !== '1') {
  const server = app.listen(PORT, () => {
    console.log(`================================================================`);
    console.log(`[EL SEWEDY PERMISSION SYSTEM] Server listening on port ${PORT}`);
    console.log(`URL: http://localhost:${PORT} (or http://127.0.0.1:${PORT})`);
    console.log(`Super Admin Setup: http://localhost:${PORT}/super-admin-setup`);
    console.log(`================================================================`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[ERROR] Port ${PORT} is already in use (EADDRINUSE). Run "Stop-Process -Name node -Force" in PowerShell and start again.`);
      process.exit(1);
    }
    throw err;
  });
}
