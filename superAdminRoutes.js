import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getSchoolActivationCode, getSuperAdminSetupToken } from '../env.js';

const SUPER_ADMIN_EMAIL = 'Fakher-El-Din-koky@gmail.com';

const ALL_VALID_ROLES = [
  'Super Admin',
  'School Principal',
  'Human Resources',
  'Student Affairs',
  'Social Worker',
  'Psychological Specialist',
  'Teacher',
  'Class Engineers',
  'Security Team',
  'Student'
];

const MANAGED_ASSIGNABLE_ROLES = ALL_VALID_ROLES.filter(r => r !== 'Super Admin');

function validateStrongPassword(password) {
  if (
    !password ||
    typeof password !== 'string' ||
    password.length < 12 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password)
  ) {
    return 'كلمة المرور يجب أن لا تقل عن 12 حرفاً وتحتوي على حرف كبير وصغير ورقم ورمز خاص.';
  }
  return '';
}

function timingSafeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function registerSuperAdminRoutes(app, {
  db,
  authenticateToken,
  authorizeRoles,
  runInTransaction,
  logAudit,
  superAdminSetupLimiter,
  validators
}) {
  function verifyReauth(req) {
    const provided = req.headers['x-reauth-password'] || req.body?.reauth_password;
    if (!provided) {
      return { ok: false, status: 401, error: 'يتطلب هذا الإجراء الحساس إعادة إدخال كلمة مرور السوبر أدمن الحالية للتحقق.' };
    }
    const adminRow = db.prepare('SELECT id, password_hash, role FROM users WHERE id = ?').get(req.user.id);
    if (!adminRow || adminRow.role !== 'Super Admin' || !bcrypt.compareSync(String(provided), adminRow.password_hash)) {
      logAudit(req.user.id, req.user.full_name, req.user.role, 'SUPER_ADMIN_REAUTH_FAILED', 'Auth', req.user.id, 'Failed reauthentication attempt for sensitive operation', req);
      return { ok: false, status: 403, error: 'كلمة المرور التأكيدية غير صحيحة.' };
    }
    return { ok: true };
  }

  // Public first-time setup status (exposes zero secrets/tokens)
  app.get('/api/auth/super-admin-setup/status', (req, res) => {
    const saUser = db.prepare(`
      SELECT id, email, requires_initial_setup, account_status
      FROM users
      WHERE email = ? COLLATE NOCASE
      LIMIT 1
    `).get(SUPER_ADMIN_EMAIL);

    const setupState = saUser
      ? db.prepare('SELECT is_completed, expires_at FROM super_admin_setup_state WHERE user_id = ? LIMIT 1').get(saUser.id)
      : null;

    const configuredToken = getSuperAdminSetupToken();
    const isExpired = setupState?.expires_at
      ? db.prepare("SELECT CASE WHEN ? <= datetime('now') THEN 1 ELSE 0 END AS expired").get(setupState.expires_at).expired === 1
      : false;

    const parts = SUPER_ADMIN_EMAIL.split('@');
    const maskedEmail = `${parts[0].slice(0, 3)}***@${parts[1]}`;

    res.json({
      requiresSetup: Boolean(saUser && saUser.requires_initial_setup === 1 && !setupState?.is_completed),
      isExpired,
      tokenConfigured: configuredToken.length >= 12,
      emailHint: maskedEmail
    });
  });

  // Public single-use first-time password setup for Fakher-El-Din-koky@gmail.com
  app.post('/api/auth/super-admin-setup', (req, res) => {
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    if (superAdminSetupLimiter?.check(clientIp).blocked) {
      return res.status(429).json({ error: 'تم تجاوز الحد الأقصى لمحاولات الإعداد الفاشلة. يرجى المحاولة بعد 15 دقيقة.' });
    }

    const { email, setup_token, password, confirm_password } = req.body || {};
    const expectedToken = getSuperAdminSetupToken();

    if (!expectedToken || expectedToken.length < 12) {
      return res.status(503).json({
        error: 'لم يتم تهيئة متغير البيئة SUPER_ADMIN_SETUP_TOKEN على الخادم بعد. يرجى ضبطه أولاً ثم إعادة المحاولة.'
      });
    }

    if (!email || String(email).trim().toLowerCase() !== SUPER_ADMIN_EMAIL.toLowerCase()) {
      superAdminSetupLimiter?.record(clientIp);
      return res.status(403).json({ error: 'بيانات التحقق غير مصرح بها لإعداد السوبر أدمن.' });
    }

    if (!timingSafeEquals(String(setup_token || '').trim(), expectedToken)) {
      superAdminSetupLimiter?.record(clientIp);
      logAudit(null, String(email), 'Guest', 'SUPER_ADMIN_SETUP_INVALID_TOKEN', 'Auth', SUPER_ADMIN_EMAIL, 'Invalid setup token attempt', req);
      return res.status(403).json({ error: 'رمز التهيئة الأمني غير صحيح.' });
    }

    const pwErr = validateStrongPassword(password);
    if (pwErr) return res.status(400).json({ error: pwErr });
    if (password !== confirm_password) {
      return res.status(400).json({ error: 'تأكيد كلمة المرور غير متطابق.' });
    }

    try {
      runInTransaction(() => {
        const saUser = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE LIMIT 1').get(SUPER_ADMIN_EMAIL);
        if (!saUser || saUser.role !== 'Super Admin') {
          const err = new Error('حساب السوبر أدمن غير موجود أو غير مهيأ.');
          err.status = 404;
          throw err;
        }
        if (saUser.requires_initial_setup !== 1) {
          const err = new Error('تم إكمال التهيئة الأولية لحساب السوبر أدمن مسبقاً ولا يمكن إعادة استخدام رابط الإعداد.');
          err.status = 409;
          throw err;
        }

        const setupState = db.prepare('SELECT * FROM super_admin_setup_state WHERE user_id = ? LIMIT 1').get(saUser.id);
        if (!setupState || setupState.is_completed === 1) {
          const err = new Error('تم استخدام رمز الإعداد لمرة واحدة مسبقاً.');
          err.status = 409;
          throw err;
        }

        const isExpired = db.prepare("SELECT CASE WHEN ? <= datetime('now') THEN 1 ELSE 0 END AS expired").get(setupState.expires_at).expired === 1;
        if (isExpired) {
          const err = new Error('انتهت صلاحية نافذة الإعداد الأولي لحساب السوبر أدمن.');
          err.status = 410;
          throw err;
        }

        const passwordHash = bcrypt.hashSync(password, 12);
        db.prepare(`
          UPDATE users
          SET password_hash = ?,
              account_status = 'active',
              requires_initial_setup = 0,
              last_password_change = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(passwordHash, saUser.id);

        db.prepare(`
          UPDATE super_admin_setup_state
          SET is_completed = 1, used_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(setupState.id);
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }

    superAdminSetupLimiter?.reset(clientIp);
    logAudit('u_super_admin_01', 'Fakher El-Din koky', 'Super Admin', 'SUPER_ADMIN_INITIAL_SETUP_COMPLETE', 'Auth', SUPER_ADMIN_EMAIL, 'Super Admin initial temporary password configured securely', req);

    res.json({
      success: true,
      message: 'تم إعداد كلمة المرور المؤقتة لحساب السوبر أدمن بنجاح. يمكنك تسجيل الدخول الآن.'
    });
  });

  // Reauthentication check endpoint (for UI step-up prompt)
  app.post('/api/super-admin/reauth', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const check = verifyReauth(req);
    if (!check.ok) return res.status(check.status).json({ error: check.error });
    res.json({ verified: true });
  });

  // Safe Employee Directory for School Principal, HR, Student Affairs, and Super Admin
  app.get('/api/employees/directory', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Human Resources', 'Student Affairs'), (req, res) => {
    const excludeSuperAdmin = req.user.role !== 'Super Admin';
    const rows = db.prepare(`
      SELECT id, username, full_name, full_name_ar, email, phone, role, subject, department, account_status, created_at
      FROM users
      WHERE role != 'Student'
        AND role NOT IN ('Class Leader', 'Other Teachers')
        AND COALESCE(requires_initial_setup, 0) = 0
        ${excludeSuperAdmin ? "AND role != 'Super Admin'" : ''}
      ORDER BY role ASC, full_name ASC
    `).all();

    const ct = db.prepare('SELECT ct.user_id, c.id as class_id, c.code as class_code, c.name_ar as class_name_ar FROM class_teachers ct JOIN classes c ON ct.class_id = c.id').all();
    const ce = db.prepare('SELECT ce.user_id, c.id as class_id, c.code as class_code, c.name_ar as class_name_ar FROM class_engineers ce JOIN classes c ON ce.class_id = c.id').all();

    res.json(rows.map(u => ({
      ...u,
      assigned_classes: [
        ...ct.filter(x => x.user_id === u.id),
        ...ce.filter(x => x.user_id === u.id)
      ]
    })));
  });

  // Super Admin: Full Users Roster (Never exposes password_hash)
  app.get('/api/super-admin/users', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const users = db.prepare(`
      SELECT
        u.id, u.username, u.full_name, u.full_name_ar, u.email, u.phone,
        u.national_id, u.role, u.subject, u.department, u.account_status,
        u.requires_initial_setup, COALESCE(u.must_change_password, 0) AS must_change_password,
        u.activation_code_used, u.last_password_change, u.created_at,
        s.id AS student_record_id, s.student_id AS student_code, s.class_id AS student_class_id
      FROM users u
      LEFT JOIN students s ON s.user_id = u.id
      WHERE u.role NOT IN ('Class Leader', 'Other Teachers')
      ORDER BY u.created_at DESC, u.full_name ASC
    `).all();

    res.json({ users, total: users.length });
  });

  // Super Admin: Create Managed Account (Principal, HR, Staff, Teacher, etc.)
  app.post('/api/super-admin/users', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const reauth = verifyReauth(req);
    if (!reauth.ok) return res.status(reauth.status).json({ error: reauth.error });

    const {
      full_name,
      full_name_ar,
      email,
      phone,
      national_id,
      role,
      subject,
      department,
      password
    } = req.body || {};

    if (!MANAGED_ASSIGNABLE_ROLES.includes(role) || role === 'Student') {
      return res.status(400).json({ error: 'الدور الوظيفي المختار غير صالح لإنشاء حساب موظف.' });
    }

    const arErr = validators.validateArabicFullName(full_name_ar);
    if (arErr) return res.status(400).json({ error: arErr });
    const enErr = validators.validateEnglishFullName(full_name);
    if (enErr) return res.status(400).json({ error: enErr });
    const emailErr = validators.validateEmailAddress(email);
    if (emailErr) return res.status(400).json({ error: emailErr });
    if (phone) {
      const phoneErr = validators.validateEgyptianPhone(phone, 'رقم الهاتف');
      if (phoneErr) return res.status(400).json({ error: phoneErr });
    }
    if (national_id) {
      const natErr = validators.validateEgyptianNationalId(national_id);
      if (natErr) return res.status(400).json({ error: natErr });
    }

    const pwErr = validateStrongPassword(password);
    if (pwErr) return res.status(400).json({ error: pwErr });

    const cleanEmail = String(email).trim().toLowerCase();
    if (db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(cleanEmail)) {
      return res.status(400).json({ error: 'البريد الإلكتروني مسجل مسبقاً في النظام.' });
    }
    if (national_id && db.prepare('SELECT id FROM users WHERE national_id = ?').get(String(national_id).trim())) {
      return res.status(400).json({ error: 'الرقم القومي مسجل مسبقاً في النظام.' });
    }

    let normalizedSubject = subject ? validators.normalizeSubjectAssignment(subject) || String(subject).trim() : null;
    if (role === 'Teacher' && !normalizedSubject) {
      return res.status(400).json({ error: 'يرجى تحديد المادة الدراسية للمعلم.' });
    }

    const cleanPrefix = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'staff';
    let username = cleanPrefix;
    if (db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username)) {
      username = `${username}_${Date.now().toString().slice(-4)}`;
    }

    const id = 'u_' + Date.now() + '_' + crypto.randomBytes(2).toString('hex');
    const hash = bcrypt.hashSync(password, 12);

    db.prepare(`
      INSERT INTO users (
        id, username, password_hash, full_name, full_name_ar, email, phone,
        national_id, role, subject, department, account_status, requires_initial_setup
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0)
    `).run(
      id,
      username,
      hash,
      String(full_name).trim().replace(/\s+/g, ' '),
      validators.normalizeArabicName(full_name_ar),
      cleanEmail,
      phone ? validators.normalizeEgyptianPhone11(phone) : null,
      national_id ? String(national_id).trim() : null,
      role,
      normalizedSubject,
      department ? String(department).trim() : null
    );

    logAudit(req.user.id, req.user.full_name, req.user.role, 'SUPER_ADMIN_CREATE_USER', 'User', id, `Created account ${cleanEmail} with role ${role}`, req);

    res.status(201).json({
      success: true,
      message: 'تم إنشاء الحساب بنجاح.',
      user: { id, username, full_name, full_name_ar, email: cleanEmail, role, account_status: 'active' }
    });
  });

  // Super Admin: Update Authorized User Information, Role, or Account Activation Status
  app.put('/api/super-admin/users/:id', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const targetId = req.params.id;
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!target) {
      return res.status(404).json({ error: 'المستخدم غير موجود.' });
    }

    const {
      full_name,
      full_name_ar,
      email,
      phone,
      national_id,
      role,
      subject,
      department,
      account_status
    } = req.body || {};

    const isRoleOrStatusChange =
      (role !== undefined && role !== target.role) ||
      (account_status !== undefined && account_status !== target.account_status);

    if (isRoleOrStatusChange) {
      const reauth = verifyReauth(req);
      if (!reauth.ok) return res.status(reauth.status).json({ error: reauth.error });
    }

    // Privilege escalation & self-lockout protection
    if (target.role === 'Super Admin') {
      if (role !== undefined && role !== 'Super Admin') {
        return res.status(403).json({ error: 'لا يمكن تخفيض صلاحية حساب السوبر أدمن الرئيسي.' });
      }
      if (account_status !== undefined && account_status !== 'active') {
        return res.status(403).json({ error: 'لا يمكن تعطيل حساب السوبر أدمن الرئيسي.' });
      }
    } else if (role !== undefined && (!MANAGED_ASSIGNABLE_ROLES.includes(role))) {
      return res.status(403).json({ error: 'لا يمكن ترقية أو تعيين دور غير مصرح به.' });
    }

    if (account_status !== undefined && !['active', 'inactive', 'suspended'].includes(account_status)) {
      return res.status(400).json({ error: 'حالة الحساب يجب أن تكون active أو inactive أو suspended.' });
    }

    const nextNameAr = full_name_ar !== undefined ? validators.normalizeArabicName(full_name_ar) : target.full_name_ar;
    if (full_name_ar !== undefined) {
      const arErr = validators.validateArabicFullName(nextNameAr);
      if (arErr) return res.status(400).json({ error: arErr });
    }

    const nextNameEn = full_name !== undefined ? String(full_name).trim().replace(/\s+/g, ' ') : target.full_name;
    if (full_name !== undefined) {
      const enErr = validators.validateEnglishFullName(nextNameEn);
      if (enErr) return res.status(400).json({ error: enErr });
    }

    const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : target.email;
    if (email !== undefined) {
      const emErr = validators.validateEmailAddress(nextEmail);
      if (emErr) return res.status(400).json({ error: emErr });
      const dup = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?').get(nextEmail, targetId);
      if (dup) return res.status(400).json({ error: 'البريد الإلكتروني مستخدم لحساب آخر.' });
    }

    const nextPhone = phone !== undefined && phone !== '' ? validators.normalizeEgyptianPhone11(phone) : (phone === '' ? null : target.phone);
    if (phone !== undefined && phone !== '') {
      const phErr = validators.validateEgyptianPhone(nextPhone, 'رقم الهاتف');
      if (phErr) return res.status(400).json({ error: phErr });
    }

    const nextNatId = national_id !== undefined && national_id !== '' ? String(national_id).trim() : (national_id === '' ? null : target.national_id);
    if (national_id !== undefined && national_id !== '') {
      const natErr = validators.validateEgyptianNationalId(nextNatId);
      if (natErr) return res.status(400).json({ error: natErr });
      const dupNat = db.prepare('SELECT id FROM users WHERE national_id = ? AND id != ?').get(nextNatId, targetId);
      if (dupNat) return res.status(400).json({ error: 'الرقم القومي مستخدم لحساب آخر.' });
    }

    const nextRole = role !== undefined ? role : target.role;
    const nextSubject = subject !== undefined ? (validators.normalizeSubjectAssignment(subject) || subject || null) : target.subject;
    const nextDept = department !== undefined ? (department || null) : target.department;
    const nextStatus = account_status !== undefined ? account_status : (target.account_status || 'active');

    runInTransaction(() => {
      db.prepare(`
        UPDATE users
        SET full_name = ?,
            full_name_ar = ?,
            email = ?,
            phone = ?,
            national_id = ?,
            role = ?,
            subject = ?,
            department = ?,
            account_status = ?
        WHERE id = ?
      `).run(nextNameEn, nextNameAr, nextEmail, nextPhone, nextNatId, nextRole, nextSubject, nextDept, nextStatus, targetId);

      if (target.role === 'Student') {
        db.prepare(`
          UPDATE students
          SET full_name = ?,
              full_name_ar = ?,
              student_phone = COALESCE(?, student_phone),
              student_email = COALESCE(?, student_email),
              national_id = COALESCE(?, national_id),
              updated_at = ?
          WHERE user_id = ?
        `).run(nextNameEn, nextNameAr, nextPhone, nextEmail, nextNatId, new Date().toISOString(), targetId);
      }
    });

    logAudit(
      req.user.id, req.user.full_name, req.user.role,
      'SUPER_ADMIN_UPDATE_USER', 'User', targetId,
      `Updated user ${targetId} (role: ${target.role} -> ${nextRole}, status: ${target.account_status} -> ${nextStatus})`,
      req
    );

    res.json({ success: true, message: 'تم تحديث بيانات وصلاحيات الحساب بنجاح.' });
  });

  // Super Admin: Initiate Secure Password Reset for Any User (Never exposes existing passwords)
  app.post('/api/super-admin/users/:id/reset-password', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const reauth = verifyReauth(req);
    if (!reauth.ok) return res.status(reauth.status).json({ error: reauth.error });

    const targetId = req.params.id;
    const target = db.prepare('SELECT id, email, full_name, role FROM users WHERE id = ?').get(targetId);
    if (!target) {
      return res.status(404).json({ error: 'المستخدم غير موجود.' });
    }

    const { mode = 'generate_token', new_password, confirm_password } = req.body || {};

    if (mode === 'set_temporary') {
      const pwErr = validateStrongPassword(new_password);
      if (pwErr) return res.status(400).json({ error: pwErr });
      if (new_password !== confirm_password) {
        return res.status(400).json({ error: 'تأكيد كلمة المرور غير متطابق.' });
      }
      const hash = bcrypt.hashSync(new_password, 12);
      const requireForcedChange = target.id !== req.user.id ? 1 : 0;
      db.prepare(`
        UPDATE users
        SET password_hash = ?,
            must_change_password = CASE WHEN ? = 1 THEN 1 ELSE COALESCE(must_change_password, 0) END,
            token_version = COALESCE(token_version, 0) + 1,
            last_password_change = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(hash, requireForcedChange, target.id);

      logAudit(req.user.id, req.user.full_name, req.user.role, 'SUPER_ADMIN_SET_RESET_PASSWORD', 'Auth', target.id, `Super Admin set temporary password and enforced mandatory password change on ${target.email || target.id} (${target.role})`, req);
      return res.json({
        success: true,
        must_change_password: Boolean(requireForcedChange),
        message: 'تم تعيين كلمة المرور المؤقتة بنجاح وإبطال الجلسات السابقة، وسيُلزَم المستخدم بإنشاء كلمة مرور شخصية جديدة فور تسجيل الدخول.'
      });
    }

    // Default secure token generation (single-use 1-hour expiry)
    const resetToken = 'rst_' + crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    db.prepare(`
      INSERT INTO password_reset_tokens (id, user_id, token, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(`tok_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`, target.id, resetToken, expiresAt);

    logAudit(req.user.id, req.user.full_name, req.user.role, 'SUPER_ADMIN_ISSUE_RESET_TOKEN', 'Auth', target.id, `Initiated secure password reset token for ${target.email || target.id} (${target.role})`, req);

    res.json({
      success: true,
      resetToken,
      expiresAt,
      message: 'تم إنشاء رمز إعادة تعيين كلمة مرور آمن لمرة واحدة (صالح لمدة ساعة).'
    });
  });

  // Super Admin: Full Student Edit (including batch, class, national ID, guardian, status)
  app.put('/api/super-admin/students/:id', authenticateToken, authorizeRoles('Super Admin', 'Student Affairs'), (req, res) => {
    const id = req.params.id;
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'سجل الطالب غير موجود.' });
    }

    const {
      student_id, full_name, full_name_ar, batch_id, class_id,
      parent_name, parent_phone, national_id, address, status
    } = req.body || {};

    let nextCode = existing.student_id;
    if (student_id !== undefined) {
      const codeErr = validators.validateStudentCode6(student_id);
      if (codeErr) return res.status(400).json({ error: codeErr });
      nextCode = String(student_id).trim();
      const dup = db.prepare('SELECT id FROM students WHERE student_id = ? AND id != ?').get(nextCode, id);
      if (dup) return res.status(400).json({ error: 'كود الطالب مسجل بالفعل لطالب آخر.' });
    }

    let nextNameAr = existing.full_name_ar;
    if (full_name_ar !== undefined) {
      const arErr = validators.validateArabicFullName(full_name_ar);
      if (arErr) return res.status(400).json({ error: arErr });
      nextNameAr = validators.normalizeArabicName(full_name_ar);
    }

    let nextNameEn = existing.full_name;
    if (full_name !== undefined && String(full_name).trim()) {
      const enErr = validators.validateEnglishFullName(full_name);
      if (enErr) return res.status(400).json({ error: enErr });
      nextNameEn = String(full_name).trim().replace(/\s+/g, ' ');
    }

    if (parent_phone !== undefined && parent_phone !== '') {
      const pErr = validators.validateEgyptianPhone(parent_phone, 'هاتف ولي الأمر');
      if (pErr) return res.status(400).json({ error: pErr });
    }

    if (national_id !== undefined && national_id !== '') {
      const nErr = validators.validateEgyptianNationalId(national_id);
      if (nErr) return res.status(400).json({ error: nErr });
    }

    const nextBatchId = batch_id || existing.batch_id;
    const nextClassId = class_id || existing.class_id;
    if (!db.prepare('SELECT id FROM classes WHERE id = ? AND batch_id = ?').get(nextClassId, nextBatchId)) {
      return res.status(400).json({ error: 'الفصل الدراسي لا يتبع الدفعة المحددة.' });
    }

    runInTransaction(() => {
      db.prepare(`
        UPDATE students
        SET student_id = ?,
            full_name = ?,
            full_name_ar = ?,
            batch_id = ?,
            class_id = ?,
            parent_name = COALESCE(?, parent_name),
            parent_phone = COALESCE(?, parent_phone),
            national_id = COALESCE(?, national_id),
            address = COALESCE(?, address),
            status = COALESCE(?, status),
            updated_at = ?
        WHERE id = ?
      `).run(
        nextCode,
        nextNameEn,
        nextNameAr,
        nextBatchId,
        nextClassId,
        parent_name || null,
        parent_phone ? validators.normalizeEgyptianPhone11(parent_phone) : null,
        national_id !== undefined ? (national_id || null) : null,
        address !== undefined ? (address || null) : null,
        status || null,
        new Date().toISOString(),
        id
      );

      if (existing.user_id) {
        const conflictUsername = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(nextCode, existing.user_id);
        db.prepare(`
          UPDATE users
          SET full_name = ?,
              full_name_ar = ?,
              username = COALESCE(?, username),
              assigned_batch_id = ?,
              assigned_class_id = ?
          WHERE id = ?
        `).run(nextNameEn, nextNameAr, conflictUsername ? null : nextCode, nextBatchId, nextClassId, existing.user_id);
      }
    });

    logAudit(req.user.id, req.user.full_name, req.user.role, 'UPDATE_STUDENT_FULL', 'Student', id, `Updated student ${nextCode} (${nextNameAr})`, req);
    res.json({ success: true, message: 'تم تحديث سجل الطالب بنجاح.' });
  });

  // Super Admin: Review all notifications across the system
  app.get('/api/super-admin/notifications', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const safeLimit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 300);
    const rows = db.prepare(`
      SELECT n.*, u.full_name as recipient_name, u.full_name_ar as recipient_name_ar, u.role as recipient_role
      FROM notifications n
      JOIN users u ON n.recipient_user_id = u.id
      ORDER BY n.created_at DESC
      LIMIT ?
    `).all(safeLimit).map(n => ({
      ...n,
      metadata: n.metadata ? JSON.parse(n.metadata) : null
    }));

    res.json(rows);
  });

  // Super Admin: System Configuration Status (Masked code — never exposes secret plaintext in public/unauth routes)
  app.get('/api/super-admin/config', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const activeCodes = db.prepare('SELECT id, is_active, max_uses, used_count, created_by, created_at FROM activation_codes ORDER BY is_active DESC, created_at DESC').all();
    const backupsMeta = db.prepare("SELECT key, value, updated_at FROM system_settings").all();
    res.json({
      activationCodeConfigured: Boolean(getSchoolActivationCode() || activeCodes.some(c => c.is_active === 1)),
      activationCodesStats: activeCodes,
      systemSettings: backupsMeta
    });
  });

  // Super Admin: Rotate/Update School Activation Code (Requires Reauth; blocks legacy code)
  app.put('/api/super-admin/config/activation-code', authenticateToken, authorizeRoles('Super Admin'), (req, res) => {
    const reauth = verifyReauth(req);
    if (!reauth.ok) return res.status(reauth.status).json({ error: reauth.error });

    const newCode = String(req.body?.new_code || '').trim();
    if (!newCode || newCode.length < 8) {
      return res.status(400).json({ error: 'يجب أن لا يقل كود التفعيل الجديد عن 8 أحرف.' });
    }
    if (newCode === 'fakherdina@2010') {
      return res.status(400).json({ error: 'كود التفعيل القديم مرفوض ولا يمكن إعادة استخدامه.' });
    }

    runInTransaction(() => {
      db.prepare('UPDATE activation_codes SET is_active = 0').run();
      const existing = db.prepare('SELECT id FROM activation_codes WHERE code = ?').get(newCode);
      if (existing) {
        db.prepare('UPDATE activation_codes SET is_active = 1, created_by = ? WHERE id = ?').run(req.user.full_name, existing.id);
      } else {
        db.prepare(`
          INSERT INTO activation_codes (id, code, is_active, max_uses, used_count, created_by)
          VALUES (?, ?, 1, 50000, 0, ?)
        `).run('code_' + Date.now(), newCode, req.user.full_name);
      }
      process.env.SCHOOL_ACTIVATION_CODE = newCode;
    });

    logAudit(req.user.id, req.user.full_name, req.user.role, 'ROTATE_ACTIVATION_CODE', 'Config', 'activation_codes', 'Rotated active school registration activation code', req);
    res.json({ success: true, message: 'تم تحديث كود التفعيل المؤسسي بنجاح وإلغاء جميع الأكواد السابقة.' });
  });
}
