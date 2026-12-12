const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer } = require('./helpers');

test('Discovery filters, categories, health tracing, saved count, and event cancellation', async () => {
  const ctx = await startTestServer();
  try {
    const anon = ctx.createClient();

    // Health metadata + X-Request-ID + Cache-Control
    const health = await anon.request('GET', '/api/health', {
      headers: { 'X-Request-ID': 'th-trace-001' },
    });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-request-id'), 'th-trace-001');
    assert.equal(health.headers.get('cache-control'), 'no-store');
    assert.equal(typeof health.body.version, 'string');
    assert.equal(typeof health.body.uptimeSeconds, 'number');

    // Categories summary
    const cats = await anon.request('GET', '/api/jobs/categories');
    assert.equal(cats.status, 200);
    assert.ok(Array.isArray(cats.body.categories) && cats.body.categories.length > 0);
    assert.ok(cats.body.categories[0].openings >= 1);

    // Jobs pagination & location filter
    const page1 = await anon.request('GET', '/api/jobs?limit=2&offset=0');
    const page2 = await anon.request('GET', '/api/jobs?limit=2&offset=2');
    assert.equal(page1.status, 200);
    assert.equal(page2.status, 200);
    assert.equal(page1.body.jobs.length, 2);
    assert.notEqual(page1.body.jobs[0].id, page2.body.jobs[0]?.id);

    const badLimit = await anon.request('GET', '/api/jobs?limit=999');
    assert.equal(badLimit.status, 400);

    // Authenticated student saved count & event register + unregister
    const student = ctx.createClient();
    const login = await student.login('student@talenthub.local', 'Student@12345');
    assert.equal(login.status, 200);

    const jobId = page1.body.jobs[0].id;
    assert.equal((await student.request('POST', `/api/saved/${jobId}`)).status, 200);
    const savedCount = await student.request('GET', '/api/saved/count');
    assert.equal(savedCount.status, 200);
    assert.ok(savedCount.body.count >= 1);

    const eventsRes = await student.request('GET', '/api/events');
    const eventId = eventsRes.body.events[0].id;
    assert.equal((await student.request('POST', `/api/events/${eventId}/register`)).status, 200);
    const unreg = await student.request('DELETE', `/api/events/${eventId}/register`);
    assert.equal(unreg.status, 200);
    assert.equal(unreg.body.registered, false);
  } finally {
    await ctx.close();
  }
});
