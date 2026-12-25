# Plan: give the hosted database its booking check

Branch: `booking-slot-check` · Approved by: Michael on 2026-12-25

## Why

A walk-in sign-in in the preview ended in "Something went wrong". Every new booking and status
change runs `validate_booking()`, which calls `booking_occupies_slot()`. The types Lovable makes
from the hosted database haven't listed that function since 2026-09-02, so it's most likely missing
there. The live site shares that database, so its bookings would fail too. A database built from
the migrations has the function, so no test failed.

## What changes

Migration `0023_booking_slot_check` creates the function, with the definition from
`supabase/migrations/20260901203000`. No app code and no saved data changes.

`expire_booking_holds` is missing too. Nothing in the app calls it, so it stays out.

## Release steps

1. Before: in Lovable, run the query below. Expected: `false`, `true`. If the first is already
   `true`, the cause is something else: stop.
2. Merge, and ask Lovable to apply `0023_booking_slot_check` exactly as written.
3. Run the query again: `true`, `true`. No publish is needed.
4. In the preview, a walk-in sign-in is saved.

```sql
SELECT
  to_regprocedure('public.booking_occupies_slot(public.booking_status, timestamptz)') IS NOT NULL AS function_exists,
  pg_get_functiondef('public.validate_booking()'::regprocedure) LIKE '%booking_occupies_slot%' AS booking_check_needs_it;
```

## Risks

- Applying it where the function exists changes nothing: the definition is the same.
- The unmerged expenses migration also has number 0023, and moves to the next free one.

## Proof

| What                                                    | Proved by                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| Without the function, a walk-in can't be saved          | By hand on the local database, 2026-12-25: "function ... does not exist" |
| With the migration, the same walk-in is saved           | The same run, in a transaction that was rolled back                      |
| Bookings still refuse a taken time and ignore old holds | `20_booking_occupancy.sql`, `run-db-tests.mjs`                           |
| The hosted database has it                              | Release step 3                                                           |

## Review decisions

- Claude, 2026-12-25: nothing to fix.
- Codex, 2026-12-25: nothing to fix.
