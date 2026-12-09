import crypto from 'node:crypto';
import { createTargetedNotification, getActiveUserIdsByRoles } from '../utils/notifications.js';
import { parseTimeToMinutes, formatMinutesHHMM } from '../utils/scheduleMatcher.js';

export const MONTHLY_MAX_PERMISSIONS = 3;
export const MONTHLY_MAX_MINUTES = 180;

export const EMPLOYEE_ELIGIBLE_ROLES = [
  'Teacher',
  'Class Teacher',
  'Class Engineers',
  'Student Affairs',
  'Social Worker',
  'Psychological Specialist',
  'Security Team',
  'Human Resources'
];

function validateDateYYYYMMDD(str) {
  const m = String(str || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function getCurrentCalendarMonth() {
  return new Date().toISOString().slice(0, 7);
}

export function getEmployeeMonthlyBalance(db, userId, calendarMonth = getCurrentCalendarMonth()) {
  const ledger = db.prepare(`
    SELECT used_permissions, used_minutes, updated_at
    FROM employee_monthly_balances
    WHERE employee_user_id = ? AND calendar_month = ?
  `).get(userId, calendarMonth);

  const usedPermissions = ledger ? ledger.used_permissions : 0;
  const usedMinutes = ledger ? ledger.used_minutes : 0;

  return {
    calendarMonth,
    maxPermissions: MONTHLY_MAX_PERMISSIONS,
    usedPermissions,
    remainingPermissions: Math.max(0, MONTHLY_MAX_PERMISSIONS - usedPermissions),
    maxMinutes: MONTHLY_MAX_MINUTES,
    usedMinutes,
    remainingMinutes: Math.max(0, MONTHLY_MAX_MINUTES - usedMinutes)
  };
}

export function registerEmployeePermissionRoutes(app, {
  db,
  authenticateToken,
  authorizeRoles,
  runInTransaction,
  logAudit
}) {
  // Employee: View my own monthly balance + requests
  app.get('/api/employee-permissions/my', authenticateToken, authorizeRoles(...EMPLOYEE_ELIGIBLE_ROLES, 'School Principal'), (req, res) => {
    const requestedMonth = String(req.query.month || '').trim();
    const calendarMonth = /^\d{4}-\d{2}$/.test(requestedMonth) ? requestedMonth : getCurrentCalendarMonth();

    const balance = getEmployeeMonthlyBalance(db, req.user.id, calendarMonth);
    const requests = db.prepare(`
      SELECT * FROM employee_permissions
      WHERE employee_user_id = ?
      ORDER BY request_date DESC, created_at DESC
    `).all(req.user.id);

    res.json({ balance, requests });
  });

  // Employee: Submit monthly permission request (No allowance deducted at submission)
  app.post('/api/employee-permissions', authenticateToken, authorizeRoles(...EMPLOYEE_ELIGIBLE_ROLES), (req, res) => {
    const {
      request_date,
      departure_time,
      expected_return_time,
      duration_minutes,
      reason,
      additional_notes
    } = req.body || {};

    if (!validateDateYYYYMMDD(request_date)) {
      return res.status(400).json({ error: 'يرجى تحديد تاريخ صحيح بصيغة YYYY-MM-DD.' });
    }

    const cleanDepartureRaw = String(departure_time || '').trim();
    const cleanReturnRaw = String(expected_return_time || '').trim();
    const cleanReason = String(reason || '').trim();
    const cleanNotes = String(additional_notes || '').trim();

    if (!cleanDepartureRaw || !cleanReturnRaw || !cleanReason) {
      return res.status(400).json({ error: 'وقت المغادرة، وقت العودة المتوقع، والسبب حقول إلزامية.' });
    }

    const depMin = parseTimeToMinutes(cleanDepartureRaw);
    const retMin = parseTimeToMinutes(cleanReturnRaw);
    if (depMin === null || retMin === null) {
      return res.status(400).json({ error: 'صيغة وقت المغادرة أو العودة المتوقعة غير صالحة (استخدم HH:MM).' });
    }
    if (retMin <= depMin) {
      return res.status(400).json({ error: 'يجب أن يكون وقت العودة المتوقع بعد وقت المغادرة في نفس اليوم.' });
    }

    const diffMinutes = retMin - depMin;
    const parsedMinutes = duration_minutes !== undefined && duration_minutes !== null && duration_minutes !== ''
      ? parseInt(duration_minutes, 10)
      : diffMinutes;

    if (!Number.isInteger(parsedMinutes) || parsedMinutes <= 0 || parsedMinutes > MONTHLY_MAX_MINUTES) {
      return res.status(400).json({ error: `المدة المطلوبة يجب أن تكون بين 1 و ${MONTHLY_MAX_MINUTES} دقيقة.` });
    }
    if (Math.abs(parsedMinutes - diffMinutes) > 15 && parsedMinutes > diffMinutes) {
      return res.status(400).json({ error: `المدة المدخلة (${parsedMinutes} دقيقة) تتجاوز الفارق الزمني بين المغادرة والعودة (${diffMinutes} دقيقة).` });
    }

    const cleanDeparture = formatMinutesHHMM(depMin);
    const cleanReturn = formatMinutesHHMM(retMin);

    const calendarMonth = String(request_date).trim().slice(0, 7);
    const reqId = `ep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    try {
      const created = runInTransaction(() => {
        const balance = getEmployeeMonthlyBalance(db, req.user.id, calendarMonth);

        if (balance.remainingPermissions < 1) {
          const err = new Error(`لقد استنفدت الحد الأقصى المسموح به (${MONTHLY_MAX_PERMISSIONS} أذونات) في شهر ${calendarMonth}.`);
          err.status = 409;
          throw err;
        }
        if (balance.remainingMinutes < parsedMinutes) {
          const err = new Error(`المدة المتبقية لك في شهر ${calendarMonth} هي ${balance.remainingMinutes} دقيقة فقط، ولا تكفي للطلب الحالي (${parsedMinutes} دقيقة).`);
          err.status = 409;
          throw err;
        }

        // Prevent duplicate concurrent identical request submission
        const duplicate = db.prepare(`
          SELECT id FROM employee_permissions
          WHERE employee_user_id = ?
            AND request_date = ?
            AND departure_time = ?
            AND status IN ('Pending HR', 'Pending Principal')
          LIMIT 1
        `).get(req.user.id, request_date, cleanDeparture);

        if (duplicate) {
          const err = new Error('يوجد طلب إذن مطابق قيد المراجعة لنفس التاريخ ووقت المغادرة بالفعل.');
          err.status = 409;
          throw err;
        }

        const seq = db.prepare('SELECT COUNT(*) as cnt FROM employee_permissions').get().cnt + 1;
        const reqNum = `EMP-PERM-${calendarMonth.slice(0, 4)}-${String(seq).padStart(4, '0')}`;

        db.prepare(`
          INSERT INTO employee_permissions (
            id, request_number, employee_user_id, employee_name, employee_name_ar, employee_role,
            request_date, calendar_month, departure_time, expected_return_time, duration_minutes,
            reason, additional_notes, status, hr_status, principal_status, balance_deducted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending HR', 'Pending', 'Pending', 0)
        `).run(
          reqId,
          reqNum,
          req.user.id,
          req.user.full_name,
          req.user.full_name_ar || req.user.full_name,
          req.user.role,
          request_date,
          calendarMonth,
          cleanDeparture,
          cleanReturn,
          parsedMinutes,
          cleanReason,
          cleanNotes
        );

        // Notify Human Resources (except self if HR submitted)
        const hrIds = getActiveUserIdsByRoles(db, ['Human Resources']).filter(uid => uid !== req.user.id);
        for (const hrId of hrIds) {
          createTargetedNotification(db, {
            recipientUserId: hrId,
            entityType: 'employee_permission',
            entityId: reqId,
            title: `Employee Permission Request: ${req.user.full_name}`,
            titleAr: `طلب إذن موظف جديد: ${req.user.full_name_ar || req.user.full_name}`,
            message: `${req.user.full_name} (${req.user.role}) requested ${parsedMinutes} minutes on ${request_date} (${cleanDeparture} - ${cleanReturn}).`,
            messageAr: `طلب ${req.user.full_name_ar || req.user.full_name} إذن خروج لمدة ${parsedMinutes} دقيقة بتاريخ ${request_date} (${cleanDeparture}).`,
            type: 'employee_permission_submitted',
            metadata: {
              requestId: reqId,
              requestNumber: reqNum,
              requestType: 'employee_permission',
              requestingUser: req.user.full_name_ar || req.user.full_name,
              date: request_date,
              time: cleanDeparture,
              durationMinutes: parsedMinutes,
              status: 'Pending HR',
              availableActions: ['hr_approve', 'hr_reject']
            }
          });
        }

        return { id: reqId, request_number: reqNum, calendar_month: calendarMonth };
      });

      logAudit(req.user.id, req.user.full_name, req.user.role, 'SUBMIT_EMPLOYEE_PERMISSION', 'EmployeePermission', reqId, `Submitted ${created.request_number} (${parsedMinutes} min) for ${request_date}`, req);

      res.status(201).json({
        success: true,
        message: 'تم إرسال طلب الإذن بنجاح وإحالته إلى شئون العاملين للمراجعة.',
        request: created
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  // HR / Principal / Super Admin: List all employee permission requests
  app.get('/api/employee-permissions', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Human Resources'), (req, res) => {
    const { status, month, employee_user_id } = req.query;
    let sql = `SELECT * FROM employee_permissions WHERE 1=1`;
    const params = [];

    if (status && status !== 'all') {
      sql += ` AND status = ?`;
      params.push(status);
    }
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      sql += ` AND calendar_month = ?`;
      params.push(month);
    }
    if (employee_user_id) {
      sql += ` AND employee_user_id = ?`;
      params.push(employee_user_id);
    }

    sql += ` ORDER BY created_at DESC`;
    const requests = db.prepare(sql).all(...params);
    res.json(requests);
  });

  // HR / Principal / Super Admin: View monthly permission balances for all employees
  app.get('/api/employee-permissions/balances', authenticateToken, authorizeRoles('Super Admin', 'School Principal', 'Human Resources'), (req, res) => {
    const requestedMonth = String(req.query.month || '').trim();
    const calendarMonth = /^\d{4}-\d{2}$/.test(requestedMonth) ? requestedMonth : getCurrentCalendarMonth();
    const ph = EMPLOYEE_ELIGIBLE_ROLES.map(() => '?').join(',');

    const employees = db.prepare(`
      SELECT
        u.id, u.username, u.full_name, u.full_name_ar, u.email, u.role, u.department, u.account_status,
        COALESCE(b.used_permissions, 0) AS used_permissions,
        COALESCE(b.used_minutes, 0) AS used_minutes
      FROM users u
      LEFT JOIN employee_monthly_balances b
        ON b.employee_user_id = u.id AND b.calendar_month = ?
      WHERE u.role IN (${ph})
        AND (u.account_status IS NULL OR u.account_status = 'active')
      ORDER BY u.role ASC, u.full_name ASC
    `).all(calendarMonth, ...EMPLOYEE_ELIGIBLE_ROLES).map(row => ({
      ...row,
      calendarMonth,
      maxPermissions: MONTHLY_MAX_PERMISSIONS,
      remainingPermissions: Math.max(0, MONTHLY_MAX_PERMISSIONS - row.used_permissions),
      maxMinutes: MONTHLY_MAX_MINUTES,
      remainingMinutes: Math.max(0, MONTHLY_MAX_MINUTES - row.used_minutes)
    }));

    res.json({ calendarMonth, employees });
  });

  // HR Review Stage (Does NOT deduct allowance upon HR approval)
  app.post('/api/employee-permissions/:id/hr-decide', authenticateToken, authorizeRoles('Human Resources', 'Super Admin'), (req, res) => {
    const reqId = req.params.id;
    const { decision, comments } = req.body || {};

    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ error: 'القرار يجب أن يكون Approved أو Rejected.' });
    }

    try {
      const updated = runInTransaction(() => {
        const row = db.prepare('SELECT * FROM employee_permissions WHERE id = ?').get(reqId);
        if (!row) {
          const err = new Error('طلب الإذن غير موجود.');
          err.status = 404;
          throw err;
        }
        if (row.employee_user_id === req.user.id) {
          const err = new Error('غير مصرح للموظف باعتماد أو مراجعة طلبه الشخصي.');
          err.status = 403;
          throw err;
        }
        if (row.status !== 'Pending HR' || row.hr_status !== 'Pending') {
          const err = new Error(`لا يمكن مراجعة الطلب من شئون العاملين في حالته الحالية (${row.status}).`);
          err.status = 409;
          throw err;
        }

        const nextStatus = decision === 'Approved' ? 'Pending Principal' : 'Rejected';
        db.prepare(`
          UPDATE employee_permissions
          SET status = ?,
              hr_status = ?,
              hr_user_id = ?,
              hr_name = ?,
              hr_decision_at = CURRENT_TIMESTAMP,
              hr_comments = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(nextStatus, decision, req.user.id, req.user.full_name_ar || req.user.full_name, String(comments || '').trim(), reqId);

        if (decision === 'Rejected') {
          createTargetedNotification(db, {
            recipientUserId: row.employee_user_id,
            entityType: 'employee_permission',
            entityId: reqId,
            title: `Permission Request Rejected by HR (${row.request_number})`,
            titleAr: `تم رفض طلب الإذن من شئون العاملين (${row.request_number})`,
            message: `Your permission request on ${row.request_date} was rejected by HR.${comments ? ' Reason: ' + comments : ''}`,
            messageAr: `تم رفض طلب إذنك بتاريخ ${row.request_date} بواسطة شئون العاملين.${comments ? ' السبب: ' + comments : ''}`,
            type: 'employee_permission_rejected_hr',
            metadata: {
              requestId: reqId,
              requestNumber: row.request_number,
              requestType: 'employee_permission',
              requestingUser: row.employee_name_ar || row.employee_name,
              date: row.request_date,
              time: row.departure_time,
              status: 'Rejected',
              availableActions: []
            }
          });
        } else {
          // Approved by HR -> forward notification to School Principal (still NO balance deduction)
          const principalIds = getActiveUserIdsByRoles(db, ['School Principal']).filter(uid => uid !== row.employee_user_id);
          for (const pid of principalIds) {
            createTargetedNotification(db, {
              recipientUserId: pid,
              entityType: 'employee_permission',
              entityId: reqId,
              title: `HR-Approved Employee Request Awaiting Principal (${row.request_number})`,
              titleAr: `طلب إذن موظف محوّل للاعتماد النهائي (${row.request_number})`,
              message: `${row.employee_name} (${row.duration_minutes} min on ${row.request_date}) was approved by HR and awaits School Principal review.`,
              messageAr: `تمت موافقة شئون العاملين على طلب ${row.employee_name_ar || row.employee_name} (${row.duration_minutes} دقيقة بتاريخ ${row.request_date}) وبانتظار قرار مدير المدرسة.`,
              type: 'employee_permission_pending_principal',
              metadata: {
                requestId: reqId,
                requestNumber: row.request_number,
                requestType: 'employee_permission',
                requestingUser: row.employee_name_ar || row.employee_name,
                date: row.request_date,
                time: row.departure_time,
                durationMinutes: row.duration_minutes,
                status: 'Pending Principal',
                availableActions: ['principal_approve', 'principal_reject']
              }
            });
          }
        }

        return { nextStatus, row };
      });

      logAudit(req.user.id, req.user.full_name, req.user.role, decision === 'Approved' ? 'HR_APPROVE_EMP_PERMISSION' : 'HR_REJECT_EMP_PERMISSION', 'EmployeePermission', reqId, `HR recorded ${decision} on ${updated.row.request_number}`, req);

      res.json({
        success: true,
        status: updated.nextStatus,
        message: decision === 'Approved'
          ? 'تمت موافقة شئون العاملين وإحالة الطلب لمدير المدرسة للاعتماد النهائي (دون خصم الرصيد بعد).'
          : 'تم رفض طلب الإذن وإخطار الموظف.'
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  // School Principal Final Approval Stage (Atomic concurrency-safe monthly deduction)
  app.post('/api/employee-permissions/:id/principal-decide', authenticateToken, authorizeRoles('School Principal', 'Super Admin'), (req, res) => {
    const reqId = req.params.id;
    const { decision, comments } = req.body || {};

    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ error: 'القرار يجب أن يكون Approved أو Rejected.' });
    }

    try {
      const result = runInTransaction(() => {
        const row = db.prepare('SELECT * FROM employee_permissions WHERE id = ?').get(reqId);
        if (!row) {
          const err = new Error('طلب الإذن غير موجود.');
          err.status = 404;
          throw err;
        }
        if (row.employee_user_id === req.user.id) {
          const err = new Error('غير مصرح باعتماد طلبك الشخصي.');
          err.status = 403;
          throw err;
        }
        if (row.status !== 'Pending Principal' || row.hr_status !== 'Approved' || row.principal_status !== 'Pending') {
          const err = new Error(`لا يمكن اعتماد الطلب نهائياً في حالته الحالية (${row.status}).`);
          err.status = 409;
          throw err;
        }
        if (row.balance_deducted !== 0) {
          const err = new Error('تم خصم الرصيد لهذا الطلب مسبقاً.');
          err.status = 409;
          throw err;
        }

        if (decision === 'Rejected') {
          db.prepare(`
            UPDATE employee_permissions
            SET status = 'Rejected',
                principal_status = 'Rejected',
                principal_user_id = ?,
                principal_name = ?,
                principal_decision_at = CURRENT_TIMESTAMP,
                principal_comments = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(req.user.id, req.user.full_name_ar || req.user.full_name, String(comments || '').trim(), reqId);

          createTargetedNotification(db, {
            recipientUserId: row.employee_user_id,
            entityType: 'employee_permission',
            entityId: reqId,
            title: `Permission Request Rejected by Principal (${row.request_number})`,
            titleAr: `تم رفض طلب الإذن من مدير المدرسة (${row.request_number})`,
            message: `Your permission request on ${row.request_date} was rejected by the School Principal.`,
            messageAr: `تم رفض طلب إذنك بتاريخ ${row.request_date} بواسطة مدير المدرسة.`,
            type: 'employee_permission_rejected_principal',
            metadata: {
              requestId: reqId,
              requestNumber: row.request_number,
              requestType: 'employee_permission',
              requestingUser: row.employee_name_ar || row.employee_name,
              date: row.request_date,
              time: row.departure_time,
              status: 'Rejected',
              availableActions: []
            }
          });

          return { finalStatus: 'Rejected', row };
        }

        // Approved by School Principal -> Enforce 3 permissions & 180 minutes atomically inside BEGIN IMMEDIATE lock
        db.prepare(`
          INSERT OR IGNORE INTO employee_monthly_balances (id, employee_user_id, calendar_month, used_permissions, used_minutes)
          VALUES (?, ?, ?, 0, 0)
        `).run(`bal_${row.employee_user_id}_${row.calendar_month}`, row.employee_user_id, row.calendar_month);

        const currentBal = db.prepare(`
          SELECT * FROM employee_monthly_balances
          WHERE employee_user_id = ? AND calendar_month = ?
        `).get(row.employee_user_id, row.calendar_month);

        if (currentBal.used_permissions + 1 > MONTHLY_MAX_PERMISSIONS) {
          const err = new Error(`تجاوز الحد الشهري: الموظف استهلك بالفعل ${currentBal.used_permissions}/${MONTHLY_MAX_PERMISSIONS} أذونات في شهر ${row.calendar_month}.`);
          err.status = 409;
          throw err;
        }
        if (currentBal.used_minutes + row.duration_minutes > MONTHLY_MAX_MINUTES) {
          const err = new Error(`تجاوز الدقائق الشهرية: المتبقي ${MONTHLY_MAX_MINUTES - currentBal.used_minutes} دقيقة فقط في شهر ${row.calendar_month}.`);
          err.status = 409;
          throw err;
        }

        db.prepare(`
          UPDATE employee_monthly_balances
          SET used_permissions = used_permissions + 1,
              used_minutes = used_minutes + ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE employee_user_id = ? AND calendar_month = ?
        `).run(row.duration_minutes, row.employee_user_id, row.calendar_month);

        const updatePerm = db.prepare(`
          UPDATE employee_permissions
          SET status = 'Approved',
              principal_status = 'Approved',
              principal_user_id = ?,
              principal_name = ?,
              principal_decision_at = CURRENT_TIMESTAMP,
              principal_comments = ?,
              balance_deducted = 1,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND balance_deducted = 0
        `).run(req.user.id, req.user.full_name_ar || req.user.full_name, String(comments || '').trim(), reqId);

        if (updatePerm.changes !== 1) {
          const err = new Error('تعذر تحديث الرصيد بسبب تزامن عملية أخرى.');
          err.status = 409;
          throw err;
        }

        // Notify Employee + Security Team
        createTargetedNotification(db, {
          recipientUserId: row.employee_user_id,
          entityType: 'employee_permission',
          entityId: reqId,
          title: `Employee Exit Permission Approved (${row.request_number})`,
          titleAr: `تم اعتماد إذن الخروج الخاص بك نهائياً (${row.request_number})`,
          message: `Approved by HR and School Principal for ${row.request_date} (${row.departure_time} - ${row.expected_return_time}, ${row.duration_minutes} min).`,
          messageAr: `تمت الموافقة النهائية على إذنك بتاريخ ${row.request_date} من ${row.departure_time} إلى ${row.expected_return_time} (${row.duration_minutes} دقيقة).`,
          type: 'employee_permission_approved',
          metadata: {
            requestId: reqId,
            requestNumber: row.request_number,
            requestType: 'employee_permission',
            requestingUser: row.employee_name_ar || row.employee_name,
            date: row.request_date,
            time: row.departure_time,
            durationMinutes: row.duration_minutes,
            status: 'Approved',
            availableActions: ['cancel']
          }
        });

        const secIds = getActiveUserIdsByRoles(db, ['Security Team']);
        for (const secId of secIds) {
          createTargetedNotification(db, {
            recipientUserId: secId,
            entityType: 'employee_permission',
            entityId: reqId,
            title: `Approved Employee Departure: ${row.employee_name}`,
            titleAr: `إذن خروج موظف معتمد: ${row.employee_name_ar || row.employee_name}`,
            message: `${row.employee_name} (${row.employee_role}) authorized to exit on ${row.request_date} at ${row.departure_time} (${row.duration_minutes} min).`,
            messageAr: `مصرح بخروج ${row.employee_name_ar || row.employee_name} بتاريخ ${row.request_date} الساعة ${row.departure_time} لمدة ${row.duration_minutes} دقيقة.`,
            type: 'employee_permission_approved_security',
            metadata: {
              requestId: reqId,
              requestNumber: row.request_number,
              requestType: 'employee_permission',
              requestingUser: row.employee_name_ar || row.employee_name,
              date: row.request_date,
              time: row.departure_time,
              status: 'Approved',
              availableActions: []
            }
          });
        }

        return { finalStatus: 'Approved', row };
      });

      logAudit(req.user.id, req.user.full_name, req.user.role, decision === 'Approved' ? 'PRINCIPAL_APPROVE_EMP_PERMISSION' : 'PRINCIPAL_REJECT_EMP_PERMISSION', 'EmployeePermission', reqId, `School Principal recorded ${decision} on ${result.row.request_number}`, req);

      res.json({
        success: true,
        status: result.finalStatus,
        message: decision === 'Approved'
          ? 'تم اعتماد الإذن نهائياً وخصم الرصيد الشهري وإخطار الموظف وأمن البوابة.'
          : 'تم رفض طلب الإذن.'
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  // Formal Cancellation (Restores monthly allowance if already approved & deducted)
  app.post('/api/employee-permissions/:id/cancel', authenticateToken, authorizeRoles(...EMPLOYEE_ELIGIBLE_ROLES, 'School Principal', 'Super Admin'), (req, res) => {
    const reqId = req.params.id;
    const reason = String(req.body?.reason || '').trim() || 'تم الإلغاء الرسمي';

    try {
      const outcome = runInTransaction(() => {
        const row = db.prepare('SELECT * FROM employee_permissions WHERE id = ?').get(reqId);
        if (!row) {
          const err = new Error('طلب الإذن غير موجود.');
          err.status = 404;
          throw err;
        }

        const isOwner = row.employee_user_id === req.user.id;
        const isPrivilegeCanceller = ['Human Resources', 'School Principal', 'Super Admin'].includes(req.user.role);
        if (!isOwner && !isPrivilegeCanceller) {
          const err = new Error('غير مصرح لك بإلغاء هذا الطلب.');
          err.status = 403;
          throw err;
        }

        if (row.status === 'Cancelled' || row.status === 'Rejected') {
          const err = new Error(`لا يمكن إلغاء طلب في حالة (${row.status}).`);
          err.status = 400;
          throw err;
        }

        const wasApproved = row.status === 'Approved' && row.balance_deducted === 1;
        if (wasApproved) {
          db.prepare(`
            UPDATE employee_monthly_balances
            SET used_permissions = MAX(0, used_permissions - 1),
                used_minutes = MAX(0, used_minutes - ?),
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_user_id = ? AND calendar_month = ?
          `).run(row.duration_minutes, row.employee_user_id, row.calendar_month);
        }

        db.prepare(`
          UPDATE employee_permissions
          SET status = 'Cancelled',
              balance_deducted = 0,
              cancelled_by_user_id = ?,
              cancelled_at = CURRENT_TIMESTAMP,
              cancel_reason = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(req.user.id, reason, reqId);

        if (wasApproved) {
          const notifyIds = new Set([
            row.employee_user_id,
            ...getActiveUserIdsByRoles(db, ['Human Resources', 'School Principal', 'Security Team'])
          ]);
          notifyIds.delete(req.user.id);
          for (const uid of notifyIds) {
            createTargetedNotification(db, {
              recipientUserId: uid,
              entityType: 'employee_permission',
              entityId: reqId,
              title: `Approved Permission Cancelled (${row.request_number})`,
              titleAr: `تم إلغاء إذن معتمد واسترداد الرصيد (${row.request_number})`,
              message: `Permission ${row.request_number} for ${row.employee_name} on ${row.request_date} was cancelled and monthly allowance restored.`,
              messageAr: `تم إلغاء الإذن ${row.request_number} الخاص بـ ${row.employee_name_ar || row.employee_name} واسترداد الرصيد.`,
              type: 'employee_permission_cancelled',
              metadata: {
                requestId: reqId,
                requestNumber: row.request_number,
                requestType: 'employee_permission',
                requestingUser: row.employee_name_ar || row.employee_name,
                date: row.request_date,
                time: row.departure_time,
                status: 'Cancelled',
                availableActions: []
              }
            });
          }
        }

        return { wasApproved, row };
      });

      logAudit(req.user.id, req.user.full_name, req.user.role, 'CANCEL_EMPLOYEE_PERMISSION', 'EmployeePermission', reqId, `Cancelled ${outcome.row.request_number} (restoredBalance: ${outcome.wasApproved})`, req);

      res.json({
        success: true,
        restoredBalance: outcome.wasApproved,
        message: outcome.wasApproved
          ? 'تم إلغاء الإذن المعتمد واستعادة الرصيد إلى حساب الموظف بنجاح.'
          : 'تم إلغاء طلب الإذن المعلق بنجاح.'
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });
}
