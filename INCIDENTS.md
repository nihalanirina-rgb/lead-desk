# Incident Report — Lead Desk

## Issue 1: Late-night leads missing from daily digest

### Root Cause
The digest date calculation and time boundaries were not handled consistently in IST. This could cause leads submitted late at night to be excluded from the previous day's summary.

### Fix
- Calculate yesterday's calendar date using the IST offset (UTC+05:30).
- Explicitly set the start boundary to midnight IST.
- Calculate the end boundary as 24 hours after the start.
- Use an exclusive end boundary (`created_at < end`) in the SQL query.

### Regression Test
Added `test/digest.test.js` to verify that:
- A lead submitted at 11:59:59 PM IST is included.
- A lead submitted at midnight the following day is excluded.
- The generated email contains the expected lead.

### Verification
The dedicated digest test and the complete project test suite pass.
## Issue 2: Dashboard lead counter resets after API restart

### Root Cause
The dashboard's `leadsToday` counter was stored in a JavaScript variable inside the API server process. When an API instance restarted or another instance handled the request, the counter started at zero. This caused the dashboard to show an incorrect count even though the leads were still stored in the database.

### Fix
- Removed the in-memory counter and its incrementing logic.
- Updated the `/api/stats` endpoint to calculate the count directly from the database.
- Used IST midnight boundaries converted to UTC to count leads for the correct calendar day.
- Used an exclusive end boundary to avoid counting leads from the following day.

### Regression Test
Added `test/stats.test.js` to verify that:
- A lead is created through the first API instance.
- A second API instance starts using the same database.
- The second instance correctly reports the existing lead count.

### Verification
The dedicated stats test and the complete project test suite pass (7 tests, 0 failures).
## Issue 3: Leads list takes several seconds to load

### Root Cause
The `/api/leads` endpoint had an N+1 query problem. It fetched all leads in one query, then executed additional database queries for each lead to retrieve its owner's name and count its notes.

As the number of leads increased, the number of database round trips also increased, making the endpoint slow.

### Fix
- Replaced repeated database queries with a single SQL query.
- Used LEFT JOIN to retrieve lead owner information and associated notes.
- Used COUNT(notes.id) to calculate note counts.
- Used GROUP BY leads.id to ensure each lead appears only once.
- Preserved existing role-based access restrictions.

### Regression Test
Added `test/leads-performance.test.js` to verify that:
- Assigned and unassigned leads are returned correctly.
- Owner names are displayed correctly.
- Note counts are accurate.
- Members cannot see leads assigned to other members or leads belonging to another team.
- The endpoint prepares only two database queries: one for the signed-in user and one for the leads list.

### Verification
The dedicated regression test and complete project test suite pass (8 tests, 0 failures).
Issue 4: Sales manager can see Accounts team leads

Root Cause

The "leadScope" function treated managers and administrators identically. Both received an unrestricted query condition ("1 = 1"), allowing managers to view leads belonging to other teams.

Fix

- Separated admin and manager access rules.
- Admins can still view all leads.
- Managers can view only leads belonging to their own team.
- Members retain their existing restriction: they can view leads assigned to them or unassigned within their team.

Regression Test

Added "test/access.test.js" to verify that:

- A Sales manager can see Sales leads only.
- An Accounts manager can see Accounts leads only.
- Cross-team leads are not visible to managers.
- Direct lead-detail requests enforce the same team restriction.

Verification

The dedicated access test and the complete project test suite pass.
Issue 5: Existing notes appear empty after database migration

Root Cause

Migration "003_notes_content.sql" introduced a new "content" column to the notes table and was supposed to copy existing note data from the old "body" column.

However, the UPDATE statement used "WHERE content IS NOT NULL". Since the newly added column contained NULL values for existing records, the condition matched no rows. As a result, existing notes were not copied into the new column.

The API reads note content from the "content" column, which caused previously saved notes to appear empty.

Fix

- Corrected the migration condition from "WHERE content IS NOT NULL" to "WHERE content IS NULL".
- Existing note data is now copied from "body" into "content".
- Kept the original "body" column unchanged for backward compatibility.

Regression Test

Added "test/migration.test.js" to reproduce the migration issue.

The test:

- Applies migrations 001 and 002.
- Inserts a user, a lead and an existing note using the old "body" column.
- Applies migration 003.
- Verifies that the existing note's content is correctly copied into the new "content" column.

Verification

The dedicated migration regression test and the complete project test suite pass.
Issue 6: Duplicate leads and thank-you messages

Root Cause

The public enquiry endpoint inserted every request into the leads table and sent a thank-you email without checking whether the same form submission had already been processed. Repeated taps or retries could therefore create duplicate leads and emails. The "submission_id" column existed but was not protected by a uniqueness constraint.

Fix

- Added migration "004_unique_submission_id.sql" with a partial unique index on "submission_id", allowing NULL values.
- Existing duplicate submission IDs are cleared from all but the earliest record, preserving existing leads.
- Updated POST "/api/leads" to use SQLite "ON CONFLICT ... DO NOTHING".
- When a duplicate is received, the API returns the existing lead ID and does not send another email.
- New submissions send the thank-you email only after a successful lead insert.

Regression Test

Added "test/duplicate-submissions.test.js" to submit the same submission ID twice and verify:

- First request returns 201.
- Repeated request returns 200.
- Exactly one lead exists for that submission ID.
- Exactly one email is present in the outbox.

Verification

The dedicated regression test and full test suite pass (11 tests).