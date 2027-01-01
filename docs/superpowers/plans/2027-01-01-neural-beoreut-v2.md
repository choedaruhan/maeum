# 신경망 버릇 (v2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the seed store into an associative memory: BM25 + normalized spreading activation (PPR) + ACT-R base-level activation + recognition states (`recollected`/`familiar`/`miss`), with Hebbian weighted synapses, decay, pruning, homeostasis, sleep maintenance, history log, snapshots, and an eval runner.

**Architecture:** `memory` owns plain JSON storage (schema v2, v1-compatible loader); `fixed` holds deterministic integer basis-point math; `synapse` holds Hebbian weight math; `retrieval` owns BM25/PPR/ACT-R/recognition and recall side effects; `evalrun` measures retrieval read-only; `cycle`/`cli` call these modules. Thinker-facing briefs keep a flat `BriefSeed` view with link ids only.

**Tech Stack:** Blood 0.0.29, std only, `blood check`, `blood test`, `blood build -o maeum`.

**Spec:** `docs/superpowers/specs/2027-01-01-neural-beoreut-design.md`

## Global Constraints

- Blood standard library only, offline, no external packages or network.
- Deterministic: integer basis-point (bp, 0..10000) arithmetic only; no `f64` in stored/compared scores; every sort has a total tie-break chain ending in id ascending.
- Plain-text JSON/JSONL in `~/.maeum`; personal memory never committed to git; eval datasets live under `<state>`.
- v1 seed files must load without loss and be written as v2 on next write.
- Thinker response JSON keeps `links` as string id arrays and `cues` as string arrays; `recent_recalls`/weights are local-engine owned.
- Existing 130 tests keep passing; new behavior gets unit/integration tests.
- Constants: `SEED_SCHEMA_VERSION=2`, explicit weight 3500bp, link cap 24, search-top 8, floor 1500bp, prune <500bp, out-sum cap 40000bp, `eta_co=1500bp`, direct→spread factor 1.5, `eta_spread=200bp`, `alpha=4500bp`, `epsilon=5000bp`, `T=3`, `K_sat=40000bp`, thresholds miss<1800bp, recollect ≥4500bp and margin ≥13500bp, betas 2500/2000/1000bp.

## Review Focus

- v1 seed JSON with string `links` and missing v2 fields loads intact and stays retrievable (Task 1 test).
- Corrupt seed file or a synapse pointing to a missing id is ignored without crashing or creating phantom nodes (Task 1/2 tests).
- Empty, punctuation-only or stopword-only query yields `miss` and empty results with no side effects (Task 2 test).
- Repeated same-query `recall` does not grow weights without bound (cap/scale/floor) (Task 3 test).
- Invalid sleep response produces no snapshot/mutation; a retried valid completion snapshots exactly once (Task 4 test).

---

### Task 1: Schema v2 storage, v1 loader, and BriefSeed view

**Files:**
- Modify: `src/model.blood`, `src/memory.blood`, `src/response.blood`, `src/cycle.blood`, `src/cli.blood`
- Modify tests: `src/memory_tests.blood`, `src/cycle_tests.blood`, `src/cli_tests.blood`

**Interfaces:**
- Produces in `maeum.model`:
  - `pub const SEED_SCHEMA_VERSION: u64 = 2`, `pub const EXPLICIT_LINK_DEFAULT_BP: u64 = 3500`, `pub const LINK_MAX: u64 = 24`
  - `@derive(std.Eq, std.Show, std.Json) pub struct Synapse { pub target_id: str, pub weight_bp: u64, pub origin: str, pub last_reinforced_at: u64 }`
- Produces in `maeum.memory`:
  - `Seed` gains `pub schema_version: u64 = 2`, `pub recent_recalls: Vec<u64> = []`, and its `links` is now `Vec<maeum.model.Synapse> = []`.
  - `pub fn parse_seed_json(text: str) -> Option<Seed>` (accepts v1 string links and v2 object links; v1 `last_recalled_at` → `recent_recalls=[t]`, string links → explicit 3500bp `last_reinforced_at=0`).
  - `pub fn links_from_ids(ids: [str], now_ns: u64) -> Vec<maeum.model.Synapse>` (valid ids, dedup, cap 24, explicit 3500bp).
  - `pub fn write_seed(state: str, s: Seed) -> ()` becomes `pub`.
  - `update_seed_full(state, id, title, body, importance, tone, cues, links, now_ns)`: when `links` is `.Some`, replace only `explicit` synapses (same target keeps weight/timestamp; new gets 3500bp/now), preserve `learned`.
