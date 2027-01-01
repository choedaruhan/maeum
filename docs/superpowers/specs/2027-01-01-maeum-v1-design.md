# 마음 (maeum) v1 설계 문서 — 팔식(八識)의 마음

- 날짜: 2027-01-01
- 상태: 승인 대기 (v1)
- 저장소: `~/Code/maeum` (브랜치 `maeum-v1`, `maeum-v0` 위에 쌓임)
- 선행: v0 설계 `docs/superpowers/specs/2027-01-01-maeum-design.md` (v0 = 몸)

## 1. 무엇을, 왜

v0의 마음은 **몸**이었다: 관찰(events) → 고민(Thinker/journal) → 변이(candidates/quarantine)
→ 선택(verify/select) → 반영·되돌리기(versions).

v1은 그 몸에 **마음**을 넣는다.

- 바깥 스킬·문서는 더 이상 라우팅/로드 대상이 아니다. **한 번 읽어 자기 언어로 소화(증류)하고
  원본은 버린다.**
- 소화한 것은 마음이 **직접 쓴 버릇(경험 씨앗, seed)** 으로 쌓인다.
- 버릇은 필요할 때 **꺼내 보고(recall)**, 일반화된 것은 하네스의 몸(관리 블록)에 **체화**된다.
- 정신작용의 구분은 불교의 **팔식(八識)** 을 기관 지도로 삼는다(은유·설계 어휘로만; 교리 구현 아님).

핵심 문장 두 개:

> **꺼내 보는 것은 언제나 자기가 쓴 버릇뿐이다.**
> **원본 스킬은 소화한 뒤 버린다.**

## 2. 팔식 → 마음의 기관

| 식 | 뜻 | 마음에서 | v0 자산 |
| --- | --- | --- | --- |
| 전5식 (前五識) | 감각 | **오문(五門) 관찰**: 작업 이벤트·실패·피드백·드롭 파일을 받아들이는 감각 기관 | `events.ingest`, `events.jsonl` |
| 제6 의식 (意識) | 분별·추리 | **사고(Thinker)**: 질문·가설·후보와 버릇(씨앗)을 쓰는 작용 | `Thinker.AgentInbox`, `response` |
| 제7 말나식 (末那識) | 자기참조 | **자기모델**: 언제나 자기 것(관리 블록·버릇·버전)을 대상으로 안다. 브리프의 `harness`/`journal`/`versions`/`seeds`, `recall`은 자기 버릇만 찾는다 | 브리프, `versions`, `journal` |
| 제8 아뢰야식 (阿賴耶識) | 저장창고 | **버릇**: 씨앗(seed) 저장소. 훈습(薰習)=학습이 씨앗을 심음, 현현=recall·체화로 다시 나타남, 종자(種子)=경험 노트 | 신규 `memory` |

(오온·십이처·십팔계·심소·17찰나는 쓰지 않는다. 팔식만.)

## 3. 원칙

1. **스킬은 로드하지 않는다.** 원본 스킬·문서를 검색/조회/프롬프트 주입하는 기능을 두지 않는다.
2. **학습 재료는 한 번 읽고 소화한 뒤 버린다.** 마음은 원본을 보관·색인하지 않는다.
   (원본 파일 자체의 삭제는 사람 몫 — 비목표)
3. **꺼내 보는 것은 자기가 쓴 버릇뿐.** `recall`/`seeds`는 `memory/seeds/`만 대상으로 한다.
4. **경험은 작게.** 씨앗 수·본문 길이 예산을 두고, 넘치면 잊는다(가지치기).
5. **체화는 기존 규율로.** 관리 블록(rule)으로의 반영은 v0의 격리·검증(`checks`)·버전·되돌리기를 그대로 탄다.
6. **단순함.** 구조 변경·자기 코드 수정·스킬 라우팅 없음. 새 기관은 "버릇"과 "학습" 둘뿐이다.

## 4. 설계

### 4.1 버릇: 씨앗(seeds)

`<state>/memory/seeds/<id>.json` — 한 씨앗 = 한 파일.

```json
{
  "id": "s_0001",
  "title": "실패한 체크는 먼저 기준선을 의심하라",
  "body": "체크가 기준선에서 실패하면 후보를 보기 전에 ...",
  "created_at": 1700000000000,
  "source": "learn",
  "hits": 0,
  "last_recalled_at": null
}
```

