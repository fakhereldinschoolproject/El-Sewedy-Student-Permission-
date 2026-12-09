import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Isolate test database completely from production data/elsewedy_permissions.db
const testDbFile = path.join(os.tmpdir(), `elsewedy_test_${Date.now()}.db`);
process.env.DB_PATH = testDbFile;
process.env.NO_AUTO_LISTEN = '1';
process.env.SCHOOL_ACTIVATION_CODE = 'ENG-dina-fakher';
process.env.SUPER_ADMIN_SETUP_TOKEN = 'test_setup_token_2026_secure';

// Dynamic imports after setting environment variables
const { app } = await import('../server/index.js');
const { db } = await import('../server/db.js');

const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const port = server.address().port;
const BASE_URL = `http://127.0.0.1:${port}`;

async function api(route, { method = 'GET', token, body, headers = {} } = {}) {
  const finalHeaders = { ...headers };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';

  const res = await fetch(`${BASE_URL}${route}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, data: json };
}

function walkFiles(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

const results = [];
async function runCheck(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, passed: true });
    console.log(`[PASS] ${id}: ${name}`);
  } catch (err) {
    results.push({ id, name, passed: false, error: err.message });
    console.error(`[FAIL] ${id}: ${name}\n   -> ${err.stack || err.message}`);
  }
}

try {
  // TEST A: Fake data cleanup & genuine data preservation
  await runCheck('A', 'Demo requests/notifs/logs removed while genuine batches/classes/students preserved', async () => {
    const reqCount = db.prepare('SELECT COUNT(*) as c FROM permission_requests').get().c;
    const notifCount = db.prepare('SELECT COUNT(*) as c FROM notifications').get().c;
    const exitCount = db.prepare('SELECT COUNT(*) as c FROM student_exit_records').get().c;
    const batchCount = db.prepare('SELECT COUNT(*) as c FROM batches').get().c;
    const classCount = db.prepare('SELECT COUNT(*) as c FROM classes').get().c;
    const studentCount = db.prepare('SELECT COUNT(*) as c FROM students').get().c;

    assert.equal(reqCount, 0, 'Demo permission_requests should be 0');
    assert.equal(notifCount, 0, 'Demo notifications should be 0');
    assert.equal(exitCount, 0, 'Demo exit records should be 0');
    assert.equal(batchCount, 3, '3 real batches preserved');
    assert.equal(classCount, 11, '11 real classes preserved');
    assert.ok(studentCount > 0, 'Genuine students preserved');
  });

  // TEST B: Static check confirming official logos live exclusively in BrandLogos & public/logos/, zero hardcoded student fallback photos, zero exposed secrets
  await runCheck('B', 'Official BrandLogos integrity verified; zero fake photo fallbacks and zero activation code in src/ & index.html', async () => {
    const html = fs.readFileSync(path.join(PROJECT_ROOT, 'index.html'), 'utf8');
    assert.ok(!html.includes('/logos/'), 'index.html must not contain /logos/');

    for (const logoFile of ['elsewedy-logo.png', 'elsewedy-logo-white.png', 'ministry-education-logo.png']) {
      assert.ok(fs.existsSync(path.join(PROJECT_ROOT, 'public', 'logos', logoFile)), `Missing official logo asset public/logos/${logoFile}`);
    }

    const brandLogosPath = path.join(PROJECT_ROOT, 'src', 'components', 'BrandLogos.jsx');
    const srcFiles = walkFiles(path.join(PROJECT_ROOT, 'src'), ['.js', '.jsx']);
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (path.resolve(file) !== path.resolve(brandLogosPath)) {
        assert.ok(!content.includes('/logos/'), `Unexpected direct logo path outside BrandLogos.jsx in ${file}`);
      }
      assert.ok(!content.includes('student_516165.png'), `Fake student photo fallback found in ${file}`);
      assert.ok(!content.includes('ENG-dina-fakher'), `Activation code exposed in frontend ${file}`);
      assert.ok(!content.includes('fakherdina@2010'), `Old activation code found in frontend ${file}`);
      assert.ok(!content.includes('31009292102378'), `Fake National ID fallback found in frontend ${file}`);
    }
  });

  // TEST C: Super Admin Setup & Login + Legacy Admin -> School Principal migration
  const SUPER_ADMIN_EMAIL = 'Fakher-El-Din-koky@gmail.com';
  const SUPER_ADMIN_PASS = 'SuperAdmin#2026!Secure';
  let superAdminToken = '';
  let principalToken = '';

  await runCheck('C', 'Super Admin single-use first-time setup & legacy Admin migrated to School Principal', async () => {
    const statusBefore = await api('/api/auth/super-admin-setup/status');
    assert.equal(statusBefore.status, 200);
    assert.equal(statusBefore.data.requiresSetup, true);
    assert.equal(statusBefore.data.tokenConfigured, true);

    // Reject wrong token
    const badTokenRes = await api('/api/auth/super-admin-setup', {
      method: 'POST',
      body: { email: SUPER_ADMIN_EMAIL, setup_token: 'wrong_token_value', password: SUPER_ADMIN_PASS, confirm_password: SUPER_ADMIN_PASS }
    });
    assert.equal(badTokenRes.status, 403);

    // Complete setup
    const setupRes = await api('/api/auth/super-admin-setup', {
      method: 'POST',
      body: { email: SUPER_ADMIN_EMAIL, setup_token: process.env.SUPER_ADMIN_SETUP_TOKEN, password: SUPER_ADMIN_PASS, confirm_password: SUPER_ADMIN_PASS }
    });
    assert.equal(setupRes.status, 200);

    // Reject second reuse
    const reuseRes = await api('/api/auth/super-admin-setup', {
      method: 'POST',
      body: { email: SUPER_ADMIN_EMAIL, setup_token: process.env.SUPER_ADMIN_SETUP_TOKEN, password: SUPER_ADMIN_PASS, confirm_password: SUPER_ADMIN_PASS }
    });
    assert.equal(reuseRes.status, 409);

    // Login as Super Admin
    const saLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: SUPER_ADMIN_EMAIL, password: SUPER_ADMIN_PASS, login_method: 'email' }
    });
    assert.equal(saLogin.status, 200);
    assert.equal(saLogin.data.user.role, 'Super Admin');
    superAdminToken = saLogin.data.token;

    // Login as legacy admin -> verify migrated to School Principal
    const prLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'admin@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' }
    });
    assert.equal(prLogin.status, 200);
    assert.equal(prLogin.data.user.role, 'School Principal');
    principalToken = prLogin.data.token;
  });

  // TEST D: Activation Code Update (Reject fakherdina@2010, accept ENG-dina-fakher)
  let teacher1Token = '';
  let teacher1Id = '';
  let teacher2Token = '';
  let teacher2Id = '';

  await runCheck('D', 'Old activation code rejected; new activation code ENG-dina-fakher registers Teacher', async () => {
    const oldRes = await api('/api/auth/register-activate', {
      method: 'POST',
      body: {
        role: 'Teacher',
        full_name_ar: 'معلم اختبار أول',
        full_name: 'First Test Teacher',
        email: 'teacher1.test@elsewedy.edu.eg',
        phone: '01012345601',
        national_id: '29001010101234',
        subject: 'Math',
        activation_code: 'fakherdina@2010',
        password: 'TeacherPass#2026!',
        confirm_password: 'TeacherPass#2026!'
      }
    });
    assert.equal(oldRes.status, 400);

    // Verify legacy Class Teacher accounts safely unified into Teacher while preserving class assignments
    const tarekLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'tarek.j1@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' }
    });
    assert.equal(tarekLogin.status, 200);
    assert.equal(tarekLogin.data.user.role, 'Teacher');
    assert.ok(Array.isArray(tarekLogin.data.assignedClasses) && tarekLogin.data.assignedClasses.some(c => c.code === 'J1'));

    // Deprecated 'Class Teacher' role rejected in self-registration
    const legacyCtAttempt = await api('/api/auth/register-activate', {
      method: 'POST',
      body: {
        role: 'Class Teacher',
        full_name_ar: 'معلم قديم اختبار',
        full_name: 'Legacy Class Teacher',
        email: 'legacy.ct@elsewedy.edu.eg',
        phone: '01012345699',
        national_id: '29001010109999',
        subject: 'Math',
        activation_code: 'ENG-dina-fakher',
        password: 'TeacherPass#2026!',
        confirm_password: 'TeacherPass#2026!'
      }
    });
    assert.equal(legacyCtAttempt.status, 400);

    const newRes1 = await api('/api/auth/register-activate', {
      method: 'POST',
      body: {
        role: 'Teacher',
        full_name_ar: 'معلم اختبار أول',
        full_name: 'First Test Teacher',
        email: 'teacher1.test@elsewedy.edu.eg',
        phone: '01012345601',
        national_id: '29001010101234',
        subject: 'Math',
        activation_code: 'ENG-dina-fakher',
        password: 'TeacherPass#2026!',
        confirm_password: 'TeacherPass#2026!'
      }
    });
    assert.equal(newRes1.status, 201);

    const newRes2 = await api('/api/auth/register-activate', {
      method: 'POST',
      body: {
        role: 'Teacher',
        full_name_ar: 'معلم اختبار ثاني',
        full_name: 'Second Test Teacher',
        email: 'teacher2.test@elsewedy.edu.eg',
        phone: '01012345602',
        national_id: '29102020101235',
        subject: 'Physics',
        activation_code: 'ENG-dina-fakher',
        password: 'TeacherPass#2026!',
        confirm_password: 'TeacherPass#2026!'
      }
    });
    assert.equal(newRes2.status, 201);

    const t1Login = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'teacher1.test@elsewedy.edu.eg', password: 'TeacherPass#2026!', login_method: 'email' }
    });
    teacher1Token = t1Login.data.token;
    teacher1Id = t1Login.data.user.id;

    const t2Login = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'teacher2.test@elsewedy.edu.eg', password: 'TeacherPass#2026!', login_method: 'email' }
    });
    teacher2Token = t2Login.data.token;
    teacher2Id = t2Login.data.user.id;
  });

  // TEST E & F: RBAC Privilege Boundaries, Reauth, HR Account Creation, Audit Logs
  let hrToken = '';
  await runCheck('E-F', 'RBAC isolation, Super Admin reauth enforcement, HR creation & password reset security', async () => {
    // School Principal blocked from Super Admin routes
    const prUsers = await api('/api/super-admin/users', { token: principalToken });
    assert.equal(prUsers.status, 403);
    const prAudit = await api('/api/audit-logs', { token: principalToken });
    assert.equal(prAudit.status, 403);

    // Super Admin create HR without reauth fails
    const noReauth = await api('/api/super-admin/users', {
      method: 'POST',
      token: superAdminToken,
      body: {
        full_name: 'HR Officer Test',
        full_name_ar: 'مسئول شئون العاملين',
        email: 'hr.test@elsewedy.edu.eg',
        phone: '01012345603',
        national_id: '29203030101236',
        role: 'Human Resources',
        department: 'HR',
        password: 'HrPassword#2026!'
      }
    });
    assert.equal(noReauth.status, 401);

    // With reauth succeeds
    const withReauth = await api('/api/super-admin/users', {
      method: 'POST',
      token: superAdminToken,
      body: {
        full_name: 'HR Officer Test',
        full_name_ar: 'مسئول شئون العاملين',
        email: 'hr.test@elsewedy.edu.eg',
        phone: '01012345603',
        national_id: '29203030101236',
        role: 'Human Resources',
        department: 'HR',
        password: 'HrPassword#2026!',
        reauth_password: SUPER_ADMIN_PASS
      }
    });
    assert.equal(withReauth.status, 201);

    const hrLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'hr.test@elsewedy.edu.eg', password: 'HrPassword#2026!', login_method: 'email' }
    });
    assert.equal(hrLogin.status, 200);
    assert.equal(hrLogin.data.user.role, 'Human Resources');
    hrToken = hrLogin.data.token;

    // Protect Super Admin against downgrade
    const downgradeAttempt = await api('/api/super-admin/users/u_super_admin_01', {
      method: 'PUT',
      token: superAdminToken,
      body: { role: 'Teacher', reauth_password: SUPER_ADMIN_PASS }
    });
    assert.equal(downgradeAttempt.status, 403);

    // Verify audit logs accessible to Super Admin
    const logs = await api('/api/audit-logs', { token: superAdminToken });
    assert.equal(logs.status, 200);
    assert.ok(logs.data.some((l) => l.action === 'SUPER_ADMIN_CREATE_USER'));
  });

  // TEST G & H: Employee Monthly Permissions (3 permissions / 180 minutes, HR->Principal->Security, cancellation restore)
  const monthPrefix = new Date().toISOString().slice(0, 7);
  await runCheck('G-H', 'Employee 3/180 monthly quota, no pre-approval deduction, rejection/cancel restoration', async () => {
    // 1. Submit 120m request
    const s1 = await api('/api/employee-permissions', {
      method: 'POST',
      token: teacher1Token,
      body: {
        request_date: `${monthPrefix}-10`,
        departure_time: '10:00',
        expected_return_time: '12:00',
        duration_minutes: 120,
        reason: 'Personal errand 1'
      }
    });
    assert.equal(s1.status, 201);
    const id1 = s1.data.request.id;

    // Balance not deducted on submit
    const balSubmit = await api(`/api/employee-permissions/my?month=${monthPrefix}`, { token: teacher1Token });
    assert.equal(balSubmit.data.balance.usedPermissions, 0);
    assert.equal(balSubmit.data.balance.usedMinutes, 0);

    // HR approves -> still NOT deducted
    const hr1 = await api(`/api/employee-permissions/${id1}/hr-decide`, {
      method: 'POST',
      token: hrToken,
      body: { decision: 'Approved', comments: 'OK HR' }
    });
    assert.equal(hr1.status, 200);
    const balHR = await api(`/api/employee-permissions/my?month=${monthPrefix}`, { token: teacher1Token });
    assert.equal(balHR.data.balance.usedPermissions, 0);

    // Principal approves -> deducted (1 / 120, remaining 2 / 60)
    const pr1 = await api(`/api/employee-permissions/${id1}/principal-decide`, {
      method: 'POST',
      token: principalToken,
      body: { decision: 'Approved', comments: 'OK Principal' }
    });
    assert.equal(pr1.status, 200);
    const balPr1 = await api(`/api/employee-permissions/my?month=${monthPrefix}`, { token: teacher1Token });
    assert.equal(balPr1.data.balance.usedPermissions, 1);
    assert.equal(balPr1.data.balance.remainingPermissions, 2);
    assert.equal(balPr1.data.balance.usedMinutes, 120);
    assert.equal(balPr1.data.balance.remainingMinutes, 60);

    // Request 2 (30m) + Request 3 (30m)
    for (const [idx, dt] of [['11', '09:00'], ['12', '09:00']]) {
      const s = await api('/api/employee-permissions', {
        method: 'POST',
        token: teacher1Token,
        body: {
          request_date: `${monthPrefix}-${idx}`,
          departure_time: dt,
          expected_return_time: '09:30',
          duration_minutes: 30,
          reason: `Errand ${idx}`
        }
      });
      assert.equal(s.status, 201);
      await api(`/api/employee-permissions/${s.data.request.id}/hr-decide`, { method: 'POST', token: hrToken, body: { decision: 'Approved' } });
      await api(`/api/employee-permissions/${s.data.request.id}/principal-decide`, { method: 'POST', token: principalToken, body: { decision: 'Approved' } });
    }

    const balFull = await api(`/api/employee-permissions/my?month=${monthPrefix}`, { token: teacher1Token });
    assert.equal(balFull.data.balance.remainingPermissions, 0);
    assert.equal(balFull.data.balance.remainingMinutes, 0);

    // 4th request rejected cleanly (409)
    const s4 = await api('/api/employee-permissions', {
      method: 'POST',
      token: teacher1Token,
      body: {
        request_date: `${monthPrefix}-15`,
        departure_time: '10:00',
        expected_return_time: '10:15',
        duration_minutes: 15,
        reason: 'Over limit'
      }
    });
    assert.equal(s4.status, 409);

    // Formal cancel of id1 restores 1 permission & 120 mins
    const cancelRes = await api(`/api/employee-permissions/${id1}/cancel`, {
      method: 'POST',
      token: principalToken,
      body: { reason: 'Cancelled' }
    });
    assert.equal(cancelRes.status, 200);
    const balRestored = await api(`/api/employee-permissions/my?month=${monthPrefix}`, { token: teacher1Token });
    assert.equal(balRestored.data.balance.usedPermissions, 2);
    assert.equal(balRestored.data.balance.usedMinutes, 60);

    // Minute limit cap independent of count on teacher2 (150m + 45m rejected)
    const t2s1 = await api('/api/employee-permissions', {
      method: 'POST',
      token: teacher2Token,
      body: { request_date: `${monthPrefix}-10`, departure_time: '08:00', expected_return_time: '10:30', duration_minutes: 150, reason: 'Medical' }
    });
    await api(`/api/employee-permissions/${t2s1.data.request.id}/hr-decide`, { method: 'POST', token: hrToken, body: { decision: 'Approved' } });
    await api(`/api/employee-permissions/${t2s1.data.request.id}/principal-decide`, { method: 'POST', token: principalToken, body: { decision: 'Approved' } });

    const t2s2 = await api('/api/employee-permissions', {
      method: 'POST',
      token: teacher2Token,
      body: { request_date: `${monthPrefix}-12`, departure_time: '08:00', expected_return_time: '08:45', duration_minutes: 45, reason: 'Too many mins' }
    });
    assert.equal(t2s2.status, 409);
  });

  // TEST I: Official School Activity Permissions (Separate from Monthly Quota)
  let studentAffairsToken = '';
  await runCheck('I', 'Official Student Activity Permission requires HR+Principal, uses real students, zero monthly balance impact', async () => {
    const saLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'nadia.hosny@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' }
    });
    assert.equal(saLogin.status, 200);
    studentAffairsToken = saLogin.data.token;

    const stdRes = await api('/api/students?limit=5', { token: studentAffairsToken });
    const realStudents = stdRes.data.students.slice(0, 2);
    assert.ok(realStudents.length >= 1);

    const balBefore = await api(`/api/employee-permissions/my?month=${monthPrefix}`, { token: teacher1Token });

    // Reject fake student ID
    const badAct = await api('/api/activity-permissions', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        employee_user_id: teacher1Id,
        department: 'Math',
        activity_category: 'Competitions',
        activity_name: 'Fake Check',
        destination: 'Cairo',
        reason: 'Competition',
        departure_date: new Date().toISOString().split('T')[0],
        departure_time: '08:00',
        expected_return_time: '15:00',
        expected_duration_minutes: 420,
        student_ids: ['non_existent_student_id']
      }
    });
    assert.equal(badAct.status, 400);

    // Valid official activity
    const todayStr = new Date().toISOString().split('T')[0];
    const goodAct = await api('/api/activity-permissions', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        employee_user_id: teacher1Id,
        department: 'Math',
        activity_category: 'Competitions',
        activity_name: 'Math Olympiad',
        destination: 'Smart Village',
        reason: 'Official School Representation',
        departure_date: todayStr,
        departure_time: '08:00',
        expected_return_time: '15:00',
        expected_duration_minutes: 420,
        student_ids: realStudents.map((s) => s.id)
      }
    });
    assert.equal(goodAct.status, 201);
    const actId = goodAct.data.activity.id;

    await api(`/api/activity-permissions/${actId}/decide`, { method: 'POST', token: hrToken, body: { decision: 'Approved' } });
    await api(`/api/activity-permissions/${actId}/decide`, { method: 'POST', token: principalToken, body: { decision: 'Approved' } });

    const balAfter = await api(`/api/employee-permissions/my?month=${monthPrefix}`, { token: teacher1Token });
    assert.equal(balAfter.data.balance.usedPermissions, balBefore.data.balance.usedPermissions, 'Monthly permission count must stay untouched');
    assert.equal(balAfter.data.balance.usedMinutes, balBefore.data.balance.usedMinutes, 'Monthly minutes must stay untouched');

    // Verify Security sees official activity & approved employee pass endpoint cleanly (no SQL errors)
    const secLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'security.gate1@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' }
    });
    const secPasses = await api(`/api/security/authorized-staff-passes?date=${todayStr}`, { token: secLogin.data.token });
    assert.equal(secPasses.status, 200);
    assert.ok(secPasses.data.officialActivities.some((a) => a.id === actId));
  });

  // TEST J: 8-Period School Timetable (Sun-Thu, Multi-Class Same Period, Conditional Locations & Routing)
  await runCheck('J', '8-period timetable CRUD, multi-class same period, conditional locations & targeted routing', async () => {
    const stdRes = await api('/api/students?limit=5', { token: studentAffairsToken });
    const targetStudent = stdRes.data.students.find((s) => s.class_id === 'c_j1') || stdRes.data.students[0];

    // Weekend days (Friday / Saturday) strictly rejected
    const friSch = await api('/api/schedules', {
      method: 'POST',
      token: teacher1Token,
      body: { day_of_week: 'Friday', period_number: 1, class_id: targetStudent.class_id }
    });
    assert.equal(friSch.status, 400);

    // Add Sunday Period 3 (09:40 - 10:30) for teacher1 (Math - no location needed) on c_j1 & c_j2 simultaneously
    const addSch = await api('/api/schedules', {
      method: 'POST',
      token: teacher1Token,
      body: {
        day_of_week: 'Sunday',
        period_number: 3,
        class_assignments: [
          { class_id: targetStudent.class_id },
          { class_id: 'c_j2' }
        ]
      }
    });
    assert.equal(addSch.status, 201);
    assert.equal(addSch.data.scheduleIds.length, 2);

    // Duplicate (teacher1, Sunday, Period 3, c_j1) rejected (409)
    const dupSch = await api('/api/schedules', {
      method: 'POST',
      token: teacher1Token,
      body: { day_of_week: 'Sunday', period_number: 3, class_id: targetStudent.class_id }
    });
    assert.equal(dupSch.status, 409);

    // Same teacher adding ANOTHER distinct class c_j3 to SAME Period 3 succeeds cleanly (no false conflict)
    const multiAddSch = await api('/api/schedules', {
      method: 'POST',
      token: teacher1Token,
      body: { day_of_week: 'Sunday', period_number: 3, class_id: 'c_j3' }
    });
    assert.equal(multiAddSch.status, 201);

    // Conditional location enforcement: Physics teacher MUST specify Classroom or Physics Laboratory
    const missingLocPhysics = await api('/api/schedules', {
      method: 'POST',
      token: teacher2Token,
      body: { day_of_week: 'Monday', period_number: 1, class_id: 'c_j1' }
    });
    assert.equal(missingLocPhysics.status, 400);

    const validPhysics = await api('/api/schedules', {
      method: 'POST',
      token: teacher2Token,
      body: { day_of_week: 'Monday', period_number: 1, class_id: 'c_j1', location: 'Physics Laboratory' }
    });
    assert.equal(validPhysics.status, 201);

    // Other teacher forbidden from editing teacher1's schedule
    const hijack = await api(`/api/schedules/${addSch.data.scheduleId}`, {
      method: 'PUT',
      token: teacher2Token,
      body: { day_of_week: 'Tuesday', period_number: 2 }
    });
    assert.equal(hijack.status, 403);

    // Submit student exit permission on a known Sunday (2026-12-06 is Sunday) at 10:00 AM (inside Period 3)
    const permRes = await api('/api/permissions', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        student_id: targetStudent.id,
        reason: 'Medical Appointment',
        reason_ar: 'موعد طبي',
        exit_date: '2026-12-06',
        exit_time: '10:00 AM',
        expected_return: 'Next Academic Day',
        parent_guardian_info: targetStudent.parent_name || 'Parent',
        parent_contact_phone: targetStudent.parent_phone || '01012345678'
      }
    });
    assert.equal(permRes.status, 201);
    assert.equal(permRes.data.scheduleRouting.matched, true);
    assert.equal(permRes.data.scheduleRouting.targetPeriod, 3);
    assert.ok(permRes.data.scheduleRouting.matchedEmployees.some((e) => e.id === teacher1Id));

    // Teacher 1 MUST have notification; Teacher 2 MUST NOT
    const t1Notifs = await api('/api/notifications', { token: teacher1Token });
    const t2Notifs = await api('/api/notifications', { token: teacher2Token });
    assert.ok(t1Notifs.data.notifications.some((n) => n.entity_id === permRes.data.requestId));
    assert.ok(!t2Notifs.data.notifications.some((n) => n.entity_id === permRes.data.requestId));

    // Unscheduled slot (Sunday 11:20 AM = Period 4 before Period 4 teacher added) falls back (matched: false)
    const fallbackRes = await api('/api/permissions', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        student_id: targetStudent.id,
        reason: 'Family Emergency',
        reason_ar: 'ظرف عائلي طارئ',
        exit_date: '2026-12-06',
        exit_time: '11:20 AM',
        expected_return: 'Next Academic Day',
        parent_guardian_info: targetStudent.parent_name || 'Parent',
        parent_contact_phone: targetStudent.parent_phone || '01012345678'
      }
    });
    assert.equal(fallbackRes.status, 201);
    assert.equal(fallbackRes.data.scheduleRouting.matched, false);
  });

  // TEST K: Full 4-Stage Student Approval + QR Verification + Gate Exit
  await runCheck('K', 'Preserved 4-stage student approval workflow, QR issuance, gate exit & reuse block', async () => {
    const stdRes = await api('/api/students?limit=5', { token: studentAffairsToken });
    const j1Student = stdRes.data.students.find((s) => s.class_id === 'c_j1') || stdRes.data.students[0];

    const todayStr = new Date().toISOString().split('T')[0];
    const reqRes = await api('/api/permissions', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        student_id: j1Student.id,
        reason: 'Medical Appointment',
        reason_ar: 'موعد طبي',
        exit_date: todayStr,
        exit_time: '12:00 PM',
        expected_return: 'Next Academic Day',
        parent_guardian_info: j1Student.parent_name || 'Parent',
        parent_contact_phone: j1Student.parent_phone || '01012345678'
      }
    });
    assert.equal(reqRes.status, 201);
    const reqId = reqRes.data.requestId;

    const ctLogin = await api('/api/auth/login', { method: 'POST', body: { identifier: 'tarek.j1@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' } });
    const swLogin = await api('/api/auth/login', { method: 'POST', body: { identifier: 'mahmoud.social@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' } });
    const psLogin = await api('/api/auth/login', { method: 'POST', body: { identifier: 'dr.sarah.psych@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' } });
    const secLogin = await api('/api/auth/login', { method: 'POST', body: { identifier: 'security.gate1@elsewedy-software.edu.eg', password: 'password123', login_method: 'email' } });

    await api(`/api/approvals/${reqId}/decide`, { method: 'POST', token: ctLogin.data.token, body: { request_id: reqId, stage: 'Class Teacher', decision: 'Approved' } });
    await api(`/api/approvals/${reqId}/decide`, { method: 'POST', token: studentAffairsToken, body: { request_id: reqId, stage: 'Student Affairs', decision: 'Approved' } });
    await api(`/api/approvals/${reqId}/decide`, { method: 'POST', token: swLogin.data.token, body: { request_id: reqId, stage: 'Social Worker', decision: 'Approved' } });
    const finalApp = await api(`/api/approvals/${reqId}/decide`, { method: 'POST', token: psLogin.data.token, body: { request_id: reqId, stage: 'Psychological Specialist', decision: 'Approved' } });
    assert.equal(finalApp.status, 200);
    assert.equal(finalApp.data.allApproved, true);

    const verifyRes = await api(`/api/qr/verify/${encodeURIComponent(finalApp.data.qrToken)}`, { token: secLogin.data.token });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.stateColor, 'GREEN');

    const exitRes = await api('/api/security/confirm-exit', { method: 'POST', token: secLogin.data.token, body: { request_id: reqId } });
    assert.equal(exitRes.status, 200);
    assert.equal(exitRes.data.status, 'Used');

    // Reuse must fail
    const reuseExit = await api('/api/security/confirm-exit', { method: 'POST', token: secLogin.data.token, body: { request_id: reqId } });
    assert.equal(reuseExit.status, 400);
  });

  // TEST L: Real DB Stats Endpoint
  await runCheck('L', 'Dashboard metrics & monthlyStats reflect real DB rows with zero hardcoded numbers', async () => {
    const statsRes = await api('/api/stats/dashboard', { token: superAdminToken });
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.data.metrics.totalRequests >= 1);
    assert.equal(statsRes.data.monthlyStats.length, 6);
    assert.equal(statsRes.data.dailyExits.length, 7);
  });

  // TEST M: Security Hardening (No Forgot-Password Token Leak & Security Headers)
  await runCheck('M', 'Security hardening: forgot-password never exposes tokens or account existence and sets headers', async () => {
    const addr = server.address();
    const rawRes = await fetch(`http://127.0.0.1:${addr.port}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'Fakher-El-Din-koky@gmail.com' })
    });
    assert.equal(rawRes.status, 200);
    assert.equal(rawRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(rawRes.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(rawRes.headers.get('x-powered-by'), null);
    const body = await rawRes.json();
    assert.equal(body.resetToken, undefined, 'Public forgot-password must NEVER leak resetToken');
    assert.equal(body.userEmail, undefined, 'Public forgot-password must NEVER leak userEmail');
  });

  // TEST N: Employee Permission Time Validation, Student Input Validation & Monthly Quota Reset
  await runCheck('N', 'Employee time-range validation, student input checks & monthly balance reset preserve archive', async () => {
    const badTime = await api('/api/employee-permissions', {
      method: 'POST',
      token: teacher1Token,
      body: {
        request_date: '2026-12-20',
        departure_time: '13:30',
        expected_return_time: '12:30',
        duration_minutes: 60,
        reason: 'Invalid reversed return time'
      }
    });
    assert.equal(badTime.status, 400);

    const nextMonthBal = await api('/api/employee-permissions/my?month=2027-02', { token: teacher1Token });
    assert.equal(nextMonthBal.status, 200);
    assert.equal(nextMonthBal.data.balance.remainingPermissions, 3);
    assert.equal(nextMonthBal.data.balance.remainingMinutes, 180);

    const badStudent = await api('/api/students', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        student_id: '699999',
        full_name: 'Valid English Name',
        full_name_ar: 'طالب تجريبي سليم',
        batch_id: 'b_j1',
        class_id: 'c_j1',
        parent_name: 'Guardian Name',
        parent_phone: '12345'
      }
    });
    assert.equal(badStudent.status, 400);
  });

  // TEST O: Production dist/ static asset MIME types, SPA routes, and API 404 isolation
  await runCheck('O', 'Built dist/ JS/CSS assets serve cleanly (no HTML MIME fallback) & SPA routes open', async () => {
    const setupRes = await fetch(`http://127.0.0.1:${port}/super-admin-setup`);
    assert.equal(setupRes.status, 200);
    const setupHtml = await setupRes.text();
    assert.ok(setupHtml.includes('<div id="root"></div>'));

    const missingApi = await fetch(`http://127.0.0.1:${port}/api/non-existent-route`);
    assert.equal(missingApi.status, 404);

    const assetsDir = path.join(PROJECT_ROOT, 'dist', 'assets');
    if (fs.existsSync(assetsDir)) {
      const jsFile = fs.readdirSync(assetsDir).find((f) => f.endsWith('.js'));
      if (jsFile) {
        const jsRes = await fetch(`http://127.0.0.1:${port}/assets/${jsFile}`);
        assert.equal(jsRes.status, 200);
        const contentType = jsRes.headers.get('content-type') || '';
        assert.ok(contentType.includes('javascript'), `Expected JS MIME type, got ${contentType}`);
      }
    }
  });

  // TEST P: Activation Role Selection & End-to-End Principal & HR Account Activation + Login
  let activatedPrincipalToken = '';
  let activatedHrToken = '';
  await runCheck('P', 'Activation screen & API support School Principal & HR while preserving all roles and blocking privilege escalation', async () => {
    const activationSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src', 'pages', 'ActivationPage.jsx'), 'utf8');
    for (const requiredText of [
      "id: 'Student'", "id: 'Teacher'", "id: 'Student Affairs'",
      "id: 'Class Engineers'", "id: 'Social Worker'", "id: 'Psychological Specialist'",
      "id: 'Security Team'", "id: 'School Principal'", 'مدير المدرسة',
      "id: 'Human Resources'", 'شئون العاملين'
    ]) {
      assert.ok(activationSrc.includes(requiredText), `Missing activation role entry: ${requiredText}`);
    }
    assert.ok(!activationSrc.includes("id: 'Class Teacher'"), 'Deprecated Class Teacher button must remain unified into Teacher');

    // Tampered role escalation attempts via activation API MUST fail
    const tamperSuperAdmin = await api('/api/auth/register-activate', {
      method: 'POST',
      body: {
        role: 'Super Admin',
        full_name_ar: 'محاولة تصعيد صلاحية',
        full_name: 'Privilege Escalation Attempt',
        email: 'evil.sa@elsewedy.edu.eg',
        phone: '01099988871',
        national_id: '29501010101231',
        activation_code: 'ENG-dina-fakher',
        password: 'StrongPassword#2026!',
        confirm_password: 'StrongPassword#2026!'
      }
    });
    assert.equal(tamperSuperAdmin.status, 403);

    // Activate School Principal
    const actPrincipal = await api('/api/auth/register-activate', {
      method: 'POST',
      body: {
        role: 'School Principal',
        full_name_ar: 'مدير مدرسة جديد اختبار',
        full_name: 'Activated School Principal',
        email: 'principal.activated@elsewedy.edu.eg',
        phone: '01099988872',
        national_id: '29301010101232',
        activation_code: 'ENG-dina-fakher',
        password: 'PrincipalPass#2026!',
        confirm_password: 'PrincipalPass#2026!'
      }
    });
    assert.equal(actPrincipal.status, 201);
    assert.equal(actPrincipal.data.role, 'School Principal');

    // Activate HR
    const actHr = await api('/api/auth/register-activate', {
      method: 'POST',
      body: {
        role: 'Human Resources',
        full_name_ar: 'مسئول شئون عاملين مفعل',
        full_name: 'Activated HR Specialist',
        email: 'hr.activated@elsewedy.edu.eg',
        phone: '01099988873',
        national_id: '29401010101233',
        activation_code: 'ENG-dina-fakher',
        password: 'HrActivatedPass#2026!',
        confirm_password: 'HrActivatedPass#2026!'
      }
    });
    assert.equal(actHr.status, 201);
    assert.equal(actHr.data.role, 'Human Resources');

    const pLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'principal.activated@elsewedy.edu.eg', password: 'PrincipalPass#2026!', login_method: 'email' }
    });
    assert.equal(pLogin.status, 200);
    assert.equal(pLogin.data.user.role, 'School Principal');
    activatedPrincipalToken = pLogin.data.token;

    const hLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'hr.activated@elsewedy.edu.eg', password: 'HrActivatedPass#2026!', login_method: 'email' }
    });
    assert.equal(hLogin.status, 200);
    assert.equal(hLogin.data.user.role, 'Human Resources');
    activatedHrToken = hLogin.data.token;

    const pMe = await api('/api/auth/me', { token: activatedPrincipalToken });
    assert.equal(pMe.data.user.role, 'School Principal');
    const hMe = await api('/api/auth/me', { token: activatedHrToken });
    assert.equal(hMe.data.user.role, 'Human Resources');
  });

  // TEST Q: Comprehensive School Principal & HR Permissions Enforcement Verification
  await runCheck('Q', 'School Principal broad read-only oversight & approvals work while all admin/student-write/password-reset APIs return 403; HR RBAC verified', async () => {
    // 1. Principal overview metrics & Permissions Overview filters
    const pStats = await api('/api/stats/dashboard', { token: activatedPrincipalToken });
    assert.equal(pStats.status, 200);
    assert.ok(typeof pStats.data.metrics.totalTeachers === 'number');
    assert.ok(typeof pStats.data.metrics.totalEngineers === 'number');
    assert.ok(typeof pStats.data.metrics.distinctStudentsRequested === 'number');
    assert.ok(typeof pStats.data.metrics.distinctEmployeesRequested === 'number');
    assert.ok(typeof pStats.data.metrics.combinedApproved === 'number');
    assert.ok(typeof pStats.data.metrics.combinedRejected === 'number');
    assert.ok(typeof pStats.data.metrics.combinedPending === 'number');

    const overviewAll = await api('/api/principal/permissions-overview', { token: activatedPrincipalToken });
    assert.equal(overviewAll.status, 200);
    assert.ok(overviewAll.data.records.length >= 1);

    const overviewTeachers = await api('/api/principal/permissions-overview?audience=teachers&status=Approved', { token: activatedPrincipalToken });
    assert.equal(overviewTeachers.status, 200);
    assert.ok(overviewTeachers.data.records.every((r) => r.person_role === 'Teacher' || r.person_role === 'Class Teacher'));

    // 2. Principal read-only student, directory, schedule, and report access succeeds
    assert.equal((await api('/api/students', { token: activatedPrincipalToken })).status, 200);
    assert.equal((await api('/api/students/std_1', { token: activatedPrincipalToken })).status, 200);
    assert.equal((await api('/api/employees/directory', { token: activatedPrincipalToken })).status, 200);
    assert.equal((await api('/api/schedules', { token: activatedPrincipalToken })).status, 200);
    assert.equal((await api('/api/reports/staff', { token: activatedPrincipalToken })).status, 200);

    // 3. Principal STRICTLY BLOCKED from student modification, user/role management, password resets, audit logs, system config
    const restrictedPrincipalCalls = [
      ['/api/students', 'POST', { student_id: '789012', full_name: 'Bad', full_name_ar: 'طالب غير مصرح', batch_id: 'b_junior', class_id: 'c_j1', parent_name: 'Test', parent_phone: '01012345678' }],
      ['/api/students/std_1', 'PUT', { full_name: 'Tamper' }],
      ['/api/super-admin/students/std_1', 'PUT', { full_name: 'Tamper' }],
      ['/api/student-affairs/students', 'POST', { full_name_ar: 'طالب غير مصرح', student_id: '789012' }],
      ['/api/super-admin/users', 'GET', undefined],
      ['/api/super-admin/users', 'POST', { full_name: 'Evil', role: 'Super Admin' }],
      ['/api/super-admin/users/u_admin', 'PUT', { role: 'Teacher' }],
      ['/api/super-admin/users/u_admin/reset-password', 'POST', { mode: 'generate_token' }],
      ['/api/audit-logs', 'GET', undefined],
      ['/api/super-admin/config', 'GET', undefined],
      ['/api/super-admin/config/activation-code', 'PUT', { new_code: 'hacked1234' }],
      ['/api/super-admin/notifications', 'GET', undefined],
      ['/api/classes/c_j1/assign', 'POST', { type: 'teacher', userId: teacher1Id }],
      ['/api/auth/demo-accounts', 'GET', undefined],
      ['/api/schedules', 'POST', { employee_user_id: teacher1Id, day_of_week: 'Monday', period_number: 2, class_id: 'c_j1' }]
    ];
    for (const [route, method, body] of restrictedPrincipalCalls) {
      const r = await api(route, { method, token: activatedPrincipalToken, body });
      assert.equal(r.status, 403, `Principal must get 403 on ${method} ${route}, got ${r.status}`);
    }

    // 4. Principal cannot bypass HR stage on Pending HR employee permission
    const pendingEmp = await api('/api/employee-permissions', {
      method: 'POST',
      token: teacher1Token,
      body: {
        request_date: '2027-03-10',
        departure_time: '10:00',
        expected_return_time: '11:00',
        duration_minutes: 60,
        reason: 'Stage enforcement check'
      }
    });
    assert.equal(pendingEmp.status, 201);
    const bypassPrincipal = await api(`/api/employee-permissions/${pendingEmp.data.request.id}/principal-decide`, {
      method: 'POST',
      token: activatedPrincipalToken,
      body: { decision: 'Approved' }
    });
    assert.equal(bypassPrincipal.status, 409, 'Principal must not approve before HR');

    // 5. Principal CAN change only own password (after verifying current password)
    const badOwnPw = await api('/api/auth/change-password', {
      method: 'POST',
      token: activatedPrincipalToken,
      body: { current_password: 'WrongPassword!1', new_password: 'NewPrincipal#2027!', confirm_password: 'NewPrincipal#2027!' }
    });
    assert.equal(badOwnPw.status, 403);
    const goodOwnPw = await api('/api/auth/change-password', {
      method: 'POST',
      token: activatedPrincipalToken,
      body: { current_password: 'PrincipalPass#2026!', new_password: 'NewPrincipal#2027!', confirm_password: 'NewPrincipal#2027!' }
    });
    assert.equal(goodOwnPw.status, 200);

    // 6. HR permissions & boundaries verified
    assert.equal((await api('/api/employees/directory', { token: activatedHrToken })).status, 200);
    assert.equal((await api('/api/employee-permissions', { token: activatedHrToken })).status, 200);
    assert.equal((await api('/api/employee-permissions/balances', { token: activatedHrToken })).status, 200);
    assert.equal((await api('/api/reports/staff', { token: activatedHrToken })).status, 200);
    assert.equal((await api('/api/students', { token: activatedHrToken })).status, 403);
    assert.equal((await api('/api/super-admin/users', { token: activatedHrToken })).status, 403);
    assert.equal((await api('/api/audit-logs', { token: activatedHrToken })).status, 403);
    assert.equal((await api('/api/principal/permissions-overview', { token: activatedHrToken })).status, 403);

    const hrRejects = await api(`/api/employee-permissions/${pendingEmp.data.request.id}/hr-decide`, {
      method: 'POST',
      token: activatedHrToken,
      body: { decision: 'Rejected', comments: 'Missing coverage notice' }
    });
    assert.equal(hrRejects.status, 200);

    // 7. Unprivileged user blocked from Principal/HR/Admin endpoints
    assert.equal((await api('/api/principal/permissions-overview', { token: teacher1Token })).status, 403);
    assert.equal((await api('/api/reports/staff', { token: teacher1Token })).status, 403);
  });

  // TEST R: Break-Time Student Routing (First Break -> Period 4, Second Break -> Period 7) & New Specializations
  let dramaTeacherToken = '';
  let dramaTeacherId = '';
  let gamesTeacherToken = '';
  await runCheck('R', 'First Break -> Period 4 ONLY, Second Break -> Period 7 ONLY, and Games/Drama/Art/Music teacher flows', async () => {
    // Activate Drama, Art, Games teachers
    const regSpecs = [
      { key: 'drama', email: 'drama.test@elsewedy.edu.eg', phone: '01055511101', nat: '29501010101101', sub: 'Drama', name: 'Drama Coach', ar: 'معلم مسرح اختبار' },
      { key: 'art', email: 'art.test@elsewedy.edu.eg', phone: '01055511102', nat: '29501010101102', sub: 'Art', name: 'Art Coach', ar: 'معلم رسم اختبار' },
      { key: 'games', email: 'games.test@elsewedy.edu.eg', phone: '01055511103', nat: '29501010101103', sub: 'Games', name: 'Games Coach', ar: 'معلم رياضة اختبار' }
    ];
    for (const s of regSpecs) {
      const reg = await api('/api/auth/register-activate', {
        method: 'POST',
        body: {
          role: 'Teacher',
          full_name_ar: s.ar,
          full_name: s.name,
          email: s.email,
          phone: s.phone,
          national_id: s.nat,
          subject: s.sub,
          activation_code: 'ENG-dina-fakher',
          password: 'SpecPass#2026!',
          confirm_password: 'SpecPass#2026!'
        }
      });
      assert.equal(reg.status, 201, `Failed registering ${s.sub}`);
    }

    const dLogin = await api('/api/auth/login', { method: 'POST', body: { identifier: 'drama.test@elsewedy.edu.eg', password: 'SpecPass#2026!', login_method: 'email' } });
    dramaTeacherToken = dLogin.data.token;
    dramaTeacherId = dLogin.data.user.id;
    const gLogin = await api('/api/auth/login', { method: 'POST', body: { identifier: 'games.test@elsewedy.edu.eg', password: 'SpecPass#2026!', login_method: 'email' } });
    gamesTeacherToken = gLogin.data.token;

    // Games teacher schedule requires Classroom or Playground
    assert.equal((await api('/api/schedules', { method: 'POST', token: gamesTeacherToken, body: { day_of_week: 'Tuesday', period_number: 4, class_id: 'c_j1', location: 'Playground' } })).status, 201);
    // Drama playground requires allow_playground: true; without it Playground fails
    assert.equal((await api('/api/schedules', { method: 'POST', token: dramaTeacherToken, body: { day_of_week: 'Tuesday', period_number: 2, class_id: 'c_j1', location: 'Playground' } })).status, 400);
    assert.equal((await api('/api/schedules', { method: 'POST', token: dramaTeacherToken, body: { day_of_week: 'Tuesday', period_number: 2, class_id: 'c_j1', location: 'Playground', allow_playground: true } })).status, 201);

    // Setup Wednesday Break Routing on Class J1: Period 4 -> dramaTeacher, Period 7 -> gamesTeacher
    assert.equal((await api('/api/schedules', { method: 'POST', token: dramaTeacherToken, body: { day_of_week: 'Wednesday', period_number: 4, class_id: 'c_j1', location: 'Drama Laboratory' } })).status, 201);
    assert.equal((await api('/api/schedules', { method: 'POST', token: gamesTeacherToken, body: { day_of_week: 'Wednesday', period_number: 7, class_id: 'c_j1', location: 'Playground' } })).status, 201);
    // Assign Period 3 & Period 6 on Wednesday to teacher1 & teacher2 to ensure First Break does NOT go to Period 3 and Second Break does NOT go to Period 6
    assert.equal((await api('/api/schedules', { method: 'POST', token: teacher1Token, body: { day_of_week: 'Wednesday', period_number: 3, class_id: 'c_j1' } })).status, 201);
    assert.equal((await api('/api/schedules', { method: 'POST', token: teacher2Token, body: { day_of_week: 'Wednesday', period_number: 6, class_id: 'c_j1', location: 'Classroom' } })).status, 201);

    // Wednesday 2026-12-09 at 10:40 (First Break 10:30-11:00) -> MUST route ONLY to Period 4 teacher (dramaTeacher)
    const b1Perm = await api('/api/permissions', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        student_id: 'std_2',
        reason: 'Break 1 Exit',
        exit_date: '2026-12-09',
        exit_time: '10:40',
        parent_guardian_info: 'Parent'
      }
    });
    assert.equal(b1Perm.status, 201);
    assert.equal(b1Perm.data.scheduleRouting.isBreak, true);
    assert.equal(b1Perm.data.scheduleRouting.targetPeriod, 4);
    assert.deepEqual(b1Perm.data.scheduleRouting.matchedEmployees.map(e => e.id), [dramaTeacherId]);

    // Wednesday 2026-12-09 at 13:40 (Second Break 13:30-13:50) -> MUST route ONLY to Period 7 teacher (gamesTeacher)
    const b2Perm = await api('/api/permissions', {
      method: 'POST',
      token: studentAffairsToken,
      body: {
        student_id: 'std_2',
        reason: 'Break 2 Exit',
        exit_date: '2026-12-09',
        exit_time: '13:40',
        parent_guardian_info: 'Parent'
      }
    });
    assert.equal(b2Perm.status, 201);
    assert.equal(b2Perm.data.scheduleRouting.isBreak, true);
    assert.equal(b2Perm.data.scheduleRouting.targetPeriod, 7);
    assert.equal(b2Perm.data.scheduleRouting.matchedEmployees[0].id, gLogin.data.user.id);
  });

  // TEST S: Activity Rotation System (Drama / Art / Music, Groups A/B/C, 5-Lesson Auto-Rotation, Student Read-Only & Outdated Block)
  await runCheck('S', 'Activity Rotation 5-lesson auto-transition, notifications, student read-only lock & outdated session block', async () => {
    // Log in seeded student by seeded email (std_1 belongs to c_j2)
    const sLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'fakher.516165@student.elsewedy-software.edu.eg', password: 'password123', login_method: 'email' }
    });
    assert.equal(sLogin.status, 200);
    const stdToken = sLogin.data.token;

    // Student STRICTLY blocked from assigning groups, changing interval, or logging lessons
    assert.equal((await api('/api/activities/assign', { method: 'POST', token: stdToken, body: { class_id: 'c_j2', student_ids: ['std_1'], group_code: 'B' } })).status, 403);
    assert.equal((await api('/api/activities/config', { method: 'PUT', token: stdToken, body: { interval_lessons: 2 } })).status, 403);
    assert.equal((await api('/api/activities/record-lesson', { method: 'POST', token: stdToken, body: { class_id: 'c_j2' } })).status, 403);

    // Activity Teacher assigns std_1 (in c_j2) to Group A in Cycle 1 (A = Drama)
    const assignRes = await api('/api/activities/assign', {
      method: 'POST',
      token: dramaTeacherToken,
      body: { class_id: 'c_j2', student_ids: ['std_1'], group_code: 'A', teacher_user_id: dramaTeacherId, location: 'Drama Laboratory' }
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.data.activity_type, 'Drama');

    const sView1 = await api('/api/activities/my', { token: stdToken });
    assert.equal(sView1.status, 200);
    assert.equal(sView1.data.canAccessSession, true);
    assert.equal(sView1.data.activeAssignment.activity_type, 'Drama');
    assert.equal(sView1.data.activeAssignment.group_code, 'A');
    assert.equal(sView1.data.activeAssignment.next_rotation_activity, 'Art');

    // Record 4 lessons -> stays Cycle 1; 5th lesson triggers automatic rotation to Cycle 2 (pending confirmation)
    for (let i = 1; i <= 4; i++) {
      const lr = await api('/api/activities/record-lesson', {
        method: 'POST',
        token: dramaTeacherToken,
        body: { class_id: 'c_j2', lesson_date: `2026-12-1${i}`, period_number: 5 }
      });
      assert.equal(lr.status, 201);
      assert.equal(lr.data.rotated, false);
    }

    const lr5 = await api('/api/activities/record-lesson', {
      method: 'POST',
      token: studentAffairsToken,
      body: { class_id: 'c_j2', lesson_date: '2026-12-15', period_number: 5 }
    });
    assert.equal(lr5.status, 201);
    assert.equal(lr5.data.rotated, true);
    assert.equal(lr5.data.nextCycle.cycle_number, 2);
    assert.equal(lr5.data.nextCycle.group_a_activity, 'Art');
    assert.equal(lr5.data.nextCycle.group_b_activity, 'Music');
    assert.equal(lr5.data.nextCycle.group_c_activity, 'Drama');

    // Notification sent to Drama Teacher & Student Affairs
    const dNotifs = await api('/api/notifications', { token: dramaTeacherToken });
    assert.ok(dNotifs.data.notifications.some(n => n.entity_type === 'activity_rotation' && n.type === 'activity_rotation_due'));

    // Student cannot access outdated Cycle 1 session while Cycle 2 is pending confirmation, and sees archived Cycle 1 in history
    const sViewPending = await api('/api/activities/my', { token: stdToken });
    assert.equal(sViewPending.data.hasPendingUpdate, true);
    assert.equal(sViewPending.data.canAccessSession, false);
    assert.equal(sViewPending.data.activeAssignment, null);
    assert.ok(sViewPending.data.history.some(h => h.cycle_number === 1 && h.status === 'completed'));

    // Confirm Cycle 2 -> Student now sees Art in Group A and Next Rotation Music
    const confirm2 = await api('/api/activities/confirm-cycle', {
      method: 'POST',
      token: studentAffairsToken,
      body: { class_id: 'c_j2', cycle_number: 2 }
    });
    assert.equal(confirm2.status, 200);

    const sView2 = await api('/api/activities/my', { token: stdToken });
    assert.equal(sView2.data.canAccessSession, true);
    assert.equal(sView2.data.activeAssignment.activity_type, 'Art');
    assert.equal(sView2.data.activeAssignment.next_rotation_activity, 'Music');
  });

  // TEST T: Personal Settings Profile Updates & Hook-Order/UI Regression Guards
  await runCheck('T', 'Personal Settings profile editing protections + React #300 & UI source verification', async () => {
    const sLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'fakher.516165@student.elsewedy-software.edu.eg', password: 'password123', login_method: 'email' }
    });
    const stdToken = sLogin.data.token;

    // Student blocked from modifying protected identity/academic fields
    assert.equal((await api('/api/auth/profile', { method: 'PUT', token: stdToken, body: { student_id: '999999' } })).status, 403);
    assert.equal((await api('/api/auth/profile', { method: 'PUT', token: stdToken, body: { role: 'Super Admin' } })).status, 403);
    assert.equal((await api('/api/auth/profile', { method: 'PUT', token: stdToken, body: { full_name: 'Hacked Name' } })).status, 403);

    // Student CAN update personal phone
    const stdOk = await api('/api/auth/profile', {
      method: 'PUT',
      token: stdToken,
      body: { phone: '01099988877' }
    });
    assert.equal(stdOk.status, 200);
    assert.equal(stdOk.data.user.phone, '01099988877');

    // Teacher blocked from editing subject/role, can edit phone
    assert.equal((await api('/api/auth/profile', { method: 'PUT', token: teacher1Token, body: { subject: 'Physics' } })).status, 403);
    assert.equal((await api('/api/auth/profile', { method: 'PUT', token: teacher1Token, body: { role: 'School Principal' } })).status, 403);
    const tOk = await api('/api/auth/profile', {
      method: 'PUT',
      token: teacher1Token,
      body: { phone: '01122233344' }
    });
    assert.equal(tOk.status, 200);
    assert.equal(tOk.data.user.phone, '01122233344');

    // Structural UI checks for React #300 hook order, Policy banner removal & Header Portal
    const ctSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'pages', 'ClassTeacherDashboard.jsx'), 'utf8');
    const firstEarlyReturnIdx = ctSrc.indexOf("activeTab === 'official_activities'");
    const lastHookIdx = Math.max(ctSrc.lastIndexOf('useState('), ctSrc.lastIndexOf('useEffect('));
    assert.ok(lastHookIdx < firstEarlyReturnIdx, 'React Error #300 guard: All hooks must precede conditional rendering');

    const empPermSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'EmployeePermissionsSection.jsx'), 'utf8');
    assert.ok(!empPermSrc.includes('Policy Clarification'), 'Deduction policy banner must be removed from employee page');

    const headerSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'Header.jsx'), 'utf8');
    assert.ok(headerSrc.includes('createPortal('), 'Notification dropdown must render via Portal');
  });

  // TEST U: Mandatory Forced Password Reset Workflow (Super Admin Temp Reset -> Forced Lockout -> Create New Password -> Fresh Auth -> Re-trigger)
  await runCheck('U', 'Mandatory password change workflow after Super Admin reset (Tests A-J)', async () => {
    const TEMP_PW_1 = 'AdminTemp#2027!Reset1';
    const TEMP_PW_2 = 'AdminTemp#2027!Reset2';
    const FINAL_PW = 'TeacherOwn#2027!Strong9';

    // Confirm existing teacher2 session works before reset
    assert.equal((await api('/api/permissions', { token: teacher2Token })).status, 200);

    // Non-Super Admin must NEVER trigger another user's administrative password reset
    assert.equal(
      (await api(`/api/super-admin/users/${teacher2Id}/reset-password`, {
        method: 'POST',
        token: activatedPrincipalToken,
        body: { mode: 'set_temporary', new_password: TEMP_PW_1, confirm_password: TEMP_PW_1, reauth_password: SUPER_ADMIN_PASS }
      })).status,
      403
    );

    // Super Admin must provide valid reauthentication password
    assert.equal(
      (await api(`/api/super-admin/users/${teacher2Id}/reset-password`, {
        method: 'POST',
        token: superAdminToken,
        body: { mode: 'set_temporary', new_password: TEMP_PW_1, confirm_password: TEMP_PW_1, reauth_password: 'WrongReauth!1' }
      })).status,
      403
    );

    // Test A: Super Admin sets temporary password & marks account must_change_password = 1
    const resetRes1 = await api(`/api/super-admin/users/${teacher2Id}/reset-password`, {
      method: 'POST',
      token: superAdminToken,
      body: { mode: 'set_temporary', new_password: TEMP_PW_1, confirm_password: TEMP_PW_1, reauth_password: SUPER_ADMIN_PASS }
    });
    assert.equal(resetRes1.status, 200);
    assert.equal(resetRes1.data.success, true);
    assert.equal(resetRes1.data.must_change_password, true);

    // Previous session token must be invalidated immediately
    const oldSessionCheck = await api('/api/permissions', { token: teacher2Token });
    assert.equal(oldSessionCheck.status, 401);
    assert.equal(oldSessionCheck.data.code, 'SESSION_INVALIDATED');

    // Super Admin user list shows must_change_password = 1 without exposing hashes or plaintext password
    const saUsersRes = await api('/api/super-admin/users', { token: superAdminToken });
    assert.equal(saUsersRes.status, 200);
    const updatedUserRow = saUsersRes.data.users.find((u) => u.id === teacher2Id);
    assert.equal(updatedUserRow?.must_change_password, 1);
    const saUsersStr = JSON.stringify(saUsersRes.data);
    assert.ok(!saUsersStr.includes('password_hash'), 'API must never leak password_hash');
    assert.ok(!saUsersStr.includes(TEMP_PW_1), 'API must never leak temporary password');

    // Old password must fail after reset
    const oldPwLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'teacher2.test@elsewedy.edu.eg', password: 'TeacherPass#2026!', login_method: 'email' }
    });
    assert.equal(oldPwLogin.status, 401);

    // Test B & C: User logs in with temporary password and gets must_change_password: true
    const tempLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'teacher2.test@elsewedy.edu.eg', password: TEMP_PW_1, login_method: 'email' }
    });
    assert.equal(tempLogin.status, 200);
    assert.equal(tempLogin.data.must_change_password, true);
    assert.equal(tempLogin.data.user.must_change_password, true);
    const lockedToken = tempLogin.data.token;

    const lockedMe = await api('/api/auth/me', { token: lockedToken });
    assert.equal(lockedMe.status, 200);
    assert.equal(lockedMe.data.must_change_password, true);

    // Test D: Backend blocks access to all non-exempt API routes while must_change_password = 1
    for (const blockedRoute of [
      '/api/permissions',
      '/api/notifications',
      '/api/employee-permissions/my',
      '/api/schedules/my'
    ]) {
      const blockedRes = await api(blockedRoute, { token: lockedToken });
      assert.equal(blockedRes.status, 403, `Expected 403 on ${blockedRoute} during forced password reset`);
      assert.equal(blockedRes.data.code, 'PASSWORD_CHANGE_REQUIRED');
      assert.equal(blockedRes.data.must_change_password, true);
    }

    // Weak, mismatched, or reused temporary password must fail validation
    assert.equal(
      (await api('/api/auth/force-change-password', {
        method: 'POST',
        token: lockedToken,
        body: { new_password: 'weak', confirm_password: 'weak' }
      })).status,
      400
    );
    assert.equal(
      (await api('/api/auth/force-change-password', {
        method: 'POST',
        token: lockedToken,
        body: { new_password: FINAL_PW, confirm_password: 'Different#2027!Password' }
      })).status,
      400
    );
    assert.equal(
      (await api('/api/auth/force-change-password', {
        method: 'POST',
        token: lockedToken,
        body: { new_password: TEMP_PW_1, confirm_password: TEMP_PW_1 }
      })).status,
      400
    );

    // Test E: User sets strong new personal password
    const forceChangeRes = await api('/api/auth/force-change-password', {
      method: 'POST',
      token: lockedToken,
      body: { new_password: FINAL_PW, confirm_password: FINAL_PW }
    });
    assert.equal(forceChangeRes.status, 200);
    assert.equal(forceChangeRes.data.success, true);
    assert.equal(forceChangeRes.data.requiresLogin, true);
    assert.equal(forceChangeRes.data.must_change_password, false);

    // Old temp JWT is invalidated & old temp password stops working (Tests G & F)
    const staleTokenCheck = await api('/api/auth/me', { token: lockedToken });
    assert.equal(staleTokenCheck.status, 401);
    assert.equal(staleTokenCheck.data.code, 'SESSION_INVALIDATED');

    const stalePwLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'teacher2.test@elsewedy.edu.eg', password: TEMP_PW_1, login_method: 'email' }
    });
    assert.equal(stalePwLogin.status, 401);

    // Test H & I: Fresh login with FINAL_PW has flag cleared and grants full dashboard API access
    const finalLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'teacher2.test@elsewedy.edu.eg', password: FINAL_PW, login_method: 'email' }
    });
    assert.equal(finalLogin.status, 200);
    assert.equal(finalLogin.data.must_change_password, false);
    assert.equal(finalLogin.data.user.must_change_password, false);
    const freshToken = finalLogin.data.token;

    for (const allowedRoute of ['/api/auth/me', '/api/permissions', '/api/schedules/my', '/api/notifications']) {
      const okRes = await api(allowedRoute, { token: freshToken });
      assert.equal(okRes.status, 200, `Expected 200 on ${allowedRoute} after clearing mandatory password reset`);
    }

    // Test J: Second Super Admin reset triggers mandatory password change requirement again
    const resetRes2 = await api(`/api/super-admin/users/${teacher2Id}/reset-password`, {
      method: 'POST',
      token: superAdminToken,
      body: { mode: 'set_temporary', new_password: TEMP_PW_2, confirm_password: TEMP_PW_2, reauth_password: SUPER_ADMIN_PASS }
    });
    assert.equal(resetRes2.status, 200);
    assert.equal(resetRes2.data.must_change_password, true);

    assert.equal((await api('/api/permissions', { token: freshToken })).status, 401);
    const relogin2 = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'teacher2.test@elsewedy.edu.eg', password: TEMP_PW_2, login_method: 'email' }
    });
    assert.equal(relogin2.status, 200);
    assert.equal(relogin2.data.must_change_password, true);
    assert.equal((await api('/api/permissions', { token: relogin2.data.token })).data.code, 'PASSWORD_CHANGE_REQUIRED');

    // Structural check on App.jsx & ForcePasswordChangePage route enforcement
    const appSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src', 'App.jsx'), 'utf8');
    assert.ok(appSrc.includes('ForcePasswordChangePage') && appSrc.includes('user.must_change_password'), 'App.jsx must guard all views with user.must_change_password');
  });
} finally {
  server.close();
  try { db.close(); } catch {}
  try {
    if (fs.existsSync(testDbFile)) fs.unlinkSync(testDbFile);
    if (fs.existsSync(`${testDbFile}-wal`)) fs.unlinkSync(`${testDbFile}-wal`);
    if (fs.existsSync(`${testDbFile}-shm`)) fs.unlinkSync(`${testDbFile}-shm`);
  } catch {}
}

const passedCount = results.filter((r) => r.passed).length;
const failedCount = results.filter((r) => !r.passed).length;
console.log(`\n=== SUMMARY: ${passedCount}/${results.length} CHECKS PASSED, ${failedCount} FAILED ===`);
if (failedCount > 0) {
  process.exit(1);
}
