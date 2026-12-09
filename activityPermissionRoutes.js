import crypto from 'node:crypto';
import path from 'node:path';
import { createTargetedNotification, getActiveUserIdsByRoles } from '../utils/notifications.js';

export function registerActivityPermissionRoutes(app, {
  db,
  authenticateToken,
  authorizeRoles,
  runInTransaction,
  logAudit
}) {
  // Fetch official activity permissions according to user role
  app.get('/api/activity-permissions', authenticateToken, authorizeRoles(
    'Super Admin', 'School Principal', 'Human Resources', 'Student Affairs',
    'Security Team', 'Teacher', 'Class Teacher', 'Class Engineers'
  ), (req, res) => {
    const role = req.user.role;
    let sql = `SELECT * FROM official_activity_permissions WHERE 1=1`;
    const params = [];

    if (['Teacher', 'Class Teacher', 'Class Engineers'].includes(role)) {
      sql += ` AND employee_user_id = ?`;
      params.push(req.user.id);
    } else if (role === 'Security Team') {
      sql += ` AND status = 'Approved'`;
    }

    if (req.query.status && req.query.status !== 'all') {
      sql += ` AND status = ?`;
      params.push(req.query.status);
    }

    sql += ` ORDER BY departure_date DESC, created_at DESC`;
    const rows = db.prepare(sql).all(...params);

    const studentsStmt = db.prepare(`
      SELECT oas.*, b.name_ar AS batch_name_ar
      FROM official_activity_students oas
      JOIN classes c ON oas.class_id = c.id
      JOIN batches b ON c.batch_id = b.id
      WHERE oas.activity_permission_id = ?
      ORDER BY oas.class_code ASC, oas.student_name_ar ASC
    `);

    const enriched = rows.map(r => ({
      ...r,
      students: studentsStmt.all(r.id),
      supporting_documents: r.supporting_documents ? JSON.parse(r.supporting_documents) : []
    }));

    res.json(enriched);
  });

  // Student Affairs (or Super Admin): Create Official Employee Activity Permission
  // IMPORTANT: Strictly separate from ordinary monthly allowance (never deducts from employee_monthly_balances)
  app.post('/api/activity-permissions', authenticateToken, authorizeRoles('Student Affairs', 'Super Admin'), (req, res) => {
    const {
      employee_user_id,
      department,
      activity_category,
      activity_name,
      destination,
      reason,
      description,
      departure_date,
      departure_time,
      expected_return_time,
      expected_duration_minutes,
      student_ids,
      notes,
      supporting_documents
    } = req.body || {};

    if (
      !employee_user_id || !department || !activity_category || !activity_name ||
      !destination || !reason || !departure_date || !departure_time || !expected_return_time
    ) {
      return res.status(400).json({ error: 'يرجى استيفاء جميع الحقول الأساسية لإذن النشاط الرسمي.' });
    }

    const parsedMinutes = parseInt(expected_duration_minutes, 10);
    if (!Number.isInteger(parsedMinutes) || parsedMinutes <= 0) {
      return res.status(400).json({ error: 'يرجى تحديد المدة المتوقعة بالدقائق بشكل صحيح.' });
    }

    if (!Array.isArray(student_ids) || student_ids.length === 0) {
      return res.status(400).json({ error: 'يجب اختيار طالب واحد على الأقل من قاعدة البيانات الفعلية.' });
    }

    const employee = db.prepare(`
      SELECT id, username, full_name, full_name_ar, role, account_status
      FROM users
      WHERE id = ?
        AND role IN ('Teacher', 'Class Teacher', 'Class Engineers')
        AND (account_status IS NULL OR account_status = 'active')
    `).get(employee_user_id);

    if (!employee) {
      return res.status(400).json({ error: 'المعلم أو المهندس المسؤول غير موجود أو غير نشط.' });
    }

    // Verify all students strictly against actual DB rows (zero fake students allowed)
    const uniqueStudentIds = Array.from(new Set(student_ids.map(s => String(s).trim()).filter(Boolean)));
    const ph = uniqueStudentIds.map(() => '?').join(',');
    const actualStudents = db.prepare(`
      SELECT s.id, s.student_id, s.full_name, s.full_name_ar, s.class_id, c.code AS class_code
      FROM students s
      JOIN classes c ON s.class_id = c.id
      WHERE s.id IN (${ph})
    `).all(...uniqueStudentIds);

    if (actualStudents.length !== uniqueStudentIds.length) {
      return res.status(400).json({ error: 'بعض الطلاب المختارين غير مسجلين في قاعدة البيانات الفعلية.' });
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

    const actId = `act_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const created = runInTransaction(() => {
      const seq = db.prepare('SELECT COUNT(*) as cnt FROM official_activity_permissions').get().cnt + 1;
      const reqNum = `ACT-PERM-${String(departure_date).slice(0, 4)}-${String(seq).padStart(4, '0')}`;

      db.prepare(`
        INSERT INTO official_activity_permissions (
          id, request_number, employee_user_id, employee_name, employee_code, employee_role,
          department, activity_category, activity_name, destination, reason, description,
          departure_date, departure_time, expected_return_time, expected_duration_minutes,
          student_count, notes, supporting_documents, created_by_user_id,
          status, hr_status, principal_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 'Pending', 'Pending')
      `).run(
        actId,
        reqNum,
        employee.id,
        employee.full_name_ar || employee.full_name,
        employee.username,
        employee.role,
        String(department).trim(),
        String(activity_category).trim(),
        String(activity_name).trim(),
        String(destination).trim(),
        String(reason).trim(),
        String(description || '').trim(),
        String(departure_date).trim(),
        String(departure_time).trim(),
        String(expected_return_time).trim(),
        parsedMinutes,
        actualStudents.length,
        String(notes || '').trim(),
        JSON.stringify(sanitizedDocs),
        req.user.id
      );

      const insActStd = db.prepare(`
        INSERT INTO official_activity_students (
          id, activity_permission_id, student_record_id, student_code,
          student_name, student_name_ar, class_id, class_code
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const std of actualStudents) {
        insActStd.run(
          `oas_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          actId,
          std.id,
          std.student_id,
          std.full_name || std.full_name_ar,
          std.full_name_ar,
          std.class_id,
          std.class_code
        );
      }

      // Notify HR, School Principal, and assigned Responsible Employee
      const hrIds = getActiveUserIdsByRoles(db, ['Human Resources']);
      const principalIds = getActiveUserIdsByRoles(db, ['School Principal']);

      for (const uid of new Set([...hrIds, ...principalIds])) {
        createTargetedNotification(db, {
          recipientUserId: uid,
          entityType: 'activity_permission',
          entityId: actId,
          title: `Official Activity Permission: ${activity_name}`,
          titleAr: `طلب إذن نشاط مدرسي رسمي: ${activity_name}`,
          message: `Student Affairs created official activity "${activity_name}" to ${destination} with ${actualStudents.length} students supervised by ${employee.full_name}.`,
          messageAr: `أنشأت شئون الطلاب إذن نشاط رسمي "${activity_name}" إلى (${destination}) برفقة ${employee.full_name_ar || employee.full_name} وعدد (${actualStudents.length}) طلاب.`,
          type: 'activity_permission_submitted',
          metadata: {
            requestId: actId,
            requestNumber: reqNum,
            requestType: 'activity_permission',
            requestingUser: req.user.full_name_ar || req.user.full_name,
            date: departure_date,
            time: departure_time,
            status: 'Pending',
            availableActions: ['approve', 'reject']
          }
        });
      }

      createTargetedNotification(db, {
        recipientUserId: employee.id,
        entityType: 'activity_permission',
        entityId: actId,
        title: `Assigned to Official School Activity: ${activity_name}`,
        titleAr: `تكليف بمأمورية / نشاط مدرسي رسمي: ${activity_name}`,
        message: `You were assigned to supervise "${activity_name}" (${destination}) on ${departure_date} (${departure_time}). Does not affect your monthly leave allowance.`,
        messageAr: `تم ترشيحك لمرافقة طلاب في نشاط "${activity_name}" إلى (${destination}) بتاريخ ${departure_date} (لا يُخصم من رصيد أذوناتك الشهرية).`,
        type: 'activity_permission_assigned',
        metadata: {
          requestId: actId,
          requestNumber: reqNum,
          requestType: 'activity_permission',
          requestingUser: req.user.full_name_ar || req.user.full_name,
          date: departure_date,
          time: departure_time,
          status: 'Pending',
          availableActions: []
        }
      });

      return { id: actId, request_number: reqNum, student_count: actualStudents.length };
    });

    logAudit(req.user.id, req.user.full_name, req.user.role, 'CREATE_OFFICIAL_ACTIVITY_PERMISSION', 'ActivityPermission', actId, `Created official activity ${created.request_number} (${activity_name}) for ${employee.full_name} with ${created.student_count} students`, req);

    res.status(201).json({
      success: true,
      message: 'تم إنشاء إذن النشاط الرسمي وإرساله إلى شئون العاملين ومدير المدرسة للاعتماد.',
      activity: created
    });
  });

  // HR & School Principal Independent Approval Workflow
  app.post('/api/activity-permissions/:id/decide', authenticateToken, authorizeRoles('Human Resources', 'School Principal', 'Super Admin'), (req, res) => {
    const actId = req.params.id;
    const { decision, comments, stage } = req.body || {};

    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ error: 'القرار يجب أن يكون Approved أو Rejected.' });
    }

    let authorityStage;
    if (req.user.role === 'Human Resources') authorityStage = 'HR';
    else if (req.user.role === 'School Principal') authorityStage = 'Principal';
    else if (stage === 'HR' || stage === 'Principal') authorityStage = stage;
    else return res.status(400).json({ error: 'يرجى تحديد مرحلة الاعتماد (HR أو Principal).' });

    try {
      const outcome = runInTransaction(() => {
        const row = db.prepare('SELECT * FROM official_activity_permissions WHERE id = ?').get(actId);
        if (!row) {
          const err = new Error('طلب النشاط غير موجود.');
          err.status = 404;
          throw err;
        }
        if (row.status === 'Rejected' || row.status === 'Cancelled' || row.status === 'Approved') {
          const err = new Error(`لا يمكن تعديل قرار طلب نشاط بحالة (${row.status}).`);
          err.status = 409;
          throw err;
        }

        if (authorityStage === 'HR') {
          if (row.hr_status !== 'Pending') {
            const err = new Error('تم تسجيل قرار شئون العاملين لهذا النشاط مسبقاً.');
            err.status = 409;
            throw err;
          }
          db.prepare(`
            UPDATE official_activity_permissions
            SET hr_status = ?,
                hr_user_id = ?,
                hr_name = ?,
                hr_decision_at = CURRENT_TIMESTAMP,
                hr_comments = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(decision, req.user.id, req.user.full_name_ar || req.user.full_name, String(comments || '').trim(), actId);
        } else {
          if (row.principal_status !== 'Pending') {
            const err = new Error('تم تسجيل قرار مدير المدرسة لهذا النشاط مسبقاً.');
            err.status = 409;
            throw err;
          }
          db.prepare(`
            UPDATE official_activity_permissions
            SET principal_status = ?,
                principal_user_id = ?,
                principal_name = ?,
                principal_decision_at = CURRENT_TIMESTAMP,
                principal_comments = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(decision, req.user.id, req.user.full_name_ar || req.user.full_name, String(comments || '').trim(), actId);
        }

        const updatedRow = db.prepare('SELECT * FROM official_activity_permissions WHERE id = ?').get(actId);

        if (decision === 'Rejected') {
          db.prepare("UPDATE official_activity_permissions SET status = 'Rejected', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(actId);

          const notifyTargets = new Set([
            updatedRow.created_by_user_id,
            updatedRow.employee_user_id,
            ...getActiveUserIdsByRoles(db, ['Student Affairs'])
          ]);
          for (const uid of notifyTargets) {
            createTargetedNotification(db, {
              recipientUserId: uid,
              entityType: 'activity_permission',
              entityId: actId,
              title: `Official Activity Rejected (${updatedRow.request_number})`,
              titleAr: `تم رفض إذن النشاط الرسمي (${updatedRow.request_number})`,
              message: `Activity "${updatedRow.activity_name}" was rejected at ${authorityStage} review stage.`,
              messageAr: `تم رفض نشاط "${updatedRow.activity_name}" في مرحلة مراجعة ${authorityStage === 'HR' ? 'شئون العاملين' : 'مدير المدرسة'}.`,
              type: 'activity_permission_rejected',
              metadata: {
                requestId: actId,
                requestNumber: updatedRow.request_number,
                requestType: 'activity_permission',
                requestingUser: updatedRow.employee_name,
                date: updatedRow.departure_date,
                time: updatedRow.departure_time,
                status: 'Rejected',
                availableActions: []
              }
            });
          }
          return { finalStatus: 'Rejected', row: updatedRow };
        }

        const bothApproved = updatedRow.hr_status === 'Approved' && updatedRow.principal_status === 'Approved';
        if (bothApproved) {
          db.prepare("UPDATE official_activity_permissions SET status = 'Approved', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(actId);

          // Notify responsible employee, Student Affairs, AND Security Team
          const notifyTargets = new Set([
            updatedRow.employee_user_id,
            updatedRow.created_by_user_id,
            ...getActiveUserIdsByRoles(db, ['Student Affairs', 'Security Team'])
          ]);

          for (const uid of notifyTargets) {
            createTargetedNotification(db, {
              recipientUserId: uid,
              entityType: 'activity_permission',
              entityId: actId,
              title: `Official Activity Approved: ${updatedRow.activity_name}`,
              titleAr: `اعتماد نهائي لإذن نشاط رسمي: ${updatedRow.activity_name}`,
              message: `${updatedRow.request_number}: Approved by HR & School Principal for ${updatedRow.employee_name} & ${updatedRow.student_count} students on ${updatedRow.departure_date} (${updatedRow.departure_time}).`,
              messageAr: `${updatedRow.request_number}: تم اعتماد رحلة/نشاط "${updatedRow.activity_name}" للمسؤول ${updatedRow.employee_name} مع (${updatedRow.student_count}) طلاب بتاريخ ${updatedRow.departure_date} الساعة ${updatedRow.departure_time}.`,
              type: 'activity_permission_approved',
              metadata: {
                requestId: actId,
                requestNumber: updatedRow.request_number,
                requestType: 'activity_permission',
                requestingUser: updatedRow.employee_name,
                date: updatedRow.departure_date,
                time: updatedRow.departure_time,
                studentCount: updatedRow.student_count,
                status: 'Approved',
                availableActions: []
              }
            });
          }

          return { finalStatus: 'Approved', row: updatedRow };
        }

        return { finalStatus: 'Pending', row: updatedRow };
      });

      logAudit(req.user.id, req.user.full_name, req.user.role, `${authorityStage}_ACTIVITY_${decision.toUpperCase()}`, 'ActivityPermission', actId, `${authorityStage} recorded ${decision} on ${outcome.row.request_number}`, req);

      res.json({
        success: true,
        status: outcome.finalStatus,
        message: outcome.finalStatus === 'Approved'
          ? 'تم اعتماد إذن النشاط الرسمي من الجهتين بنجاح وإخطار المعلم/المهندس وشئون الطلاب وأمن البوابة (دون خصم من الرصيد الشهري).'
          : outcome.finalStatus === 'Rejected'
          ? 'تم رفض إذن النشاط الرسمي وإيقاف مسار الموافقة.'
          : 'تم تسجيل موافقة مرحلتك، وبانتظار موافقة الجهة الثانية لإصدار الاعتماد النهائي.'
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });
}
