# Changelog

## 0.2.0 (2026-11-30)

Output schema version `1.1.0` (additive).

- `--sets` (`generate({ sets: true })`): one `sets/<speciesid>.json` per species
  with its abilities, items, moves and teammates as `{ id, weight, share }` rows
  (teammates also carry `name`), sorted by weight, nothing dropped. The index
  entries gain `sets_file`. These are the chaos file's marginals, not joint sets
  (SPEC §4.7).
- The manifest's `options` gains `sets`. Without `--sets` every other output is
  what 0.1.0 wrote apart from `schema_version`.
- `parseChaos` returns each species' `abilities`, `items`, `moves` and
  `teammates` maps; a map the file leaves out is empty.
- `--month` is optional for `generate` and `list`: the default is the newest
  month Smogon has the wanted files for (`latestMonth`, `listMonths`). `--raw`
  still needs it.
- `npm test` names the test files by glob (a bare directory is not run by
  current Node 22 releases).

## 0.1.0 (2026-10-13)

First working generator, implementing `docs/SPEC.md` (2026-10-13 revision).

- `generate`: fetch (or `--raw`), parse, derive, validate and write
  `manifest.json`, `index.json`, `spreads/<speciesid>.json` and, with
  `--summary`, `summary.json`. Output schema version `1.0.0`.
- `list`: the chaos files Smogon has for a month.
- Gzipped cache with sidecar, `--refresh` with `If-None-Match`, 3 fetch attempts.
- `--stats` derives Champions final stats with pokemon-showdown pinned at
  `9fb3a5b99f1a0bea17f495c5cc1bfe04fdd19c3e`, proven against a real Battle.
- `--min-share` floor with dropped accounting.
- All nine acceptance tests from the spec run under `node --test`.
