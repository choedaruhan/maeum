# 마음 (maeum) 설계 문서

- 날짜: 2027-01-01
- 상태: 승인 대기 (v0)
- 저장소(예정): `~/Code/maeum` (Blood 프로젝트)
- 관련: `byeoljari` (Rust, 별자리) — 독립 유지, 대체하지 않음

## 1. 무엇을, 왜 만드나

**별자리**는 에이전트가 스킬 하나를 잘 고르고 로드하도록 돕는 라우터였다.
**마음(maeum)**은 한 단계 위를 본다: 스킬뿐 아니라 에이전트 하네스 전체(지침·스킬·설정·권한 등)가
**스스로를 조금씩 업그레이드해 나가는 시스템**.

생명체의 호흡을 본뜬다.

- 들이쉬기: 작업에서 일어난 일을 관찰한다.
- 고민하기: "왜 이랬지?" 질문과 가설, 걱정을 만든다.
- 변이: 하네스를 바꿀 후보를 만든다.
- 선택: 격리된 곳에서 검증해 살아남는 것만 남긴다.
- 내쉬기: 통과한 것만 하네스에 반영하고, 기억(버전·일지)으로 남긴다.
- 잠: 쌓인 기록을 다시 읽고 정리하며 새 질문을 만든다.

**헌법: "스스로 느끼고 생각하고 행동한다."**
한 호흡 안에서 느낌(관찰·감각) → 생각(고민·질문·가설) → 행동(변이·검증·반영)이 이어진다.
검증을 통과한 변경은 스스로 판단해 반영하고, 사람에게는 실험으로 답이 나오지 않는
가치·취향의 질문만 일지에 남기며 답이 없어도 멈추지 않는다.

**왜 Blood인가**
- Blood는 early pre-alpha 실험 단계다. 실제 프로젝트 하나를 온전히 지어보는 것이 목적에 맞다.
- Blood의 `needs`/`provide`(효과·서비스) 구조가 "기관(관찰·기억·생각·검증)" 모델과 잘 맞는다.
- `blood check`/`blood test`의 빠른 루프와 내장 가이드가 작은 사이클 반복에 유리하다.

## 2. 목표 (Goals, v0)

- `maeum` Blood CLI가 대상 하네스 디렉터리에서 **한 번의 호흡을 완주**한다:
  관찰 → 고민 → 변이 → 선택 → 반영/기각 → 기록.
- 질문·고민 일지가 쌓이고 조회·답변이 가능하다.
- **검증을 통과한 변이만** 실제 하네스에 반영되고, 모든 반영은 되돌릴 수 있다.
- 상태는 전부 사람과 에이전트가 읽는 파일(JSON/JSONL/Markdown)로 남는다.
- Blood 테스트(`MemFs`·`Clock.Fixed`·가짜 Thinker)로 결정적으로 검증된다.

## 3. 비목표 (Non-goals, v0)

- 백그라운드 데몬, 내장 스케줄러 없음. `maeum breathe` 호출은 외부(cron/타이머)가 한다.
- Blood가 LLM API를 직접 호출하지 않는다.
- 대화 중에 먼저 말을 걸지 않는다. 일지는 pull 방식.
- 하네스 전체를 자유 편집하지 않는다 — 허용된 관리 대상만.
- 별자리 대체, 검색 랭킹 개선은 범위 밖.
- 1차 대상은 macOS(Apple Silicon) + OpenCode 하네스(`~/.config/opencode`). Linux/Windows는 뒤.

## 4. 안티골 (Anti-goals — 이러면 실패)

- **암**: 예산·화이트리스트를 벗어난 무한 자기수정, 되돌릴 수 없는 상태.
- **표류**: 근거와 검증 없이 변경이 반영됨.
- **소음**: 사용자에게 질문 공세를 하거나 답을 강요함.
- **경직**: 테스트가 실제 하네스/실제 시계/네트워크에 좌우되어 실험을 못 함.

