import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('leads list returns correct owners, note counts and member visibility', async () => {
  const t = await startTestServer();

  try {
    // Create users.
    addUser(t.db, { id: 3, role: 'member', team: 'sales' });
    addUser(t.db, { id: 4, role: 'member', team: 'sales' });
    addUser(t.db, { id: 5, role: 'member', team: 'accounts' });

    // Lead assigned to the logged-in member.
    const assigned = t.db.prepare(`
      INSERT INTO leads (name, email, message, team, owner_id)
      VALUES (?, ?, ?, ?, ?)
    `).run('Assigned Lead', 'assigned@mail.example', 'Hello', 'sales', 3);

    // Unassigned lead in the member's team.
    const unassigned = t.db.prepare(`
      INSERT INTO leads (name, email, message, team)
      VALUES (?, ?, ?, ?)
    `).run('Unassigned Lead', 'unassigned@mail.example', 'Hello', 'sales');

    // Lead assigned to another sales member: should not be visible.
    t.db.prepare(`
      INSERT INTO leads (name, email, message, team, owner_id)
      VALUES (?, ?, ?, ?, ?)
    `).run('Other Member Lead', 'other@mail.example', 'Hello', 'sales', 4);

    // Lead from another team: should not be visible.
    t.db.prepare(`
      INSERT INTO leads (name, email, message, team)
      VALUES (?, ?, ?, ?)
    `).run('Accounts Lead', 'accounts@mail.example', 'Hello', 'accounts');

    // Add two notes to the assigned lead and one to the unassigned lead.
    t.db.prepare(`
      INSERT INTO notes (lead_id, author_id, body, content)
      VALUES (?, ?, ?, ?)
    `).run(Number(assigned.lastInsertRowid), 3, 'First note', 'First note');

    t.db.prepare(`
      INSERT INTO notes (lead_id, author_id, body, content)
      VALUES (?, ?, ?, ?)
    `).run(Number(assigned.lastInsertRowid), 3, 'Second note', 'Second note');

    t.db.prepare(`
      INSERT INTO notes (lead_id, author_id, body, content)
      VALUES (?, ?, ?, ?)
    `).run(Number(unassigned.lastInsertRowid), 3, 'One note', 'One note');

    const originalPrepare = t.db.prepare.bind(t.db);
    let prepareCalls = 0;
    t.db.prepare = (...args) => {
      prepareCalls += 1;
      return originalPrepare(...args);
    };

    const res = await t.request('/api/leads', { userId: 3 });

    assert.equal(res.status, 200);
    assert.equal(
      prepareCalls,
      2,
      'the leads endpoint should use one query for leads plus one for the user'
    );
    assert.equal(res.body.length, 2);

    const assignedLead = res.body.find((lead) => lead.name === 'Assigned Lead');
    const unassignedLead = res.body.find((lead) => lead.name === 'Unassigned Lead');

    assert.ok(assignedLead);
    assert.ok(unassignedLead);

    assert.equal(assignedLead.owner_name, 'User 3');
    assert.equal(assignedLead.notes_count, 2);

    assert.equal(unassignedLead.owner_name, null);
    assert.equal(unassignedLead.notes_count, 1);
  } finally {
    await t.close();
  }
});