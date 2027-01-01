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
- Seed JSON: `{"id","title","body","created_at","source","hits","importance","tone","last_recalled_at","cues","links"}`.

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
{"id":"s_0001","title":"...","body":"...","created_at":0,"source":"learn","hits":0,"last_recalled_at":null}
```

- `maeum recall "<query>" [--limit N] [--json]` searches maeum's own seeds only. Query tokens are
  lowercased, punctuation-trimmed and stopword-filtered; multi-syllable Korean tokens also match by
  character bigrams (so `기준은`/`기준을` still match `기준`). Features are weighted by inverse
  document frequency (rare terms matter more); title and `cues` hits count double a body hit.
  Ties break by importance, tone, hits, id. Returns up to N (default `recall_default_limit` = 5)
  matches, bumps `hits` / `last_recalled_at`, and `--json` prints the seeds as JSON for direct use
  by an agent.
- Each seed may carry **`cues`** (3-5 short retrieval cues: synonyms, situations, example
  questions — stored by the Thinker at learn/breathe/sleep) and **`links`** (up to 8 related seed
  ids). Retrieval matches cues like titles and spreads activation over links: two hops, halving
  the score each hop, with links treated as undirected.
- Tip: ask with short content words (`"심사 기준"`) rather than long sentences, and try two or
  three paraphrases if the first search is thin.
- `maeum recall --id s_0001` prints one seed and bumps it.
- `maeum seeds [--json]` lists all seeds.
- **Sleep consolidation (전식득지):** `maeum sleep` briefs carry up to 50 seeds (ordered by id,
  bodies cut at 500 bytes) instead of the usual 10. The Thinker reviews them and may add `seeds`,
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