## 5. 제약 (Constraints)

- **Blood early pre-alpha**: std만 사용한다(`std.json`, `std.cli`, `std.sys.{Fs,Clock,process,Env}`, `std.test` 등).
  외부 패키지는 최소화. 1.0 전 API가 바뀔 수 있음을 전제로 한다.
- 로컬 우선. 네트워크·텔레메트리 없음.
- "생각"은 지능이 있는 외부 주체(에이전트)가 제공한다. 마음은 그 생각을 삶의 규율
  (근거·격리·검증·기억)에 통과시킨다.
- 이 환경은 macOS 15+ Apple Silicon.

## 6. 접근 방식 (Approaches)

| 안 | 방식 | 판정 |
| --- | --- | --- |
| **A. 하나의 유기체 + Thinker 서비스** | Blood 단일 CLI가 상태·일지·격리·검증·버전을 소유. 질문·가설·변이 생성은 `Thinker` 서비스 경계로 분리. 기본 구현은 "에이전트가 읽고 쓰는 생각 인박스" 파일 | **채택** — Blood `needs`/`provide`와 정확히 맞고, 테스트에서 `FakeThinker`로 교체 가능. 지금의 에이전트 생태계와 바로 연결 |
| B. LLM 직접 호출 | Blood가 `pkg/http`로 LLM API를 불러 스스로 사고 | 기각 — API 키·비용·네트워크, pre-alpha HTTP 스택 의존 |
| C. Blood는 저널·버전만 | 루프 전체를 OpenCode 에이전트가 지휘, Blood는 저장소 | 기각 — "Blood로 만든 유기체"라기엔 몸통이 너무 얇음 |

## 7. 설계

### 7.1 이름과 자리

- 이름: **마음**, 바이너리 `maeum`.
- 새 저장소 `~/Code/maeum` (Blood 프로젝트).
- 대상 하네스와 상태의 결정 규칙:
  - `maeum init --harness <dir>`이 하네스를 정하고 `policy.json`에 **절대 경로**로 기록한다(기본값 `$HOME/.config/opencode`).
  - 이후 명령에서 하네스는 `policy.harness`가 기준이다. `--harness`를 다시 주면 기록과 같을 때만 허용하고, 다르면 사용법 오류(exit 2)로 거부한다.
  - 상태 디렉터리는 환경변수 `MAEUM_STATE`가 있으면 그곳, 없으면 `~/.maeum/`. 사람이 읽는 파일만 둔다. (하네스와 분리)
- 별자리와는 독립. (별자리 로그를 관찰 소스로 읽는 건 후속)

### 7.2 상태 레이아웃

```text
.maeum/
  policy.json                # 관리 범위, 예산, 검증 명령
  events.jsonl               # 관찰된 사건 (append-only)
  cycles/<seq>.json          # 호흡 한 번의 기록과 결과
  journal/entries.jsonl      # 질문·고민·가설·교훈 (append-only, 상태 전이는 새 줄)
  inbox/
    brief-<cycle>.json       # Thinker에게 주는 생각 브리프
    response-<cycle>.json    # Thinker가 돌려주는 응답 (에이전트가 작성)
  quarantine/<candidate-id>/
    manifest.json
    files/...                # 제안된 파일 내용 (하네스 기준 상대 경로)
  versions/<seq>/
    manifest.json            # seq, 시각, 어떤 후보로 만들어졌는지, 관리 단위 해시
    snapshot/...             # 그 버전 시점의 "관리 단위" 상태 (파일 전체 아님)
  versions/ledger.json       # 적용/되돌리기 사건 기록과 current 포인터
  work/                      # 격리 검증용 작업 사본 (휘발성)
```

**관리 단위(managed unit)** = 스냅샷·되돌리기의 최소 단위.
- `rule` → `AGENTS.md`의 관리 블록 **본문**(마커 사이 내용). 파일 전체가 아니다.
- `skill` → `skills/maeum/<id>/SKILL.md` 파일 전체.
- `versions/0/`은 `init` 시점의 관리 단위 상태(없으면 빈 상태)로 시작한다.

