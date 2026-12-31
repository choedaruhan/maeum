# maeum agent protocol

`maeum` is an organism-like harness upgrader. Its body (state, quarantine, checks, versions)
lives in Blood; its thoughts come from an outside agent through the **AgentInbox** file protocol.

## One breath

1. Run `maeum breathe` (or `maeum sleep` for consolidation).
2. If there is no response yet, maeum writes `inbox/brief-<n>.json`, saves the cycle as
   `pending_response`, prints `response needed: <state>/inbox/response-<n>.json` and exits 0.
3. Read the brief. It carries the recent events, open questions, current managed block and
   maeum skills, recent versions, budgets, and the exact response path.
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
  ]
}
```

- `cycle` must equal the brief's `cycle`; `mode` must equal the brief's `mode`.
- `journal` ops may be omitted (empty). `resolve`/`drop` must name an open journal id, or the
  whole response is rejected.
- Candidates may be omitted. `kind: "rule"` targets the managed block in `AGENTS.md`
  (`AGENTS.md#maeum`); `content` is the **whole new block body**. `kind: "skill"` targets
  `skills/maeum/<id>/SKILL.md` where `<id>` equals the candidate `id`.
- `mode: "sleep"` responses must have an empty `candidates` array.
- Candidate ids must match `[a-z0-9][a-z0-9_-]{0,47}`.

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
  "retain_cycles": 50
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
