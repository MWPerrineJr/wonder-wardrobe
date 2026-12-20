---
name: security-review
description: "Read-only security and privacy pass: secrets, PII, unsafe deserialization, protected paths, outside services, and prompt-injection paths where untrusted text could steer code or a model. Use for the Security and privacy pass of every review."
---

# Security review (read-only)

## Search the diff

```bash
git diff main...HEAD | grep -n -i "api_key\|secret\|token\|password\|BEGIN .*KEY"
git diff main...HEAD --stat -- data/ .env .env.* secrets/
git diff main...HEAD | grep -n "pickle.load\|joblib.load\|torch.load\|yaml.load(\|eval(\|exec(\|subprocess\|shell=True"
```

Never open `.env`. gitleaks already runs in CI; you look for what it misses.

## Checklist

- **Secrets:** keys in code, notebooks, test fixtures, logs or committed
  outputs. Settings read from the environment, listed by name in `.env.example`.
- **PII:** personal data in logs, error messages, reports, fixtures, eval cases
  or committed data. Logs record IDs, not names or contents.
- **Deserialization:** `pickle` / `joblib` / `torch.load` on anything not made
  by this project; `yaml.load` without `SafeLoader`.
- **Protected paths:** writes to `data/raw/`; changes to `.claude/hooks/`,
  `.claude/settings.json` or CI that weaken a check.
- **Outside services:** every call has a timeout and handles refusal; a refusal
  that retrying can't fix doesn't say "try again"; nobody can reach the service
  around the app's own checks.
- **Untrusted text as data:** for every place text from a file, record, web
  page, user or model output reaches a prompt, a query, a shell command or a
  decision: is it passed as data (parameters, delimited content), or could it
  act as instructions? A model's output that triggers an action without a
  check is a finding.

## Severity

A leaked secret, PII exposure, unsafe load of outside data, or an injection path
that can trigger an action: Important. Higher-risk changes (money, personal
data, auth, regulated or customer-facing) also need a second review: say so.
