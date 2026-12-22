import express from 'express';
import { createMailer } from './lib/mailer.js';
import { leadScope } from './lib/access.js';
import { runDigest } from './lib/digest.js';

const TEAMS = ['sales', 'accounts'];

export function createApp({
  db,
  mailer = createMailer(db),
  clock = () => new Date(),
} = {}) {
  const app = express();

  app.use(express.json());

  function currentUser(req) {
    const id = Number(req.get('x-user-id'));
    if (!id) return null;

    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) ?? null;
  }

  function requireUser(req, res, next) {
    const user = currentUser(req);

    if (!user) {
      return res.status(401).json({ error: 'Not signed in' });
    }

    req.user = user;
    next();
  }

  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/users', (req, res) => {
    res.json(
      db.prepare('SELECT id, name, role, team FROM users ORDER BY id').all()
    );
  });

  // Public enquiry form.
  app.post('/api/leads', async (req, res) => {
    try {
      const {
        name,
        email,
        phone,
        message,
        team,
        submission_id,
      } = req.body ?? {};

      if (!name?.trim() || !email?.includes('@') || !message?.trim()) {
        return res.status(400).json({
          error: 'Name, a valid email and a message are required',
        });
      }

      const leadTeam = TEAMS.includes(team) ? team : 'sales';

      // Insert the lead. The unique database index prevents duplicates.
      const result = db.prepare(`
        INSERT INTO leads
          (name, email, phone, message, team, submission_id)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (submission_id)
        WHERE submission_id IS NOT NULL
        DO NOTHING
      `).run(
        name.trim(),
        email.trim(),
        phone ?? null,
        message.trim(),
        leadTeam,
        submission_id ?? null,
      );

      // A duplicate submission already exists.
      if (result.changes === 0) {
        const existingLead = db.prepare(
          'SELECT id FROM leads WHERE submission_id = ?'
        ).get(submission_id);

        if (!existingLead) {
          return res.status(500).json({
            error: 'Unable to find existing submission',
          });
        }

        return res.status(200).json({
          id: existingLead.id,
          duplicate: true,
        });
      }

      // Send the thank-you email only for a newly created lead.
      await mailer.send({
        to: email.trim(),
        subject: 'Thanks for your enquiry',
        body: `Hi ${name.trim()}, thanks for getting in touch. Our ${leadTeam} team will reply shortly.`,
      });

      return res.status(201).json({
        id: Number(result.lastInsertRowid),
      });
    } catch (error) {
      console.error('Error creating lead:', error);

      return res.status(500).json({
        error: 'Unable to create lead',
      });
    }
  });

  // Dashboard statistics.
  app.get('/api/stats', (req, res) => {
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

    const istNow = new Date(clock().getTime() + IST_OFFSET_MS);
    const today = istNow.toISOString().slice(0, 10);

    const start = new Date(`${today}T00:00:00+05:30`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

    const result = db.prepare(`
      SELECT COUNT(*) AS count
      FROM leads
      WHERE created_at >= ? AND created_at < ?
    `).get(start.toISOString(), end.toISOString());

    res.json({ leadsToday: result.count });
  });

  // List leads according to the signed-in user's permissions.
  app.get('/api/leads', requireUser, (req, res) => {
    const scope = leadScope(req.user);

    const leads = db.prepare(`
      SELECT
        leads.*,
        owner.name AS owner_name,
        COUNT(notes.id) AS notes_count
      FROM leads
      LEFT JOIN users AS owner
        ON owner.id = leads.owner_id
      LEFT JOIN notes
        ON notes.lead_id = leads.id
      WHERE ${scope.where}
      GROUP BY leads.id
      ORDER BY leads.created_at DESC
    `).all(...scope.params);

    res.json(leads);
  });

  // Get one lead and its notes.
  app.get('/api/leads/:id', requireUser, (req, res) => {
    const scope = leadScope(req.user);
    const lead = db.prepare(
      `SELECT * FROM leads WHERE id = ? AND ${scope.where}`
    ).get(Number(req.params.id), ...scope.params);

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    const notes = db.prepare(`
      SELECT
        notes.id,
        notes.content AS text,
        notes.created_at,
        users.name AS author
      FROM notes
      JOIN users ON users.id = notes.author_id
      WHERE notes.lead_id = ?
      ORDER BY notes.created_at
    `).all(lead.id);

    res.json({ ...lead, notes });
  });

  // Add a note to a lead.
  app.post('/api/leads/:id/notes', requireUser, (req, res) => {
    const text = req.body?.text?.trim();

    if (!text) {
      return res.status(400).json({ error: 'Note text is required' });
    }

    const lead = db.prepare(
      'SELECT id FROM leads WHERE id = ?'
    ).get(Number(req.params.id));

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    const result = db.prepare(`
      INSERT INTO notes (lead_id, author_id, body, content)
      VALUES (?, ?, ?, ?)
    `).run(lead.id, req.user.id, text, text);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
    });
  });

  // Called by the scheduler every morning at 9:00 AM IST.
  app.post('/api/internal/digest', async (req, res) => {
    res.json(await runDigest(db, mailer, clock()));
  });

  return app;
}
