-- Notes move to a new content column so we can store longer, formatted text.
-- body is kept for now and will be dropped in a later release.

ALTER TABLE notes ADD COLUMN content TEXT;

-- Copy existing notes from the old body column into content.
UPDATE notes SET content = body WHERE content IS NULL;
