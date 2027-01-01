# 래칫(Ratchet) 개발 규칙

2027-01-02. “정말 개선됐다고 증명된 것만 아주 조금씩 쌓는다”를 위한 운영 원칙과 최소 구현.

## 원칙
- 모든 변경은 **원자적 가설 1개**로: 시스템(검색식·상수·코드) 또는 기억(씨앗 1개·시냅스 1개).
- 한꺼번에 여러 개를 바꿔 점수가 오르면 무엇이 도움이 됐는지 모른다 → 한 번에 1개.
- 계단식 지표(통과 수) 대신 **연속 지표**로 판정: 문항별 MRR/순위, 재인 분리도, 연상 도달률.
- 개선이 없으면 즉시 폐기하고 `rejected.jsonl`에 남긴다(같은 시도 반복 방지).

## 3단 게이트
1. **비퇴보 불변식**: 기존에 통과하던 문항은 하나도 실패하면 안 됨(new_failures=0),
   부재 질의 오탐(false positive) 증가 0건, 지연 p95 악화 20% 이내.
2. **문항별 짝지은 순증**: 문항별 연속 지표 변화 Δ_i에서 개선 문항 ≥1, 퇴보 문항 =0
   (표본 50+이면 paired bootstrap 1000회로 평균 Δ>0 비율 90% 이상).
3. **봉인 홀드아웃**: 튜닝에 쓰지 않는 sealed 셋을 커밋 5회마다 1회 점검. 하락 시 최근 5커밋 중 과적합.

## 기억 래칫
- 새 씨앗·learned 시냅스는 먼저 `staging/`에 넣는다.
- **간섭 검사**: 실제 `opened` 로그/평가를 스테이징 on/off로 리플레이해 기존 정답 순위 하락 0건.
- **수습 기간**: 14일(또는 노출 5회) 동안 `opened >= 1`로 실제 쓰임이 확인돼야 `active` 승격, 아니면 증발.

## 현재 구현 (최소 워크플로)
```sh
maeum eval --json > ~/.maeum/eval/baseline.json   # 기준선 고정 (연속 metric_bp 포함)
# 원자적 가설 1개만 코드/상수에 적용
maeum eval --json > ~/.maeum/eval/candidate.json
maeum verify ~/.maeum/eval/baseline.json ~/.maeum/eval/candidate.json
# PASS(exit 0) → baseline 갱신 + 커밋
# FAIL(exit 1) → 되돌리고 <state>/eval/rejected.jsonl에 기록
```
- `EvalSummary.outcomes[].metric_bp`: 기대 id가 있으면 첫 기대 id의 역순위(10000/rank, top5 밖 0),
  miss 기대 문항은 miss면 10000 아니면 0.
- `verify` 통과 조건: improved≥1 AND regressed=0 AND new_failures=0 AND false_positives_candidate≤base.
- 실패 사유: `regressed_items` / `new_failures` / `false_positive_increase` / `no_improvement`.

## 기억 래칫 0번 구현 (2027-01-02)
- 신규 씨앗(`breathe`·`sleep`·`learn`)은 기본으로 `memory/staging/seeds/cand_###.json`에
  `_ratchet` 메타와 함께 저장; `--direct`만 active `memory/seeds/` 직행.
- learned 시냅스 신규 후보는 `memory/staging/links.jsonl`에 대기하고 `staging check`에서
  같은 leave-one-in 간섭 검사를 통과한 것만 active에 반영.
- `maeum staging check`가 eval 30문항(통과/top3 기대 문항 + miss 문항)을 active-only와
  후보 overlay로 비교해 중복(어휘 Jaccard ≥0.65)·순위 하락·재인 상태 강등·miss 오탐을 0건으로
  강제. 통과는 `probation`(14일 또는 노출 5회), 실패는 `logs/rejected.jsonl`.
- probe 이벤트 `exposed`/`opened`/`ok`/`bad`는 `memory/staging/probation_events.jsonl`.
  `opened>=1 & ok>=1`(또는 `opened>=2 & bad=0`)이면 재검사 후 active 승격, `bad>=1`·만료·
  미사용(노출 5회, 열람 0)은 증발.
- `maeum sleep`이 유지보수 말미에 `staging check --promote-ready`를 호출.
- `sealed_eval`·부트스트랩·조건부/관계형(requires 등)은 다음 단계.