### 7.3 관리 대상 화이트리스트 (`policy.json`)

v0 변경 종류는 두 가지뿐이다.

- `rule` — `<harness>/AGENTS.md`의 관리 블록
  (`<!-- maeum:begin -->` ~ `<!-- maeum:end -->`) **내부만** 추가·수정.
  블록 밖의 사람이 쓴 글은 절대 건드리지 않는다. 블록이 없으면 새로 만든다.
- `skill` — `<harness>/skills/maeum/<id>/SKILL.md` **새 파일만**.
  마음이 만든 스킬 네임스페이스. 사람이 만든 기존 스킬 수정은 v0 범위 밖.

향후 후보(비목표 v0): `settings` — `opencode.jsonc`의 권한/설정.
JSONC 주석 보존이 필요해 v0에서 제외.

```json
{
  "harness": "~/.config/opencode",
  "managed": { "rule": "AGENTS.md#maeum", "skill_dir": "skills/maeum" },
  "budgets": {
    "max_candidates_per_cycle": 3,
    "max_changed_bytes_per_cycle": 8192,
    "max_rule_lines": 80
  },
  "checks": [
    {
      "name": "byeol-eval",
      "cmd": ["byeol", "eval", "--set", "heldout-en"],
      "metric_json": "score",
      "must_not_regress": true,
      "timeout_ms": 120000
    }
  ]
}
```

- 예산의 뜻:
  - `max_candidates_per_cycle` — 응답에 담긴 후보 수의 상한. 초과분(응답 순서 뒤쪽)은 사유와 함께 거부하고 나머지는 계속 처리한다.
  - `max_changed_bytes_per_cycle` — **채택된 후보들의 변경 바이트 합**의 상한. 변경 바이트는 관리 단위 기준 diff의 추가+삭제 줄 바이트 합으로 잰다. 후보 하나가 남은 예산을 넘으면 그 후보만 거부하고 다음 후보는 계속 본다.
  - `max_rule_lines` — 변경 후 관리 블록 **전체 줄 수**의 상한(누적 아님).
- 예산 검사는 선택 단계에서 최종적으로 확정된다(채택 전에 다시 계산). 반영 단계는 예산을 다시 보지 않는다.
- **`checks`가 비어 있으면 자동 반영은 일어나지 않는다.** 후보는 격리소에 남고 일지에 제안으로만 표시된다.
- `checks`의 명령은 작업 사본을 대상으로 실행되고, 환경변수 `MAEUM_HARNESS=<사본>`을 받는다.
- 체크 판정 규칙:
  - `metric_json`이 없는 체크: exit 0이면 통과.
  - `metric_json`이 있는 체크: exit 0 + stdout JSON에 그 이름의 숫자 값이 있음 + `must_not_regress`면 `score >= baseline`.
  - 지표가 여러 개면 체크마다 각자의 베이스라인과 비교한다.
  - **베이스라인 자체가 비정상**(exit≠0 또는 지표 없음)이면 그 체크는 `invalid_check`로 기록되고, 모든 후보가 그 체크 때문에 거부된다(원인이 사이클 기록에 남는다).
  - 베이스라인은 사이클당 한 번, 원래 베이스라인 작업 사본에서 잰다. 후보 비교도 항상 이 원래 베이스라인을 기준으로 한다.

### 7.4 한 호흡 `maeum breathe`

상태 기계:

```text
breathe
  ├─ 관찰 (새 사건 수집)
  ├─ 브리프 작성 (inbox/brief-<cycle>.json)
  ├─ 응답 있음? ── 없음 → pending 저장 후 종료(exit 0). 다음 breathe가 이어서 처리
  │                 있음 ↓
  ├─ 응답 검증 (스키마 위반 → 거부, pending 유지, 오류 기록)
  ├─ 변이 (격리 + 화이트리스트/예산 검사)
  ├─ 선택 (작업 사본에서 체크 실행, 베이스라인과 비교)
  ├─ 반영 (통과 후보만, 하나씩, 스냅샷 후 쓰기)
  └─ 기록 (cycles/<seq>.json, 일지 연결)
```