- `id`: `s_` + 4자리 이상 0패딩 일련번호. 번호는 **잊은 씨앗을 포함해 단조 증가**한다:
  `memory/seeds/*.json`의 id와 `forgotten.jsonl`의 id 중 가장 큰 번호 + 1. (잊은 뒤 id 재사용 없음)
  `source`: `"learn"` | `"breathe"` | `"sleep"`.
- `body`: Markdown 허용, 바이트 길이 ≤ `memory_max_body_bytes`.
- 잊음 기록: `<state>/memory/forgotten.jsonl` (append-only) 각 줄 `{"id":"s_0001","title":"...","at":<ns>}`.
- 브리프용 정렬(가장 소중한 것부터): `hits` 내림차순 → `last_recalled_at` 내림차순(없음이 가장 오래된 것)
  → `created_at` 내림차순 → `id` 오름차순.
- 잊음(`forget_excess(state, max_seeds, protect_ids)`)의 희생자 순서(가장 덜 소중한 것부터):
  `hits` 오름차순 → `last_recalled_at` 오름차순(없음이 가장 먼저) → `created_at` 오름차순(오래된 것 먼저)
  → `id` 오름차순. **`protect_ids`(이번에 저장한 씨앗들)는 다른 씨앗이 남아 있는 한 희생자로 고르지 않는다**
  — 그래야 버릇이 가득 찬 뒤에도 새로 배운 것이 남는다. 보호할 씨앗만 남았는데도 초과하면 그때는 배치 안에서
  같은 순서로 잊는다.

### 4.2 학습 `maeum learn <path>...`

- 입력: 파일 1개 이상. 디렉터리는 하위 `.md`를 재귀 수집(깊이 ≤ 6, 숨김 디렉터리·`node_modules` 제외, 경로 오름차순).
- 예산: `learn_max_files`(기본 20)개, `learn_max_bytes`(기본 65536)바이트. 넘으면 실행 전 실패(exit 1, 파일을 줄여 다시 실행). 존재하지 않는 경로도 exit 1.
- **재개 규칙:**
  - pending `learn` 사이클이 **없을 때**: `maeum learn <path>...` — 경로가 하나도 없으면 사용법 오류(exit 2).
    재료 수집·예산·경로 검사는 이때만 하고, 실패하면 사이클을 만들지 않고 exit 1.
  - pending `learn` 사이클이 **있을 때**: 인자 없는 `maeum learn`이 그 사이클을 재개한다(브리프의 재료를 그대로 씀;
    파일이 바뀌었거나 사라졌어도 다시 읽지 않는다). 경로 인자를 주면 사용법 오류(exit 2).
  - CLI는 `cycle.has_pending(state, .Learn)`으로 분기한 뒤, 새 사이클일 때만 `learn.collect_materials` 결과를
    `cycle.learn(state, p, materials)`에 넘긴다.
- 사이클: 새 `CycleKind.Learn` (`kind: "learn"`), v0의 pending/resume 기계를 그대로 탄다.
  - **관찰 부작용 없음:** `learn`은 이벤트를 수집(`events.jsonl`)하거나 드롭 파일을 소비하지 않는다.
  - 브리프 `inbox/brief-<seq>.json`: 공통 봉투(`schema`,`cycle`,`mode`,`created_at`,`budgets`,`instructions`) +
    `harness`·`journal`·`versions`·`seeds`(§4.5) + `materials: [{path, name, content}]`.
    `events`는 빈 배열(`[]`)로 들어간다(공통 `Brief` 구조체를 그대로 재사용하되 `materials` 필드를 추가).
  - 브리프 `instructions`: "materials를 읽고 자기 언어로 소화해 seeds를 쓰라. 원문을 베끼지 말라. candidates는 비워라."
- 응답 `inbox/response-<seq>.json`: `{cycle, mode:"learn", journal:[...], seeds:[{title, body}]}`.
  - `candidates`는 비어 있어야 한다(아니면 거부, pending 유지). `journal` op는 v0 규칙(사전 검증 후 적용).
- 처리 순서: 응답 검증 → journal op 적용 → 씨앗 저장(`source:"learn"`, 같은 응답의 씨앗 id들을 `protect_ids`로) → `forget_excess(memory_max_seeds, protect_ids)` → **learn 브리프 파일 삭제**(재료를 품지 않는다) → cycle Done.
  `breathe`/`sleep` 응답의 `seeds`도 같은 방식으로 저장·보호한다.