- Produces in `maeum.cycle`: private `BriefSeed` (`id,title,body,created_at,source,hits,importance,tone,last_recalled_at,cues,links: Vec<str>`) serialized in briefs; links = synapse target ids sorted by weight desc then id asc.

- [ ] **Step 1: Write failing schema tests** in `src/memory_tests.blood`:
  - `test "v1 seed json loads as v2"`: write `{"id":"s_0001","title":"T","body":"B","created_at":1,"source":"learn","hits":2,"importance":3,"tone":1,"last_recalled_at":5,"cues":["c"],"links":["s_0002"]}` via `MemoryFs`; assert `load_all` returns schema_version 2, `recent_recalls == [5]`, one synapse `target_id=="s_0002"`, `weight_bp==3500`, `origin=="explicit"`.
  - `test "v2 seed roundtrips structured links"`: store with `store_full_ext(..., links=["s_0009"], now_ns=7)`, reload, assert synapse fields and `cues` preserved.
  - `test "update replaces explicit links but keeps learned"`: seed with explicit `s_0002` and learned `s_0003`; update links to `["s_0004"]`; assert only explicit replaced, learned survives.
- [ ] **Step 2: Run** `blood test -k "v1 seed json"` — expect fail/compile error on missing fields.
- [ ] **Step 3: Implement** `Synapse`/constants in model; replace memory `Seed` links type and all `Seed { ... }` literals; implement `parse_seed_json`, use it in `load_all`/`get`; adapt `store_full_ext`/`update_seed_full` signatures and callers (`cycle.blood` sleep update passes `now`); update response parsing stays string links; add `BriefSeed` conversion in `cycle.build_brief`.
- [ ] **Step 4: Add brief view test** in `src/cycle_tests.blood`: sleep/breathe brief JSON seed has `links` array of strings (not objects) and no `weight_bp`/`recent_recalls`.
- [ ] **Step 5: Run** `blood test` — expect all pass (`failed=0`).
- [ ] **Step 6: Commit** `feat(memory): seed schema v2 with structured synapses and v1-compatible loader`.

---

### Task 2: Retrieval core (BM25, PPR, ACT-R, recognition) and CLI

**Files:**
- Create: `src/fixed.blood` (`namespace maeum.fixed`), `src/retrieval.blood` (`namespace maeum.retrieval`), `src/retrieval_tests.blood`
- Modify: `src/memory.blood` (remove/replace old rank/search/recall), `src/cycle.blood` (attention uses retrieval.search), `src/cli.blood`, `src/cli_tests.blood`, `src/cycle_tests.blood`, `src/memory_tests.blood`

**Interfaces:**
- `maeum.fixed`: `pub const BP: u64 = 10000`; `pub fn mul_bp(a: u64, b: u64) -> u64`; `pub fn sat_bp(x: u64) -> u64`; `pub fn idf_bp(n: u64, df: u64) -> u64`; `pub fn decay_bp(weight_bp: u64, elapsed_days: u64, half_life_days: u64) -> u64`; `pub fn sigmoid_bp(x_bp: i64) -> u64`; `pub fn base_bp(recent: [u64], hits: u64, created_at: u64, now_ns: u64) -> u64` (returns 0..10000 `σ(B)`).
- `maeum.retrieval`:
  - `@derive(std.Eq, std.Show) pub enum Recognition { Recollected, Familiar, Miss }`; `pub fn status_str(r: Recognition) -> str` (`"recollected"|"familiar"|"miss"`).
  - `@derive(std.Eq, std.Show) pub struct RankedSeed { pub seed: maeum.memory.Seed, pub score_bp: u64, pub inferred: bool }`
  - `@derive(std.Eq, std.Show) pub struct Retrieval { pub status: Recognition, pub margin_bp: u64, pub results: Vec<RankedSeed> }`
  - `pub fn retrieve(state: str, query: str, limit: u64, now_ns: u64) -> Retrieval needs { std.sys.Fs } fails { std.sys.IoError }` (read-only, virtual decay via `maeum.synapse.effective_weight` — Task 3 provides identity-weight fallback first: use link.weight_bp during Task 2).
  - `pub fn search(state: str, query: str, limit: u64, now_ns: u64) -> Vec<maeum.memory.Seed>`
  - `pub fn recall(state: str, query: str, limit: u64, now_ns: u64) -> Retrieval`
