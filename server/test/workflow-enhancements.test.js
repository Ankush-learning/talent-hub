const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer } = require('./helpers');

test('Application summary, notification read, message direction, profile completeness, recruiter stats, and review PATCH', async () => {
  const ctx = await startTestServer();
  try {
    const student = ctx.createClient();
    assert.equal((await student.login('student@talenthub.local', 'Student@12345')).status, 200);

    // Profile completeness
    const prof = await student.request('GET', '/api/profile');
    assert.equal(prof.status, 200);
    assert.equal(typeof prof.body.profile.completenessPercent, 'number');
    assert.ok(prof.body.profile.completenessPercent >= 0 && prof.body.profile.completenessPercent <= 100);

    // Application summary
    const summary = await student.request('GET', '/api/applications/summary');
    assert.equal(summary.status, 200);
    assert.ok(summary.body.total >= 1);
    assert.equal(typeof summary.body.byStatus, 'object');

    // Send message & verify direction filter
    const msgSend = await student.request('POST', '/api/messages', {
      body: { recipientEmail: 'recruiter@talenthub.local', body: 'Checking role timeline.' },
    });
    assert.equal(msgSend.status, 201);
    const sentOnly = await student.request('GET', '/api/messages?direction=sent');
    assert.equal(sentOnly.status, 200);
    assert.ok(sentOnly.body.messages.every((m) => m.direction === 'sent'));

    // Recruiter stats + single notification mark-read
    const recruiter = ctx.createClient();
    assert.equal((await recruiter.login('recruiter@talenthub.local', 'Recruiter@12345')).status, 200);

    const stats = await recruiter.request('GET', '/api/recruiter/stats');
    assert.equal(stats.status, 200);
    assert.ok(stats.body.stats.totalJobs >= 1);

    const unreadBefore = await recruiter.request('GET', '/api/notifications?unreadOnly=true');
    assert.equal(unreadBefore.status, 200);
    assert.ok(unreadBefore.body.notifications.length >= 1);
    const notifId = unreadBefore.body.notifications[0].id;

    // Student cannot mark recruiter's notification read (IDOR check -> 403)
    const idorNotif = await student.request('PATCH', `/api/notifications/${notifId}/read`);
    assert.equal(idorNotif.status, 403);

    // Owner can mark single notification read
    const markOne = await recruiter.request('PATCH', `/api/notifications/${notifId}/read`);
    assert.equal(markOne.status, 200);
    assert.equal(markOne.body.ok, true);

    // Admin security review filter & PATCH verification update
    const admin = ctx.createClient();
    assert.equal((await admin.login('admin@talenthub.local', 'Admin@12345!')).status, 200);

    const created = await admin.request('POST', '/api/security-reviews', {
      body: {
        finding: 'Test verification workflow finding',
        category: 'Access Control',
        severity: 'Medium',
        codeLocation: 'server/src/routes/notifications.js',
        evidence: 'Automated test finding',
        correction: 'Owner check verified',
        verification: 'Not tested',
      },
    });
    assert.equal(created.status, 201);

    const medOnly = await admin.request('GET', '/api/security-reviews?severity=Medium');
    assert.equal(medOnly.status, 200);
    assert.ok(medOnly.body.findings.every((f) => f.severity === 'Medium'));

    const patched = await admin.request('PATCH', `/api/security-reviews/${created.body.id}`, {
      body: { verification: 'Pass' },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.verification, 'Pass');
  } finally {
    await ctx.close();
  }
});
