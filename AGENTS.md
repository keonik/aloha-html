This is a Blood package (`package.blood` + `.blood` files).
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk).
Read `wiki/index.md` for past decisions, recurring problems and playbooks before changing code.
Write no new comments, `///` docs included. Put a reason in a name, a test name, an ADR in `docs/adr/`, or a `wiki/decision-*.md` page.
`scripts/comments.sh check` enforces this against `comment-baseline.json`; `scripts/comments.sh list` shows what is left.
When it reports a stale baseline, run `scripts/comments.sh baseline`. A renamed file carries its entry by hand.
