import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

test('repeated submission creates one lead and sends one thank-you email', async () => {
  const t = await startTestServer();

  try {
    const payload = {
      name: 'Test Lead',
      email: 'test@example.com',
      phone: '9876543210',
      message: 'Interested in your services',
      team: 'sales',
      submission_id: 'submission-123',
    };

    const firstResponse = await t.request('/api/leads', {
      method: 'POST',
      body: payload,
    });

    const secondResponse = await t.request('/api/leads', {
      method: 'POST',
      body: payload,
    });

    assert.equal(firstResponse.status, 201);
    assert.equal(secondResponse.status, 200);

    const leads = t.db
      .prepare('SELECT * FROM leads WHERE submission_id = ?')
      .all('submission-123');

  const emails = t.db
  .prepare("SELECT * FROM outbox WHERE to_addr = ?")
  .all('test@example.com');

    assert.equal(leads.length, 1);
    assert.equal(emails.length, 1);
  } finally {
    await t.close();
  }
});