- 씨앗 검증: `title`·`body`가 비어 있지 않고 `body` 길이 ≤ `memory_max_body_bytes`. 위반 응답은 거부(pending 유지, `last_error`).
- 결과: `Outcome.Learned { stored: u64, forgotten: u64 }`, CLI `learn done: stored N, forgotten M`.
- pending 동안만 learn 브리프가 남는다. 실패·중단 없이 Done이 되면 삭제된다.
- 원본 파일은 삭제하지 않는다(비목표). 브리프·응답 외에 원본 사본을 어디에도 저장하지 않는다.

### 4.3 응답 스키마 확장 (v0 대비)

- `seeds: [{title, body}]` — 모든 mode(`breathe`/`sleep`/`learn`)에서 선택. 고민하다 얻은 경험도 씨앗이 될 수 있다. 저장 시 `source` = 그 사이클의 mode 문자열.
- `mode: "learn"`도 `candidates`가 비어 있어야 한다 → 새 오류 `CandidatesNotAllowed`.
  (`mode: "sleep"`의 기존 `SleepHasCandidates`는 그대로 둔다.)
- 새 오류 `BadSeed` — `seeds` 배열 모양이 틀리거나 title/body가 문자열이 아닐 때(shape 검증).
  길이 초과는 cycle이 막는다(`last_error: "seed_too_large"`, Failed, pending 유지).
- `Response` 구조체에 `seeds: Vec<SeedDraft>` 추가. `SeedDraft { title, body }`는 `maeum.model`.

### 4.4 버릇 꺼내기 `maeum recall`

- `maeum recall "<질의>" [--limit N]`
  - 질의를 공백으로 나눈 토큰(ASCII 소문자화)마다: title에 있으면 +2, body에 있으면 +1.
  - 점수 0인 씨앗은 제외. 점수 내림차순 → `hits` 내림차순 → `id` 오름차순. 상위 `limit`(기본 `recall_default_limit` = 5).
  - 꺼낸 씨앗은 `hits += 1`, `last_recalled_at = now` 로 저장(사용된 버릇).
  - 출력: 씨앗마다 `[s_0001] title (hits N)` 줄 + 빈 줄 + 본문 + 빈 줄. 없으면 `no memories`.
- `maeum recall --id <seed-id>`: 한 씨앗의 본문 전체(역시 hits 갱신). 없으면 stderr 오류 + exit 1.
- `maeum seeds [--json]`: 전체 씨앗 목록 — 기본 `[id] title (hits N)` 줄들, `--json`은 씨앗 객체 배열.
- 두 명령 모두 `--harness`(정책의 harness와 같을 때만)와 `MAEUM_STATE` 규칙을 다른 명령과 똑같이 따른다.

### 4.5 브리프의 버릇 (제7식 자기모델)

- 모든 mode의 브리프에 `seeds`: §4.1 정렬의 상위 `min(10, 전체)` 씨앗. 각 `{id, title, body}` — body는 500바이트에서 UTF-8 경계로 잘라 넣는다.
- 브리프 `instructions`에 "기존 seeds와 겹치지 않는 새 씨앗을 쓰라"를 덧붙인다.
- `breathe`/`sleep` 응답이 보내온 `seeds`도 동일하게 저장(source = mode)되고 `forget_excess`를 탄다.

### 4.6 정책·모델·CLI 확장

- `policy.json` 새 필드(없으면 기본값): `memory_max_seeds` 200, `memory_max_body_bytes` 4096,
  `learn_max_files` 20, `learn_max_bytes` 65536, `recall_default_limit` 5.
  `Policy` 구조체·parse·encode에 반영.
- `model.CycleKind`에 `Learn` 추가, `cycle_kind_str`/`parse_cycle_kind`에 `"learn"`.
- `cycle.Outcome`에 `Learned { stored: u64, forgotten: u64 }` 추가.
- `maeum status` 텍스트에 `seeds: <n>` 줄 추가, `--json`에 `"seeds": n`.
- CLI에 `learn`, `recall`, `seeds` 하위 명령 추가. 기존 명령·종료 코드 규칙(0/1/2) 그대로.

### 4.7 상태 레이아웃 추가

```text
<state>/memory/seeds/s_0001.json ...
<state>/memory/forgotten.jsonl
```

나머지 `<state>/` 레이아웃은 v0 그대로.

### 4.8 코드 구성 (Blood, v0 위에)