- Behavior:
  - Features: lowercased, punctuation-trimmed, stopword-filtered tokens (exact weight 3), Hangul tokens with ≥3 chars add all 2-grams (weight 1) and 3-grams (weight 1); dedupe keeping max weight. (Lift `trim_token`/`is_stopword`/`char_bounds` from `memory.blood`.)
  - BM25 per feature over fields title(25000bp), cues(20000bp), body(10000bp), `k1=1.2`, `b=0.75`, integer arithmetic; idf from `maeum.fixed.idf_bp`.
  - `a0 = raw*10000/(raw+40000)`, keep top 20, top score >0 only.
  - PPR 3 iterations: `a_next[j] = mul_bp(5500, a0[j]) + mul_bp(4500, inflow_j)` where `inflow` uses `P_uv = w_uv/(out_sum_u + 5000)`; weights = `link.weight_bp` (Task 3 swaps to effective weight). `inferred = a0_i == 0`.
  - Final score: `S_i = mul_bp(a3_i, 10000 + mul_bp(2500, sigmoid_bp(base_bp(...))) + 2000*(importance-1)/2 + 1000*tone/2)`.
  - Thresholds: `S1 < 1800` → Miss (empty); `S1 >= 4500` and `margin_bp = S1*10000/(S2+100) >= 13500` → Recollected (top `min(limit,3)`); else Familiar (top `min(limit,7)`).
  - `search` returns result seeds (read-only). `retrieve` no writes. `recall`: if Recollected, for each result seed set `hits+1`, `last_recalled_at=now`, append `recent_recalls` keeping last 8, write seed; other statuses no writes.
- CLI: `maeum recall "<q>" --json` prints `{"status":"...","margin_bp":N,"results":[{"seed":{...},"score_bp":N,"inferred":false}]}`; plain prints `status: <status>` then seeds (miss prints no memories). `maeum recall --id --json` prints v2 seed JSON. Update `usage` unchanged.

- [ ] **Step 1: Write failing fixed-point tests** (`src/retrieval_tests.blood`): `mul_bp(5000,5000)==2500`, `idf_bp` decreases as df grows, `decay_bp(10000,0,45)==10000`, `decay_bp(10000,45,45)` in `4900..5200`, `decay_bp(10000,90,45)` in `2300..2700`, `base_bp` higher for recent/recalled seeds, `sigmoid_bp` monotone and bounded.
- [ ] **Step 2: Run** `blood test -k "fixed"` — expect fail (module missing).
- [ ] **Step 3: Implement** `src/fixed.blood` with integer approximations/lookup tables (no floats).
- [ ] **Step 4: Write failing retrieval tests** in `src/retrieval_tests.blood`:
  - Korean query with particle matches seed (`기준을` matches `기준`); stopword-only query returns Miss with empty results.
  - `recollected` when only one strong match; `familiar` with two near-equal matches (assert status Familiar and ≤7 results); `miss` on unrelated query.
  - title/cues hits rank above body-only hit; rare term outranks common term.
  - read-only: `retrieve` and `search` leave `hits`/file contents unchanged; `recall` bumps only on Recollected; `recall` on Miss/Familiar does not bump hits.
  - deterministic: two identical `retrieve` calls return identical ids/scores.
  - corrupt seed file / dangling link target ignored without trap.
