# maeum agent protocol

State lives in `~/.maeum` by default (override with `MAEUM_STATE`), independent of the harness
directory recorded in `policy.json`; pick the harness at init (`maeum init --harness <dir>`,
default `~/.config/opencode`).

`maeum` is a mind that learns from study material, keeps its own written memory (seeds), and
upgrades its harness. Its body (state, quarantine, checks, versions) lives in Blood; its thoughts
come from an outside agent through the **AgentInbox** file protocol.

Skills and documents are **study material, not loadable libraries**: `maeum learn` reads them once,
the Thinker distils them into the mind's own seeds, and the source is not kept or consulted again.
What maeum recalls later is always what it wrote itself.

## One breath

1. Run `maeum breathe` (or `maeum sleep` for consolidation).
2. If there is no response yet, maeum writes `inbox/brief-<n>.json`, saves the cycle as
   `pending_response`, prints `response needed: <state>/inbox/response-<n>.json` and exits 0.
3. Read the brief. It carries the recent events, open questions, current managed block and
   maeum skills, recent versions, budgets, memory (`seeds`: top by importance/hits/recency plus
   `attention`: up to 5 extra seeds matched against `focus`, open questions and recent event text),
   and the exact response path.
4. Write `inbox/response-<n>.json` (schema below).
5. Run `maeum breathe` again. maeum finishes the same cycle: it validates the response, applies
   journal ops, quarantines candidates, runs the checks, applies what passes, and records a
   version for each applied candidate.

Anything that fails validation leaves the cycle pending with `last_error` set; nothing is
half-applied to the harness.

## Response schema

```json
{
  "cycle": 12,
  "mode": "breathe",
  "journal": [
    {"op": "open", "kind": "question|worry|hypothesis|lesson", "text": "...", "evidence": ["e_..."], "ask_human": false},
    {"op": "resolve", "id": "q_12_1", "answer": "...", "evidence": ["e_..."]},
    {"op": "drop", "id": "q_12_1", "reason": "..."}
  ],
  "candidates": [
    {
      "kind": "rule|skill",
      "id": "c_12_1",
      "title": "...",
      "rationale": "...",
      "evidence": ["e_..."],
      "target": "AGENTS.md#maeum",
      "content": "..."
    }
  ],
  "seeds": [
    {"title": "...", "body": "..."}
  ]
}
```

- `cycle` must equal the brief's `cycle`; `mode` must equal the brief's `mode`.
- `journal` ops may be omitted (empty). `resolve`/`drop` must name an open journal id, or the
  whole response is rejected.
- Candidates may be omitted. `kind: "rule"` targets the managed block in `AGENTS.md`
  (`AGENTS.md#maeum`); `content` is the **whole new block body**. `kind: "skill"` targets
  `skills/maeum/<id>/SKILL.md` where `<id>` equals the candidate `id`.
- `mode: "sleep"` and `mode: "learn"` responses must have an empty `candidates` array
  (`SleepHasCandidates` / `CandidatesNotAllowed`).
- Candidate ids must match `[a-z0-9][a-z0-9_-]{0,47}`.
- `seed_ops` is optional and allowed only in `mode: "sleep"` (`BadSeedOp` otherwise):
  `{"op":"update","id":"s_0001","title":"...","body":"...","importance":3}` rewrites an existing seed in place
  (keeping its id, source and hits; optional `importance` / `tone` change its weight and feeling tone), and
  `{"op":"forget","id":"s_0002","reason":"..."}` lets a seed go (appended to `forgotten.jsonl` with the reason). Every id must name an existing seed, and an
  update needs a non-empty title/body within `memory_max_body_bytes`, or the whole response is
  rejected (`bad_seed_op` / `seed_too_large`, pending stays).
- `seeds` is optional in every mode: durable lessons written in maeum's own words. Each seed
  needs a non-empty `title` and `body`; `body` must be at most `memory_max_body_bytes`; optional
  `importance` is 1 (note), 2 (working, default) or 3 (core), and optional `tone` is 0 (neutral,
  default), 1 (prefer — what worked) or 2 (caution — what hurt, beware) — anything else is `bad_seed`. A bad
  seed rejects the whole response (`bad_seed` / `seed_too_large`). Stored seeds get an id
  `s_0001`, `s_0002`, ... and `source` equal to the cycle's mode (`breathe` | `sleep` | `learn`).

