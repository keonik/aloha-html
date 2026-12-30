---
type: decision
summary: Why the checkout pins Blood 0.0.27 and is tuned for it, while published figures stay on 0.0.23.
status: active
date: 2026-12-30
---

# The checkout pins the Blood that the README installs

`workspace.blood` pins 0.0.27, and the blocks under "Set up" in `README.md` use that exact version.

- **Why it moved.** Blood from 0.0.27 on refuses a checkout pin below 0.0.26, so people on a current Blood could not build the 0.0.23 checkout without extra steps.
- **Why an exact version.** That minimum can move again. Installing "latest" would leave the compiler to the day the reader pastes the block.
- **Tuned for 0.0.27.** Without `@inline(never)` on `Selector.hit`, table and selector queries on 0.0.27 and 0.0.28 are about 10% slower than on 0.0.23. With it, a 0.0.23 build is much slower, and that was accepted ([Lost inlining](problem-lost-inlining.md)).
- **Beside another Blood.** `BLOOD_TOOLCHAIN_AUTO=1` installs the pinned version and builds with it. The default is left alone.
- **What holds it.** `scripts/check-setup.sh` runs both blocks from an empty `HOME`, and fails if the installed version differs from the pin. CI runs it on pull requests, on `main` and daily.
- **Published figures** belong to Blood 0.0.23 ([Benchmarking](playbook-benchmarking.md)).
- **Not moved:** `compat/versions.env` and `bench/blood-parsers/`, which record what was measured.