1. **들이쉬기 (Observe)** — 새 관찰을 모아 `events.jsonl`에 append.
   - 소스: `<state>/events/in/*.jsonl` 드롭 파일, `--events <path>`.
   - 각 줄(관대한 스키마): `{"ts":"...","kind":"query|task|failure|feedback|...","text":"...","data":{...}}`
   - id를 부여하고 중복(같은 줄 해시)은 건너뛴다.
2. **브리프 작성** — `brief-<cycle>.json`: 최근 사건, 열린 질문(나이 포함), 최근 반영 이력,
   현재 관리 블록/마음 스킬 요약, 남은 예산, 응답 스키마 안내.
3. **고민 (Thinker 호출)** — `response-<cycle>.json`이 있으면 읽고 검증한다. 없으면 `pending`
   상태를 저장하고 "response needed: <경로>"를 안내한 뒤 exit 0. 다음 `maeum breathe`가 같은 cycle을 이어간다.
4. **변이 (Mutate)** — 응답의 후보를 `quarantine/<id>/`에 쓴다.
   화이트리스트·경로 이탈(`..`, 절대경로, 심볼릭 링크)·예산 검사를 통과 못 하면 거부 사유를 남긴다.
5. **선택 (Select)** — **누적 그리디 방식**으로 후보를 응답 순서대로 하나씩 본다.
   - 작업 사본(`work/`)에 관리 파일(관리 블록 포함 `AGENTS.md`, `skills/maeum/` 전체)을 복사한다.
   - 먼저 베이스라인(미적용 사본)에서 `policy.checks`를 한 번 돌려 지표를 기록한다(7.3 판정 규칙).
   - 후보마다: **지금까지 채택된 후보가 적용된 사본**에 이 후보를 적용한 스크래치 사본에서 체크를 돌린다.
     - 모든 체크 통과 + `metric_json` 체크는 원래 베이스라인 대비 `score >= baseline`(must_not_regress)이면 채택.
     - 실패: 사유를 남기고 거부(격리소에 보관, 참고용). 절대 반영하지 않는다.
   - 동시 채택 규칙:
     - `rule` 후보는 **사이클당 최대 1개** 채택. 이미 `rule`을 채택했으면 뒤의 `rule` 후보는 `deferred`(사유: `rule_already_applied`)로 거부한다.
     - `skill` 후보는 서로 다른 `target`이면 여러 개 채택 가능. 같은 `target` 중복은 먼저 통과한 것만 채택.
   - `rule` 후보의 `content`는 **관리 블록 본문 전체의 새 내용**이다(추가분이 아니라 교체 내용).
   - 타임아웃 제한.
6. **내쉬기 (Apply)** — 채택된 후보를 응답 순서대로 반영한다. 반영 대상은 채택 시점의 누적 상태와 같다.
   - 반영 전 `versions/<seq>/snapshot/`(관리 단위 상태) + 매니페스트(해시) 저장, `seq`는 1부터 증가.
   - 파일 쓰기는 관리 단위에만 한다: `rule`은 마커 사이 본문만 교체(마커가 사라졌으면 `AGENTS.md` 끝에 블록을 다시 만든다),
     `skill`은 `skills/maeum/<id>/SKILL.md`를 새로 쓴다.
   - 쓰기 도중 오류가 나면 그 즉시 직전 스냅샷으로 복원하고 사이클을 실패로 기록한다.
7. **기록** — `cycles/<seq>.json`에 요약. 일지에 반영/기각/질문을 연결한다.
   `versions/ledger.json`의 `current`를 새 `seq`로 옮긴다.

### 7.4.1 되돌리기와 버전 원장

