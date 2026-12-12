#!/usr/bin/env node
/**
 * Smoke test for RAMSport API security controls.
 * Runs against an already-running local instance (no server is started).
 *
 * Usage:
 *   node scripts/verify-api-security.mjs
 *   RAMSPORT_BASE_URL=http://localhost:3000 node scripts/verify-api-security.mjs
 */
import assert from 'node:assert/strict';

const BASE_URL = (process.env.RAMSPORT_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const ORIGIN = new URL(BASE_URL).origin;

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    const message = error instanceof Error ? error.message : String(error);
    console.log(`FAIL ${name}: ${message}`);
  }
}

function fetchWithTimeout(url, options = {}) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
}

function header(headers, name) {
  return headers.get(name);
}

async function main() {
  console.log(`Target: ${BASE_URL}`);

  // Quick reachability probe so failures are reported clearly.
  try {
    await fetchWithTimeout(`${BASE_URL}/api/health`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(`FAIL server reachable: ${message}`);
    console.log('0 passed, 1 failed');
    process.exitCode = 1;
    return;
  }

  await check('GET /api/health returns 200 with ok:true', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200, `expected status 200, got ${res.status}`);
    const body = await res.json();
    assert.equal(body?.ok, true, 'expected JSON body.ok === true');
  });

  await check('GET /api/auth/session without cookie returns 401', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/api/auth/session`);
    assert.equal(res.status, 401, `expected status 401, got ${res.status}`);
  });

  await check('GET /api/files without cookie returns 401', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/api/files`);
    assert.equal(res.status, 401, `expected status 401, got ${res.status}`);
  });

  await check('GET /api/admin/users without cookie returns 401', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/api/admin/users`);
    assert.equal(res.status, 401, `expected status 401, got ${res.status}`);
  });

  await check('GET /api/health includes required security headers', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200, `expected status 200, got ${res.status}`);
    const csp = header(res.headers, 'content-security-policy');
    assert.ok(csp, 'missing content-security-policy header');
    assert.equal(
      header(res.headers, 'x-content-type-options'),
      'nosniff',
      'x-content-type-options must be nosniff',
    );
    assert.equal(header(res.headers, 'x-frame-options'), 'DENY', 'x-frame-options must be DENY');
    const hsts = header(res.headers, 'strict-transport-security');
    assert.ok(hsts, 'missing strict-transport-security header');
    const cacheControl = (header(res.headers, 'cache-control') || '').toLowerCase();
    assert.ok(cacheControl.includes('no-store'), `cache-control must include no-store (got "${cacheControl}")`);
  });

  await check('POST /api/auth/logout with evil Origin returns 403', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: {
        origin: 'https://evil.example',
        'x-forwarded-host': 'evil.example',
        'content-type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(res.status, 403, `expected status 403, got ${res.status}`);
  });

  await check('POST /api/auth/logout with same-origin Origin returns 401', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: {
        origin: ORIGIN,
        'content-type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(res.status, 401, `expected status 401, got ${res.status}`);
  });

  await check('POST /api/auth/login with >16KB JSON body returns 413', async () => {
    const largePassword = 'a'.repeat(20 * 1024);
    const res = await fetchWithTimeout(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ username: 'user', password: largePassword }),
    });
    assert.equal(res.status, 413, `expected status 413, got ${res.status}`);
  });

  await check('POST /api/contact with >64KB JSON body returns 413', async () => {
    const largeQuery = 'a'.repeat(70 * 1024);
    const res = await fetchWithTimeout(`${BASE_URL}/api/contact`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({
        name: 'Test User',
        email: 'test@example.com',
        organisation: 'Test',
        query: largeQuery,
      }),
    });
    assert.equal(res.status, 413, `expected status 413, got ${res.status}`);
  });

  await check('GET /.env.local returns 404', async () => {
    const res = await fetchWithTimeout(`${BASE_URL}/.env.local`);
    assert.equal(res.status, 404, `expected status 404, got ${res.status}`);
  });

  console.log('');
  console.log(`${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`FAIL unexpected error: ${message}`);
  process.exitCode = 1;
});
