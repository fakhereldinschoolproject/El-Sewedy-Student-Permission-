import crypto from 'node:crypto';

/**
 * Insert a database notification safely with duplicate protection across
 * student permissions, employee monthly permissions, and official activity permissions.
 */
export function createTargetedNotification(db, {
  recipientUserId,
  entityType = 'student_permission',
  entityId,
  studentPermissionRequestId = null,
  title,
  titleAr,
  message,
  messageAr,
  type,
  metadata = {}
}) {
  if (!recipientUserId || !entityId || !type) return null;

  // Prevent duplicate notification with same recipient, entity, and event type
  const existing = db.prepare(`
    SELECT id FROM notifications
    WHERE recipient_user_id = ?
      AND entity_type = ?
      AND entity_id = ?
      AND type = ?
    LIMIT 1
  `).get(recipientUserId, entityType, entityId, type);

  if (existing) {
    return existing.id;
  }

  const notifId = `notif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const fullMeta = JSON.stringify({
    entityType,
    entityId,
    ...metadata
  });

  db.prepare(`
    INSERT INTO notifications (
      id, recipient_user_id, request_id, entity_type, entity_id,
      title, title_ar, message, message_ar, type, metadata
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    notifId,
    recipientUserId,
    entityType === 'student_permission' ? (studentPermissionRequestId || entityId) : null,
    entityType,
    entityId,
    title,
    titleAr,
    message,
    messageAr,
    type,
    fullMeta
  );

  return notifId;
}

export function getActiveUserIdsByRoles(db, roles = []) {
  if (!Array.isArray(roles) || roles.length === 0) return [];
  const ph = roles.map(() => '?').join(',');
  return db.prepare(`
    SELECT id FROM users
    WHERE role IN (${ph})
      AND (account_status IS NULL OR account_status = 'active')
  `).all(...roles).map(r => r.id);
}
