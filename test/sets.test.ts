import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generate, type SourceInfo } from "../src/generate.ts";
import { ValidationError } from "../src/errors.ts";
import { parseChaos } from "../src/parse.ts";
import { buildSetsFile } from "../src/outputs.ts";
import { validate } from "../src/validate.ts";
import { main } from "../src/cli.ts";

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url);
const raw = (name: string) => readFileSync(fixture(name));
const target = { month: "2026-09", format: "gen9championsvgc2026regmcbo3", cutoff: 1760 };
const source: SourceInfo = { url: null, path: "chaos-sets.json", fetched_at: null, http_last_modified: null, http_etag: null };
const readJson = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const EPS = 1e-9;

function tmp(): string {
  const dir = mkdtempSync(join(tmpdir(), "vgc-usage-stats-"));
  test.after?.(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

type Row = { name?: string; id: string; weight: number; share: number };
const shares = (rows: Row[]) => rows.reduce((a, r) => a + r.share, 0);

test("--sets writes one sets file per species, named in the index and the manifest", async () => {
  const { dir, manifest } = await generate({ target, raw: raw("chaos-sets.json"), source, out: tmp(), sets: true });
  assert.equal(manifest.options.sets, true);
  const index = readJson(join(dir, "index.json"));
  assert.deepEqual(index.species.map((s: { sets_file: string }) => s.sets_file), ["sets/salamencemega.json", "sets/rillaboom.json", "sets/kommoo.json"]);
  for (const s of index.species) {
    assert.ok(manifest.outputs.some((o) => o.path === s.sets_file));
    const f = readJson(join(dir, s.sets_file));
    validate("sets", f);
    assert.equal(f.id, s.id);
    assert.equal(f.total_weight, s.total_weight);
    for (const kind of ["abilities", "items", "moves", "teammates"] as const) {
      const rows: Row[] = f[kind];
      for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1]!.weight >= rows[i]!.weight, `${kind} sorted by weight`);
      for (const r of rows) assert.ok(Math.abs(r.share * f.total_weight - r.weight) < EPS);
    }
    assert.ok(Math.abs(shares(f.abilities) - 1) < EPS, "abilities share sums to 1");
  }

  const rilla = readJson(join(dir, "sets/rillaboom.json"));
  assert.deepEqual(rilla.items.map((r: Row) => [r.id, r.share]), [["miracleseed", 0.75], ["assaultvest", 0.25]]);
  // Moves: shares sum to the four slots; the empty slot keeps Smogon's key, the empty ID. Ties sort by ID.
  assert.ok(Math.abs(shares(rilla.moves) - 4) < EPS);
  assert.deepEqual(rilla.moves.map((r: Row) => r.id), ["fakeout", "grassyglide", "highhorsepower", "uturn", "woodhammer", ""]);
  assert.deepEqual(rilla.teammates.map((r: Row) => [r.name, r.id, r.share]), [["Salamence-Mega", "salamencemega", 0.5], ["Indeedee-F", "indeedeef", 0.25]]);

  // A species whose entry leaves the maps out has empty lists, not a failure.
  const kommo = readJson(join(dir, "sets/kommoo.json"));
  assert.deepEqual([kommo.items, kommo.moves, kommo.teammates], [[], [], []]);
  assert.equal(kommo.abilities.length, 2);
});

test("without --sets nothing about sets is written", async () => {
  const { dir, manifest } = await generate({ target, raw: raw("chaos-sets.json"), source, out: tmp() });
  assert.equal(manifest.options.sets, false);
  assert.equal(existsSync(join(dir, "sets")), false);
  assert.ok(readJson(join(dir, "index.json")).species.every((s: object) => !("sets_file" in s)));
  assert.ok(manifest.outputs.every((o) => !o.path.startsWith("sets/")));
});

test("a set map that is not numbers fails the run; a negative weight fails validation", async () => {
  const bad = JSON.parse(raw("chaos-sets.json").toString("utf8"));
  bad.data.Rillaboom.Moves.fakeout = "many";
  await assert.rejects(generate({ target, raw: Buffer.from(JSON.stringify(bad)), source, out: tmp(), sets: true }), ValidationError);
  const chaos = parseChaos(JSON.parse(raw("chaos-sets.json").toString("utf8")));
  const species = { ...chaos.species[0]!, items: { leftovers: -1 } };
  assert.throws(() => validate("sets", buildSetsFile(target, species)), ValidationError);
});

test("the command line takes --sets", async () => {
  const out = tmp();
  const code = await main(["generate", "--month", "2026-09", "--format", target.format, "--cutoff", "1760", "--out", out,
    "--raw", fixture("chaos-sets.json").pathname, "--sets"], { stdout: () => {}, stderr: () => {} });
  assert.equal(code, 0);
  assert.ok(existsSync(join(out, "2026-09", `${target.format}-1760`, "sets", "rillaboom.json")));
});
