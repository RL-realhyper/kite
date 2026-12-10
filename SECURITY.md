# Security policy

> Stub. Kite has no releases yet.

## Reporting a vulnerability
Once the public GitHub repository exists, please report vulnerabilities through **GitHub private vulnerability reporting** (the repository's **Security → Report a vulnerability** button). Do not open a public issue for security problems.

Please include: affected version, platform, steps to reproduce, and impact. We will acknowledge reports and keep you informed; timelines will be published here before the first release.

Bugs in Chromium itself should also be reported upstream to the Chromium project.

## Supported versions
Only the **latest release** is supported. Kite tracks Chromium stable; older Kite versions do not receive fixes.

## How Kite tracks Chromium security fixes
Described in [PLAN.md](PLAN.md) and [docs/FREE-CI.md](docs/FREE-CI.md). In short: automation detects new Chromium stable releases, rebases Kite's patches, builds on free CI, and ships. Because builds run on free runners, the honest target is **days, not hours**.

## Scope
Kite reduces tracking and fingerprinting; it does not make anyone anonymous or unfingerprintable. Reports showing a privacy protection does not work as documented are welcome.
