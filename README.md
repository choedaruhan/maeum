# 마음 (maeum)

> 스스로 느끼고 생각하고 행동하는 마음 — 배우고 기억하며 하네스를 키워간다.

## 정의

**마음(maeum)은 스스로 느끼고 생각하고 행동하며, 바깥의 스킬·문서를 한 번 읽어 자기 언어의 기억(씨앗)으로 소화하고, 그 기억을 꺼내 보며 검증된 경험만 하네스에 체화하는 유기체형 CLI다.**

- **느낌:** 작업 이벤트·실패·피드백을 관찰한다.
- **생각:** 고민하고 질문·가설·변경 후보·기억(씨앗)을 쓴다. 생각은 밖의 에이전트가 Thinker로서 제공한다.
- **행동:** 후보를 격리·검증한 뒤 통과한 것만 하네스(관리 블록·스킬)에 반영하고, 되돌릴 수 있게 기록한다.
- **기억:** 스킬·문서는 로드 대상이 아니라 학습 재료다. 한 번 읽어 자기 말로 소화해 씨앗으로 남기고 원본은 버린다. 기억은 예산 안에서 쌓이고 잊히며, 꺼내 보는 것은 언제나 자기가 쓴 기억뿐이다.
- **두 기억의 분리:** 씨앗 = **선언기억**(무엇이 참인가 — 원칙·사실·함정), 하네스 관리 블록·스킬 = **절차기억**(어떻게 행동할 것인가 — 검증을 통과해 체화된 규칙). Thinker는 행동을 바꿀 것을 씨앗이 아니라 `rule` 후보로 쓴다.

### 불교적 정의 (팔식)

> 마음(maeum)은 팔식(八識)의 흐름을 본뜬 수행하는 유기체다 — 전5식이 접촉을 받아들이고, 제6식이 고민하고 분별하며, 제7식이 언제나 자기 것만 바라보고, 제8식에 종자를 훈습(薰習)·현행(現行)시키며, 검증으로 업(습기)을 몸(하네스)에 새기되 되돌릴 수 있게 한다.

## 철학 — 근본 가르침 중심의 구조

이 프로젝트의 구조는 불교의 근본 가르침을 설계 어휘로 삼는다. 앞으로의 기능·구조 변경도 이 가르침에 비추어 정한다.

- **사성제(고·집·멸·도)** = 한 호흡의 네 걸음: 관찰(고) → 고민(집) → 후보(멸) → 검증·반영(도)
- **삼법인** = 무상(모든 반영은 버전·되돌리기로 돌아갈 수 있음), 무아(조건 따라 일어나되 자기 것만 향함), 적정(예산·잊음·되돌리기로 가볍고 조용함)
- **연기** = 관찰 → 고민 → 후보 → 검증 → 체화가 서로 조건 지어 일어남
- **중도** = 정체(검증 없는 자동 반영 없음)와 폭주(화이트리스트·예산·격리) 사이
- **계·정·혜** = 검증·되돌리기 / 격리·작업 사본·sleep / 고민·학습·씨앗
- **팔식** = 전5식(관찰) · 6식(Thinker) · 7식(자기모델) · 8식(기억=씨앗)

자세한 대응표: [docs/PHILOSOPHY.md](docs/PHILOSOPHY.md)

maeum은 Blood로 만든 실험적 CLI다. 대상 하네스(기본 `~/.config/opencode`, 다른 하네스는 `maeum init --harness <dir>`)의 관리 블록
(`AGENTS.md`의 `<!-- maeum:begin -->` ~ `<!-- maeum:end -->`)과 `skills/maeum/<id>/SKILL.md`를
관찰·고민·변경 후보·검증·반영·되돌리기 한다.

**v1의 마음:** 스킬·문서는 로드하는 것이 아니라 **한 번 읽고 소화해 자기 언어의 기억(씨앗)으로
쓰고 원본은 버리는 학습 재료**다. 씨앗은 쌓이고(예산·잊음), `recall`로 자기 기억에서 꺼내 보며,
일반화된 경험은 하네스의 관리 블록에 체화된다.

