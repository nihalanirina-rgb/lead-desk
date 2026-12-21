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