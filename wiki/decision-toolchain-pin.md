---
type: decision
summary: Why the README installs the pinned Blood by number, and how to build beside a newer one.
status: active
date: 2026-12-30
---

# The README installs the Blood that the checkout pins

`workspace.blood` pins 0.0.23, and the blocks under "Set up" in `README.md` name that version.

- **Why by number.** The public installer gives a newer Blood, and from 0.0.27 on that Blood refuses a checkout pin below 0.0.26, so a new clone did not build.
- **Why not move the pin.** Blood 0.0.27 measured more than 2% slower than 0.0.23 on table and selector queries, on 30 December 2026.
- **Beside a newer Blood.** `BLOOD_TOOLCHAIN=0.0.23` accepts the pin and `BLOOD_TOOLCHAIN_AUTO=1` installs it. The default is left alone.
- **What holds it.** `scripts/check-setup.sh` runs both blocks from an empty `HOME`, and fails if the installed version differs from the pin. CI runs it on pull requests, on `main` and daily.
