# Wiki index

What someone changing aloha-html needs and can't read off the code or the README. Every claim is dated, and claims about code cite a commit. Pages follow the [`wiki` skill](https://github.com/keonik/skills/blob/main/skills/wiki/SKILL.md).

## Start here

- [Where knowledge lives](knowledge-map.md): which file or commit answers which question.

## Decisions

- [Old records keep the old names](decision-rename-keeps-history.md): Renames: dated records and raw results still say Marrow or Fibrin, on purpose.
- [Unclosed selectors are accepted and flagged](decision-unclosed-selectors.md): Unclosed selectors such as `[title=b` are accepted, as in browsers, and `Selector.unclosed` flags them.
- [Compat adapters stay test-only](decision-compat-adapters.md): Why `compat/` is shaped as it is, and the traps its adapters work around.
- [The checkout pins the Blood that the README installs](decision-toolchain-pin.md): Why the checkout pins Blood 0.0.27 and is tuned for it, while published figures stay on 0.0.23.

## Recurring problems

- [Lost inlining](problem-lost-inlining.md): Parse speed drops when the compiler stops inlining the hot loop, even after a change to code that never runs.
- [Quadratic input](problem-quadratic-input.md): Markup or selectors that take quadratic time or worse: what was fixed, how, and what is still open.
- [Doc drift](problem-doc-drift.md): Where the docs, the code and the history disagree.

## Subsystems

- [From bytes to matches](subsystem-parse-pipeline.md): How decoder, tokenizer, tree builder, DOM and selectors share one arena, and the rules a change must keep.

## Playbooks

- [Checking a change is correct](playbook-conformance.md): The checks to run before a change lands, the results to expect, and what they don't cover.
- [Benchmarking](playbook-benchmarking.md): A quick before-and-after check, the full run, and what a published number belongs to.

## Conventions

Rules for this repo on top of the skill, adopted 2026-12-27:

- Point at `README.md` or `bench/RESULTS.md` for a published number instead of copying it. A number that is quoted here carries its aloha-html version or commit, and its Blood version.
- Leave out private machines, their queues and their lock files.
- To add a page, put one line under its type above, using the page's `summary`.
