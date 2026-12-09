import crypto from 'node:crypto';
import { createTargetedNotification, getActiveUserIdsByRoles } from '../utils/notifications.js';

export const ROTATION_ACTIVITIES = ['Drama', 'Art', 'Music'];
export const ACTIVITY_GROUP_CODES = ['A', 'B', 'C'];

const VALID_LOCATIONS_BY_ACTIVITY = {
  Drama: ['Classroom', 'Drama Laboratory', 'Playground'],
  Art: ['Classroom', 'Art Laboratory', 'Playground'],
  Music: ['Classroom', 'Music Laboratory', 'Playground']
};

export function getCycleMapping(cycleNumber) {
  const step = ((Math.max(1, parseInt(cycleNumber, 10) || 1) - 1) % 3);
  if (step === 0) {
    return { A: 'Drama', B: 'Art', C: 'Music' };
  }
  if (step === 1) {
    return { A: 'Art', B: 'Music', C: 'Drama' };
  }
  return { A: 'Music', B: 'Drama', C: 'Art' };
}

function getRotationInterval(db) {
  const row = db.prepare("SELECT value FROM system_settings WHERE key = 'activity_rotation_interval'").get();
  const val = parseInt(row?.value || '5', 10);
  return Number.isInteger(val) && val >= 1 && val <= 50 ? val : 5;
}

function isActivityTeacherUser(user) {
  return Boolean(user && user.role === 'Teacher' && ROTATION_ACTIVITIES.includes(user.subject));
}

function isAuthorizedActivityManager(user) {
  return Boolean(
    user && (
      ['Student Affairs', 'Super Admin'].includes(user.role) ||
      isActivityTeacherUser(user)
    )
  );
}

function ensureClassActivityStructure(db, classId) {
  const interval = getRotationInterval(db);
  const insGroup = db.prepare(`
    INSERT OR IGNORE INTO activity_groups (id, class_id, group_code, name, name_ar, current_cycle_number, lessons_completed)
    VALUES (?, ?, ?, ?, ?, 1, 0)
  `);
  insGroup.run(`grp_${classId}_A`, classId, 'A', 'Group A', 'المجموعة A');
  insGroup.run(`grp_${classId}_B`, classId, 'B', 'Group B', 'المجموعة B');
  insGroup.run(`grp_${classId}_C`, classId, 'C', 'Group C', 'المجموعة C');

  const latestCycle = db.prepare(`
    SELECT * FROM activity_rotation_cycles
    WHERE class_id = ?
    ORDER BY cycle_number DESC
    LIMIT 1
  `).get(classId);

  if (!latestCycle) {
    const map = getCycleMapping(1);
    db.prepare(`
      INSERT INTO activity_rotation_cycles (
        id, class_id, cycle_number, group_a_activity, group_b_activity, group_c_activity,
        interval_lessons, lessons_recorded, status
      ) VALUES (?, ?, 1, ?, ?, ?, ?, 0, 'active')
    `).run(`cyc_${classId}_1`, classId, map.A, map.B, map.C, interval);

    return db.prepare(`SELECT * FROM activity_rotation_cycles WHERE class_id = ? AND cycle_number = 1`).get(classId);
  }
  return latestCycle;
}

