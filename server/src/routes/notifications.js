const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { asyncRoute, parsePositiveInt } = require('../middleware/validate');

const router = express.Router();

router.get(
  '/notifications',
  requireAuth,
  asyncRoute(async (req, res) => {
    const unreadOnly = String(req.query.unreadOnly || '').trim().toLowerCase() === 'true';
    const sql = unreadOnly
      ? 'SELECT id, title, body, read_at AS readAt, created_at AS createdAt FROM notifications WHERE user_id = ? AND read_at IS NULL ORDER BY created_at DESC, id DESC LIMIT 100'
      : 'SELECT id, title, body, read_at AS readAt, created_at AS createdAt FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 100';
    const [rows] = await db.execute(sql, [req.user.id]);
    const unreadCount = rows.filter((item) => !item.readAt).length;
    res.json({ notifications: rows, unreadCount });
  })
);

router.post(
  '/notifications/read-all',
  requireAuth,
  asyncRoute(async (req, res) => {
    await db.execute(
      'UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP) WHERE user_id = ?',
      [req.user.id]
    );
    res.json({ ok: true });
  })
);

router.patch(
  '/notifications/:id/read',
  requireAuth,
  asyncRoute(async (req, res) => {
    const notificationId = parsePositiveInt(req.params.id, 'notification ID');
    const [rows] = await db.execute(
      'SELECT id, user_id FROM notifications WHERE id = ? LIMIT 1',
      [notificationId]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    if (String(rows[0].user_id) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    await db.execute(
      'UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP) WHERE id = ? AND user_id = ?',
      [notificationId, req.user.id]
    );
    return res.json({ ok: true, id: notificationId });
  })
);

module.exports = router;