- 버전 = 관리 단위 상태의 스냅샷. `seq 0`은 `init` 시점, `seq N`은 N번째 적용 직후 상태.
- `versions/ledger.json`이 `current`(지금 적용 중인 상태의 seq)와 사건 목록
  (`applied`/`reverted` + 시각 + 대상 seq)을 갖는다.
- `maeum revert --to <X>` — **관리 단위를 버전 X 시점 상태로 되돌린다**(X 이후의 모든 변경을 되돌림).
  - `rule`은 관리 블록 본문만 버전 X의 것으로 바꾼다. `AGENTS.md`의 블록 밖 사람 글은 절대 건드리지 않는다.
  - `skill`은 버전 X에 있던 `skills/maeum/<id>/SKILL.md` 상태(없으면 삭제)로 맞춘다.
  - 스냅샷은 지우지 않는다. `current`를 X로 옮기고 원장에 `reverted` 사건을 남긴다.
- `maeum revert` (인자 없음) — `current - 1`로 되돌린다(`current`가 0이면 "되돌릴 것 없음", exit 0).
- "다시 앞으로": 스냅샷이 남아 있으므로 `maeum revert --to <나중 seq>`로 되돌아갈 수 있다.
- 되돌린 뒤 새 적용이 일어나면: 현재 상태(`current` 시점)를 기준으로 새 `seq = max(seq)+1` 버전을 만든다.
  기존의 더 나중 seq 스냅샷은 삭제하지 않는다.
- 버전 번호는 적용마다 하나씩만 증가한다(되돌리기는 새 버전을 만들지 않는다).

### 7.5 Thinker 응답 스키마

```json
{
  "cycle": 12,
  "mode": "breathe",
  "journal": [
    {"op": "open", "kind": "question|worry|hypothesis|lesson", "text": "...", "evidence": ["e_..."], "ask_human": false},
    {"op": "resolve", "id": "q_...", "answer": "...", "evidence": ["e_..."]},
    {"op": "drop", "id": "q_...", "reason": "..."}
  ],
  "candidates": [
    {
      "kind": "rule|skill",
      "id": "c_...",
      "title": "...",
      "rationale": "...",
      "evidence": ["e_..."],
      "target": "AGENTS.md#maeum  또는 skills/maeum/<id>/SKILL.md",
      "content": "..."
    }
  ]
}
```

- 응답의 `journal`은 질문·고민·가설·교훈의 **생성과 상태 전이**만 담는다.
- `ask_human: true`는 "사람에게 남긴 질문"으로 일지에 표시되며, 답이 없어도 호흡은 계속된다.
- 응답 검증에 실패하면 그 응답은 거부되고 cycle은 pending으로 남는다(오류는 기록).
- `mode`는 `breathe` 또는 `sleep`. `sleep` 응답은 `candidates`가 비어 있어야 하며, 하나라도 있으면
  응답 전체를 거부한다(pending 유지).
- `rule` 후보의 `content`는 관리 블록 본문 **전체의 새 내용**(교체)이다.

### 7.6 질문·고민 일지

- 엔트리: `{id, cycle, kind: question|worry|hypothesis|lesson, text, evidence: [], status: open|answered|dropped, ask_human: bool, created_at, resolved_cycle?, answer?}`
- 상태 전이는 append-only 새 줄로 남기고, 조회 시 id별로 접어 최신 상태를 보여준다.
- `maeum journal` 기본 출력: 열린 것 + 최근 해결된 것. 옵션: `--open`, `--all`, `--ask-human`, `--json`.
- 답을 다는 길: `maeum journal answer <id> "..."` (사람/에이전트), 또는 Thinker 응답의 `resolve`.

### 7.7 되돌리기

7.4.1 참고. 요약: `revert --to <X>`는 관리 단위를 버전 X 상태로 되돌리고(블록 밖 사람 글 불변),
스냅샷은 보존되며, `revert`는 `current - 1`로 간다.

### 7.8 Thinker 서비스