- [ ] **Step 5: Run** `blood test -k "retrieval"` — expect fail.
- [ ] **Step 6: Implement** `src/retrieval.blood`; move query feature helpers out of `memory.blood`; switch `cycle.build_brief` attention to `maeum.retrieval.search(state, q, 5, now_ns)`; switch `cli.run_recall` to `maeum.retrieval.retrieve/recall` with the new JSON shape; update affected tests (`cli_tests`, `cycle_tests`, memory tests that called old search/recall) to the new APIs.
- [ ] **Step 7: Run** `blood test` — expect `failed=0`.
- [ ] **Step 8: Commit** `feat(retrieval): BM25, normalized spreading, ACT-R scoring and recognition states`.

---

### Task 3: Hebbian synapses, decay, pruning, homeostasis, and sleep maintenance

**Files:**
- Create: `src/synapse.blood` (`namespace maeum.synapse`), `src/synapse_tests.blood`, `src/consolidate.blood` (`namespace maeum.consolidate`)
- Modify: `src/retrieval.blood`, `src/cycle.blood`, `src/memory.blood` (forget/update history later), tests

**Interfaces:**
- `maeum.synapse`:
  - `pub const EXPLICIT_FLOOR_BP: u64 = 1500`, `pub const PRUNE_BP: u64 = 500`, `pub const OUT_CAP_BP: u64 = 40000`, `pub const ETA_CO_BP: u64 = 1500`, `pub const ETA_SPREAD_BP: u64 = 200`, `pub const TAU_DAYS_PER_IMP: u64 = 30`.
  - `pub fn effective_weight(link: maeum.model.Synapse, avg_imp: u64, now_ns: u64) -> u64` — virtual decay `decay_bp(weight_bp, elapsed_days, max(30, 30*avg_imp))`; explicit floored at 1500.
  - `pub fn reinforce_pair(seed: maeum.memory.Seed, target_id: str, now_ns: u64, eta_bp: u64, other_imp: u64, other_tone: u64, avg_imp: u64) -> maeum.memory.Seed` — decay current edge to now, `w' = w + eta*(1-w)*phi`, phi = `10000 + 1500*(imp-1) + 1000*tone` (bp); create learned edge if absent; enforce cap 24 dropping weakest learned; set `last_reinforced_at=now`.
  - `pub fn maintain_seed(seed: maeum.memory.Seed, now_ns: u64) -> maeum.memory.Seed` — decay all edges (persist with `last_reinforced_at=now`), drop learned `<500bp`, scale outgoing sum to ≤40000bp.
- `maeum.consolidate`: `pub fn maintain(state: str, now_ns: u64) -> u64 needs { std.sys.Fs } fails { std.sys.IoError }` — load all, apply `synapse.maintain_seed`, write back (pub `memory.write_seed`), return count of changed seeds.
- `retrieval.recall` adds reinforcement: for Recollected results (top ≤3), all unordered pairs: direct→inferred direction eta=2250bp (1.5×), otherwise 1500bp each way; plus for every existing synapse whose both endpoints final activation ≥3000bp, reinforce existing edge with eta=200bp. Persist updated seeds.
- `cycle.sleep` completion: after response validation, run `consolidate.maintain(state, now)` before applying `seed_ops` and storing new seeds.

- [ ] **Step 1: Write failing synapse tests**:
  - `effective_weight` decays virtually, explicit never below 1500.
  - `reinforce_pair` `eta=1500`, `phi=10000`, `w=0` → `1500`; repeated at same `now` converging toward 10000 without exceeding it; explicit→learned creation has `origin=="learned"`.
  - learned edge `<500bp` dropped by `maintain_seed`; outgoing sum >40000 scaled to ≤40000; cap 24 drops weakest learned.
  - repeated 50 same-query recalls: max edge weight ≤10000 and outgoing sum ≤40000.
- [ ] **Step 2: Run** `blood test -k "synapse"` — expect fail.
- [ ] **Step 3: Implement** `src/synapse.blood`; wire effective weights into retrieval PPR; implement recall reinforcement; implement `src/consolidate.blood`; call maintain in sleep completion (Task 4 snapshot will precede it — for now place before seed_ops).
- [ ] **Step 4: Add cycle test** in `src/cycle_tests.blood`: sleep valid response applies decay before new seeds; new seed's explicit link has weight 3500 and full timestamp (not decayed in same cycle).
- [ ] **Step 5: Run** `blood test` — expect `failed=0`.
- [ ] **Step 6: Commit** `feat(synapse): Hebbian weighted links with decay, pruning, homeostasis and sleep maintenance`.

