import crypto from 'node:crypto';
import {
  WORK_DAYS,
  SCHOOL_PERIODS,
  SCHOOL_BREAKS,
  getSchoolPeriodByNumber,
  getSubjectLocationRules
} from '../utils/scheduleMatcher.js';

export function registerScheduleRoutes(app, {
  db,
  authenticateToken,
  authorizeRoles,
  runInTransaction,
  logAudit,
  validators
}) {
  const SCHEDULE_OWNERS = ['Teacher', 'Class Teacher', 'Class Engineers'];
  const SCHEDULE_VIEWERS = ['Super Admin', 'School Principal', 'Human Resources', 'Student Affairs'];

  function resolveEffectiveSubject(targetEmployee, rawSubject) {
    const isTeacher = ['Teacher', 'Class Teacher'].includes(targetEmployee.role);
    if (isTeacher && targetEmployee.subject) {
      return validators?.normalizeSubjectAssignment?.(targetEmployee.subject) || targetEmployee.subject;
    }
    const cleanInput = String(rawSubject || '').trim();
    if (!cleanInput) {
      return targetEmployee.subject
        ? (validators?.normalizeSubjectAssignment?.(targetEmployee.subject) || targetEmployee.subject)
        : '';
    }
    return validators?.normalizeSubjectAssignment?.(cleanInput) || cleanInput;
  }

  function validateLocationForSubject(subject, rawLocation, allowPlayground) {
    const rules = getSubjectLocationRules(subject);
    if (!rules.required) {
      return { ok: true, location: '' };
    }
    const loc = String(rawLocation || '').trim();
    if (!loc) {
      return {
        ok: false,
        error: `يرجى تحديد مكان الحصة لمادة (${subject}): (${rules.baseAllowed.join(' أو ')}).`
      };
    }
    if (loc === 'Playground' && rules.allowPlaygroundOption && !allowPlayground) {
      return {
        ok: false,
        error: `اختيار الملعب (Playground) لمادة (${subject}) يتطلب تأكيد التفويض / الصلاحية المحددة.`
      };
    }
    if (!rules.allAllowed.includes(loc)) {
      return {
        ok: false,
        error: `المكان المحدد (${loc}) غير مصرح به لمادة (${subject}). الأماكن المتاحة: ${rules.baseAllowed.join(', ')}`
      };
    }
    return { ok: true, location: loc };
  }

  // Official timetable metadata (8 periods, 2 breaks, Sunday-Thursday, conditional location matrix)
  app.get('/api/schedules/meta', authenticateToken, (req, res) => {
    res.json({
      workDays: WORK_DAYS,
      periods: SCHOOL_PERIODS,
      breaks: SCHOOL_BREAKS
    });
  });

  // My Schedule (Teacher, Class Engineers)
  app.get('/api/schedules/my', authenticateToken, authorizeRoles(...SCHEDULE_OWNERS), (req, res) => {
    const schedules = db.prepare(`
      SELECT es.*,
             COALESCE(NULLIF(es.location, ''), es.room, '') AS location,
             COALESCE(es.assignment_status, 'active') AS assignment_status,
             c.code AS class_code, c.name AS class_name, c.name_ar AS class_name_ar, b.name_ar AS batch_name_ar
      FROM employee_schedules es
      JOIN classes c ON es.class_id = c.id
      JOIN batches b ON c.batch_id = b.id
      WHERE es.employee_user_id = ?
      ORDER BY
        CASE es.day_of_week
          WHEN 'Sunday' THEN 1
          WHEN 'Monday' THEN 2
          WHEN 'Tuesday' THEN 3
          WHEN 'Wednesday' THEN 4
          WHEN 'Thursday' THEN 5
          ELSE 9
        END,
        COALESCE(es.period_number, 99) ASC,
        es.start_minutes ASC,
        c.code ASC
    `).all(req.user.id);

    res.json({ schedules, workDays: WORK_DAYS, periods: SCHOOL_PERIODS, breaks: SCHOOL_BREAKS });
  });

  // View All Schedules (Authorized oversight roles: Super Admin, School Principal, HR, Student Affairs)
  app.get('/api/schedules', authenticateToken, authorizeRoles(...SCHEDULE_VIEWERS), (req, res) => {
    const { employee_user_id, class_id, day_of_week, period_number } = req.query;
    let sql = `
      SELECT es.*,
             COALESCE(NULLIF(es.location, ''), es.room, '') AS location,
             COALESCE(es.assignment_status, 'active') AS assignment_status,
             u.full_name AS employee_name, u.full_name_ar AS employee_name_ar, u.role AS employee_role, u.subject AS employee_subject,
             c.code AS class_code, c.name AS class_name, c.name_ar AS class_name_ar
      FROM employee_schedules es
      JOIN users u ON es.employee_user_id = u.id
      JOIN classes c ON es.class_id = c.id
      WHERE 1=1
    `;
    const params = [];

    if (employee_user_id) { sql += ` AND es.employee_user_id = ?`; params.push(employee_user_id); }
    if (class_id) { sql += ` AND es.class_id = ?`; params.push(class_id); }
    if (day_of_week) { sql += ` AND es.day_of_week = ?`; params.push(day_of_week); }
    if (period_number) { sql += ` AND es.period_number = ?`; params.push(parseInt(period_number, 10)); }

    sql += ` ORDER BY u.full_name ASC, COALESCE(es.period_number, 99) ASC, es.start_minutes ASC, c.code ASC`;
    const schedules = db.prepare(sql).all(...params);
    res.json({ schedules, workDays: WORK_DAYS, periods: SCHOOL_PERIODS, breaks: SCHOOL_BREAKS });
  });

  // Add Schedule Entry (Supports single class_id OR multiple class_assignments in the SAME period)
  app.post('/api/schedules', authenticateToken, authorizeRoles(...SCHEDULE_OWNERS, 'Super Admin'), (req, res) => {
    const {
      employee_user_id,
      day_of_week,
      period_number,
      subject,
      class_id,
      location,
      room,
      allow_playground,
      class_assignments
    } = req.body || {};

    let targetEmployeeId = req.user.id;
    if (employee_user_id && employee_user_id !== req.user.id) {
      if (req.user.role !== 'Super Admin') {
        return res.status(403).json({ error: 'غير مصرح لك بإضافة أو تعديل جدول موظف آخر.' });
      }
      targetEmployeeId = employee_user_id;
    }

    const targetEmployee = db.prepare(`
      SELECT id, username, role, subject FROM users
      WHERE id = ? AND role IN ('Teacher', 'Class Teacher', 'Class Engineers')
    `).get(targetEmployeeId);

    if (!targetEmployee) {
      return res.status(400).json({ error: 'الموظف المحدد غير مصرح له بامتلاك جدول حصص.' });
    }

    if (!WORK_DAYS.includes(day_of_week)) {
      return res.status(400).json({ error: 'أيام الجدول المدرسي المعتمدة من الأحد إلى الخميس فقط (يُمنع الجمعة والسبت).' });
    }

    const periodObj = getSchoolPeriodByNumber(period_number);
    if (!periodObj) {
      return res.status(400).json({ error: 'يرجى اختيار رقم الحصة الرسمي (من الحصة 1 إلى الحصة 8).' });
    }

    const resolvedSubject = resolveEffectiveSubject(targetEmployee, subject);
    if (!resolvedSubject) {
      return res.status(400).json({ error: 'المادة الدراسية مطلوبة أو غير مسجلة في ملف المعلم.' });
    }

    // Normalize class assignments: either explicit array OR single class_id
    let rawItems = [];
    if (Array.isArray(class_assignments) && class_assignments.length > 0) {
      rawItems = class_assignments;
    } else if (class_id) {
      rawItems = [{ class_id, location: location !== undefined ? location : room, allow_playground: Boolean(allow_playground) }];
    }

    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'يرجى اختيار فصل دراسي واحد على الأقل للحصة.' });
    }

    const seenClassIds = new Set();
    const resolvedItems = [];

    for (const item of rawItems) {
      const cidRaw = item?.class_id;
      if (!cidRaw) {
        return res.status(400).json({ error: 'معرف الفصل الدراسي مطلوب لكل تعيين.' });
      }
      const cls = db.prepare('SELECT id, code FROM classes WHERE id = ? OR code = ?').get(cidRaw, cidRaw);
      if (!cls) {
        return res.status(404).json({ error: `الفصل الدراسي المحدد غير موجود (${cidRaw}).` });
      }
      if (seenClassIds.has(cls.id)) {
        return res.status(400).json({ error: `تم تكرار الفصل (${cls.code}) أكثر من مرة في نفس الحصة.` });
      }
      seenClassIds.add(cls.id);

      const locCheck = validateLocationForSubject(
        resolvedSubject,
        item.location !== undefined ? item.location : (location !== undefined ? location : room),
        Boolean(item.allow_playground ?? allow_playground)
      );
      if (!locCheck.ok) {
        return res.status(400).json({ error: locCheck.error });
      }

      // Duplicate assignment prevention strictly per (teacher, day, period, class) — NEVER blocks multiple distinct classes in same period
      const duplicate = db.prepare(`
        SELECT id FROM employee_schedules
        WHERE employee_user_id = ?
          AND day_of_week = ?
          AND period_number = ?
          AND class_id = ?
        LIMIT 1
      `).get(targetEmployeeId, day_of_week, periodObj.period, cls.id);

      if (duplicate) {
        return res.status(409).json({
          error: `تم تسجيل فصل (${cls.code}) بالفعل لهذا المعلم في الحصة ${periodObj.period} يوم ${day_of_week}.`
        });
      }

      resolvedItems.push({ cls, location: locCheck.location });
    }

    const createdIds = [];
    const insertStmt = db.prepare(`
      INSERT INTO employee_schedules (
        id, employee_user_id, employee_id_code, day_of_week, period_number,
        start_time, end_time, start_minutes, end_minutes,
        subject, class_id, location, room, assignment_status, created_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
    `);

    runInTransaction(() => {
      for (const item of resolvedItems) {
        const schId = `sch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        insertStmt.run(
          schId,
          targetEmployeeId,
          targetEmployee.username,
          day_of_week,
          periodObj.period,
          periodObj.start_time,
          periodObj.end_time,
          periodObj.start_minutes,
          periodObj.end_minutes,
          resolvedSubject,
          item.cls.id,
          item.location,
          item.location,
          req.user.id
        );
        createdIds.push(schId);
      }
    });

    logAudit(
      req.user.id, req.user.full_name, req.user.role,
      'CREATE_SCHEDULE', 'Schedule', createdIds[0],
      `Added Period ${periodObj.period} (${periodObj.start_time}-${periodObj.end_time}) on ${day_of_week} for classes [${resolvedItems.map(i => i.cls.code).join(', ')}] (${resolvedSubject})`,
      req
    );

    res.status(201).json({
      success: true,
      message: resolvedItems.length > 1
        ? `تم إضافة ${resolvedItems.length} فصول للحصة ${periodObj.period} بنجاح.`
        : 'تم إضافة الحصة إلى الجدول بنجاح.',
      scheduleId: createdIds[0],
      scheduleIds: createdIds
    });
  });

  // Update Schedule Entry
  app.put('/api/schedules/:id', authenticateToken, authorizeRoles(...SCHEDULE_OWNERS, 'Super Admin'), (req, res) => {
    const schId = req.params.id;
    const existing = db.prepare('SELECT * FROM employee_schedules WHERE id = ?').get(schId);
    if (!existing) {
      return res.status(404).json({ error: 'سجل الجدول غير موجود.' });
    }

    if (existing.employee_user_id !== req.user.id && req.user.role !== 'Super Admin') {
      return res.status(403).json({ error: 'غير مصرح لك بتعديل جدول موظف آخر.' });
    }

    const targetEmployee = db.prepare('SELECT id, username, role, subject FROM users WHERE id = ?').get(existing.employee_user_id);
    const { day_of_week, period_number, subject, class_id, location, room, allow_playground, assignment_status } = req.body || {};

    const nextDay = day_of_week || existing.day_of_week;
    if (!WORK_DAYS.includes(nextDay)) {
      return res.status(400).json({ error: 'أيام الجدول المدرسي من الأحد إلى الخميس فقط.' });
    }

    const periodObj = getSchoolPeriodByNumber(period_number !== undefined ? period_number : existing.period_number);
    if (!periodObj) {
      return res.status(400).json({ error: 'رقم الحصة يجب أن يكون من 1 إلى 8.' });
    }

    const cls = class_id
      ? db.prepare('SELECT id, code FROM classes WHERE id = ? OR code = ?').get(class_id, class_id)
      : db.prepare('SELECT id, code FROM classes WHERE id = ?').get(existing.class_id);

    if (!cls) {
      return res.status(404).json({ error: 'الفصل الدراسي المحدد غير موجود.' });
    }

    const nextSubject = resolveEffectiveSubject(targetEmployee || { role: 'Teacher' }, subject !== undefined ? subject : existing.subject);
    if (!nextSubject) {
      return res.status(400).json({ error: 'المادة الدراسية مطلوبة.' });
    }

    const rawLoc = location !== undefined ? location : (room !== undefined ? room : existing.location);
    const locCheck = validateLocationForSubject(nextSubject, rawLoc, Boolean(allow_playground));
    if (!locCheck.ok) {
      return res.status(400).json({ error: locCheck.error });
    }

    // Prevent duplicate (employee, day, period, class) excluding this record
    const duplicate = db.prepare(`
      SELECT id FROM employee_schedules
      WHERE employee_user_id = ?
        AND day_of_week = ?
        AND period_number = ?
        AND class_id = ?
        AND id != ?
      LIMIT 1
    `).get(existing.employee_user_id, nextDay, periodObj.period, cls.id, schId);

    if (duplicate) {
      return res.status(409).json({ error: `تم تسجيل هذا الفصل (${cls.code}) بالفعل في الحصة ${periodObj.period} يوم ${nextDay}.` });
    }

    const nextStatus = assignment_status && ['active', 'inactive'].includes(assignment_status)
      ? assignment_status
      : (existing.assignment_status || 'active');

    db.prepare(`
      UPDATE employee_schedules
      SET day_of_week = ?,
          period_number = ?,
          start_time = ?,
          end_time = ?,
          start_minutes = ?,
          end_minutes = ?,
          subject = ?,
          class_id = ?,
          location = ?,
          room = ?,
          assignment_status = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      nextDay,
      periodObj.period,
      periodObj.start_time,
      periodObj.end_time,
      periodObj.start_minutes,
      periodObj.end_minutes,
      nextSubject,
      cls.id,
      locCheck.location,
      locCheck.location,
      nextStatus,
      schId
    );

    logAudit(
      req.user.id, req.user.full_name, req.user.role,
      'UPDATE_SCHEDULE', 'Schedule', schId,
      `Updated schedule Period ${periodObj.period} on ${nextDay} (${cls.code}, ${locCheck.location || 'Standard'})`,
      req
    );
    res.json({ success: true, message: 'تم تحديث الحصة بنجاح.' });
  });

  // Delete Schedule Entry
  app.delete('/api/schedules/:id', authenticateToken, authorizeRoles(...SCHEDULE_OWNERS, 'Super Admin'), (req, res) => {
    const schId = req.params.id;
    const existing = db.prepare('SELECT * FROM employee_schedules WHERE id = ?').get(schId);
    if (!existing) {
      return res.status(404).json({ error: 'سجل الجدول غير موجود.' });
    }

    if (existing.employee_user_id !== req.user.id && req.user.role !== 'Super Admin') {
      return res.status(403).json({ error: 'غير مصرح لك بحذف جدول موظف آخر.' });
    }

    db.prepare('DELETE FROM employee_schedules WHERE id = ?').run(schId);
    logAudit(req.user.id, req.user.full_name, req.user.role, 'DELETE_SCHEDULE', 'Schedule', schId, `Deleted schedule slot ${schId}`, req);

    res.json({ success: true, message: 'تم حذف الحصة من الجدول بنجاح.' });
  });
}
