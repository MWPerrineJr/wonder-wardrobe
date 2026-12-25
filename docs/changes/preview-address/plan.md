# Plan: test mode on Lovable's own preview link

Branch: `preview-address` · Approved by: Michael on 2026-12-25

## Why

Only `preview--cheerful-code-cottage.lovable.app` used test mode. Lovable's preview link opens
`id-preview--cb8ddcf9-1e7f-46aa-9db6-91cb52002384.lovable.app`, which counted as live: test cards
were declined and a shop made there was a real one. The refund test that holds up the release
couldn't run.

## What changes

The second address is added to the exact-match rule in `src/lib/payments-mode.ts`. The server and
the browser both use that rule, so nothing else in the code changes. No database change.

## Places that use the rule (R2)

`payments-env.ts`, `payments-request.server.ts` and `stripe.ts`, all through
`paymentsModeForHost`. The return address comes from `APP_URL_ALLOWLIST` (`return-url.ts`).

## Risks

- A look-alike address gets test mode: it's an exact match, tested with changed, extended and
  other projects' addresses.
- The server may see another address than the browser. Payments are then refused, never taken in
  the wrong mode. `/owner/diagnostics` shows the address the server sees.
- Shops already made at this address are real shops, and can't be used there after the merge.

## Release steps

1. Before merging: delete the real shops made at the `id-preview--` address, from that address.
2. Merge. In Lovable's secrets, add the address, with `https://`, to `APP_URL_ALLOWLIST`.
3. At the `id-preview--` address: `/owner/diagnostics` names it as the address the server sees,
   the test shop shows the test payments banner, and Connect payouts opens and returns there.

## Proof

| What                                                 | Proved by               |
| ---------------------------------------------------- | ----------------------- |
| Both preview addresses are test mode                 | `payments-mode.test.ts` |
| Look-alikes, other projects and the live site aren't | `payments-mode.test.ts` |
| Stripe returns to the address                        | By hand, release step 3 |

## Review decisions

- Claude, 2026-12-25: one nit, a test comment separated from its test. Fixed.
- Codex, 2026-12-25: nothing to fix.
