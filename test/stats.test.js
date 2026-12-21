import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

test('today lead count survives an API instance restart', async () => {
  const clock = () => new Date('2026-12-22T03:30:00.000Z');

  const first = await startTestServer({ clock });
  let second;

  try {
    // Create a lead through the first API instance.
    const created = await first.request('/api/leads', {
      method: 'POST',
      body: {
        name: 'Test Lead',
        email: 'test@mail.example',
        message: 'Interested in your service',
      },
    });

    assert.equal(created.status, 201);

    // Start another API instance using the same database.
    second = await startTestServer({
      clock,
      db: first.db,
    });

    // The new instance should still report the existing lead.
    const stats = await second.request('/api/stats');

    assert.equal(stats.status, 200);
    assert.equal(stats.body.leadsToday, 1);
  } finally {
    if (second) await second.close();
    await first.close();
  }
});