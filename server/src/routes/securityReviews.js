const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { asyncRoute, parsePositiveInt } = require('../middleware/validate');

const router = express.Router();

const ALLOWED_SEVERITIES = new Set(['Critical', 'High', 'Medium', 'Low', 'Informational']);

router.get(
  '/security-reviews',
  requireAuth,
  allowRoles('admin'),
  asyncRoute(async (req, res) => {
    const severity = String(req.query.severity || '').trim();
    const clauses = [];
    const params = [];

    if (severity) {
      if (!ALLOWED_SEVERITIES.has(severity)) {
        return res.status(400).json({ error: 'Invalid severity filter.' });
      }
      clauses.push('severity = ?');
      params.push(severity);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')} ` : '';
    const [rows] = await db.execute(
      `SELECT id, finding, category, severity, code_location AS codeLocation, evidence, correction, verification, created_at AS createdAt
       FROM security_reviews
       ${whereSql}ORDER BY CASE severity
         WHEN 'Critical' THEN 1
         WHEN 'High' THEN 2
         WHEN 'Medium' THEN 3
         WHEN 'Low' THEN 4
         ELSE 5
       END, created_at DESC, id DESC`,
      params
    );
    res.json({ findings: rows });
  })
);

router.post(
  '/security-reviews',
  requireAuth,
  allowRoles('admin'),
  asyncRoute(async (req, res) => {
    const schema = z.object({
      finding: z.string().trim().min(3).max(200),
      category: z.string().trim().min(2).max(80),
      severity: z.enum(['Critical', 'High', 'Medium', 'Low', 'Informational']),
      codeLocation: z.string().trim().max(200).optional().default(''),
      evidence: z.string().trim().max(4000).optional().default(''),
      correction: z.string().trim().max(4000).optional().default(''),
      verification: z
        .enum(['Not tested', 'Pass', 'Fail', 'Not applicable'])
        .optional()
        .default('Not tested'),
    });

    const data = schema.parse(req.body);
    const [result] = await db.execute(
      'INSERT INTO security_reviews (finding, category, severity, code_location, evidence, correction, verification, reviewer_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        data.finding,
        data.category,
        data.severity,
        data.codeLocation || '',
        data.evidence || '',
        data.correction || '',
        data.verification || 'Not tested',
        req.user.id,
      ]
    );

    res.status(201).json({ id: result.insertId });
  })
);

router.patch(
  '/security-reviews/:id',
  requireAuth,
  allowRoles('admin'),
  asyncRoute(async (req, res) => {
    const findingId = parsePositiveInt(req.params.id, 'security review ID');
    const schema = z.object({
      verification: z.enum(['Not tested', 'Pass', 'Fail', 'Not applicable']).optional(),
      correction: z.string().trim().max(4000).optional(),
    });
    const data = schema.parse(req.body);
    if (data.verification === undefined && data.correction === undefined) {
      return res.status(400).json({ error: 'Provide verification or correction to update.' });
    }

    const [existing] = await db.execute(
      'SELECT id, verification, correction FROM security_reviews WHERE id = ? LIMIT 1',
      [findingId]
    );
    if (!existing.length) {
      return res.status(404).json({ error: 'Security review finding not found.' });
    }

    const nextVerification = data.verification ?? existing[0].verification;
    const nextCorrection = data.correction ?? existing[0].correction;
    await db.execute(
      'UPDATE security_reviews SET verification = ?, correction = ? WHERE id = ?',
      [nextVerification, nextCorrection, findingId]
    );
    return res.json({
      ok: true,
      id: findingId,
      verification: nextVerification,
      correction: nextCorrection,
    });
  })
);

module.exports = router;
