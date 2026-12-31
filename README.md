# 마음 (maeum)

> 스스로 배우고 기억하며 하네스를 키워가는 마음. "옳음은 각자가 판단한다."

maeum은 Blood로 만든 실험적 CLI다. 대상 하네스(기본 `~/.config/opencode`)의 관리 블록
(`AGENTS.md`의 `<!-- maeum:begin -->` ~ `<!-- maeum:end -->`)과 `skills/maeum/<id>/SKILL.md`를
관찰·고민·변경 후보·검증·반영·되돌리기 한다.

- 상태: `<state>/` (기본 `<harness>/.maeum`, `MAEUM_STATE`로 지정). 전부 사람이 읽는 JSON/JSONL.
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
```

종료 코드: 0 정상(pending 포함), 1 실패, 2 사용법 오류.

## v0 한계

- Blood early pre-alpha: `std`만 사용하며 API가 바뀔 수 있다.
- 대상은 macOS Apple Silicon 실사용 기준. 관리 대상은 `AGENTS.md` 블록과 `skills/maeum/`뿐.
- `checks`가 비어 있으면 자동 반영은 일어나지 않는다.
- 백그라운드 스케줄러 없음(cron/timer로 호출). 네트워크·텔레메트리 없음.

설계 문서: `docs/superpowers/specs/2027-01-01-maeum-design.md`
