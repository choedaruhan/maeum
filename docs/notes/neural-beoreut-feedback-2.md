# 신경망 버릇 v2 — 외부 전문가 피드백 2 (요약 보관)

> 2027-01-02, 강한 AI에게 받은 조언 요약. 원문 전문은 대화에 있으며, 구현/설계 재료로 쓴다.

## 핵심 진단 (구조적 모순 3가지)

1. **재인 조건 ↔ 헤브 학습 Catch-22**: `recollected`가 `S1/S2 >= 1.10`라 1등이 압도적일 때만 학습이 켜짐.
   정작 `learned` 시냅스가 자라야 할 복수 관련 씨앗 상황(S1≈S2)은 전부 `familiar`가 되어 읽기 전용.
2. **확산 활성화의 수학적 질식**: explicit 397개·평균 가중 0.35·평균 out-degree 2.92 → P≈0.23,
   여기에 감쇠 0.25를 곱하면 1-hop 연상 노드는 원점의 ~5.75%. 어휘 겹침 없는 순수 연상 노드는
   ~460bp로 miss 문턱(4000bp)조차 못 넘음 → 연상 적중 33%의 직접 원인.
3. **무검증 자기강화**: "1등했다"만으로 hits·시냅스를 올리면 범용 씨앗이 ACT-R 부스트로 영구 독점(에코체임버).

## 1. 실사용 온라인 학습 루프 (OpenCode)

- **2단계 하이브리드**: ① 패시브 포인터 자동 주입 — `maeum recall --passive --limit 3`로 본문 대신
  씨앗 ID·제목·1줄 cue·상태만 100~150토큰 주입(`recollected` 1위만 본문 인라인 가능).
  ② 에이전트가 필요할 때 `maeum read <id>`로 펼침.
- **Credit assignment**: `exposed`(노출)와 `opened`(소비) 분리.
  - r=+1.0: `read` 후 도구 성공/사용자 진행
  - r=+0.3: 인라인 본문의 고유 토큰이 최종 응답에 반영
  - r=0: 노출만 되고 안 읽음 → 강화 금지, exposures만 증가
  - r=-0.5: 참조 직후 사용자 정정/명령 실패 → 감쇠
- **에코체임버 방지 3중**:
  1. 라플라스 효용률 `U_i=(used_i+1)/(exposed_i+3)`
  2. ACT-R 곱셈 계수 클램프 `[0.85, 1.25]`: `M=0.85+0.40*σ(base_act*U_i)`
  3. 세션 디바운싱: 같은 세션에서 같은 씨앗 hits·강화 최대 1회
- **원칙**: 온라인 `recall`은 완전 읽기 전용, `telemetry.jsonl` append-only 로그를 턴 종료/`sleep`에서 조인해 갱신.
  스키마 예: `{"ts","ev":"recall_exposed","sid","q_len","status","cands":[{"id","bm25","spread","cov","s"}]}`,
  `{"ts","ev":"seed_opened","sid","id","via"}`, `{"ts","ev":"turn_outcome","sid","tool_ok","user_corrected"}`.

## 2. 재인 보정 & 과적합 탈출

- 현 임계값(4000/4500/7000bp, margin 1.10)은 코퍼스·질의 분포 변화에 취약.
- **IDF 가중 커버리지**: `IDF_Cov(q,d)=Σ_{t∈T(q)∩d} IDF(t) / Σ_{t∈T(q)} IDF(t)` —
  일반 명사 겹침 부재 질의 오탐 방지. 2/3-그램만 우연히 맞은 문서는 BM25 원점수 ×0.5.
- **배경 대비 돌출도(Robust Z)**: `Z1 = (S1 - median(S6..20)) / (MAD(S6..20) + 0.05)` — 2위 비교 대신 배경 대비.
- **개정 기준**:
  - miss: `IDF_Cov1 < 0.35 AND Z1 < 2.0` (또는 최상위 매칭이 순수 2-gram뿐)
  - recollected: `IDF_Cov1 >= 0.50 AND Z1 >= 2.5`; `Z_k>=2.0`인 상위 최대 3개를 클러스터로 함께 반환
    (`S1≈S2`여도 배경 대비 튀면 recollected → Catch-22 해소)
  - familiar: 그 외 (Thinker 런타임 호출 금지, familiar 포인터를 메인 에이전트가 판단)
- **평가 설계**: 기존 30문항은 dev_set 고정, 실사용 질의 30 + Hard Negative 20(test_set 50, 튜닝 금지).
  하드 네거티브는 코퍼스 고빈도 기술 명사 2~3개를 조합하되 답이 없는 질문으로 Thinker가 생성.
  지표: 통과 수 대신 랭킹(MRR/nDCG@5)과 분류(Miss F1, Hit-vs-Miss AUROC) 분리, 5-fold CV.

## 3. 시냅스 동역학 권장