export function registerActivityRotationRoutes(app, {
  db,
  authenticateToken,
  authorizeRoles,
  runInTransaction,
  logAudit,
  getUserAssignedClasses
}) {
  // Student Read-Only View: Current Assigned Activity, Group, Teacher, Location, Cycle, Next Rotation & Pending Block
  app.get('/api/activities/my', authenticateToken, authorizeRoles('Student'), (req, res) => {
    const student = db.prepare(`
      SELECT s.*, c.code AS class_code, c.name AS class_name, c.name_ar AS class_name_ar, b.name_ar AS batch_name_ar
      FROM students s
      JOIN classes c ON s.class_id = c.id
      JOIN batches b ON s.batch_id = b.id
      WHERE s.user_id = ?
      LIMIT 1
    `).get(req.user.id);

    if (!student) {
      return res.status(404).json({ error: 'لم يتم العثور على سجل طالب مرتبط بحسابك.' });
    }

    const currentCycle = ensureClassActivityStructure(db, student.class_id);
    const nextMap = getCycleMapping(currentCycle.cycle_number + 1);

    const currentAssignment = db.prepare(`
      SELECT saa.*,
             u.full_name AS teacher_name,
             u.full_name_ar AS teacher_name_ar,
             u.subject AS teacher_subject
      FROM student_activity_assignments saa
      LEFT JOIN users u ON saa.teacher_user_id = u.id
      WHERE saa.student_record_id = ?
        AND saa.cycle_number = ?
      LIMIT 1
    `).get(student.id, currentCycle.cycle_number);

    const history = db.prepare(`
      SELECT saa.*,
             u.full_name AS teacher_name,
             u.full_name_ar AS teacher_name_ar,
             arc.status AS cycle_status,
             arc.lessons_recorded,
             arc.interval_lessons,
             arc.started_at,
             arc.completed_at
      FROM student_activity_assignments saa
      LEFT JOIN users u ON saa.teacher_user_id = u.id
      LEFT JOIN activity_rotation_cycles arc
        ON arc.class_id = saa.class_id AND arc.cycle_number = saa.cycle_number
      WHERE saa.student_record_id = ?
        AND saa.status = 'completed'
      ORDER BY saa.cycle_number DESC
    `).all(student.id);

    const nextActivityForStudent = currentAssignment?.group_code
      ? nextMap[currentAssignment.group_code]
      : null;

    // Outdated session check: if current cycle awaits assignment confirmation OR student's current assignment is pending_update,
    // block access to outdated sessions and display pending rotation message without exposing old session as active.
    const isPendingUpdate =
      currentCycle.status === 'pending_assignment' ||
      (currentAssignment && currentAssignment.status === 'pending_update');

    if (isPendingUpdate) {
      return res.json({
        student: {
          id: student.id,
          student_id: student.student_id,
          full_name_ar: student.full_name_ar,
          class_id: student.class_id,
          class_code: student.class_code,
          class_name_ar: student.class_name_ar
        },
        hasPendingUpdate: true,
        canAccessSession: false,
        activeAssignment: null,
        pendingCycle: {
          cycle_number: currentCycle.cycle_number,
          group_code: currentAssignment?.group_code || null,
          next_activity: nextActivityForStudent,
          assigned_activity_pending: currentAssignment?.activity_type || null,
          message_ar: 'تم إغلاق دورة النشاط السابقة وبانتظار تأكيد المعلم أو شؤون الطلاب لتحديث وتفعيل الدورة الجديدة.',
          message_en: 'Previous activity rotation session is completed. Awaiting updated assignment confirmation from your teacher or Student Affairs.'
        },
        currentCycle,
        history
      });
    }

    if (!currentAssignment) {
      return res.json({
        student: {
          id: student.id,
          student_id: student.student_id,
          full_name_ar: student.full_name_ar,
          class_id: student.class_id,
          class_code: student.class_code,
          class_name_ar: student.class_name_ar
        },
        hasPendingUpdate: false,
        canAccessSession: false,
        activeAssignment: null,
        unassignedMessage: {
          ar: 'لم يتم توزيعك على مجموعة نشاط (A / B / C) بعد. التوزيع يتم فقط عبر معلمي الأنشطة أو شؤون الطلاب.',
          en: 'You have not been assigned to an activity group (A / B / C) yet. Assignments are managed exclusively by activity teachers and Student Affairs.'
        },
        currentCycle,
        history
      });
    }

    res.json({
      student: {
        id: student.id,
        student_id: student.student_id,
        full_name_ar: student.full_name_ar,
        class_id: student.class_id,
        class_code: student.class_code,
        class_name_ar: student.class_name_ar
      },
      hasPendingUpdate: false,
      canAccessSession: true,
      activeAssignment: {
        ...currentAssignment,
        current_cycle_number: currentCycle.cycle_number,
        lessons_recorded: currentCycle.lessons_recorded,
        interval_lessons: currentCycle.interval_lessons,
        next_rotation_activity: nextActivityForStudent
      },
      currentCycle,
      history
    });
  });

  // Explicitly block students from calling ANY mutation endpoint on activities
  function rejectStudentMutation(req, res, next) {
    if (req.user?.role === 'Student') {
      return res.status(403).json({
        error: 'غير مصرح للطلاب باختيار أو تعديل مجموعات أو أنشطة الدوران؛ هذه الصلاحية محصورة على المعلمين المختصين وشؤون الطلاب.'
      });
    }
    next();
  }

  // Overview for Activity Teachers (Drama/Art/Music), Class Teachers (assigned classes read-only), Student Affairs, School Principal, Super Admin
  app.get('/api/activities/overview', authenticateToken, authorizeRoles(
    'Super Admin', 'School Principal', 'Student Affairs', 'Teacher', 'Class Teacher'
  ), (req, res) => {
    const canManage = isAuthorizedActivityManager(req.user);
    if (!canManage && req.user.role === 'Teacher') {
      const assigned = getUserAssignedClasses(req.user);
      if (assigned.length === 0) {
        return res.status(403).json({ error: 'إدارة دوران الأنشطة متاحة لمعلمي المسرح والتربية الفنية والموسيقى وشؤون الطلاب.' });
      }
    }

    const classes = db.prepare(`
      SELECT c.id, c.code, c.name, c.name_ar, b.name_ar AS batch_name_ar, b.order_num
      FROM classes c
      JOIN batches b ON c.batch_id = b.id
      ORDER BY b.order_num ASC, c.code ASC
    `).all();

    let visibleClasses = classes;
    if (!canManage && req.user.role === 'Teacher') {
      const assignedIds = getUserAssignedClasses(req.user).map(c => c.id);
      visibleClasses = classes.filter(c => assignedIds.includes(c.id));
    }

    const requestedClassId = req.query.class_id;
    const selectedClass = visibleClasses.find(c => c.id === requestedClassId || c.code === requestedClassId) || visibleClasses[0] || null;

    const activityTeachers = db.prepare(`
      SELECT id, full_name, full_name_ar, subject, email
      FROM users
      WHERE role = 'Teacher'
        AND subject IN ('Drama', 'Art', 'Music')
        AND (account_status IS NULL OR account_status = 'active')
      ORDER BY subject ASC, full_name_ar ASC
    `).all();

    const rotationInterval = getRotationInterval(db);

    if (!selectedClass) {
      return res.json({
        canManage,
        canConfigureInterval: ['Student Affairs', 'Super Admin'].includes(req.user.role),
        rotationInterval,
        classes: visibleClasses,
        selectedClass: null,
        currentCycle: null,
        groups: [],
        students: [],
        cycleHistory: [],
        lessonLogs: [],
        activityTeachers
      });
    }

    const currentCycle = ensureClassActivityStructure(db, selectedClass.id);
    const nextMapping = getCycleMapping(currentCycle.cycle_number + 1);

    const groups = db.prepare(`
      SELECT * FROM activity_groups
      WHERE class_id = ?
      ORDER BY group_code ASC
    `).all(selectedClass.id).map(g => {
      const col = `group_${g.group_code.toLowerCase()}_activity`;
      return {
        ...g,
        current_activity: currentCycle[col],
        next_activity: nextMapping[g.group_code]
      };
    });

    const classStudents = db.prepare(`
      SELECT s.id, s.student_id, s.full_name, s.full_name_ar, s.status,
             saa.id AS assignment_id, saa.group_code, saa.activity_type,
             saa.teacher_user_id, saa.location, saa.status AS assignment_status,
             u.full_name AS teacher_name, u.full_name_ar AS teacher_name_ar
      FROM students s
      LEFT JOIN student_activity_assignments saa
        ON saa.student_record_id = s.id AND saa.cycle_number = ?
      LEFT JOIN users u ON saa.teacher_user_id = u.id
      WHERE s.class_id = ? AND s.status = 'active'
      ORDER BY s.student_id ASC
    `).all(currentCycle.cycle_number, selectedClass.id);

    const cycleHistory = db.prepare(`
      SELECT * FROM activity_rotation_cycles
      WHERE class_id = ?
      ORDER BY cycle_number DESC
    `).all(selectedClass.id);

    const lessonLogs = db.prepare(`
      SELECT allog.*, u.full_name AS recorder_name, u.full_name_ar AS recorder_name_ar
      FROM activity_lesson_logs allog
      LEFT JOIN users u ON allog.recorded_by_user_id = u.id
      WHERE allog.class_id = ?
      ORDER BY allog.cycle_number DESC, allog.lesson_number DESC
      LIMIT 40
    `).all(selectedClass.id);

    res.json({
      canManage,
      canConfigureInterval: ['Student Affairs', 'Super Admin'].includes(req.user.role),
      rotationInterval,
      classes: visibleClasses,
      selectedClass,
      currentCycle,
      nextMapping,
      groups,
      students: classStudents,
      cycleHistory,
      lessonLogs,
      activityTeachers
    });
  });

  // Configure Activity Rotation Interval (Default: 5 activity lessons; strictly Student Affairs / Super Admin)
  app.put('/api/activities/config', authenticateToken, rejectStudentMutation, authorizeRoles('Student Affairs', 'Super Admin'), (req, res) => {
    const rawInterval = parseInt(req.body?.interval_lessons, 10);
    if (!Number.isInteger(rawInterval) || rawInterval < 1 || rawInterval > 50) {
      return res.status(400).json({ error: 'عدد حصص الدورة يجب أن يكون رقماً صحيحاً بين 1 و 50.' });
    }

    runInTransaction(() => {
      db.prepare(`
        INSERT OR REPLACE INTO system_settings (key, value, updated_by, updated_at)
        VALUES ('activity_rotation_interval', ?, ?, CURRENT_TIMESTAMP)
      `).run(String(rawInterval), req.user.full_name);

      // Sync interval on non-completed cycles if desired
      db.prepare(`
        UPDATE activity_rotation_cycles
        SET interval_lessons = ?
        WHERE status != 'completed'
      `).run(rawInterval);
    });

    logAudit(req.user.id, req.user.full_name, req.user.role, 'UPDATE_ACTIVITY_INTERVAL', 'Activities', 'config', `Updated rotation interval to ${rawInterval} activity lessons`, req);
    res.json({ success: true, interval_lessons: rawInterval, message: `تم تحديث عدد حصص التبديل التلقائي إلى ${rawInterval} حصص.` });
  });

  // Assign Student(s) to Group (A / B / C) for the current cycle (Drama/Art/Music Teacher or Student Affairs ONLY)
  app.post('/api/activities/assign', authenticateToken, rejectStudentMutation, (req, res) => {
    if (!isAuthorizedActivityManager(req.user)) {
      return res.status(403).json({ error: 'غير مصرح لك بتعديل توزيع مجموعات الأنشطة.' });
    }

    const { class_id, student_ids, group_code, teacher_user_id, location, activate_cycle = true } = req.body || {};
    if (!class_id || !ACTIVITY_GROUP_CODES.includes(group_code)) {
      return res.status(400).json({ error: 'يرجى تحديد الفصل الدراسي والمجموعة (A أو B أو C).' });
    }
    if (!Array.isArray(student_ids) || student_ids.length === 0) {
      return res.status(400).json({ error: 'يرجى تحديد طالب واحد على الأقل للتعيين.' });
    }

    const cls = db.prepare('SELECT id, code, name_ar FROM classes WHERE id = ? OR code = ?').get(class_id, class_id);
    if (!cls) {
      return res.status(404).json({ error: 'الفصل الدراسي غير موجود.' });
    }

    const currentCycle = ensureClassActivityStructure(db, cls.id);
    const activityType = currentCycle[`group_${group_code.toLowerCase()}_activity`];

    const cleanLoc = String(location || `${activityType} Laboratory`).trim();
    if (!VALID_LOCATIONS_BY_ACTIVITY[activityType].includes(cleanLoc)) {
      return res.status(400).json({
        error: `المكان المحدد (${cleanLoc}) غير صالح لنشاط (${activityType}). المتاح: ${VALID_LOCATIONS_BY_ACTIVITY[activityType].join(', ')}`
      });
    }

    let resolvedTeacherId = null;
    if (teacher_user_id) {
      const tRow = db.prepare(`
        SELECT id, subject FROM users
        WHERE id = ? AND role = 'Teacher' AND (account_status IS NULL OR account_status = 'active')
      `).get(teacher_user_id);
      if (!tRow) {
        return res.status(400).json({ error: 'معلم النشاط المختار غير موجود أو غير نشط.' });
      }
      resolvedTeacherId = tRow.id;
    } else if (isActivityTeacherUser(req.user) && req.user.subject === activityType) {
      resolvedTeacherId = req.user.id;
    } else {
      const autoTeacher = db.prepare(`
        SELECT id FROM users
        WHERE role = 'Teacher' AND subject = ? AND (account_status IS NULL OR account_status = 'active')
        ORDER BY created_at ASC LIMIT 1
      `).get(activityType);
      resolvedTeacherId = autoTeacher?.id || null;
    }

    const uniqueIds = Array.from(new Set(student_ids.map(s => String(s).trim()).filter(Boolean)));
    const ph = uniqueIds.map(() => '?').join(',');
    const validStudents = db.prepare(`
      SELECT id FROM students WHERE class_id = ? AND id IN (${ph})
    `).all(cls.id, ...uniqueIds);

    if (validStudents.length === 0) {
      return res.status(400).json({ error: 'الطلاب المحددون غير مسجلين في هذا الفصل الدراسي.' });
    }

    const nextAssignmentStatus = activate_cycle ? 'active' : 'pending_update';

    runInTransaction(() => {
      const upsertStmt = db.prepare(`
        INSERT INTO student_activity_assignments (
          id, student_record_id, class_id, cycle_number, group_code,
          activity_type, teacher_user_id, location, status, assigned_by_user_id, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(student_record_id, cycle_number) DO UPDATE SET
          group_code = excluded.group_code,
          activity_type = excluded.activity_type,
          teacher_user_id = excluded.teacher_user_id,
          location = excluded.location,
          status = excluded.status,
          assigned_by_user_id = excluded.assigned_by_user_id,
          updated_at = CURRENT_TIMESTAMP
      `);

      for (const s of validStudents) {
        const assignId = `actas_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        upsertStmt.run(
          assignId, s.id, cls.id, currentCycle.cycle_number, group_code,
          activityType, resolvedTeacherId, cleanLoc, nextAssignmentStatus, req.user.id
        );
      }

      if (activate_cycle && currentCycle.status === 'pending_assignment') {
        db.prepare(`
          UPDATE activity_rotation_cycles SET status = 'active' WHERE id = ?
        `).run(currentCycle.id);
      }
    });

    logAudit(
      req.user.id, req.user.full_name, req.user.role,
      'ASSIGN_ACTIVITY_GROUP', 'Activities', cls.id,
      `Assigned ${validStudents.length} student(s) in Class ${cls.code} Group ${group_code} (${activityType}, ${cleanLoc}, Cycle ${currentCycle.cycle_number})`,
      req
    );

    res.json({
      success: true,
      assignedCount: validStudents.length,
      group_code,
      activity_type: activityType,
      cycle_number: currentCycle.cycle_number,
      message: `تم تعيين ${validStudents.length} طالب في المجموعة ${group_code} (${activityType}) للدورة ${currentCycle.cycle_number}.`
    });
  });

  // Confirm / Activate Pending Cycle Assignments after rotation
  app.post('/api/activities/confirm-cycle', authenticateToken, rejectStudentMutation, (req, res) => {
    if (!isAuthorizedActivityManager(req.user)) {
      return res.status(403).json({ error: 'غير مصرح لك بتأكيد دورة الأنشطة.' });
    }

    const { class_id, cycle_number, group_teachers = {}, group_locations = {} } = req.body || {};
    const cls = db.prepare('SELECT id, code FROM classes WHERE id = ? OR code = ?').get(class_id, class_id);
    if (!cls) {
      return res.status(404).json({ error: 'الفصل الدراسي غير موجود.' });
    }

    const cycle = cycle_number
      ? db.prepare('SELECT * FROM activity_rotation_cycles WHERE class_id = ? AND cycle_number = ?').get(cls.id, parseInt(cycle_number, 10))
      : db.prepare('SELECT * FROM activity_rotation_cycles WHERE class_id = ? ORDER BY cycle_number DESC LIMIT 1').get(cls.id);

    if (!cycle) {
      return res.status(404).json({ error: 'لم يتم العثور على الدورة المطلوبة.' });
    }

    runInTransaction(() => {
      for (const grp of ACTIVITY_GROUP_CODES) {
        const act = cycle[`group_${grp.toLowerCase()}_activity`];
        const reqTeacher = group_teachers?.[grp];
        const reqLoc = group_locations?.[grp];
        if (reqLoc && !VALID_LOCATIONS_BY_ACTIVITY[act].includes(reqLoc)) {
          const err = new Error(`المكان ${reqLoc} غير مسموح به لنشاط ${act}`);
          err.status = 400;
          throw err;
        }
        db.prepare(`
          UPDATE student_activity_assignments
          SET teacher_user_id = COALESCE(?, teacher_user_id),
              location = COALESCE(?, location),
              status = 'active',
              assigned_by_user_id = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE class_id = ? AND cycle_number = ? AND group_code = ?
        `).run(reqTeacher || null, reqLoc || null, req.user.id, cls.id, cycle.cycle_number, grp);
      }

      db.prepare(`UPDATE activity_rotation_cycles SET status = 'active' WHERE id = ?`).run(cycle.id);
    });

    logAudit(req.user.id, req.user.full_name, req.user.role, 'CONFIRM_ACTIVITY_CYCLE', 'Activities', cycle.id, `Confirmed & activated Cycle ${cycle.cycle_number} for Class ${cls.code}`, req);

    res.json({
      success: true,
      cycle_number: cycle.cycle_number,
      message: `تم تأكيد وتفعيل الدورة رقم ${cycle.cycle_number} لفصل ${cls.code} بنجاح.`
    });
  });

  // Record a Counted Activity Lesson (Excludes academic classes and breaks; rotates automatically upon reaching interval = 5)
  app.post('/api/activities/record-lesson', authenticateToken, rejectStudentMutation, (req, res) => {
    if (!isAuthorizedActivityManager(req.user)) {
      return res.status(403).json({ error: 'تسجيل حصص النشاط متاح فقط لمعلمي الأنشطة وشؤون الطلاب.' });
    }

    const { class_id, lesson_date, period_number, activity_type, notes } = req.body || {};
    if (!class_id) {
      return res.status(400).json({ error: 'يرجى تحديد الفصل الدراسي لتسجيل حصة النشاط.' });
    }

    const cls = db.prepare('SELECT id, code, name_ar FROM classes WHERE id = ? OR code = ?').get(class_id, class_id);
    if (!cls) {
      return res.status(404).json({ error: 'الفصل الدراسي غير موجود.' });
    }

    const cleanDate = String(lesson_date || new Date().toISOString().split('T')[0]).trim();
    const parsedPeriod = period_number ? parseInt(period_number, 10) : null;

    const outcome = runInTransaction(() => {
      const currentCycle = ensureClassActivityStructure(db, cls.id);
      if (currentCycle.status === 'pending_assignment') {
        const err = new Error('الدورة الحالية بانتظار تأكيد المعلمين/شؤون الطلاب قبل تسجيل حصص جديدة فيها.');
        err.status = 409;
        throw err;
      }

      const nextLessonCount = (currentCycle.lessons_recorded || 0) + 1;
      const logId = `actlog_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

      db.prepare(`
        INSERT INTO activity_lesson_logs (
          id, class_id, cycle_number, lesson_number, lesson_date, period_number, activity_type, recorded_by_user_id, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        logId, cls.id, currentCycle.cycle_number, nextLessonCount, cleanDate, parsedPeriod,
        activity_type || 'Rotation Session', req.user.id, String(notes || '').trim() || null
      );

      db.prepare(`
        UPDATE activity_rotation_cycles
        SET lessons_recorded = ?
        WHERE id = ?
      `).run(nextLessonCount, currentCycle.id);

      db.prepare(`
        UPDATE activity_groups
        SET lessons_completed = ?
        WHERE class_id = ?
      `).run(nextLessonCount, cls.id);

      let rotated = false;
      let nextCycle = null;

      if (nextLessonCount >= currentCycle.interval_lessons) {
        rotated = true;

        // 1. Mark current cycle and its assignments completed (preserve full history; prevent outdated session access)
        db.prepare(`
          UPDATE activity_rotation_cycles
          SET status = 'completed', completed_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(currentCycle.id);

        db.prepare(`
          UPDATE student_activity_assignments
          SET status = 'completed', updated_at = CURRENT_TIMESTAMP
          WHERE class_id = ? AND cycle_number = ?
        `).run(cls.id, currentCycle.cycle_number);

        // 2. Generate next rotation cycle (status = 'pending_assignment' until updated confirmation)
        const nextNum = currentCycle.cycle_number + 1;
        const nextMap = getCycleMapping(nextNum);
        const interval = getRotationInterval(db);
        const nextCycleId = `cyc_${cls.id}_${nextNum}`;

        db.prepare(`
          INSERT OR REPLACE INTO activity_rotation_cycles (
            id, class_id, cycle_number, group_a_activity, group_b_activity, group_c_activity,
            interval_lessons, lessons_recorded, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'pending_assignment')
        `).run(nextCycleId, cls.id, nextNum, nextMap.A, nextMap.B, nextMap.C, interval);

        db.prepare(`
          UPDATE activity_groups
          SET current_cycle_number = ?, lessons_completed = 0, updated_at = CURRENT_TIMESTAMP
          WHERE class_id = ?
        `).run(nextNum, cls.id);

        // 3. Auto-generate next cycle assignments for enrolled students with status 'pending_update'
        const prevAssignments = db.prepare(`
          SELECT student_record_id, group_code
          FROM student_activity_assignments
          WHERE class_id = ? AND cycle_number = ?
        `).all(cls.id, currentCycle.cycle_number);

        const findTeacherBySubject = db.prepare(`
          SELECT id FROM users
          WHERE role = 'Teacher' AND subject = ? AND (account_status IS NULL OR account_status = 'active')
          ORDER BY created_at ASC LIMIT 1
        `);

        const teacherCache = {};
        for (const act of ROTATION_ACTIVITIES) {
          teacherCache[act] = findTeacherBySubject.get(act)?.id || null;
        }

        const insNextAssign = db.prepare(`
          INSERT OR REPLACE INTO student_activity_assignments (
            id, student_record_id, class_id, cycle_number, group_code,
            activity_type, teacher_user_id, location, status, assigned_by_user_id, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_update', ?, CURRENT_TIMESTAMP)
        `);

        for (const pa of prevAssignments) {
          const nextAct = nextMap[pa.group_code];
          const assignId = `actas_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          insNextAssign.run(
            assignId, pa.student_record_id, cls.id, nextNum, pa.group_code,
            nextAct, teacherCache[nextAct] || null, `${nextAct} Laboratory`, req.user.id
          );
        }

        nextCycle = db.prepare('SELECT * FROM activity_rotation_cycles WHERE id = ?').get(nextCycleId);

        // 4. Notify ALL Activity Teachers (Drama, Art, Music) + Student Affairs about rotation due & new cycle confirmation needed
        const notifyRecipients = new Set(getActiveUserIdsByRoles(db, ['Student Affairs']));
        const activityTeacherIds = db.prepare(`
          SELECT id FROM users
          WHERE role = 'Teacher'
            AND subject IN ('Drama', 'Art', 'Music')
            AND (account_status IS NULL OR account_status = 'active')
        `).all().map(r => r.id);
        activityTeacherIds.forEach(uid => notifyRecipients.add(uid));

        for (const recipientId of notifyRecipients) {
          createTargetedNotification(db, {
            recipientUserId: recipientId,
            entityType: 'activity_rotation',
            entityId: nextCycleId,
            title: `Activity Rotation Triggered: Class ${cls.code} (Cycle ${nextNum})`,
            titleAr: `تبديل دورة الأنشطة التلقائي: فصل ${cls.code} (الدورة ${nextNum})`,
            message: `Class ${cls.code} completed ${nextLessonCount} activity lessons in Cycle ${currentCycle.cycle_number}. Rotated to Cycle ${nextNum} (A: ${nextMap.A}, B: ${nextMap.B}, C: ${nextMap.C}). Please review & confirm assignments.`,
            messageAr: `أتم فصل ${cls.code} عدد ${nextLessonCount} حصص نشاط في الدورة ${currentCycle.cycle_number}. تم التبديل إلى الدورة ${nextNum} (A: ${nextMap.A}، B: ${nextMap.B}، C: ${nextMap.C}) — يرجى المراجعة وتأكيد التوزيع.`,
            type: 'activity_rotation_due',
            metadata: {
              classId: cls.id,
              classCode: cls.code,
              completedCycle: currentCycle.cycle_number,
              nextCycle: nextNum,
              nextMapping: nextMap
            }
          });
        }
      }

      return {
        logId,
        lessonsRecorded: nextLessonCount,
        intervalLessons: currentCycle.interval_lessons,
        rotated,
        completedCycle: rotated ? currentCycle.cycle_number : null,
        nextCycle
      };
    });

    logAudit(
      req.user.id, req.user.full_name, req.user.role,
      outcome.rotated ? 'RECORD_ACTIVITY_LESSON_AND_ROTATE' : 'RECORD_ACTIVITY_LESSON',
      'Activities', cls.id,
      `Recorded activity lesson ${outcome.lessonsRecorded}/${outcome.intervalLessons} for Class ${cls.code} (rotated=${outcome.rotated})`,
      req
    );

    res.status(201).json({
      success: true,
      ...outcome,
      message: outcome.rotated
        ? `تم تسجيل الحصة ${outcome.lessonsRecorded}/${outcome.intervalLessons} وتفعيل التبديل التلقائي إلى الدورة ${outcome.nextCycle?.cycle_number} وإخطار معلمي الأنشطة وشؤون الطلاب.`
        : `تم احتساب حصة النشاط (${outcome.lessonsRecorded}/${outcome.intervalLessons}) بنجاح.`
    });
  });
}