## Policy and checks

`<state>/policy.json` (written by `maeum init`) controls what maeum may touch:

```json
{
  "harness": "/Users/you/.config/opencode",
  "managed": { "rule": "AGENTS.md#maeum", "skill_dir": "skills/maeum" },
  "budgets": { "max_candidates_per_cycle": 3, "max_changed_bytes_per_cycle": 8192, "max_rule_lines": 80 },
  "checks": [
    { "name": "byeol-eval", "cmd": ["byeol", "eval", "--set", "heldout-en"], "metric_json": "score", "must_not_regress": true, "timeout_ms": 120000 }
  ],
  "question_max_age_days": 14,
  "retain_cycles": 50,
  "memory_max_seeds": 200,
  "memory_max_body_bytes": 4096,
  "learn_max_files": 20,
  "learn_max_bytes": 65536,
  "recall_default_limit": 5
}
```

Each check runs with the working copy in `$MAEUM_HARNESS` and as the working directory.

- No `metric_json`: the check passes when it exits 0.
- With `metric_json`: it must exit 0 and print a JSON object on stdout whose `metric_json` key is
  a number. With `must_not_regress`, the number must be `>=` the baseline run's number.
- If the baseline (the unmodified working copy) fails a check, every candidate is rejected with
  `baseline_invalid`.
- **An empty `checks` array means nothing is ever applied automatically** (`no_checks`).

Checks run on isolated copies under `<state>/work/cycle-<n>/`; the real harness is only written
after a candidate passes and is snapshotted into `versions/<seq>/`.

## Prediction error

When checks reject a candidate (`check_failed`, `check_timeout`, `metric_regressed`,
`baseline_invalid`), maeum records a `prediction_error` event in `events.jsonl`
(`"candidate <id>: <reason>"`, deduped per cycle/kind/text). The next breath sees it in `events`
and in its attention query, so failures become feelings (苦) that shape the next reflection.

## Two memories (선언 vs 절차)

- **Seeds are declarative memory**: what is true — principles, facts, pitfalls. Never store "always do X"
  procedures in seeds.
- **Procedural memory lives in the harness**: the managed `AGENTS.md` block and `skills/maeum` files,
  written only as verified `rule` / `skill` candidates (breathe or learn→breathe). If a seed turns out
  to be a procedure, the Thinker opens a journal question or lowers the seed and proposes a `rule`
  candidate on the next breathe.

## Discernment (慧)

- Every seed carries `importance`: 1 note, 2 working (default for old seeds), 3 core.
  Briefs list seeds by importance first, then hits, recency and age; forgetting
  (`forget_excess`) forgets lower importance first. Core experience outlives trivia.
- `maeum learn --focus "<what matters now>" <paths...>` puts `focus` into the learn brief; the
  Thinker distils only what serves that focus or is a generally durable principle, and skips trivia.
  Open journal questions are in the brief too. `--focus` cannot be combined with resuming a
  pending learn cycle (usage error).
- `maeum sleep` asks the Thinker to review seeds with discernment: promote what proved fundamental
  (importance 3), lower trivia (1), merge duplicates (`update`), let go of stale or wrong seeds.
  Sleep briefs include `calibration`: `overrated` = core seeds (importance 3) never recalled
  (hits 0) — lower unless clearly fundamental; `underrated` = note seeds (importance 1) that were
  recalled (hits > 0) — consider promoting. Other modes carry empty lists.