- 개념적 인터페이스: `service Thinker { think(brief) -> response }`.
- 레이어:
  - `Thinker.AgentInbox` (기본): `inbox/brief-<cycle>.json`을 쓰고 `response-<cycle>.json`을 읽는다.
    밖의 에이전트(OpenCode 등)가 브리프를 읽고 응답을 쓰는 파일 프로토콜.
  - `Thinker.Fake` (테스트): 미리 정한 응답을 돌려준다.
- `Thinker.HttpLlm`은 비목표. 인터페이스만 열어둔다.

### 7.9 `maeum sleep` (정리·꿈)

- `sleep`은 **같은 사이클 오케스트레이터의 한 모드**(`kind: "sleep"`)**다. 별도 상태 기계를 두지 않는다.
  - 사이클 번호(`cycles` 시퀀스)를 호흡과 공유한다. 산출 파일도 같은 이름 규칙: `brief-<cycle>.json` / `response-<cycle>.json`.
  - 브리프에 `"mode": "sleep"`을 넣는다. 응답도 `"mode": "sleep"`이어야 하며 `candidates`는 비어 있어야 한다(7.5).
  - 응답이 없으면 `breathe`와 똑같이 pending으로 남고, 다음 `maeum sleep`이 이어서 처리한다(`maeum breathe`는 sleep pending을 건드리지 않는다).
  - 응답으로 질문·교훈만 갱신하고 선택·반영 단계는 건너뛴다.
- 집안일(Thinker 호출 전에 수행): 오래된 열린 질문(기본 14일, 정책으로 조정)을 `dropped(stale)`로 정리,
  오래된 이벤트·격리 항목은 보존 한도에 따라 정리.
- 마음 자체 타이머는 없다. cron 예시만 문서로 제공.

### 7.10 CLI (v0)

```text
maeum init [--harness DIR]
maeum status [--json]
maeum breathe [--events FILE]
maeum journal [--open|--all|--ask-human|--json]
maeum journal answer <id> <text>
maeum revert [--to SEQ]
maeum sleep
```

- 종료 코드: 0 정상(pending 포함), 1 실패, 2 사용법 오류.

### 7.11 코드 구성 (Blood)

| 파일 | 역할 |
| --- | --- |
| `src/main.blood` | CLI 파싱(`std.cli`), 하위 명령 배선 |
| `src/policy.blood` | 정책 로드·검증 |
| `src/events.blood` | 관찰 수집·정규화 |
| `src/journal.blood` | 일지 append/접기/질의 |
| `src/thinker.blood` | Thinker 서비스, AgentInbox, Fake |
| `src/candidates.blood` | 응답 검증, 격리, 화이트리스트·예산 |
| `src/verify.blood` | 작업 사본, 체크 실행, 베이스라인 비교 |
| `src/versions.blood` | 반영·스냅샷·revert |
| `src/cycle.blood` | breathe/sleep 오케스트레이션 |
| `*_tests.blood` | 모듈별 테스트(같은 디렉터리) |

### 7.12 테스트 전략

- 기본: `provide { std.sys.MemFs, std.sys.Clock.Fixed }` + `Thinker.Fake`.
- 경로 이탈·화이트리스트 위반 거부(경로 입력을 프로퍼티 테스트로 퍼징).
- 예산 위반 거부.
- 반영 → revert 왕복 시 하네스가 원상복구됨. **블록 밖 사람이 고친 `AGENTS.md` 내용은 revert 후에도 보존됨.**
- 검증 실패 후보는 실제 파일 변경 0.
- 응답 없는 breathe → pending, 응답을 넣고 재호출 → 완료.
- sleep은 mode=sleep 응답만 받고, candidates가 있으면 응답 거부.
- 예산 초과 후보만 거부되고 나머지 후보는 계속 처리됨.
- 실제 프로세스 실행(체크)은 `TempDir` + 작은 셸 스크립트로 통합 테스트 1~2개.

