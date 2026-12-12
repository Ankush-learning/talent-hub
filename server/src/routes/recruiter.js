const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { asyncRoute, parsePositiveInt } = require('../middleware/validate');

const router = express.Router();

const TERMINAL_STATUSES = new Set(['Selected', 'Rejected']);

router.get(
  '/recruiter/jobs',
  requireAuth,
  allowRoles('recruiter', 'admin'),
  asyncRoute(async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const sql =
      'SELECT j.id, j.title, j.company, j.location, j.salary, j.job_type AS type, j.category, j.is_active AS isActive, j.created_at AS createdAt, ' +
      '(SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicantCount ' +
      'FROM jobs j ' +
      (isAdmin ? '' : 'WHERE j.created_by = ? ') +
      'ORDER BY j.created_at DESC, j.id DESC LIMIT 100';

    const [rows] = await db.execute(sql, isAdmin ? [] : [req.user.id]);
    res.json({
      jobs: rows.map((row) => ({
        ...row,
        isActive: Boolean(row.isActive),
        applicantCount: Number(row.applicantCount || 0),
      })),
    });
  })
);

router.patch(
  '/recruiter/jobs/:id',
  requireAuth,
  allowRoles('recruiter', 'admin'),
  asyncRoute(async (req, res) => {
    const jobId = parsePositiveInt(req.params.id, 'job ID');
    const data = z.object({ isActive: z.boolean() }).parse(req.body);

    const [rows] = await db.execute(
      'SELECT id, created_by FROM jobs WHERE id = ? LIMIT 1',
      [jobId]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (req.user.role !== 'admin' && String(rows[0].created_by) !== String(req.user.id)) {
      return res.status(403).json({ error: 'You can only manage jobs created by your account.' });
    }

    await db.execute('UPDATE jobs SET is_active = ? WHERE id = ?', [data.isActive ? 1 : 0, jobId]);
    return res.json({ ok: true, isActive: data.isActive });
  })
);

router.get(
  '/recruiter/candidates',
  requireAuth,
  allowRoles('recruiter', 'admin'),
  asyncRoute(async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const statusFilter = String(req.query.status || '').trim();
    const clauses = [];
    const params = [];

    if (!isAdmin) {
      clauses.push('j.created_by = ?');
      params.push(req.user.id);
    }
    if (statusFilter) {
      clauses.push('a.status = ?');
      params.push(statusFilter);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')} ` : '';
    // Data minimization (V3): return only recruitment-relevant fields (no password_hash, about, or unrelated PII).
    const sql =
      'SELECT a.id, a.status, a.created_at AS appliedAt, u.name, u.email, j.title AS jobTitle, j.company ' +
      'FROM applications a ' +
      'JOIN users u ON u.id = a.user_id ' +
      'JOIN jobs j ON j.id = a.job_id ' +
      whereSql +
      'ORDER BY a.created_at DESC, a.id DESC LIMIT 100';

    const [rows] = await db.execute(sql, params);
    res.json({ candidates: rows });
  })
);

router.get(
  '/recruiter/stats',
  requireAuth,
  allowRoles('recruiter', 'admin'),
  asyncRoute(async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const jobParams = isAdmin ? [] : [req.user.id];
    const jobWhere = isAdmin ? '' : 'WHERE created_by = ? ';
    const [jobRows] = await db.execute(
      `SELECT COUNT(*) AS totalJobs, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeJobs FROM jobs ${jobWhere}`,
      jobParams
    );

    const appWhere = isAdmin ? '' : 'WHERE j.created_by = ? ';
    const [appRows] = await db.execute(
      `SELECT a.status, COUNT(*) AS total FROM applications a JOIN jobs j ON j.id = a.job_id ${appWhere}GROUP BY a.status`,
      jobParams
    );

    const candidatesByStatus = {};
    let totalApplicants = 0;
    for (const row of appRows) {
      const count = Number(row.total || 0);
      candidatesByStatus[row.status] = count;
      totalApplicants += count;
    }

    res.json({
      stats: {
        totalJobs: Number(jobRows[0]?.totalJobs || 0),
        activeJobs: Number(jobRows[0]?.activeJobs || 0),
        totalApplicants,
        candidatesByStatus,
      },
    });
  })
);

router.patch(
  '/recruiter/applications/:id',
  requireAuth,
  allowRoles('recruiter', 'admin'),
  asyncRoute(async (req, res) => {
    const applicationId = parsePositiveInt(req.params.id, 'application ID');
    const data = z
      .object({
        status: z.enum(['Screening', 'Technical Round', 'Selected', 'Rejected']),
      })
      .parse(req.body);

    const [rows] = await db.execute(
      'SELECT a.id, a.user_id, a.status, j.created_by, j.title, j.company FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.id = ? LIMIT 1',
      [applicationId]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    const appRow = rows[0];
    if (req.user.role !== 'admin' && String(appRow.created_by) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Application is not managed by your account.' });
    }

    if (req.user.role !== 'admin' && TERMINAL_STATUSES.has(appRow.status)) {
      return res.status(409).json({
        error: `Cannot change application status after it has been finalized as "${appRow.status}".`,
      });
    }

    await db.execute('UPDATE applications SET status = ? WHERE id = ?', [
      data.status,
      applicationId,
    ]);

    await db.execute(
      'INSERT INTO notifications (user_id, title, body) VALUES (?, ?, ?)',
      [
        appRow.user_id,
        'Application update',
        `Your application for ${appRow.title} at ${appRow.company} moved to ${data.status}.`,
      ]
    );

    return res.json({ ok: true, status: data.status });
  })
);

module.exports = router;
