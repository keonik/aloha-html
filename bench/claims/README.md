# Evidence for `docs/claims-routes.md`

`race-030/` is the 4,000-page parse run at v0.3.0 behind the published headline.

`pr11-check/` is the later, independent check at v0.3.0, with its own raw data. Where its figures and
`timed.md` differ, `docs/claims-routes.md` uses the check's.

Builds on `bench/cc` (drivers, corpus, raw results). Machine: Apple M4 Max, 16 cores, 128 GiB,
macOS 27.3. Versions: blood 0.0.23, html5ever 0.40.1, scraper 0.29.0, lexbor 3.0.1, parse5 8.1.1.
`$D` is `~/.cache/aloha-cc`, built as `bench/cc/README.md` says.

```sh
python3 -I bench/claims/minimise.py bench/claims/minimised.json 0223 0265 ...   # smallest differing inputs
python3 -I bench/claims/fuzzdiff.py 20000 1 bench/claims/fuzz-seed1.json
NO_FORM=1 python3 -I bench/claims/fuzzdiff.py 25000 2 bench/claims/fuzz-seed2.json
python3 -I bench/claims/buckets.py > bench/claims/buckets.md                     # regroups the first run
python3 -I bench/claims/intervals.py > bench/claims/intervals.md
python3 -I bench/claims/timed.py bench/claims/results/DATE-timed.json.gz
python3 -I bench/claims/timed_report.py bench/claims/results/DATE-timed.json.gz > bench/claims/timed.md
```

The second sample (1,000 pages, CC-MAIN-2026-47, seed 20261228) is named in `second/`:

```sh
export ALOHA_BENCH_DIR=~/.cache/aloha-cc2 LISTS=$PWD/bench/claims/second
python3 -I bench/cc/fetch.py $ALOHA_BENCH_DIR/data    # rebuilds from second/manifest.jsonl
python3 -I bench/cc/prepare.py                          # needs the bin/ and build/ of $D
```

`second/diff.json` is `bench/cc/diff.py`'s output over those pages.

`timed.py` needs, in `~/.cache/aloha-claims/bin`, the `bench/cc` drivers `lexbor` and `rust`;
`aloha-021`, `aloha-base` and `aloha-new`, the `ccbench.main` builds of 0.2.1, of
`audit/fixes` (what this branch is stacked on) and of this branch; and `bempty`
and `cempty`, empty Blood and C programs. `$PAGES` holds what `bench/fetch.sh` downloads.

`threads/` parses a list of files on every core and queries one document from all of them, comparing
with a serial run:

```sh
blood build tcheck.main -o /tmp/tcheck && /tmp/tcheck LIST      # add --tsan to the build for ThreadSanitizer
```

Raw timed samples: `results/2026-12-28-timed.json.gz`, with its pauses and discarded units in
`.events`; tables: `timed.md`. Linux runs: `.github/workflows/platforms.yml`.