- Seed JSON v2: `{"schema_version","id","title","body","created_at","source","hits","importance","tone","last_recalled_at","cues","recent_recalls","when","unless","links":[{"target_id","weight_bp","origin","last_reinforced_at","rel"}]}`.
  `when`/`unless` are optional context phrase lists (max 8 phrases, <=120 bytes each) and `rel` is an optional
  synapse relation, one of `requires`, `side_effect`, `contrasts`, `supersedes`, `co_arises` (empty = unspecified).
  Legacy seed JSON without these fields loads with empty lists / empty rel. In responses a link may be a seed id
  string or `{"target_id":"s_0001","rel":"requires"}`; `when`/`unless`/structured links are also accepted in
  sleep `seed_ops` updates (omitted fields are preserved). These fields are schema only for now: retrieval
  ranking and weights do not read them yet.

## Learning: `maeum learn <path>...`

1. Pass one or more files or directories (`*.md`, recursive to depth 6, hidden dirs and
   `node_modules` skipped). They must fit `learn_max_files` files and `learn_max_bytes` bytes;
   otherwise the command fails before creating a cycle (exit 1).
2. maeum writes `inbox/brief-<n>.json` with `mode: "learn"`, the `materials` (path, name, content),
   the `focus` (or null), the existing `seeds` (top 10 by importance/hits/recency, bodies capped at
   500 bytes) and `events: []`.
   Learn does not observe or consume work events.
3. Write `inbox/response-<n>.json` with `"mode": "learn"`, optional `journal` ops, `seeds` written
   in your own words (do not copy the source, do not duplicate existing seeds), and an empty
   `candidates` array.
4. Run `maeum learn` again (no paths) to resume the pending learn cycle. It stores the seeds,
   records the material paths in `<state>/learn/ledger.jsonl` (paths only, never content), prints
   `learn done: stored N, forgotten M`, and deletes the learn brief so the source material is not
   kept in the state directory.
   - `maeum learn --batch <dir> [--size N]` picks up to N (default `learn_max_files`) not-yet-learned
     `.md` files from `<dir>` (within `learn_max_bytes`) for the next batch; when everything under
     `<dir>` has been learned it prints `nothing new to learn`.
   - While a learn cycle is pending, `maeum learn` with no paths resumes it; passing paths while
     pending is a usage error (exit 2). With no pending cycle, paths are required (exit 2).

## Memory: seeds

`<state>/memory/seeds/<id>.json` holds one seed:

```json
{"schema_version":2,"id":"s_0001","title":"...","body":"...","created_at":0,"source":"learn","hits":0,"importance":2,"tone":0,"last_recalled_at":null,"cues":["..."],"recent_recalls":[0],"links":[{"target_id":"s_0002","weight_bp":3500,"origin":"explicit","last_reinforced_at":0}]}
```

- Retrieval (`maeum recall "<query>" [--limit N] [--json]`): BM25 first-pass ignition
  (stopword-filtered tokens exact weight 3; Hangul 2/3-grams weight 1; field weights title 2.5,
  cues 2.0, body 1.0; k1=1.2, b=0.75), then normalized spreading activation (PPR 3 iterations,
  alpha=0.45, epsilon=0.5) over weighted synapses using virtually decayed weights, then ACT-R
  base-level activation (power-law recency from up to 8 `recent_recalls` + older hits) combined
  multiplicatively with importance/tone. Saturation uses `K_sat = 40000 + n*4000` for n seeds.
  Recognition states: `S1 < 4000bp` or (cue coverage `< 4000bp` and `S1 < 7000bp`) -> `miss`
  (empty); `S1 >= 4500bp` and margin `S1/(S2+0.01) >= 1.00` -> `recollected` (top `min(limit,3)`);
  else `familiar` (top `min(limit,7)`). Cue coverage = share of content query tokens with at least
  one matching feature (`coverage_bp` in results). Results inferred only through spreading have
  `inferred: true`.
  `--json` prints `{"status":"recollected|familiar|miss","margin_bp":N,"results":[{"seed":{...},
  "score_bp":N,"inferred":false,"coverage_bp":N}]}`. Only `recollected` recalls bump `hits`/`recent_recalls` and
  reinforce synapses; `familiar`/`miss` are read-only. `recall --id` bumps hits/recent_recalls
  only. `maeum seeds --json` and recall `seed` expose the full v2 seed structure.
