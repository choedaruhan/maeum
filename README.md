# 마음 (maeum)

> 스스로 느끼고 생각하고 행동하는 마음 — 배우고 기억하며 하네스를 키워간다.

## 정의

**마음(maeum)은 스스로 느끼고 생각하고 행동하며, 바깥의 스킬·문서를 한 번 읽어 자기 언어의 기억(씨앗)으로 소화하고, 그 기억을 꺼내 보며 검증된 경험만 하네스에 체화하는 유기체형 CLI다.**

- **느낌:** 작업 이벤트·실패·피드백을 관찰한다.
- **생각:** 고민하고 질문·가설·변경 후보·기억(씨앗)을 쓴다. 생각은 밖의 에이전트가 Thinker로서 제공한다.
- **행동:** 후보를 격리·검증한 뒤 통과한 것만 하네스(관리 블록·스킬)에 반영하고, 되돌릴 수 있게 기록한다.
- **기억:** 스킬·문서는 로드 대상이 아니라 학습 재료다. 한 번 읽어 자기 말로 소화해 씨앗으로 남기고 원본은 버린다. 기억은 예산 안에서 쌓이고 잊히며, 꺼내 보는 것은 언제나 자기가 쓴 기억뿐이다.

maeum은 Blood로 만든 실험적 CLI다. 대상 하네스(기본 `~/.config/opencode`, 다른 하네스는 `maeum init --harness <dir>`)의 관리 블록
(`AGENTS.md`의 `<!-- maeum:begin -->` ~ `<!-- maeum:end -->`)과 `skills/maeum/<id>/SKILL.md`를
관찰·고민·변경 후보·검증·반영·되돌리기 한다.

**v1의 마음:** 스킬·문서는 로드하는 것이 아니라 **한 번 읽고 소화해 자기 언어의 기억(씨앗)으로
쓰고 원본은 버리는 학습 재료**다. 씨앗은 쌓이고(예산·잊음), `recall`로 자기 기억에서 꺼내 보며,
일반화된 경험은 하네스의 관리 블록에 체화된다.

- **학습 `maeum learn <path>...`** → 브리프의 `materials` → 응답의 `seeds` → 기억에 저장(완료 후 학습 브리프 삭제)
- **기억(씨앗)** `<state>/memory/seeds/<id>.json`, 잊음 `<state>/memory/forgotten.jsonl`
- **꺼내 보기 `maeum recall "<질의>"`** / `maeum recall --id <id>` / `maeum seeds`
- **팔식 매핑(설계 어휘):** 전5식=오문 관찰(이벤트), 제6식=사고(Thinker), 제7식=자기모델(자기 하네스·일지·버전·씨앗), 제8식=기억(씨앗 저장소)

- 상태: `<state>/` — 마음의 집은 하네스와 별개로 **기본 `~/.maeum`** (`MAEUM_STATE`로 지정). 전부 사람이 읽는 JSON/JSONL.
- 생각은 밖의 에이전트가 한다: `inbox/brief-<n>.json` → `inbox/response-<n>.json`
  (자세한 규약은 [docs/agent-protocol.md](docs/agent-protocol.md)).
- 검증을 통과한 후보만 반영되고, 반영된 것은 모두 `maeum revert`로 되돌릴 수 있다.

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
maeum learn
maeum recall "<query>" [--limit N]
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
