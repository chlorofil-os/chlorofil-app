# Security policy

## Supported versions

Security fixes land on `main`. The starter depends on the `@chlorofil-os/*` packages by version;
a vulnerability in the framework itself is reported to
[chlorofil-os/chlorofil](https://github.com/chlorofil-os/chlorofil/security/advisories/new).

## Reporting a vulnerability

Report it privately through GitHub:
[Security → Report a vulnerability](https://github.com/chlorofil-os/chlorofil-app/security/advisories/new).
Do not open a public issue.

Include the commit, steps to reproduce and the impact you see. You get an acknowledgement within
7 days; a fix or a decision follows once the report is confirmed, and the advisory is published
with the fix.

## Scope

In scope: the starter app in `src/`, the service worker, the production image and the deploy
files in `deploy/`, and `@chlorofil-os/create-chlorofil` in `create/`. Out of scope: the Docker
dev setup and the smoke suite.
