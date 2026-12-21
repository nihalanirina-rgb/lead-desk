import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  rmSync,
  copyFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, migrate } from '../server/db.js';

const MIGRATIONS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../server/migrations'
);

test('migration 003 copies existing note body into content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-migrations-'));
  const db = openDb(':memory:');

  try {
    // First, apply only migrations 001 and 002.
    copyFileSync(
      join(MIGRATIONS_DIR, '001_init.sql'),
      join(dir, '001_init.sql')
    );

    copyFileSync(
      join(MIGRATIONS_DIR, '002_notes.sql'),
      join(dir, '002_notes.sql')
    );

    migrate(db, dir);

    // Insert a user.
    db.prepare(`
      INSERT INTO users (id, name, email, role, team)
      VALUES (1, 'Test User', 'test@example.com', 'member', 'sales')
    `).run();

    // Insert a lead.
    db.prepare(`
      INSERT INTO leads (name, email, message, team)
      VALUES ('Test Lead', 'lead@example.com', 'Test enquiry', 'sales')
    `).run();

    // Insert a note using the old body column.
    db.prepare(`
      INSERT INTO notes (lead_id, author_id, body)
      VALUES (1, 1, 'This is an existing note')
    `).run();

    // Now apply migration 003.
    copyFileSync(
      join(MIGRATIONS_DIR, '003_notes_content.sql'),
      join(dir, '003_notes_content.sql')
    );

    migrate(db, dir);

    // Verify that the old note was copied into the new content column.
    const note = db
      .prepare('SELECT body, content FROM notes WHERE id = 1')
      .get();

    assert.equal(note.content, 'This is an existing note');
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});