| 항목 | 현재 | 권장 |
|---|---|---|
| 확산 결합 | `a0 + 0.25 P^T a`, 분모 +0.5 | **듀얼 채널**: 직접 채널과 별개로 확산 상위 1~2개를 `associated` 슬롯으로 독립 반환. 감쇠 0.45, 분모 +0.15 |
| explicit 가중치 | 일괄 3500bp | Thinker 관계 타입: depends/causes 6500, implements/contrasts 4500, related 2500 (부정 피드백 시 하한 무시) |
| 헤브 학습률 | 0.15(상위 3쌍), 공활성화 0.02 | Bounded Hebbian `Δw=ηφ(1-w)·r`; 실제 opened 쌍에만 0.15, 미검증 0.02 삭제 |
| 방향성 | 직접→확산 1.5배 | 유지 + 역방향 0.5배 |
| 반감기/상한 | 30*avg_imp일, outgoing 4.0 | 유지 + 수신 측 in-degree 페널티 `1/sqrt(in_degree+1)` |

- **recall 외 learned 신호 4종**: 세션 내 co-open(15분/동일 브랜치, η=0.12), Error→Fix 체인(A→B, η=0.20),
  사용자 정정 supersede(A→B, 6500bp, A importance 하향), 같은 파일/디렉터리 공출현(sleep 배치).

## 4. “쓰면서 학습” 정책

- **3-Question Gate** (1 필수 + 2 또는 3): 비자명성(LLM/grep으로 10초 내 복원 불가) / 재사용성 / 행동 변화.
- **Write-time dedup**: 새 씨앗 전 recall — 1위와 IDF_Cov≥0.65면 신규 금지(기존 수정), 0.35~0.65면
  신규 생성 + 1위와 explicit 링크 자동 연결(고아 씨앗 방지).
- **episodic 버퍼**: 작업 중 소화 지식은 하루 최대 5개 임시 버퍼 → 14일 내 opened≥1 또는 pin된 것만 승격, 나머지 증발.
- **상한**: 200 하드 캡은 좁음(2~3 프로젝트로 포화, 억지 병합은 뚱뚱한 씨앗 양산).
  활성 풀 250~400 + archive(Dormant) 2계층: 45일 경과 & used=0 & imp=1 & in_degree≤1 → archive/(복구 가능).
  병합은 "동일 질의 Top-2로 3회 이상 동시 노출되는데 한쪽만 선택" 같은 실사용 충돌 확인 시에만.

## 5. 저장·확장 최소 추상화

- **~1,000개 미만**: 지금 파일-per-씨앗 JSON이 정답(2MB, 15ms). SQLite/세그먼트는 조기 최적화.
- **전환 트리거**: 씨앗 1,500개 초과 또는 recall p95 > 100ms → 원본 JSON 유지 + 파생 역인덱스 캐시만 추가.
  telemetry는 50,000줄 단위 월별 로테이션. iCloud 미러는 atomic rename, 고빈도 로그/캐시는 iCloud 밖.
- **정적/동적 분리(가장 중요)**:
  - `seeds/<id>.json`: schema_v, title, body, cues, importance, tone, explicit_links (사람/Thinker만, iCloud 대상)
  - `state/dynamics.json`: hits, exposures, recent_recalls, learned_links, weight_overrides (시스템이 자주 갱신)
- **4단계 순수 함수 분리**: LexicalScore → SpreadScore → BaseActivation → Calibrate (파라미터 그리드/리플레이 가능).
- telemetry에 원점수·결과를 남겨 파라미터 변경 시 과거 로그 리플레이 검증.

## 6. 2주 로드맵 (우선순위: 트래픽 확보 → 인출·재인 정상화 → 온라인 학습)

### 실험 1 (P0, 1주차 1~4일): 패시브 포인터 + 최소 텔레메트리 (가중치 학습 OFF)
- OpenCode 프롬프트 훅 → `maeum recall --passive --limit 3` (포인터 카드만), `maeum read <id>`,
  `telemetry.jsonl`. 시스템 프롬프트에 "관련 포인터 ID 있으면 추측 말고 `maeum read`로 확인" 1줄.
- 가설: 주간 유효 opened 0~2 → 15회 이상, 실사용 질의 30건+, open_rate 15~40%, 추가 토큰 <150.

### 실험 2 (P1, 1주차 말~2주차 초): 재인 보정 + 듀얼 채널 연상 인출
- `IDF_Cov + Z1` 재인 교체, 2/3-그램 전용 ×0.5, explicit 3단계 관계 타입, `associated` 독립 슬롯(최대 2),
  실사용 질의 30 + Hard Negative 20을 test_set으로.
- 가설: MRR ≥0.90 유지, 연상 적중 33%→70%+, Miss F1 85%+, "top3인데 familiar" 실패 50% 감소.
  방어: associated 허브 편중 → in-degree 페널티 + 확산 점수 최소 문턱(원점의 15%).

### 실험 3 (P2, 2주차 후반): 정적/동적 분리 + 지연 학습(Deferred Learning)
- `state/dynamics.json` 분리, `sleep`이 telemetry를 읽어 opened 씨앗만 hits/ACT-R(상한 1.25x) 갱신,
  같은 세션 co-opened 쌍에 Bounded Hebbian(η=0.15), exposed≥5 & opened=0 효용률 감쇠, write-time dedup/자동 링크.
- 가설: 1주 실사용 후 learned 시냅스 10~25개, 수동 검토 70%+ 유효 연상, 단일 최다 씨앗 Top-3 점유율 ≤25%.
  방어: telemetry에 cwd/git_branch를 남겨 같은 작업 컨텍스트에서만 co-opened 인정.
