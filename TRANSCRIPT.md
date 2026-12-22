AI Assistance Transcript

This document records the AI assistance used while debugging and improving the Lead Desk assignment.

Issue 1: Daily digest missing late-night leads

Problem: Leads submitted late at night in India were missing from the previous day's digest.

AI assistance: Helped identify incorrect date-boundary handling and explain how to calculate the previous calendar day in IST.

Changes made: Updated the digest date window to use IST midnight boundaries and an exclusive end timestamp.

Verification: Added a regression test for a lead submitted at 11:59:59 PM IST and another at midnight. The test passed.


Issue 2: Dashboard counter resets after restart

Problem: The daily lead counter depended on in-memory application state.

AI assistance: Explained why in-memory counters are unreliable when multiple API instances run or restart.

Changes made: Updated the statistics endpoint to calculate today's lead count directly from the database using IST date boundaries.

Verification: Added a test that shares the database between two API instances. The test passed.

Issue 3: Leads list is slow

Problem: The leads endpoint made additional database queries for each lead to retrieve owner names and note counts.

AI assistance: Explained the N+1 query problem and suggested using SQL joins and aggregation.

Changes made: Updated the leads query to use LEFT JOINs and COUNT.


Verification: Added a test checking owner names, note counts, and member visibility. The test passed.


Issue 4: Sales manager can see Accounts team leads


Problem: Managers were given unrestricted lead visibility.

AI assistance: Helped identify the incorrect role-based access condition.

Changes made: Updated lead visibility so admins can see all leads, managers can see their own team's leads, and members retain their restricted access.

Verification: Added a regression test for sales and accounts managers. The test passed.

Issue 5: Existing notes appear empty after migration

Problem: The migration copied note content using an incorrect NULL condition.

AI assistance: Explained the migration bug and how to test data preservation across migrations.

Changes made: Corrected the migration to copy existing "body" values into "content" where "content" is NULL.

Verification: Added a migration regression test using an existing note. The test passed.

Issue 6: Duplicate leads and thank-you emails

Problem: Repeated form submissions could create duplicate leads and send duplicate thank-you emails.

AI assistance: Explained database-level uniqueness and idempotent request handling.

Changes made: Added a partial unique index on "submission\_id" and updated the enquiry endpoint to handle duplicate submissions without creating another lead or sending another email.

Verification: Added "test/duplicate-submissions.test.js" to verify that repeated submissions create one lead and one outbox email. The test passed.

Final verification

Ran "npm test" after implementing the fixes.

Result: 11 tests passed, 0 failed.

\---

Note: This is a summary of AI-assisted debugging and implementation, not a verbatim export of the conversations. ChatGPT conversation share links can be added separately if required.