---

### Task 4: History log, sleep snapshots, backup exclusion

**Files:**
- Modify: `src/memory.blood`, `src/retrieval.blood`, `src/consolidate.blood`, `src/cycle.blood`, tests (`src/memory_tests.blood`, `src/cycle_tests.blood`)
- Modify: `scripts/backup-icloud.sh`, `README.md`

**Interfaces:**
- `maeum.memory`:
  - `@derive(std.Json) priv struct HistoryLine { at: u64, kind: str, ids: Vec<str>, cycle: Option<u64>, note: str }`
  - `pub fn append_history(state: str, kind: str, ids: [str], cycle: Option<u64>, note: str, now_ns: u64) -> () needs { std.sys.Fs } fails { std.sys.IoError }` appends to `<state>/memory/history.jsonl`.
  - Called: `store_full_ext` → `seed_stored`; `update_seed_full` → `seed_updated`; `forget_seed`/`forget_excess` → `seed_forgotten`; `retrieval.recall` → `recalled` (ids returned) and `reinforced` (ids touched); `consolidate.maintain` → `sleep_maintained` (note count).
- `cycle.sleep`:
  - `priv fn snapshot_sleep(state: str, seq: u64) -> () needs { std.sys.Fs } fails { std.sys.IoError }`: no-op if `<state>/snapshots/<seq>` exists; copy every `<state>/memory/seeds/*.json` and `forgotten.jsonl` to `<state>/snapshots/<seq>/memory/`; keep snapshots with 7 highest numeric `<seq>` directories, remove others.
  - Call order in completing invocation: validate response → parse/validate seeds & seed_ops → snapshot → consolidate.maintain → apply journal ops → seed_ops → store seeds → forget_excess → done. Invalid responses return before snapshot. Pending-creation invocation unchanged.
- `scripts/backup-icloud.sh`: when mirroring state exclude both `./work` and `./snapshots` (and document in README backup section).

- [ ] **Step 1: Write failing tests**:
  - memory history: store/update/forget each append a valid JSON line with expected `kind` and `ids`.
  - snapshot: sleep invalid response (bad json) leaves `snapshots/` absent and state unchanged; then valid response creates `snapshots/<seq>/memory/seeds/*.json`; re-running same seq does not duplicate or change snapshot; 8 sleep cycles leave 7 highest snapshots.
  - backup script manual check: run `scripts/backup-icloud.sh` against temp `MAEUM_BACKUP_DIR` with a `snapshots/` dir and assert `snapshots` absent in mirror `state/`.
- [ ] **Step 2: Run** `blood test -k "snapshot"` — expect fail.
- [ ] **Step 3: Implement** history helpers and calls; snapshot function and ordering in `cycle.sleep`; backup prune change.
- [ ] **Step 4: Run** `blood test` — expect `failed=0`.
- [ ] **Step 5: Commit** `feat(state): seed history log and pre-sleep snapshots`.

---

### Task 5: Eval runner and CLI `maeum eval`

**Files:**
- Create: `src/evalrun.blood` (`namespace maeum.evalrun`), `src/evalrun_tests.blood`
- Modify: `src/cli.blood`, `src/cli_tests.blood`, `README.md`