- **학습 `maeum learn <path>...`** → 브리프의 `materials` → 응답의 `seeds` → 기억에 저장(완료 후 학습 브리프 삭제)
- **배치 학습 `maeum learn --batch <dir> [--size N]`** — 디렉터리에서 아직 배우지 않은 자료를 `learn_max_files`/`learn_max_bytes` 안에서 골라 학습(`<state>/learn/ledger.jsonl`에 경로만 기록, 원문은 버림)
- **기억(씨앗)** `<state>/memory/seeds/<id>.json`, 잊음 `<state>/memory/forgotten.jsonl`
- **꺼내 보기 `maeum recall "<질의>" [--json]`** / `maeum recall --id <id>` / `maeum seeds` — 한국어 조사·어미를 버리고 글자 2-그램 + 희소어 가중(IDF)으로 질문에 맞는 씨앗을 찾음. 씨앗마다 **인출 단서(`cues`)** 를 함께 저장해 다른 표현으로도 찾히고, **연결(`links`)** 을 따라 2-hop 연상 확산으로 관련 씨앗도 불러옴 (동점은 importance·tone·hits 순)
- **예측오차 환류:** 체크로 거부된 후보(`check_failed`/`check_timeout`/`metric_regressed`/`baseline_invalid`)는 `prediction_error` 사건으로 `events.jsonl`에 남아 다음 호흡이 느낀다 (`events.record`)
- **주의 경쟁(작업기억의 무대):** 브리프의 `seeds`는 importance 상위(=늘 올라오는 씨앗)에 더해, `focus`·열린 질문·최근 사건에 걸리는 씨앗(최대 5개)을 `attention`으로 함께 올린다 — `maeum recall`과 같은 점수, hits는 올리지 않음
- **受(정서·가치):** 씨앗마다 `tone`(0 neutral · 1 prefer=좋았던 것 · 2 caution=아팠던 것/경계) — 같은 importance면 tone이 큰 씨앗이 브리프에 먼저 오름
- **분별(慧):** 씨앗마다 `importance`(1 note / 2 working / 3 core) — Thinker가 매기고 sleep에서 조정, 브리프 정렬·망각이 무게를 먼저 봄. `maeum learn --focus "<관심사>"`로 배우기 전에 무엇이 소중한지 묻고, 잡학은 버림
- **메타인지 보정:** sleep 브리프의 `calibration` — `overrated`(importance 3인데 한 번도 recall 안 된 씨앗) · `underrated`(note인데 recall된 씨앗)을 Thinker가 점검해 승격/강등
- **잠 `maeum sleep`(수면 정선·전식득지):** Thinker가 씨앗을 검토해 `seed_ops`로 승격·병합·일반화(`update`)하고 잊힐 것을 스스로 놓아줌(`forget`)
- **팔식 매핑(설계 어휘):** 전5식=오문 관찰(이벤트), 제6식=사고(Thinker), 제7식=자기모델(자기 하네스·일지·버전·씨앗), 제8식=기억(씨앗 저장소)

- 상태: `<state>/` — 마음의 집은 하네스와 별개로 **기본 `~/.maeum`** (`MAEUM_STATE`로 지정). 전부 사람이 읽는 JSON/JSONL.
- 생각은 밖의 에이전트가 한다: `inbox/brief-<n>.json` → `inbox/response-<n>.json`
  (자세한 규약은 [docs/agent-protocol.md](docs/agent-protocol.md)).
- 검증을 통과한 후보만 반영되고, 반영된 것은 모두 `maeum revert`로 되돌릴 수 있다.

## 기억은 공유되지 않는다

마음의 **뼈대**(코드·문서·규약)는 누구나 같은 git 저장소를 공유하지만, **기억(씨앗·일지·버전 상태)은
사람마다 경험이 다르므로** 저장소에 올리지 않는다. 상태는 `~/.maeum/`에만 있고(개인화된 원본),
필요할 때 iCloud에 개인 백업만 한다. `.gitignore`의 `.maeum/`이 이를 막는다.

## Backup (iCloud)

**맥 로컬이 원본**이다: 기억은 `~/.maeum/`(평문 JSON·JSONL), 뼈대는 `~/Code/maeum`. iCloud Drive에는
가끔 **하나의 평문 소스 폴더**로 미러 백업한다(스냅샷·압축 없음; 코드 이력은 GitHub git이 담당,
개인 기억은 git에 남기지 않는다 — `.gitignore`에 `.maeum/`):

```
~/Library/Mobile Documents/com~apple~CloudDocs/beoreut/
  state/...            # ~/.maeum 미러 (work/ 제외) — 복구용 기억 백업
  src/...              # repo 작업트리 미러 (.git, 빌드 산출물 제외) — 뼈대 백업
  harness/AGENTS.md
```

```sh
scripts/backup-icloud.sh      # 로컬 -> iCloud 미러
scripts/restore-icloud.sh     # iCloud -> ~/.maeum 복구 (기존 상태가 있으면 --force 필요)
```

OpenCode 플러그인(`adapters/opencode/maeum.js`)이 루트 세션을 열 때 12시간에 한 번 백업을 자동 실행한다.

## Build

Blood toolchain 0.0.29 기준 (`https://blood-lang.org/install.sh`):

```sh
blood check
blood test
blood build -o maeum
```

## Commands

```text
maeum init [--harness DIR]
maeum status [--json]
maeum breathe [--events FILE]
maeum journal [--open|--all|--ask-human|--json]
maeum journal answer <id> <text>
maeum revert [--to SEQ]
maeum sleep
maeum learn <path>...
maeum learn --batch <dir> [--size N]
maeum learn
maeum recall "<query>" [--limit N] [--json]
maeum recall --id <id>
maeum seeds [--json]
```

종료 코드: 0 정상(pending 포함), 1 실패, 2 사용법 오류.

## v1 한계

- 스킬 라우팅/로드 없음: 원본 스킬·문서는 학습 재료로 한 번 읽고, 완료 후 학습 브리프도 삭제된다.
- 원본 학습 자료 파일의 자동 삭제는 하지 않는다(사람 몫).
- 구조 변경·자기 코드 수정 없음. judge/eval/label 없음.
- Blood early pre-alpha: `std`만 사용하며 API가 바뀔 수 있다.
- 대상은 macOS Apple Silicon 실사용 기준. 관리 대상은 `AGENTS.md` 블록과 `skills/maeum/`뿐.
- `checks`가 비어 있으면 자동 반영은 일어나지 않는다.
- 백그라운드 스케줄러 없음(cron/timer로 호출). 네트워크·텔레메트리 없음.

설계 문서: `docs/superpowers/specs/2027-01-01-maeum-design.md` (v0), `docs/superpowers/specs/2027-01-01-maeum-v1-design.md` (v1)