| 파일 | 역할 |
| --- | --- |
| `src/memory.blood` (신규) | `Seed`, `SeedDraft`, `load_all`, `store`, `store_many`, `bump/get`, `score`, `recall`, `forget_excess(state, max_seeds, protect_ids)`, 브리프용 `top_for_brief` |
| `src/learn.blood` (신규) | `Material`, `collect_materials(paths, max_files, max_bytes) -> Result<Vec<Material>, str>` |
| `src/response.blood` (수정) | `seeds` 파싱, `BadSeed`, `CandidatesNotAllowed` |
| `src/cycle.blood` (수정) | `learn()` 오케스트레이션, 브리프 `seeds`/`materials`, 응답 `seeds` 저장, learn 브리프 삭제, `Outcome.Learned` |
| `src/policy.blood` (수정) | 새 정책 필드 |
| `src/model.blood` (수정) | `CycleKind.Learn`, `SeedDraft` |
| `src/cli.blood` (수정) | `learn`/`recall`/`seeds`, `status`의 seeds |

### 4.9 테스트 전략

- `memory`: store가 id를 이어 증가시키는지(잊은 뒤에도 `forgotten.jsonl`의 최대 번호 다음부터)·파일 형식, `score` 순수 함수, recall 정렬·limit·hit 갱신·`last_recalled_at` 갱신, `--id`, `forget_excess` 희생자 순서(hits 오름차 → last_recalled_at 오름(없음 먼저) → created_at 오름 → id 오름)와 보호(같은 배치 씨앗은 다른 씨앗이 남아 있는 한 안 잊힘), `forgotten.jsonl`, 예산 내 무시.
- `learn`: 재료 수집(디렉터리 재귀 `.md`, 정렬, 깊이 6, 숨김/node_modules 제외), 파일 수/바이트 초과 오류, 없는 경로 오류.
- `response`: `seeds` 파싱, `BadSeed`, learn+sleep의 candidates 금지(`CandidatesNotAllowed`/`SleepHasCandidates`).
- `cycle`: learn pending(브리프에 materials·harness·journal·versions·seeds·instructions, `events`는 `[]`, `events.jsonl` 무변경) → 응답 → `Learned{stored,forgotten}`, Done 후 learn 브리프 삭제, candidates 있으면 Failed+pending 유지, 잘못된 seed(pending 유지), seeds 길이 초과(Failed, `seed_too_large`), 가득 찬 버릇에 새 씨앗을 넣으면 오래된 비보호 씨앗이 먼저 잊히고 새 씨앗은 남음, breathe 응답의 seeds 저장, 브리프 `seeds` 상위 10·body 500바이트 절단.
- `policy`: 새 필드 기본값·왕복.
- `cli`: `learn` pending 출력→응답 후 완료, pending일 때 경로 인자 없이 재개(경로 인자 주면 exit 2)·경로 없이 새 사이클 시도 exit 2·경로/예산 오류 exit 1, `recall` 출력·hit, `seeds`/`--json`, `status`의 `seeds: n`.
- 회귀: v0 테스트 전부 green 유지.

### 4.10 마일스톤

| 단계 | 내용 |
| --- | --- |
| M1 | `memory` 모듈(store/recall/forget/brief top) |
| M2 | `policy`·`model`·`response` 확장 |
| M3 | `learn` 모듈(재료 수집) + `cycle.learn` 오케스트레이션 |
| M4 | CLI `recall`/`seeds`/`learn`, `status` seeds |
| M5 | 브리프 `seeds` 통합 + 문서(`README`, `docs/agent-protocol.md`) |

## 5. 비목표 / 안티골

**비목표**
- 스킬 라우팅/로드(`find`/`load`), 외부 코퍼스 색인·보관
- 원본 학습 자료 파일의 자동 삭제
- 구조 변경·자기 코드 수정, judge/eval/label, 데몬, 네트워크

**안티골 (이러면 실패)**
- 버릇이 무한정 커짐 → 예산과 잊음으로 차단
- 원본 스킬이 버릇인 척 섞임 → 씨앗은 "마음이 직접 쓴 것"만
- 버릇이 체크·격리·되돌리기 규율 밖에서 하네스를 바꿈 → 체화는 기존 rule 후보 경로만
- 학습 재료가 상태에 영원히 남음 → learn 브리프는 Done 시 삭제

## 6. 빌더에게 남기는 것

- Blood std API의 정확한 이름·시그니처는 v0 스파이크 노트(`docs/notes/blood-api-spike.md`)와 최신 `blood guide`로 확인.
- `memory` 파일/JSON 스키마 헬퍼는 `@derive(std.Json)` 구조체와 `maeum.jsonutil` 중 빌더 선택.
- `collect_materials`의 디렉터리 순회 구현 방식(재귀 함수 vs 명시 스택)은 빌더 재량.
- 브리프 body 절단은 500바이트 기준 UTF-8 경계 보정 함수(`floor_char_boundary` 계열) 사용.
