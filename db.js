import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { getSchoolActivationCode } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '..', 'data');
const backupsDir = path.join(dataDir, 'backups');
export const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(dataDir, 'elsewedy_permissions.db');

// Ensure data & backups directories exist
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(backupsDir, { recursive: true });
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);

// Enable WAL mode & foreign keys
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  console.log('[DB] Initializing database schema...');

  // 1. Batches table
  db.exec(`
    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      order_num INTEGER NOT NULL
    );
  `);

  // 2. Classes table (11 classes exactly)
  db.exec(`
    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL
    );
  `);

  // 3. Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      full_name_ar TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      role TEXT NOT NULL, -- Admin, Student, Student Affairs, Social Worker, Psychological Specialist, Class Teacher, Class Engineers, Other Teachers, Security Team
      avatar_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 4. Class Teachers mapping
  db.exec(`
    CREATE TABLE IF NOT EXISTS class_teachers (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      is_primary INTEGER DEFAULT 1,
      UNIQUE(class_id, user_id)
    );
  `);

  // 5. Class Engineers mapping
  db.exec(`
    CREATE TABLE IF NOT EXISTS class_engineers (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_title TEXT DEFAULT 'Software & AI Engineer',
      role_title_ar TEXT DEFAULT 'مهندس برمجيات وذكاء اصطناعي',
      UNIQUE(class_id, user_id)
    );
  `);

  // 6. Students table
  db.exec(`
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      student_id TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      full_name_ar TEXT NOT NULL,
      batch_id TEXT NOT NULL REFERENCES batches(id),
      class_id TEXT NOT NULL REFERENCES classes(id),
      photo_url TEXT,
      parent_name TEXT NOT NULL,
      parent_phone TEXT NOT NULL,
      parent_relationship TEXT DEFAULT 'Father',
      parent_relationship_ar TEXT DEFAULT 'ولي الأمر (الأب)',
      national_id TEXT,
      birth_date TEXT,
      address TEXT,
      status TEXT DEFAULT 'active' -- active, suspended, graduated
    );
  `);

  // 7. Permission Requests table
  db.exec(`
    CREATE TABLE IF NOT EXISTS permission_requests (
      id TEXT PRIMARY KEY,
      request_number TEXT UNIQUE NOT NULL,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      batch_id TEXT NOT NULL REFERENCES batches(id),
      class_id TEXT NOT NULL REFERENCES classes(id),
      reason TEXT NOT NULL,
      reason_ar TEXT NOT NULL,
      reason_details TEXT,
      request_date TEXT NOT NULL,
      exit_date TEXT NOT NULL,
      exit_time TEXT NOT NULL,
      expected_return_time TEXT,
      parent_guardian_info TEXT NOT NULL,
      parent_contact_phone TEXT NOT NULL,
      additional_notes TEXT,
      supporting_documents TEXT, -- JSON array of file objects
      submitted_by_user_id TEXT NOT NULL REFERENCES users(id),
      submitted_by_name TEXT NOT NULL,
      submitted_by_role TEXT NOT NULL,
      submission_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT NOT NULL DEFAULT 'Draft', -- Draft, Pending, Approved, Rejected, Cancelled, Expired, Used
      rejection_reason TEXT,
      rejection_stage TEXT,
      rejection_by_user_id TEXT REFERENCES users(id),
      qr_token_id TEXT
    );
  `);

  // 8. Permission Approvals table (4 mandatory approvals)
  db.exec(`
    CREATE TABLE IF NOT EXISTS permission_approvals (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL REFERENCES permission_requests(id) ON DELETE CASCADE,
      stage TEXT NOT NULL, -- 'Class Teacher', 'Student Affairs', 'Social Worker', 'Psychological Specialist'
      stage_ar TEXT NOT NULL,
      approver_user_id TEXT REFERENCES users(id),
      approver_name TEXT,
      approver_role TEXT,
      status TEXT DEFAULT 'Pending', -- 'Pending', 'Approved', 'Rejected'
      decision_date TEXT,
      decision_time TEXT,
      comments TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(request_id, stage)
    );
  `);

  // 9. Notifications table (targeted by student's class)
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_id TEXT REFERENCES permission_requests(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      message TEXT NOT NULL,
      message_ar TEXT NOT NULL,
      type TEXT NOT NULL, -- 'request_submitted', 'approval_update', 'request_approved', 'request_rejected', 'student_exited'
      is_read INTEGER DEFAULT 0,
      metadata TEXT, -- JSON object
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 10. QR Verification Tokens table
  db.exec(`
    CREATE TABLE IF NOT EXISTS qr_verification_tokens (
      id TEXT PRIMARY KEY,
      request_id TEXT UNIQUE NOT NULL REFERENCES permission_requests(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      qr_image_data TEXT,
      issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME NOT NULL,
      is_revoked INTEGER DEFAULT 0,
      revoked_reason TEXT
    );
  `);

  // 11. Student Exit Records table (security operations)
  db.exec(`
    CREATE TABLE IF NOT EXISTS student_exit_records (
      id TEXT PRIMARY KEY,
      request_id TEXT UNIQUE NOT NULL REFERENCES permission_requests(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      security_officer_id TEXT NOT NULL REFERENCES users(id),
      security_officer_name TEXT NOT NULL,
      exit_timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      gate_number TEXT DEFAULT 'Main Gate (Gate 1)',
      gate_number_ar TEXT DEFAULT 'البوابة الرئيسية (بوابة 1)',
      verification_method TEXT DEFAULT 'QR_SCANNER', -- 'QR_SCANNER', 'MANUAL_SEARCH'
      notes TEXT
    );
  `);

  // 12. Audit Logs table
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL, -- 'Request', 'Approval', 'Student', 'Class', 'Exit', 'Auth'
      entity_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 13. Activation Codes table (Single-use or reusable initial activation code)
  db.exec(`
    CREATE TABLE IF NOT EXISTS activation_codes (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      is_active INTEGER DEFAULT 1,
      max_uses INTEGER DEFAULT 5000,
      used_count INTEGER DEFAULT 0,
      created_by TEXT DEFAULT 'System Admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 14. Teaching Subjects table (Searchable subjects for teacher registration)
  db.exec(`
    CREATE TABLE IF NOT EXISTS teaching_subjects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      category TEXT DEFAULT 'General',
      is_active INTEGER DEFAULT 1
    );
  `);

  // 15. Engineering Specializations table
  db.exec(`
    CREATE TABLE IF NOT EXISTS engineering_specializations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      is_active INTEGER DEFAULT 1
    );
  `);

  // 16. Class Leaders mapping table (رائد الفصل)
  db.exec(`
    CREATE TABLE IF NOT EXISTS class_leaders (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(class_id, user_id)
    );
  `);

  // 17. Password Reset Tokens table
  db.exec(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires_at DATETIME NOT NULL,
      used INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 18. System Settings / Idempotent Migration Tracker
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 19. Super Admin First-Time Setup State (Single-use expiring bootstrap mechanism)
  db.exec(`
    CREATE TABLE IF NOT EXISTS super_admin_setup_state (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      is_completed INTEGER NOT NULL DEFAULT 0,
      used_at DATETIME,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 20. Employee Ordinary Monthly Permissions (3 permissions / 180 minutes per calendar month)
  db.exec(`
    CREATE TABLE IF NOT EXISTS employee_permissions (
      id TEXT PRIMARY KEY,
      request_number TEXT UNIQUE NOT NULL,
      employee_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      employee_name TEXT NOT NULL,
      employee_name_ar TEXT,
      employee_role TEXT NOT NULL,
      request_date TEXT NOT NULL,
      calendar_month TEXT NOT NULL,
      departure_time TEXT NOT NULL,
      expected_return_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL CHECK(duration_minutes > 0 AND duration_minutes <= 180),
      reason TEXT NOT NULL,
      additional_notes TEXT,
      status TEXT NOT NULL DEFAULT 'Pending HR',
      hr_status TEXT NOT NULL DEFAULT 'Pending',
      hr_user_id TEXT REFERENCES users(id),
      hr_name TEXT,
      hr_decision_at DATETIME,
      hr_comments TEXT,
      principal_status TEXT NOT NULL DEFAULT 'Pending',
      principal_user_id TEXT REFERENCES users(id),
      principal_name TEXT,
      principal_decision_at DATETIME,
      principal_comments TEXT,
      balance_deducted INTEGER NOT NULL DEFAULT 0,
      cancelled_by_user_id TEXT REFERENCES users(id),
      cancelled_at DATETIME,
      cancel_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 21. Employee Monthly Permission Balances (Materialized serialized ledger per calendar month)
  db.exec(`
    CREATE TABLE IF NOT EXISTS employee_monthly_balances (
      id TEXT PRIMARY KEY,
      employee_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      calendar_month TEXT NOT NULL,
      used_permissions INTEGER NOT NULL DEFAULT 0 CHECK(used_permissions >= 0 AND used_permissions <= 3),
      used_minutes INTEGER NOT NULL DEFAULT 0 CHECK(used_minutes >= 0 AND used_minutes <= 180),
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(employee_user_id, calendar_month)
    );
  `);

  // 22. Official Student Activity Permissions (Created by Student Affairs; separate from monthly employee quota)
  db.exec(`
    CREATE TABLE IF NOT EXISTS official_activity_permissions (
      id TEXT PRIMARY KEY,
      request_number TEXT UNIQUE NOT NULL,
      employee_user_id TEXT NOT NULL REFERENCES users(id),
      employee_name TEXT NOT NULL,
      employee_code TEXT,
      employee_role TEXT NOT NULL,
      department TEXT NOT NULL,
      activity_category TEXT NOT NULL,
      activity_name TEXT NOT NULL,
      destination TEXT NOT NULL,
      reason TEXT NOT NULL,
      description TEXT,
      departure_date TEXT NOT NULL,
      departure_time TEXT NOT NULL,
      expected_return_time TEXT NOT NULL,
      expected_duration_minutes INTEGER NOT NULL CHECK(expected_duration_minutes > 0),
      student_count INTEGER NOT NULL CHECK(student_count > 0),
      notes TEXT,
      supporting_documents TEXT,
      created_by_user_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'Pending',
      hr_status TEXT NOT NULL DEFAULT 'Pending',
      hr_user_id TEXT REFERENCES users(id),
      hr_name TEXT,
      hr_decision_at DATETIME,
      hr_comments TEXT,
      principal_status TEXT NOT NULL DEFAULT 'Pending',
      principal_user_id TEXT REFERENCES users(id),
      principal_name TEXT,
      principal_decision_at DATETIME,
      principal_comments TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 23. Students participating in an Official Activity Permission
  db.exec(`
    CREATE TABLE IF NOT EXISTS official_activity_students (
      id TEXT PRIMARY KEY,
      activity_permission_id TEXT NOT NULL REFERENCES official_activity_permissions(id) ON DELETE CASCADE,
      student_record_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      student_code TEXT NOT NULL,
      student_name TEXT NOT NULL,
      student_name_ar TEXT,
      class_id TEXT NOT NULL REFERENCES classes(id),
      class_code TEXT NOT NULL,
      UNIQUE(activity_permission_id, student_record_id)
    );
  `);

  // 24. Employee Schedules (Used by Teacher, Class Teacher, Class Engineers & Schedule-Based Student Routing)
  db.exec(`
    CREATE TABLE IF NOT EXISTS employee_schedules (
      id TEXT PRIMARY KEY,
      employee_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      employee_id_code TEXT NOT NULL,
      day_of_week TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      start_minutes INTEGER NOT NULL CHECK(start_minutes >= 0 AND start_minutes < 1440),
      end_minutes INTEGER NOT NULL CHECK(end_minutes > start_minutes AND end_minutes <= 1440),
      subject TEXT NOT NULL,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      room TEXT NOT NULL,
      created_by_user_id TEXT REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Activity Rotation Groups (A, B, C per official class)
    CREATE TABLE IF NOT EXISTS activity_groups (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      group_code TEXT NOT NULL CHECK(group_code IN ('A', 'B', 'C')),
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      current_cycle_number INTEGER NOT NULL DEFAULT 1,
      lessons_completed INTEGER NOT NULL DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(class_id, group_code)
    );

    -- Activity Rotation Cycles per class (A->Drama->Art->Music, B->Art->Music->Drama, C->Music->Drama->Art)
    CREATE TABLE IF NOT EXISTS activity_rotation_cycles (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL DEFAULT 1,
      group_a_activity TEXT NOT NULL CHECK(group_a_activity IN ('Drama', 'Art', 'Music')),
      group_b_activity TEXT NOT NULL CHECK(group_b_activity IN ('Drama', 'Art', 'Music')),
      group_c_activity TEXT NOT NULL CHECK(group_c_activity IN ('Drama', 'Art', 'Music')),
      interval_lessons INTEGER NOT NULL DEFAULT 5,
      lessons_recorded INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'pending_assignment', 'completed')),
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME,
      UNIQUE(class_id, cycle_number)
    );

    -- Student Activity Assignments per cycle (students cannot modify; managed by Drama/Art/Music teachers & Student Affairs)
    CREATE TABLE IF NOT EXISTS student_activity_assignments (
      id TEXT PRIMARY KEY,
      student_record_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL DEFAULT 1,
      group_code TEXT NOT NULL CHECK(group_code IN ('A', 'B', 'C')),
      activity_type TEXT NOT NULL CHECK(activity_type IN ('Drama', 'Art', 'Music')),
      teacher_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      location TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'pending_update', 'completed')),
      assigned_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(student_record_id, cycle_number)
    );

    -- Counted Activity Lesson Logs (separate from academic lessons and breaks)
    CREATE TABLE IF NOT EXISTS activity_lesson_logs (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL,
      lesson_number INTEGER NOT NULL,
      lesson_date TEXT NOT NULL,
      period_number INTEGER,
      activity_type TEXT,
      recorded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Ensure new columns exist in users, students, and notifications tables
  const userColumns = [
    { name: 'national_id', type: 'TEXT' },
    { name: 'subject', type: 'TEXT' },
    { name: 'specialization', type: 'TEXT' },
    { name: 'activation_code_used', type: 'TEXT' },
    { name: 'account_status', type: "TEXT DEFAULT 'active'" },
    { name: 'assigned_batch_id', type: 'TEXT' },
    { name: 'assigned_class_id', type: 'TEXT' },
    { name: 'department', type: 'TEXT' },
    { name: 'requires_initial_setup', type: 'INTEGER DEFAULT 0' },
    { name: 'last_password_change', type: 'DATETIME' },
    { name: 'must_change_password', type: 'INTEGER DEFAULT 0' },
    { name: 'token_version', type: 'INTEGER DEFAULT 0' }
  ];
  for (const col of userColumns) {
    try {
      db.exec(`ALTER TABLE users ADD COLUMN ${col.name} ${col.type};`);
    } catch (e) {
      // Column already exists
    }
  }

  const notificationColumns = [
    { name: 'entity_type', type: "TEXT DEFAULT 'student_permission'" },
    { name: 'entity_id', type: 'TEXT' }
  ];
  for (const col of notificationColumns) {
    try {
      db.exec(`ALTER TABLE notifications ADD COLUMN ${col.name} ${col.type};`);
    } catch (e) {
      // Column already exists
    }
  }

  const studentColumns = [
    { name: 'student_phone', type: 'TEXT' },
    { name: 'student_email', type: 'TEXT' },
    { name: 'parent_alternate_phone', type: 'TEXT' },
    { name: 'created_at', type: 'TEXT' },
    { name: 'updated_at', type: 'TEXT' }
  ];
  for (const col of studentColumns) {
    try {
      db.exec(`ALTER TABLE students ADD COLUMN ${col.name} ${col.type};`);
    } catch (e) {
      // Column already exists
    }
  }

  const scheduleColumns = [
    { name: 'period_number', type: 'INTEGER' },
    { name: 'location', type: "TEXT DEFAULT ''" },
    { name: 'assignment_status', type: "TEXT DEFAULT 'active'" }
  ];
  for (const col of scheduleColumns) {
    try {
      db.exec(`ALTER TABLE employee_schedules ADD COLUMN ${col.name} ${col.type};`);
    } catch (e) {
      // Column already exists
    }
  }

  try {
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sched_emp_day_period_class
      ON employee_schedules(employee_user_id, day_of_week, period_number, class_id)
      WHERE period_number IS NOT NULL;
    `);
  } catch (e) {
    console.warn('[DB Migration Warning] schedule unique index:', e.message);
  }

  // Enforce database-level 1:1 link between an official student record and a user account
  try {
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_students_user_id_unique
      ON students(user_id)
      WHERE user_id IS NOT NULL;
    `);
  } catch (e) {
    console.warn('[DB Migration Warning] unique student user_id index:', e.message);
  }

  // Deactivate legacy activation code ('fakherdina@2010') and sync configured code ('ENG-dina-fakher')
  const configuredCode = getSchoolActivationCode();
  db.prepare(`UPDATE activation_codes SET is_active = 0 WHERE code = 'fakherdina@2010'`).run();
  if (configuredCode && configuredCode !== 'fakherdina@2010') {
    const existingCode = db.prepare('SELECT id FROM activation_codes WHERE code = ?').get(configuredCode);
    if (!existingCode) {
      db.prepare(`
        INSERT INTO activation_codes (id, code, is_active, max_uses, used_count, created_by)
        VALUES (?, ?, 1, 50000, 0, 'System Environment')
      `).run('code_env_' + Date.now(), configuredCode);
    } else {
      db.prepare('UPDATE activation_codes SET is_active = 1 WHERE id = ?').run(existingCode.id);
    }
  }

  // Synchronize teaching subjects strictly to the official school curriculum
  // Rule: Arabic teachers also teach Religion (unified assignment to prevent conflicts/duplicates)
  db.exec('DELETE FROM teaching_subjects;');
  const officialSubjects = [
    { id: 'sub_ar_rel', name: 'Arabic & Religion', name_ar: 'اللغة العربية والدين', category: 'Languages & Culture' },
    { id: 'sub_math', name: 'Math', name_ar: 'الرياضيات (Math)', category: 'Core Sciences' },
    { id: 'sub_phys', name: 'Physics', name_ar: 'الفيزياء (Physics)', category: 'Core Sciences' },
    { id: 'sub_eng', name: 'English', name_ar: 'اللغة الإنجليزية (English)', category: 'Languages' },
    { id: 'sub_soc', name: 'Social Studies', name_ar: 'الدراسات الاجتماعية (الدراسات)', category: 'Humanities' },
    { id: 'sub_mech', name: 'Mechanics', name_ar: 'الميكانيكا (Mechanics)', category: 'Engineering Sciences' },
    { id: 'sub_games', name: 'Games', name_ar: 'التربية الرياضية (Games)', category: 'Sports & Activities' },
    { id: 'sub_drama', name: 'Drama', name_ar: 'المسرح (Drama)', category: 'Creative Activities' },
    { id: 'sub_art', name: 'Art', name_ar: 'التربية الفنية (Art)', category: 'Creative Activities' },
    { id: 'sub_music', name: 'Music', name_ar: 'الموسيقى (Music)', category: 'Creative Activities' }
  ];
  const insSubject = db.prepare('INSERT INTO teaching_subjects (id, name, name_ar, category, is_active) VALUES (?, ?, ?, ?, 1)');
  for (const s of officialSubjects) {
    insSubject.run(s.id, s.name, s.name_ar, s.category);
  }

  // Seed default structure/users if batches table is empty
  const batchCount = db.prepare('SELECT COUNT(*) as cnt FROM batches').get().cnt;
  if (batchCount === 0) {
    seedInitialData();
  } else {
    console.log('[DB] Database already contains records.');
  }

  // Create pre-cleanup backup BEFORE any destructive migration or cleanup runs
  const cleanupDone = db.prepare("SELECT value FROM system_settings WHERE key = 'demo_cleanup_v1'").get();
  if (!cleanupDone) {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      if (fs.existsSync(dbPath)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFile = path.join(backupsDir, `elsewedy_permissions_pre_cleanup_${stamp}.db`);
        fs.copyFileSync(dbPath, backupFile);
        console.log('[DB] Created pre-cleanup database backup:', backupFile);
      }
    } catch (backupErr) {
      console.warn('[DB Backup Warning]', backupErr.message);
    }
  }

  // Remove deprecated roles & migrate legacy 'Admin' role to 'School Principal'
  try {
    db.exec(`DELETE FROM class_leaders;`);
    db.exec(`DELETE FROM users WHERE role IN ('Class Leader', 'Other Teachers');`);
    db.exec(`UPDATE permission_approvals SET stage_ar = 'معلم الفصل' WHERE stage = 'Class Teacher' AND stage_ar IN ('رائد الفصل', 'مدرس الفصل');`);
    db.exec(`UPDATE users SET full_name_ar = 'كابتن حسام حسن (أمن البوابة)' WHERE id = 'u_security1';`);
    db.exec(`UPDATE students SET student_id = REPLACE(student_id, 'DECI4S-S-', '') WHERE student_id LIKE 'DECI4S-S-%';`);
    db.exec(`UPDATE users SET username = REPLACE(username, 'DECI4S-S-', '') WHERE role = 'Student' AND username LIKE 'DECI4S-S-%';`);
    db.exec(`
      UPDATE users
      SET national_id = (SELECT s.national_id FROM students s WHERE s.user_id = users.id LIMIT 1)
      WHERE role = 'Student' AND (national_id IS NULL OR national_id = '')
        AND EXISTS (SELECT 1 FROM students s WHERE s.user_id = users.id AND s.national_id IS NOT NULL);
    `);

    const migratedAdmin = db.prepare("SELECT value FROM system_settings WHERE key = 'admin_to_principal_v1'").get();
    if (!migratedAdmin) {
      db.exec(`UPDATE users SET role = 'School Principal' WHERE role = 'Admin';`);
      db.exec(`UPDATE users SET full_name_ar = 'م. شريف السيد (مدير المدرسة)' WHERE id = 'u_admin' AND full_name_ar LIKE '%مدير النظام%';`);
      db.prepare(`
        INSERT OR REPLACE INTO system_settings (key, value, updated_by)
        VALUES ('admin_to_principal_v1', 'completed', 'System Migration')
      `).run();
    }

    // Safely unify Class Teacher role into Teacher while preserving class_teachers responsibilities
    const migratedTeachers = db.prepare("SELECT value FROM system_settings WHERE key = 'teacher_unify_v1'").get();
    if (!migratedTeachers) {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec(`UPDATE users SET role = 'Teacher' WHERE role = 'Class Teacher';`);
        db.prepare(`
          INSERT OR REPLACE INTO system_settings (key, value, updated_by)
          VALUES ('teacher_unify_v1', 'completed', 'System Migration')
        `).run();
        db.exec('COMMIT');
        console.log('[DB] Unified Class Teacher accounts into Teacher role (preserved class_teachers).');
      } catch (tErr) {
        try { db.exec('ROLLBACK'); } catch (_) {}
        console.warn('[DB Teacher Unify Warning]', tErr.message);
      }
    }

    // Backfill legacy schedule period_number/location if needed
    db.exec(`
      UPDATE employee_schedules
      SET period_number = CASE start_time
        WHEN '08:00' THEN 1
        WHEN '08:50' THEN 2
        WHEN '09:40' THEN 3
        WHEN '11:00' THEN 4
        WHEN '11:50' THEN 5
        WHEN '12:40' THEN 6
        WHEN '13:50' THEN 7
        WHEN '14:40' THEN 8
        ELSE period_number
      END,
      location = COALESCE(NULLIF(location, ''), room, '')
      WHERE period_number IS NULL;
    `);

    // Ensure Activity Rotation default setting (5 counted activity lessons) & base groups per class
    db.prepare(`
      INSERT OR IGNORE INTO system_settings (key, value, updated_by)
      VALUES ('activity_rotation_interval', '5', 'System Default')
    `).run();

    const intervalRow = db.prepare("SELECT value FROM system_settings WHERE key = 'activity_rotation_interval'").get();
    const defaultInterval = Math.max(1, parseInt(intervalRow?.value || '5', 10) || 5);
    const allClasses = db.prepare('SELECT id FROM classes').all();
    const insGroup = db.prepare(`
      INSERT OR IGNORE INTO activity_groups (id, class_id, group_code, name, name_ar, current_cycle_number, lessons_completed)
      VALUES (?, ?, ?, ?, ?, 1, 0)
    `);
    const insCycle = db.prepare(`
      INSERT OR IGNORE INTO activity_rotation_cycles (
        id, class_id, cycle_number, group_a_activity, group_b_activity, group_c_activity, interval_lessons, lessons_recorded, status
      ) VALUES (?, ?, 1, 'Drama', 'Art', 'Music', ?, 0, 'active')
    `);
    for (const c of allClasses) {
      insGroup.run(`grp_${c.id}_A`, c.id, 'A', 'Group A', 'المجموعة A');
      insGroup.run(`grp_${c.id}_B`, c.id, 'B', 'Group B', 'المجموعة B');
      insGroup.run(`grp_${c.id}_C`, c.id, 'C', 'Group C', 'المجموعة C');
      insCycle.run(`cyc_${c.id}_1`, c.id, defaultInterval);
    }
  } catch (e) {
    console.warn('[DB Migration Warning]', e.message);
  }

  // One-time Cleanup of Seeded Demo Requests, Notifications, Exits & Logs
  // (Preserves genuine data, student accounts, and seeded staff/student login accounts)
  if (!cleanupDone) {
    const demoReqIds = ['req_demo_approved_001', 'req_demo_pending_002', 'req_demo_used_003', 'req_demo_rejected_004'];
    const ph = demoReqIds.map(() => '?').join(',');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`DELETE FROM qr_verification_tokens WHERE request_id IN (${ph})`).run(...demoReqIds);
      db.prepare(`DELETE FROM student_exit_records WHERE id = 'exit_rec_001' OR request_id IN (${ph})`).run(...demoReqIds);
      db.prepare(`DELETE FROM permission_approvals WHERE request_id IN (${ph})`).run(...demoReqIds);
      db.prepare(`DELETE FROM notifications WHERE id IN ('notif_001', 'notif_002', 'notif_003') OR request_id IN (${ph})`).run(...demoReqIds);
      db.prepare(`DELETE FROM permission_requests WHERE id IN (${ph})`).run(...demoReqIds);
      db.prepare(`DELETE FROM audit_logs WHERE id IN ('log_001', 'log_002', 'log_003', 'log_004', 'log_005')`).run();
      db.prepare(`
        INSERT OR REPLACE INTO system_settings (key, value, updated_by)
        VALUES ('demo_cleanup_v1', 'completed', 'System Cleanup')
      `).run();
      db.exec('COMMIT');
      console.log('[DB] Completed cleanup of demo permission requests, notifications, exits & logs.');
    } catch (cleanErr) {
      try { db.exec('ROLLBACK'); } catch (_) {}
      console.error('[DB Cleanup Error]', cleanErr);
    }
  }

  // Ensure notifications have entity_id backfilled for existing student permission rows
  db.exec(`
    UPDATE notifications
    SET entity_id = COALESCE(entity_id, request_id),
        entity_type = COALESCE(entity_type, 'student_permission')
    WHERE request_id IS NOT NULL AND entity_id IS NULL;
  `);

  // Secure Super Admin Bootstrap for Fakher-El-Din-koky@gmail.com (never overwrites existing valid password)
  bootstrapSuperAdminAccount();
}

export function bootstrapSuperAdminAccount() {
  const targetEmail = 'Fakher-El-Din-koky@gmail.com';
  const existing = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE LIMIT 1').get(targetEmail);

  let superUserId;
  if (!existing) {
    superUserId = 'u_super_admin_01';
    const placeholderHash = bcrypt.hashSync(crypto.randomBytes(48).toString('hex'), 12);
    db.prepare(`
      INSERT INTO users (
        id, username, password_hash, full_name, full_name_ar, email, phone,
        role, avatar_url, account_status, requires_initial_setup
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'Super Admin', NULL, 'pending_setup', 1)
    `).run(
      superUserId,
      'super_admin_fakher',
      placeholderHash,
      'Fakher El-Din koky',
      'فخر الدين كوكي',
      targetEmail
    );
    console.log('[DB] Bootstrapped Super Admin account (awaiting first-time password setup):', targetEmail);
  } else {
    superUserId = existing.id;
    // Update identity safely without overwriting valid password_hash
    if (existing.role !== 'Super Admin') {
      db.prepare("UPDATE users SET role = 'Super Admin' WHERE id = ?").run(superUserId);
    }
    if (existing.requires_initial_setup === null || existing.requires_initial_setup === undefined) {
      db.prepare("UPDATE users SET requires_initial_setup = 0 WHERE id = ?").run(superUserId);
    }
  }

  const setupRow = db.prepare('SELECT * FROM super_admin_setup_state WHERE user_id = ? LIMIT 1').get(superUserId);
  const currentSuperUser = db.prepare('SELECT requires_initial_setup, account_status FROM users WHERE id = ?').get(superUserId);

  if (currentSuperUser?.requires_initial_setup === 1) {
    if (!setupRow) {
      db.prepare(`
        INSERT INTO super_admin_setup_state (id, user_id, email, is_completed, expires_at)
        VALUES (?, ?, ?, 0, datetime('now', '+24 hours'))
      `).run('sa_setup_' + Date.now(), superUserId, targetEmail);
    }
  } else if (setupRow && !setupRow.is_completed) {
    db.prepare(`
      UPDATE super_admin_setup_state
      SET is_completed = 1, used_at = COALESCE(used_at, datetime('now'))
      WHERE user_id = ?
    `).run(superUserId);
  }
}

export function seedInitialData() {
  console.log('[DB] Seeding official batches, 11 classes, accounts, students, and workflow data...');

  // 1. Batches (3 official batches)
  const batches = [
    { id: 'b_junior', name: 'First Year – Junior', name_ar: 'الصف الأول – جونيور', code: 'Junior', order_num: 1 },
    { id: 'b_wheeler', name: 'Second Year – Wheeler', name_ar: 'الصف الثاني – ويلر', code: 'Wheeler', order_num: 2 },
    { id: 'b_sunior', name: 'Third Year – Sunior', name_ar: 'الصف الثالث – سنيور', code: 'Sunior', order_num: 3 }
  ];

  const insertBatch = db.prepare(`
    INSERT INTO batches (id, name, name_ar, code, order_num)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const b of batches) {
    insertBatch.run(b.id, b.name, b.name_ar, b.code, b.order_num);
  }

  // 2. Classes (11 classes strictly as required)
  const classes = [
    // Junior (4 classes)
    { id: 'c_j1', batch_id: 'b_junior', name: 'Class J1', name_ar: 'فصل J1', code: 'J1' },
    { id: 'c_j2', batch_id: 'b_junior', name: 'Class J2', name_ar: 'فصل J2', code: 'J2' },
    { id: 'c_j3', batch_id: 'b_junior', name: 'Class J3', name_ar: 'فصل J3', code: 'J3' },
    { id: 'c_j4', batch_id: 'b_junior', name: 'Class J4', name_ar: 'فصل J4', code: 'J4' },
    // Wheeler (4 classes)
    { id: 'c_w1', batch_id: 'b_wheeler', name: 'Class W1', name_ar: 'فصل W1', code: 'W1' },
    { id: 'c_w2', batch_id: 'b_wheeler', name: 'Class W2', name_ar: 'فصل W2', code: 'W2' },
    { id: 'c_w3', batch_id: 'b_wheeler', name: 'Class W3', name_ar: 'فصل W3', code: 'W3' },
    { id: 'c_w4', batch_id: 'b_wheeler', name: 'Class W4', name_ar: 'فصل W4', code: 'W4' },
    // Sunior (3 classes)
    { id: 'c_s1', batch_id: 'b_sunior', name: 'Class S1', name_ar: 'فصل S1', code: 'S1' },
    { id: 'c_s2', batch_id: 'b_sunior', name: 'Class S2', name_ar: 'فصل S2', code: 'S2' },
    { id: 'c_s3', batch_id: 'b_sunior', name: 'Class S3', name_ar: 'فصل S3', code: 'S3' }
  ];

  const insertClass = db.prepare(`
    INSERT INTO classes (id, batch_id, name, name_ar, code)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const c of classes) {
    insertClass.run(c.id, c.batch_id, c.name, c.name_ar, c.code);
  }

  // 3. Users for all 9 roles
  const defaultPasswordHash = bcrypt.hashSync('password123', 10);

  const users = [
    // 1. School Principal (Migrated from legacy Admin role)
    {
      id: 'u_admin',
      username: 'admin',
      password_hash: defaultPasswordHash,
      full_name: 'Eng. Sherif El-Sayed',
      full_name_ar: 'م. شريف السيد (مدير المدرسة)',
      email: 'admin@elsewedy-software.edu.eg',
      phone: '+20 100 123 4567',
      role: 'School Principal',
      avatar_url: null
    },
    // 2. Student Affairs
    {
      id: 'u_affairs1',
      username: 'affairs',
      password_hash: defaultPasswordHash,
      full_name: 'Mrs. Nadia Hosny',
      full_name_ar: 'أ. نادية حسني (شؤون الطلاب)',
      email: 'nadia.hosny@elsewedy-software.edu.eg',
      phone: '+20 101 234 5678',
      role: 'Student Affairs',
      avatar_url: null
    },
    // 3. Social Worker
    {
      id: 'u_social1',
      username: 'social',
      password_hash: defaultPasswordHash,
      full_name: 'Mr. Mahmoud Abdelaziz',
      full_name_ar: 'أ. محمود عبد العزيز (الأخصائي الاجتماعي)',
      email: 'mahmoud.social@elsewedy-software.edu.eg',
      phone: '+20 102 345 6789',
      role: 'Social Worker',
      avatar_url: null
    },
    // 4. Psychological Specialist
    {
      id: 'u_psych1',
      username: 'psychologist',
      password_hash: defaultPasswordHash,
      full_name: 'Dr. Sarah Fahmy',
      full_name_ar: 'د. سارة فهمي (الأخصائي النفسي)',
      email: 'dr.sarah.psych@elsewedy-software.edu.eg',
      phone: '+20 103 456 7890',
      role: 'Psychological Specialist',
      avatar_url: null
    },
    // 5. Teachers (with class assignments preserved in class_teachers)
    {
      id: 'u_teacher_j1',
      username: 'teacher_j1',
      password_hash: defaultPasswordHash,
      full_name: 'Mr. Tarek El-Shennawy',
      full_name_ar: 'أ. طارق الشناوي (معلم فصل J1)',
      email: 'tarek.j1@elsewedy-software.edu.eg',
      phone: '+20 104 567 8901',
      role: 'Teacher',
      avatar_url: null
    },
    {
      id: 'u_teacher_j2',
      username: 'teacher_j2',
      password_hash: defaultPasswordHash,
      full_name: 'Mr. Hazem Mamdouh',
      full_name_ar: 'أ. حازم ممدوح (معلم فصل J2)',
      email: 'hazem.j2@elsewedy-software.edu.eg',
      phone: '+20 105 678 9012',
      role: 'Teacher',
      avatar_url: null
    },
    {
      id: 'u_teacher_w1',
      username: 'teacher_w1',
      password_hash: defaultPasswordHash,
      full_name: 'Mr. Kareem Adel',
      full_name_ar: 'أ. كريم عادل (معلم فصل W1)',
      email: 'kareem.w1@elsewedy-software.edu.eg',
      phone: '+20 106 789 0123',
      role: 'Teacher',
      avatar_url: null
    },
    {
      id: 'u_teacher_s1',
      username: 'teacher_s1',
      password_hash: defaultPasswordHash,
      full_name: 'Mr. Amr Wagdi',
      full_name_ar: 'أ. عمرو وجدي (معلم فصل S1)',
      email: 'amr.s1@elsewedy-software.edu.eg',
      phone: '+20 107 890 1234',
      role: 'Teacher',
      avatar_url: null
    },
    // 6. Class Engineers
    {
      id: 'u_engineer_j2',
      username: 'engineer_j2',
      password_hash: defaultPasswordHash,
      full_name: 'Eng. Ahmed El-Sayed',
      full_name_ar: 'م. أحمد السيد (مهندس تطبيقات فصل J2)',
      email: 'ahmed.eng@elsewedy-software.edu.eg',
      phone: '+20 108 901 2345',
      role: 'Class Engineers',
      avatar_url: null
    },
    {
      id: 'u_engineer_w1',
      username: 'engineer_w1',
      password_hash: defaultPasswordHash,
      full_name: 'Eng. Omar Khaled',
      full_name_ar: 'م. عمر خالد (مهندس نظم فصل W1)',
      email: 'omar.eng@elsewedy-software.edu.eg',
      phone: '+20 109 012 3456',
      role: 'Class Engineers',
      avatar_url: null
    },
    // 7. Security Team
    {
      id: 'u_security1',
      username: 'security',
      password_hash: defaultPasswordHash,
      full_name: 'Officer Hossam Hassan',
      full_name_ar: 'كابتن حسام حسن (أمن البوابة)',
      email: 'security.gate1@elsewedy-software.edu.eg',
      phone: '+20 111 234 5678',
      role: 'Security Team',
      avatar_url: null
    },
    // 9. Students
    {
      id: 'u_std_516165',
      username: '516165',
      password_hash: defaultPasswordHash,
      full_name: 'Fakher Eldin Ibrahim Nady',
      full_name_ar: 'فخر الدين إبراهيم نادي إبراهيم',
      email: 'fakher.516165@student.elsewedy-software.edu.eg',
      phone: '+20 115 999 8888',
      role: 'Student',
      avatar_url: '/students/student_516165.png'
    },
    {
      id: 'u_std_516166',
      username: '516166',
      password_hash: defaultPasswordHash,
      full_name: 'Mariam Ahmed Kamal',
      full_name_ar: 'مريم أحمد كمال',
      email: 'mariam.516166@student.elsewedy-software.edu.eg',
      phone: '+20 115 888 7777',
      role: 'Student',
      avatar_url: null
    },
    {
      id: 'u_std_516167',
      username: '516167',
      password_hash: defaultPasswordHash,
      full_name: 'Youssef Mostafa Ali',
      full_name_ar: 'يوسف مصطفى علي',
      email: 'youssef.516167@student.elsewedy-software.edu.eg',
      phone: '+20 115 777 6666',
      role: 'Student',
      avatar_url: null
    },
    {
      id: 'u_std_516168',
      username: '516168',
      password_hash: defaultPasswordHash,
      full_name: 'Salma Khaled Mahmoud',
      full_name_ar: 'سلمى خالد محمود',
      email: 'salma.516168@student.elsewedy-software.edu.eg',
      phone: '+20 115 666 5555',
      role: 'Student',
      avatar_url: null
    }
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, username, password_hash, full_name, full_name_ar, email, phone, role, avatar_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of users) {
    insertUser.run(u.id, u.username, u.password_hash, u.full_name, u.full_name_ar, u.email, u.phone, u.role, u.avatar_url);
  }

  // 4. Class Teacher & Engineer Assignments
  const insertCT = db.prepare(`INSERT INTO class_teachers (id, class_id, user_id, is_primary) VALUES (?, ?, ?, ?)`);
  insertCT.run('ct_j1_1', 'c_j1', 'u_teacher_j1', 1);
  insertCT.run('ct_j2_1', 'c_j2', 'u_teacher_j2', 1);
  insertCT.run('ct_w1_1', 'c_w1', 'u_teacher_w1', 1);
  insertCT.run('ct_s1_1', 'c_s1', 'u_teacher_s1', 1);

  const insertCE = db.prepare(`INSERT INTO class_engineers (id, class_id, user_id, role_title, role_title_ar) VALUES (?, ?, ?, ?, ?)`);
  insertCE.run('ce_j2_1', 'c_j2', 'u_engineer_j2', 'Software & Web Applications Engineer', 'مهندس برمجيات وتطبيقات الويب');
  insertCE.run('ce_w1_1', 'c_w1', 'u_engineer_w1', 'Embedded Systems & IoT Engineer', 'مهندس أنظمة مدمجة وإنترنت الأشياء');

  // 5. Students Records
  const students = [
    {
      id: 'std_1',
      user_id: 'u_std_516165',
      student_id: '516165',
      full_name: 'Fakher Eldin Ibrahim Nady',
      full_name_ar: 'فخر الدين إبراهيم نادي إبراهيم',
      batch_id: 'b_junior',
      class_id: 'c_j2',
      photo_url: '/students/student_516165.png',
      parent_name: 'إبراهيم نادي إبراهيم أحمد',
      parent_phone: '01009292100',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '31009292102378',
      birth_date: '2010-09-29',
      address: 'الجيزة - بولاق الدكرور',
      status: 'active'
    },
    {
      id: 'std_2',
      user_id: 'u_std_516166',
      student_id: '516166',
      full_name: 'Mariam Ahmed Kamal',
      full_name_ar: 'مريم أحمد كمال',
      batch_id: 'b_junior',
      class_id: 'c_j1',
      photo_url: null,
      parent_name: 'أحمد كمال عبد الرحمن',
      parent_phone: '01123456789',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '31005121401245',
      birth_date: '2010-05-12',
      address: 'القاهرة - المعادي',
      status: 'active'
    },
    {
      id: 'std_3',
      user_id: 'u_std_516167',
      student_id: '516167',
      full_name: 'Youssef Mostafa Ali',
      full_name_ar: 'يوسف مصطفى علي',
      batch_id: 'b_wheeler',
      class_id: 'c_w1',
      photo_url: null,
      parent_name: 'مصطفى علي محمود',
      parent_phone: '01234567890',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '30911041502391',
      birth_date: '2009-11-04',
      address: 'الجيزة - الشيخ زايد',
      status: 'active'
    },
    {
      id: 'std_4',
      user_id: 'u_std_516168',
      student_id: '516168',
      full_name: 'Salma Khaled Mahmoud',
      full_name_ar: 'سلمى خالد محمود',
      batch_id: 'b_sunior',
      class_id: 'c_s1',
      photo_url: null,
      parent_name: 'خالد محمود الشريف',
      parent_phone: '01098765432',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '30807181603412',
      birth_date: '2008-07-18',
      address: 'القاهرة - مدينة نصر',
      status: 'active'
    },
    // Additional realistic students for J2, J3, J4, W2, etc.
    {
      id: 'std_5',
      user_id: null,
      student_id: '516169',
      full_name: 'Omar Hassan Taha',
      full_name_ar: 'عمر حسن طه',
      batch_id: 'b_junior',
      class_id: 'c_j2',
      photo_url: null,
      parent_name: 'حسن طه حسن',
      parent_phone: '01011122233',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '31003201405521',
      birth_date: '2010-03-20',
      address: 'الجيزة - الدقي',
      status: 'active'
    },
    {
      id: 'std_6',
      user_id: null,
      student_id: '516170',
      full_name: 'Nourhan Essam Farag',
      full_name_ar: 'نورهان عصام فرج',
      batch_id: 'b_junior',
      class_id: 'c_j3',
      photo_url: null,
      parent_name: 'عصام فرج عبد الله',
      parent_phone: '01144455566',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '31008151506632',
      birth_date: '2010-08-15',
      address: 'القاهرة - التجمع الخامس',
      status: 'active'
    },
    {
      id: 'std_7',
      user_id: null,
      student_id: '516171',
      full_name: 'Ziad Mohamed Samir',
      full_name_ar: 'زياد محمد سمير',
      batch_id: 'b_wheeler',
      class_id: 'c_w2',
      photo_url: null,
      parent_name: 'محمد سمير الجوهري',
      parent_phone: '01277788899',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '30906101607743',
      birth_date: '2009-06-10',
      address: 'الجيزة - 6 أكتوبر',
      status: 'active'
    },
    {
      id: 'std_8',
      user_id: null,
      student_id: '516172',
      full_name: 'Hana Hossam El-Din',
      full_name_ar: 'هنا حسام الدين فهمي',
      batch_id: 'b_sunior',
      class_id: 'c_s2',
      photo_url: null,
      parent_name: 'حسام الدين فهمي',
      parent_phone: '01033344455',
      parent_relationship: 'Father',
      parent_relationship_ar: 'الأب',
      national_id: '30804051708854',
      birth_date: '2008-04-05',
      address: 'القاهرة - مصر الجديدة',
      status: 'active'
    }
  ];

  const insertStudent = db.prepare(`
    INSERT INTO students (id, user_id, student_id, full_name, full_name_ar, batch_id, class_id, photo_url, parent_name, parent_phone, parent_relationship, parent_relationship_ar, national_id, birth_date, address, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of students) {
    insertStudent.run(
      s.id, s.user_id, s.student_id, s.full_name, s.full_name_ar, s.batch_id, s.class_id,
      s.photo_url, s.parent_name, s.parent_phone, s.parent_relationship, s.parent_relationship_ar,
      s.national_id, s.birth_date, s.address, s.status
    );
  }

  console.log('[DB] Seeding completed successfully (batches, 11 classes, and accounts ready with empty permissions & logs).');
}