**Interfaces:**
- `maeum.evalrun`:
  - `pub struct EvalCase { pub id: str, pub category: str, pub query: str, pub must_include_top3: Vec<str>, pub must_include_top5: Vec<str>, pub bonus_associative: Vec<str>, pub must_not_top3: Vec<str>, pub expected_status: str, pub shift_days: u64 }`
  - `pub struct EvalOutcome { pub id: str, pub passed: bool, pub status: str, pub top3: Vec<str>, pub expected_status_ok: bool, pub missing_top3: Vec<str>, pub missing_top5: Vec<str>, pub forbidden_top3: Vec<str> }`
  - `pub struct EvalSummary { pub total: u64, pub passed: u64, pub recall3_bp: u64, pub recall5_bp: u64, pub mrr_bp: u64, pub associative_hit_bp: u64, pub miss_accuracy_bp: u64, pub top5_exposure_bp: u64, pub outcomes: Vec<EvalOutcome> }`
  - `pub fn parse_cases(text: str) -> Vec<EvalCase>` (missing arrays → empty, missing `shift_days` → 0, unknown invalid fields skipped? malformed case with empty id/query skipped).
  - `pub fn run(state: str, cases_path: str, now_ns: u64) -> Result<EvalSummary, str> needs { std.sys.Fs } fails { std.sys.IoError }` — calls `retrieval.retrieve(state, query, 5, now_ns + shift_days*86_400_000_000_000)` only (no writes), computes pass per spec rules and metrics in bp.
- CLI `maeum eval [--file <path>] [--json]`, default `<state>/evals/retrieval.json`; human output prints per-case `pass/fail id status` and summary lines; `--json` encodes `EvalSummary`; usage string adds `eval`.

- [ ] **Step 1: Write failing eval tests**:
  - parse cases with defaults; empty/malformed skipped.
  - synthetic state with 4 seeds; fixture cases for recollected pass, wrong status fail, must_not_top3 fail, miss pass, pass rates; assert metric values in bp (exact expected numbers for simple fixture) and `top5_exposure_bp` max share.
  - read-only: hits, files, history unchanged after `run`.
  - `shift_days`: seed with `recent_recalls` old vs new ranks higher with positive shift (time passes → recency decays).
  - CLI `maeum eval --json` returns parseable summary; missing file returns exit 1.
- [ ] **Step 2: Run** `blood test -k "eval"` — expect fail.
- [ ] **Step 3: Implement** `src/evalrun.blood`, CLI parsing/dispatch, tests, README command.
- [ ] **Step 4: Run** `blood test` — expect `failed=0`.
- [ ] **Step 5: Commit** `feat(eval): deterministic retrieval evaluation runner`.

---

### Task 6: Thinker prompts, docs, final verification, and live-state follow-up

**Files:**
- Modify: `src/cycle.blood` (instructions), `docs/agent-protocol.md`, `README.md`, `docs/notes/mental-models.md`
- Rebuild/install binary and mirror backup.

- [ ] **Step 1: Update Thinker instructions** in `src/cycle.blood`:
  - learn/sleep/breathe guidance says `cues` should be 3 layers: direct keywords, situation/feeling, abstract principle/example question; `links` are explicit connections; weights/`recent_recalls` are engine-owned.
  - add a cycle test asserting the learn instruction contains `"3 layers"` or the chosen exact phrase.
- [ ] **Step 2: Update docs**: README (retrieval statuses, schema v2, eval command, snapshots/history, `recall --json` shape), `docs/agent-protocol.md` (seed JSON v2, `recall --json` object, eval file shape/metrics, sleep snapshot/order, Hebbian notes), `docs/notes/mental-models.md` (Hebbian + PPR + ACT-R + recognition mapping). Update existing doc lines describing old 2-hop spreading and old `recall --json` array.
- [ ] **Step 3: Run** `export PATH="$HOME/.blood/bin:$HOME/.local/bin:$PATH" && blood test 2>&1 | tail -1 && blood check 2>&1 | tail -1 && blood build -o maeum && cp maeum ~/.local/bin/maeum` — expect tests `failed=0`, `ok: check`, `ok: built`.
- [ ] **Step 4: Commit & push** `docs+prompts: neural beoreut v2 documentation`; run `scripts/backup-icloud.sh` and verify `beoreut/` mirror updated, `state/snapshots` excluded.
- [ ] **Step 5: Report live follow-up (not code)**: M4 — write 30-case personal eval set at `~/.maeum/evals/retrieval.json`, run `maeum eval` baseline, run `maeum sleep` so Thinker backfills cues/links/cues-3-layer for existing 134 seeds, tune only if metrics regress.
