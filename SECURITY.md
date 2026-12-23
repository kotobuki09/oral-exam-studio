# Security policy

## Supported versions

Security reports are accepted for the latest version on the default branch. Older versions may not receive fixes.

## Reporting a vulnerability

Report vulnerabilities privately through GitHub Security Advisories for this repository. Do not open a public issue or disclose details publicly before a fix is available.

Please include the affected version or commit, steps to reproduce, and any relevant impact. The maintainers target acknowledgement of reports within 72 hours.

## In scope

Reports concerning these areas are in scope:

- Answer leakage to the projector display.
- Credentials or shared secrets exposed in client assets, pages, or builds.
- Backup integrity failures, unsafe restore behavior, or service-worker update tampering.
- Abuse of any optional, server-side token-gated endpoint if an operator deploys one separately (the default app uses browser speech and has no browser-callable paid TTS proxy).