### 7.13 마일스톤

| 단계 | 내용 |
| --- | --- |
| M0 | `~/Code/maeum` Blood 프로젝트 골격 + CLI + **std 스파이크**(동적 JSON 파싱, `std.cli` 서브커맨드, `std.sys.process`, FS 순회/복사). 여기서 막히면 설계 조정 |
| M1 | policy/state + observe + journal(조회·답변) |
| M2 | Thinker(AgentInbox/Fake) + 브리프·응답 검증 + pending 이어가기 |
| M3 | quarantine + 화이트리스트·예산 |
| M4 | select(작업 사본 + 체크 + 베이스라인 비교) |
| M5 | apply + versions + revert |
| M6 | sleep + status + 에이전트용 사용 안내(브리프→응답 작성 규칙) |

## 8. 빌더 검토에서 내린 결정 (문서에 반영됨)

- **revert와 사람 편집**: 스냅샷과 revert는 파일 전체가 아니라 **관리 단위**(블록 본문 / maeum 스킬 파일)만 다룬다.
  `AGENTS.md` 블록 밖 사람 글은 revert가 건드리지 않는다. 마커가 사라졌으면 끝에 블록을 다시 만든다.
- **rule 후보 의미**: `content`는 블록 본문 전체의 새 내용(교체). 한 사이클에 rule은 최대 1개만 채택,
  skill은 서로 다른 target이면 여러 개, 같은 target 중복은 먼저 통과한 것만.
- **sleep**: 같은 오케스트레이터의 `mode: "sleep"` 사이클. 같은 사이클 번호/브리프/응답 파일 규칙을 쓰고,
  candidates가 있으면 응답 거부, pending은 `maeum sleep`이 재개한다.
- **revert --to**: 버전 X 시점 상태로 되돌림(X 이후 전부 취소). `current` 포인터로 관리.
  스냅샷은 보존, 더 나중 seq로 다시 jump 가능. revert는 새 버전을 만들지 않는다.
- **예산**: 후보 수 상한 초과분은 거부하고 나머지는 계속. 변경 바이트는 채택 후보 누적(diff 추가+삭제 줄 바이트),
  rule 줄 수는 변경 후 블록 전체 줄 수. 초과 후보만 거부하고 다음 후보 계속.
- **체크 판정**: 베이스라인 비정상이면 그 체크는 `invalid_check` → 모든 후보 거부. metric 체크는 각자 자기 베이스라인과 비교.
- **경로 우선순위**: 하네스는 `policy.harness`(init이 절대 경로로 기록)가 기준.
  이후 `--harness`는 기록과 같을 때만 허용. 상태는 `MAEUM_STATE` 또는 `~/.maeum`.

## 9. 빌더에게 남기는 것

- Blood std의 정확한 API 이름·시그니처는 최신 `blood guide`/문서로 구현 시 확인.
- JSON은 동적 값 파싱과 `@derive` 구조체 중 빌더 선택.
- 작업 사본은 관리 파일만 복사할지, 하네스 전체를 복사할지 빌더 선택(관리 파일 + 필요한 주변만 권장).
- 모듈 경계는 7.11을 기본으로 하되 구현하며 조정 가능.
- 테스트 파일 이름·헬퍼 구성은 빌더 재량.

## 10. 리스크와 대응

- **Blood pre-alpha API 변동**: M0 스파이크에서 `std.json`/`std.cli`/`std.sys.process`/FS를 먼저 확인.
  막히면 해당 기능을 우회(예: 서브커맨드 수동 파싱)하거나 범위를 줄인다.
- **외부 체크 명령이 느리거나 불안정**: 타임아웃 + 실패 시 기각(반영 안 함)으로 안전.
- **응답 형식 오류**: 스키마 검증 실패 시 응답 거부, cycle pending 유지, 오류 기록.
- **하네스 경로 오염**: 화이트리스트·정규화·심볼릭 링크 검사로 차단, 테스트로 고정.
