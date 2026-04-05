const assert = require('assert');

const API_URL = 'http://localhost:5000/api';
let adminToken = '';
let adminId = '';
let recordId = '';
let secondUserId = '';

const color = {
  pass: '\x1b[32m',
  fail: '\x1b[31m',
  info: '\x1b[34m',
  dim: '\x1b[90m',
  reset: '\x1b[0m',
};

const Suite = {
  passed: 0,
  failed: 0,

  async exec(label, fn) {
    try {
      await fn();
      console.log(`  ${color.pass}✓${color.reset} ${label}`);
      this.passed++;
    } catch (err) {
      console.error(`  ${color.fail}✗${color.reset} ${label}`);
      console.error(`    ${color.dim}${err.message}${color.reset}`);
      this.failed++;
    }
  },

  async run() {
    const ts = Date.now();
    const adminUser = { name: `TestAdmin_${ts}`, email: `admin_${ts}@test.io`, password: 'secure_pass_123' };
    const viewerUser = { name: `TestViewer_${ts}`, email: `viewer_${ts}@test.io`, password: 'viewer_pass_456' };

    console.log(`\n${color.info}═══ Finance Dashboard API — Integration Tests ═══${color.reset}\n`);

    // ──── AUTH ────
    console.log(`${color.info}▸ Auth${color.reset}`);

    await this.exec('POST /auth/register — registers admin account', async () => {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adminUser),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 201);
      assert.strictEqual(body.success, true);
      assert.ok(body.data.token, 'token must be present');
      adminToken = body.data.token;
      adminId = body.data.user._id;
    });

    await this.exec('POST /auth/login — authenticates with credentials', async () => {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminUser.email, password: adminUser.password }),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok(body.data.token);
    });

    await this.exec('GET /auth/me — returns current profile', async () => {
      const res = await fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data.email, adminUser.email);
    });

    // Elevate to admin role via direct DB update
    await this.exec('DB — elevate test user to admin role', async () => {
      const mongoose = require('mongoose');
      require('dotenv').config();
      await mongoose.connect(process.env.MONGO_URI);
      const User = require('./src/models/User');
      await User.findByIdAndUpdate(adminId, { role: 'admin' });
      await mongoose.disconnect();
    });

    // Register a second user for user-management tests
    await this.exec('POST /auth/register — registers second (viewer) account', async () => {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(viewerUser),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 201);
      secondUserId = body.data.user._id;
    });

    // ──── RECORDS ────
    console.log(`\n${color.info}▸ Records${color.reset}`);

    await this.exec('POST /records — creates an income record', async () => {
      const res = await fetch(`${API_URL}/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ amount: 7500, type: 'income', category: 'salary', description: 'Monthly salary' }),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 201);
      assert.strictEqual(body.data.type, 'income');
      recordId = body.data._id;
    });

    await this.exec('POST /records — creates an expense record', async () => {
      const res = await fetch(`${API_URL}/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ amount: 120, type: 'expense', category: 'food', description: 'Groceries' }),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 201);
      assert.strictEqual(body.data.category, 'food');
    });

    await this.exec('GET /records — lists records with pagination', async () => {
      const res = await fetch(`${API_URL}/records?page=1&limit=5`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(body.data.records));
      assert.ok(body.meta.total >= 1);
    });

    await this.exec('GET /records/:id — fetches a single record', async () => {
      const res = await fetch(`${API_URL}/records/${recordId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data._id, recordId);
    });

    await this.exec('PUT /records/:id — updates a record', async () => {
      const res = await fetch(`${API_URL}/records/${recordId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ amount: 8000, description: 'Revised salary' }),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data.amount, 8000);
    });

    // ──── DASHBOARD ────
    console.log(`\n${color.info}▸ Dashboard${color.reset}`);

    await this.exec('GET /dashboard/summary — returns aggregated stats', async () => {
      const res = await fetch(`${API_URL}/dashboard/summary`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok('totalIncome' in body.data);
      assert.ok('totalExpense' in body.data);
      assert.ok('netBalance' in body.data);
    });

    await this.exec('GET /dashboard/by-category — returns category breakdown', async () => {
      const res = await fetch(`${API_URL}/dashboard/by-category`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(body.data));
    });

    await this.exec('GET /dashboard/trends — returns 12-month trends', async () => {
      const res = await fetch(`${API_URL}/dashboard/trends?year=2026`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data.year, 2026);
      assert.ok(Array.isArray(body.data.trends));
    });

    await this.exec('GET /dashboard/recent — returns recent transactions', async () => {
      const res = await fetch(`${API_URL}/dashboard/recent?limit=5`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(body.data));
    });

    await this.exec('GET /dashboard/forecast — returns AI predictions', async () => {
      const res = await fetch(`${API_URL}/dashboard/forecast`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok('history' in body.data);
      assert.ok('forecast' in body.data);
    });

    // ──── USERS ────
    console.log(`\n${color.info}▸ Users (Admin)${color.reset}`);

    await this.exec('GET /users — lists all users', async () => {
      const res = await fetch(`${API_URL}/users`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(body.data.users));
    });

    await this.exec('GET /users/:id — fetches single user details', async () => {
      const res = await fetch(`${API_URL}/users/${secondUserId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data._id, secondUserId);
    });

    await this.exec('PUT /users/:id — updates user role and status', async () => {
      const res = await fetch(`${API_URL}/users/${secondUserId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ role: 'analyst' }),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data.role, 'analyst');
    });

    await this.exec('PATCH /users/:id/role — changes user role', async () => {
      const res = await fetch(`${API_URL}/users/${secondUserId}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ role: 'viewer' }),
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data.role, 'viewer');
    });

    await this.exec('PATCH /users/:id/status — toggles user status', async () => {
      const res = await fetch(`${API_URL}/users/${secondUserId}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.data.status, 'suspended');
    });

    // ──── AUDIT ────
    console.log(`\n${color.info}▸ Audit${color.reset}`);

    await this.exec('GET /audit — fetches audit logs', async () => {
      const res = await fetch(`${API_URL}/audit`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(body.data.logs));
      assert.ok(body.data.logs.length > 0, 'audit logs should exist from previous actions');
    });

    // ──── CLEANUP ────
    console.log(`\n${color.info}▸ Cleanup${color.reset}`);

    await this.exec('DELETE /records/:id — removes test record', async () => {
      const res = await fetch(`${API_URL}/records/${recordId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
    });

    await this.exec('DELETE /users/:id — hard-deletes test viewer', async () => {
      const res = await fetch(`${API_URL}/users/${secondUserId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
    });

    // ──── SUMMARY ────
    console.log(`\n${color.info}═══ Results ═══${color.reset}`);
    console.log(`  ${color.pass}Passed: ${this.passed}${color.reset}`);
    if (this.failed > 0) console.log(`  ${color.fail}Failed: ${this.failed}${color.reset}`);
    else console.log(`  ${color.dim}Failed: 0${color.reset}`);
    console.log('');
  },
};

Suite.run().then(() => process.exit(Suite.failed > 0 ? 1 : 0));
