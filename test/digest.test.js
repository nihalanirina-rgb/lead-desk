import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';
import { runDigest } from '../server/lib/digest.js';

test('daily digest includes late-night leads from yesterday in IST', async () => {
  const t = await startTestServer();

  try {
    // Insert a lead created at 11:59:59 PM IST on December 21.
    t.db.prepare(`
      INSERT INTO leads (name, email, message, team, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      'Late Night Lead',
      'late@mail.example',
      'Interested in your service',
      'sales',
      '2026-12-21T18:29:59.999Z'
    );

    // Insert a lead created exactly at midnight IST on December 22.
    // This lead should NOT be included in December 21's digest.
    t.db.prepare(`
      INSERT INTO leads (name, email, message, team, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      'Next Day Lead',
      'next@mail.example',
      'Interested in your service',
      'sales',
      '2026-12-21T18:30:00.000Z'
    );

    let sentEmail;

    const mailer = {
      send: async (email) => {
        sentEmail = email;
      },
    };

    // Scheduler runs at 9:00 AM IST on December 22.
    const result = await runDigest(
      t.db,
      mailer,
      new Date('2026-12-22T03:30:00.000Z')
    );

    assert.equal(result.date, '2026-12-21');
    assert.equal(result.count, 1);
    assert.equal(result.leads[0].name, 'Late Night Lead');
    assert.ok(sentEmail.body.includes('Late Night Lead'));
    assert.ok(!sentEmail.body.includes('Next Day Lead'));
  } finally {
    await t.close();
  }
});