- Each seed may carry **`cues`** (3-5 short phrases in 3 layers: direct keywords, situation or
  feeling, abstract principle/example question — stored by the Thinker at learn/breathe/sleep)
  and **`links`** (up to 8 explicit related seed ids; stored as weighted explicit synapses).
  Briefs show seeds in a flat `BriefSeed` view (`links` as string ids, no weights/`recent_recalls`).
- Synapses (`links` stored as objects `{target_id, weight_bp, origin, last_reinforced_at}`):
  explicit default 3500bp with 1500bp floor; learned edges are created/reinforced on co-recall
  (eta=0.15, phi=1+0.15*(imp-1)+0.10*tone, direct->inferred 1.5x) and weakly along co-activated
  existing edges (eta=0.02); lazy decay half-life 30*avg_importance days; learned edges below
  0.05 pruned; outgoing sum capped at 4.0 via scaling; at most 24 links per seed. v1 seed files
  (string links, no schema fields) load as v2 (`links` become explicit 3500bp, `recent_recalls`
  starts from `last_recalled_at` if present) and are written v2 on next write.
- Every seed store/update/forget/recall/reinforce and sleep maintenance appends a line to
  `<state>/memory/history.jsonl` (`{at,kind,ids,cycle,note}`). Before a sleep response mutates
  state (valid response only), maeum snapshots seeds + forgotten log to
  `<state>/snapshots/<seq>/memory/` (keeps 7 newest numeric seqs, idempotent per seq) and runs
  local maintenance (decay, pruning, homeostasis) before applying `seed_ops` and new seeds.
- Ratchet: save `maeum eval --json` as baseline, apply ONE atomic change, save candidate, run
  `maeum verify baseline.json candidate.json`. It passes (exit 0) only when itemwise continuous
  `metric_bp` has improved>=1, regressed=0, no previously-passing case fails, and miss false
  positives do not increase. Failures (exit 1) append a line to `<state>/eval/rejected.jsonl`.
  See `docs/notes/ratchet.md`.
- **Memory ratchet (staging + probation):** new seeds from `breathe`/`sleep`/`learn` go to
  `<state>/memory/staging/seeds/<cand_id>.json` by default (with `_ratchet` metadata) instead of
  active `memory/seeds/`; pass `--direct` to `breathe`/`sleep`/`learn` to store straight into the
  active store. New learned synapses from `recall` are queued in
  `<state>/memory/staging/links.jsonl` instead of mutating active seeds immediately. Active
  retrieval (and therefore `maeum eval`) is unchanged by staged/probation candidates.
  - `maeum staging list` shows candidates, state and event counters.
  - `maeum staging check [--promote-ready]` runs the interference check (`staged` ->
    `probation` on pass, rejected on fail), checks queued link candidates, and with
    `--promote-ready` promotes/evicts probation candidates. `maeum sleep` runs the same
    `--promote-ready` pass after maintenance.
  - Interference check replays the eval cases from `<state>/evals/retrieval.json` with the
    candidate overlaid (leave-one-in) against active-only: rejects on duplicate vocabulary
    overlap >= 0.65 (`duplicate_candidate`), any rank drop of an existing expected seed
    (`interference_rank_drop`), a `recollected` -> non-recollected downgrade
    (`interference_status_drop`), or a miss query becoming non-miss
    (`interference_false_positive`).
  - Probation candidates are never mixed into active recall ranking; after active recall,
    `maeum recall` may append at most one matching probation hint (`[probation] <id>: <title>`,
    JSON `probation_hints`) and logs an `exposed` event to
    `<state>/memory/staging/probation_events.jsonl`. `maeum staging feedback <id> open|ok|bad`
    (and `maeum read <cand_id>`, which logs `opened`) records events. Promotion requires
    `opened>=1 & ok>=1` or `opened>=2 & bad=0` plus a fresh interference check; `bad>=1`, expiry
    after 14 days, or `exposed>=5 & opened=0` evicts the candidate. Rejected/evicted candidates
    and failed links append one line to `<state>/memory/logs/rejected.jsonl`
    (`{ts,kind,id,title,verdict,reason,detail}`); promoted seeds lose `_ratchet` and receive the
    next `s_####` id.
  - `maeum staging promote <id> [--force]` manually promotes a candidate; `--force` bypasses a
    failing interference check but still prints its warning. `staging/` and `logs/` are
    excluded from the iCloud backup.
