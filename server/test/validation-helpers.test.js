const test = require('node:test');
const assert = require('node:assert/strict');

const { parsePagination, parseSkills, HttpError } = require('../src/middleware/validate');
const { getConfig } = require('../src/config');

test('parsePagination uses defaults and validates upper/lower bounds', () => {
  assert.deepEqual(parsePagination({}), { limit: 100, offset: 0 });
  assert.deepEqual(parsePagination({ limit: '25', offset: '50' }), { limit: 25, offset: 50 });

  assert.throws(() => parsePagination({ limit: '0' }), HttpError);
  assert.throws(() => parsePagination({ limit: '500' }), HttpError);
  assert.throws(() => parsePagination({ offset: '-1' }), HttpError);
  assert.throws(() => parsePagination({ limit: 'abc' }), HttpError);
});

test('parseSkills deduplicates case-insensitively across array, JSON, and CSV inputs', () => {
  assert.deepEqual(parseSkills(['React', 'react', ' Node.js ', '']), ['React', 'Node.js']);
  assert.deepEqual(parseSkills('["SQL", "sql", "Python"]'), ['SQL', 'Python']);
  assert.deepEqual(parseSkills('Java, java, Spring'), ['Java', 'Spring']);
});

test('getConfig rejects wildcard CLIENT_ORIGIN and invalid PORT', () => {
  const prevSecret = process.env.JWT_SECRET;
  const prevOrigin = process.env.CLIENT_ORIGIN;
  const prevPort = process.env.PORT;

  try {
    process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef';
    process.env.CLIENT_ORIGIN = '*';
    process.env.PORT = '4000';
    assert.throws(() => getConfig(), /Wildcard/);

    process.env.CLIENT_ORIGIN = 'http://localhost:4000';
    process.env.PORT = '99999';
    assert.throws(() => getConfig(), /Invalid PORT/);
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    if (prevOrigin === undefined) delete process.env.CLIENT_ORIGIN;
    else process.env.CLIENT_ORIGIN = prevOrigin;
    if (prevPort === undefined) delete process.env.PORT;
    else process.env.PORT = prevPort;
  }
});
