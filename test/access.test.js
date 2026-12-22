import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('manager can only see leads belonging to their team', async () => {
  const t = await startTestServer();

  try {
    // Create a sales manager and an accounts manager.
    addUser(t.db, { id: 10, role: 'manager', team: 'sales' });
    addUser(t.db, { id: 11, role: 'manager', team: 'accounts' });

    // Create one lead for each team.
    const salesLead = t.db.prepare(`
      INSERT INTO leads (name, email, message, team)
      VALUES (?, ?, ?, ?)
    `).run('Sales Lead', 'sales@mail.example', 'Sales enquiry', 'sales');

    const accountsLead = t.db.prepare(`
      INSERT INTO leads (name, email, message, team)
      VALUES (?, ?, ?, ?)
    `).run('Accounts Lead', 'accounts@mail.example', 'Accounts enquiry', 'accounts');

    // Request leads as the sales manager.
    const salesResponse = await t.request('/api/leads', { userId: 10 });

    assert.equal(salesResponse.status, 200);
    assert.equal(salesResponse.body.length, 1);
    assert.equal(salesResponse.body[0].name, 'Sales Lead');

    const salesDetail = await t.request(
      `/api/leads/${salesLead.lastInsertRowid}`,
      { userId: 10 }
    );
    const accountsDetail = await t.request(
      `/api/leads/${accountsLead.lastInsertRowid}`,
      { userId: 10 }
    );

    assert.equal(salesDetail.status, 200);
    assert.equal(accountsDetail.status, 404);

    // Request leads as the accounts manager.
    const accountsResponse = await t.request('/api/leads', { userId: 11 });

    assert.equal(accountsResponse.status, 200);
    assert.equal(accountsResponse.body.length, 1);
    assert.equal(accountsResponse.body[0].name, 'Accounts Lead');
  } finally {
    await t.close();
  }
});