- Evaluation: `maeum eval [--file <path>] [--json]` reads `<state>/evals/retrieval.json`
  `{"cases":[{"id","category","query","must_include_top3":[],"must_include_top5":[],
  "bonus_associative":[],"must_not_top3":[],"expected_status":"recollected|familiar|miss",
  "shift_days":0}]}` and returns total/passed plus bp metrics recall3, recall5, mrr,
  associative_hit, miss_accuracy, top5_exposure. Read-only; `shift_days` moves the whole
  retrieval clock into the future for that case.
- Tip: ask with short content words (`"심사 기준"`) rather than long sentences, and try two or
  three paraphrases if the first search is thin.
- Passive pointers (use-time learning step 1): the OpenCode plugin runs `maeum recall --passive
  --json --sid <session> <user prompt>` and injects up to 3 pointer cards (id, title, one-line cue)
  into the system prompt; it asks the agent to verify with `maeum read <id>` instead of guessing.
  Each pointer card may also carry 1-2 relation lines (JSON `relations`) built from the seed's
  outgoing links: outgoing `requires` targets on one line, outgoing `side_effect`/`contrasts`
  targets on the next (up to 3 targets per line, with the remaining count).
  `maeum read <id> [--json]` prints one seed without mutating it. Both `--passive` recall and
  `read` are read-only and append events to `<state>/telemetry/telemetry.jsonl`
  (`recall_exposed` with candidate scores/coverage, `seed_opened`); telemetry is excluded from the
  iCloud mirror and will be joined by `sleep` in the deferred-learning step.
- `maeum recall --id s_0001` prints one seed and bumps it.
- `maeum seeds [--json]` lists all seeds.
- **Sleep consolidation (전식득지):** `maeum sleep` briefs carry up to 50 seeds (bodies cut at
  500 bytes): roughly 3/5 are the usual top review by importance/tone/hits/recency, and the rest
  favor seeds still lacking `cues` or `links` so enrichment reaches the whole store over cycles. The Thinker reviews them and may add `seeds`,
  `seed_ops` (`update` to merge/generalize, `forget` to let go), and `journal` ops; `candidates`
  stay empty. A sleep cycle with seed ops applies them after validation, then stores any new seeds.
- When seeds exceed `memory_max_seeds`, `forget_excess` forgets the least valuable seeds first
  (lowest hits, oldest recall, oldest creation, smallest id) and appends `{"id","title","at"}` to
  `<state>/memory/forgotten.jsonl`. Seeds stored in the same response are protected while other
  seeds remain. Ids are never reused, including forgotten ones.
- Briefs carry `seeds`: the top 10 by hits, then recall recency, then creation recency, with
  bodies cut at 500 bytes on a UTF-8 boundary.

The eight-consciousness map used as design vocabulary: five senses = observation events,
sixth consciousness = Thinker (reasoning), seventh = self-model (own harness/journal/versions/
seeds), eighth = storehouse memory (seeds).

## Journal and revert

- `maeum journal` shows open questions plus the last 10 answered ones.
  `--open`, `--all`, `--ask-human`, `--json` narrow the view.
- `maeum journal answer <id> <text>` answers a question (same as a `resolve` op).
- `maeum revert` restores the previous version of the managed units (block body + maeum skills).
  `maeum revert --to <seq>` restores version `<seq>`; snapshots are kept, so you can jump forward
  again. Text in `AGENTS.md` outside the `<!-- maeum:begin -->` / `<!-- maeum:end -->` block is
  never touched.

## Cadence

maeum has no daemon. Run it from cron or a timer, for example:

```cron
0 9 * * *  /path/to/maeum breathe
0 22 * * * /path/to/maeum sleep
```

Both commands exit immediately when the response is missing; the next run picks the pending
cycle up once the agent has written the response.
