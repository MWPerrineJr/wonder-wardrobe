# Intent: one extra free day at checkout

Branch: `trial-extra-day` · Author: Michael Perrine (owner) · Date: 2026-12-23 · Status: accepted
Source: stakeholder request (preview test of the 30-day trial)

## Problem

The site promises a 30-day free trial, but Stripe's payment form says "29 days
free" minutes after a shop is created, because it rounds the time left down. A
new owner could feel short-changed.

## Proposed outcome

The payment form shows the same number of free days as the app, and never fewer.
Owners get up to one free day more than promised.

## Not in this change

- The advertised length: it stays 30 days on every page and policy.
- Trials already started in Stripe.

## Success criteria

1. `scripts/check.sh` passes.
2. A new shop's checkout sends Stripe a trial of over 30 and at most 31 days.
3. Rounded down, the trial sent to Stripe equals the days shown in the app,
   whenever the owner checks out, except in the last day or so, when Stripe's
   minimum gives them more.
4. In the preview, a new shop's payment form says "30 days free" (by hand).

## Decisions

- A full day, not an hour: an hour only helps owners who check out at once, and
  the owner would rather give a free day (2026-12-23).
