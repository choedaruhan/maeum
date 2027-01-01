# 신경망 버릇 (v2) 설계

2027-01-01. 상태: 초안 (승인 대기).

## 의도와 이유

버릇(씨앗 저장소)을 “질문에 맞는 파일을 어휘로 찾는 검색”에서 **경험으로 연결이 길들여지는 연상 기억**으로
옮긴다. 사람의 인출(단서 → 연상 확산 → 전략적 탐색 → 재인 → 재구성 → 재강화/망각)과 불교의
훈습·종자·현행을 구조로 삼는다. 외부 조언 원문은 `docs/notes/neural-beoreut-advice.md`에 있다.

핵심 통찰: 쓰기·수면 단계에 이미 **Thinker(외부 LLM)** 가 있으므로 의미 압축과 인출 단서(`cues`) 생성은
Thinker가 맡고, 로컬 Blood 엔진은 **희소 어휘 BM25 + 가중 헤브 그래프 + 정규화 확산(PPR) + ACT-R 기저 활성화 +
재인 상태**에 집중한다. 완전한 딥러닝(MLP·역전파)이나 외부 임베딩은 이번 단계에서 하지 않는다.

## 목표

1. 질문에 대한 인출이 **단계적 상태**를 낸다: `recollected`(명확한 회상) / `familiar`(어렴풋) / `miss`(모름).
2. 씨앗 사이 연결이 **가중치·방향·기원**을 갖고, 함께 인출될수록 강해지고 안 쓰면 약해진다(헤브 학습·지연 감쇠·항상성).
3. 인출이 **허브 독점 없이** 확산한다(정규화 PPR).
4. 씨앗의 빈도·최신성·중요도·정서가 **곱셈형**으로 순위에 반영된다(ACT-R 기저 활성화).
5. 모든 변경의 득실을 숫자로 볼 수 있는 **평가 러너**와, 수면/변경 전 **스냅샷·이력 로그**가 있다.
6. 기존 v1 씨앗 JSON과 Thinker 워크플로를 깨지 않는다.

## 비목표 (이번 v2 범위 밖)

- 외부 임베딩 모델·로컬 임베딩 사이드카·RRF (1,000개 이상/Recall@5 0.75 미만일 때 별도 단계)
- 불변 로그 + 세그먼트/LSM/컬럼형 저장, ANN 인덱스, 분산 처리 (수조 개 대비는 구조만 열어 둠)
- 마크다운을 원본으로 승격 (뷰/내보내기는 별도)
- `dormant`/`merged` 휴면 계층과 수면 병합 후보 자동 추출 (v3 후보)
- iCloud 백업 구조 변경

## 안티골 (실패로 보는 것)

- 가중치가 불투명해져 평문으로 읽을 수 없게 됨 → basis-point 정수 + `origin`으로 저장.
- 상한 없는 강화로 한두 씨앗이 모든 검색을 지배함 → 아웃고잉 상한(`W_max`)·정규화·재인.
- 없는 기억을 억지로 반환함 → `miss` 상태와 `inferred` 표시.
- 개인 기억·평가 문제를 git에 올림 → 평가 데이터는 상태 디렉터리에만 둠.
- 기존 Thinker 응답 형식·`seed_ops`·학습 루프가 깨짐 → 하위 호환 로더와 마이그레이션 테스트.

## 제약

- Blood 표준 라이브러리만, 오프라인, 결정론적(같은 입력+상태 → 같은 출력), 평문 JSON/JSONL.
- 상태 디렉터리 `~/.maeum`(원본), iCloud `beoreut/` 평문 미러는 백업.
- 규모: 현재 134개, 상한 200개; 수천 개까지 단일 프로세스에서 동작해야 한다.
- Thinker 응답 JSON 스키마는 문자열 `links`/`cues`를 그대로 쓴다(내부 저장만 구조화).

## 접근법 (검토한 선택지)

1. **고전 Hopfield / Modern Hopfield**: 노드 수 대비 저장 용량·간섭 문제, 평문 가독성 저하. 재인·정렬의
   아이디어(소프트맥스적 정규화)만 차용. 버림.
2. **임베딩 신경망(외부 모델)**: 의미 유사도는 강하지만 외부 의존·평문 불가·재인덱싱·제약 위반.
   장기 하이브리드 옵션으로 보류. 버림(v2).
3. **가중 헤브 연상 그래프 + 정규화 확산 + ACT-R + BM25(선택)**: 전부 평문·정수 연산·결정론으로
   구현 가능하고 훈습·종자·현행과 1:1 대응. Thinker의 `cues`가 어휘 간극을 보완. **채택.**
4. **저장 형식(마크다운/새 DB)**: 마크다운은 가독성, DB는 확장성. v2는 파일-per-씨앗 JSON을 유지하고
   마크다운은 뷰로 미룸. 이력 로그와 파생 인덱스 분리 원칙만 지킴.

## 설계

### 1) 데이터 모델 (schema v2)

씨앗 JSON에 다음을 추가한다(모두 기본값 있음, 기존 파일은 로더가 v1로 인식):

```json
{
  "schema_version": 2,
  "id": "s_0001", "title": "...", "body": "...",
  "created_at": 0, "source": "learn", "hits": 0,
  "importance": 2, "tone": 0, "last_recalled_at": null,
  "cues": ["..."],
  "recent_recalls": [0, 0],
  "links": [
    {"target_id": "s_0002", "weight_bp": 3500, "origin": "explicit", "last_reinforced_at": 0}
  ]
}
```

- `weight_bp`: 0..10000 정수(소수 2자리 = basis point). `origin`: `explicit`(Thinker가 준 `links`) |
  `learned`(공활성화로 생김).
- `recent_recalls`: 최근 인출 시각 최대 8개(오래된 것부터), `hits`는 총 횟수.
- Thinker 응답의 `seeds[].links`/`seed_ops[].links`는 **문자열 id 배열 유지**. 저장 시 `explicit`
  시냅스(기본 3500bp)로 변환한다. `update`에서 links를 주면 explicit 시냅스만 교체하고 learned는 보존.
- 링크 상한 24개(탐색은 상위 8개만 사용), 초과 시 가장 약한 learned부터 정리.
- v1 파일(문자열 `links`)은 로더가 명시적으로 파싱해 변환하고, 다음 쓰기 때 v2로 저장한다. 전용
  마이그레이션 명령은 두지 않는다(자동·하위 호환). v1 파일에 `last_recalled_at`이 있으면
  `recent_recalls = [last_recalled_at]`로 시작하고, 나머지 `hits - 1`은 생성 시각 근사로 계산한다
  (둘 다 없으면 빈 목록).
- **보이는 모양(view)과 저장 모양(storage) 분리**:
  - 저장(`memory/seeds/*.json`)만 v2 구조(`Synapse` 객체, `recent_recalls`, `schema_version`)를 갖는다.
  - Thinker 브리프의 `seeds` 항목은 `BriefSeed` 뷰로 변환해 **v1 모양 유지** — `links`는 id 문자열
    배열, 가중치·`recent_recalls`·`schema_version`은 숨긴다(Thinker 계약·프롬프트·기존 브리프 테스트 유지).
  - `maeum seeds --json`과 `maeum recall --json`의 `seed`는 v2 전체 구조를 노출한다(사람이 상태를 점검).
    `maeum recall --id`의 사람용 출력은 기존 그대로.

### 2) 1차 점화: BM25 + cues (모두 정수 basis point)

- 특징(feature): 정규화 토큰(조사·불용어 제거), 한글 토큰의 글자 2-그램·3-그램(3음절 이상).
  가중: 정확 토큰 3, 2-그램 1, 3-그램 1 (중복 특징은 최대 가중).
- 필드 가중: title 2.5(25000), cues 2.0(20000), body 1.0(10000). BM25 파라미터 `k1=1.2`, `b=0.75`,
  문서 길이는 특징 수. IDF는 `ln((n - df + 0.5)/(df + 0.5) + 1)`를 고정소수점 룩업/정수 근사로 계산.
- 원시 점수 `s_i`를 포화: `a0_i = s_i / (s_i + K_sat)`, `K_sat = 40000 + n*4000`(문서 수에 비례해 코퍼스 크기 차이를 보정; 실측 튜닝). 상위 20개만 유지.
- 모든 연산은 `u64`/`i64` 고정소수점, 반올림은 `(x + d/2) / d`. `f64` 사용 금지.

### 3) 확산 활성화 (정규화 PPR)

- 방향성 가중 그래프. 아웃고잉 정규화 `P_uv = w_uv / (sum_out(u) + epsilon)`, `epsilon = 0.5`(5000bp).
- `T = 3`회: `a^(t+1) = min(1, a0 + alpha * P^T a^t)`, `alpha = 0.25` (직접 단서 점수 `a0`는 깎지 않고
  연상 확산을 더한다 — 링크가 많은 씨앗이 직접 일치에서 불이익을 받지 않게 함; 1.0에서 포화).
  나가는 링크가 없는 노드는 확산이 없으므로 `a = a0` 그대로다.
- 계산은 전체 활성 노드 벡터에 대해 결정론적 순서(id 오름차순)로 수행. n ≤ 수천까지 O(T*E) 희소 순회.
- `retrieve`/`search`/`eval`은 **읽기 전용**: 시냅스 강도는 저장값 그대로가 아니라 `now` 기준으로
  **가상 감쇠**(`last_reinforced_at`부터 경과한 시간만큼)한 값을 계산해 사용하고 아무것도 쓰지 않는다.
  저장된 가중치를 다시 기준시각으로 재설정하는 것은 영속화(`recall`·`sleep`) 때만 한다(이중 감쇠 없음).
- 연결 강도는 감쇠된 `w_uv`(bp)를 사용. link가 양방향으로 있으면 각각 별도.
- 각 노드의 탐색 링크는 유효 가중치 상위 8개만 사용한다.

### 4) 기저 활성화(ACT-R)와 최종 점수 (곱셈형)

- `B_i = ln( sum_j (age_days_j + 1)^-0.5 + older_approx )`, `d=0.5`.
  `recent_recalls`(최대 8) 각각에 대해 age_days = (now - t_j)/일. 오래된 `hits - len(recent_recalls)`는
  `(age_since_created+1)^-0.5`로 근사. `ln`·거듭제곱은 고정소수점 룩업 테이블(일 단위, 선형 보간)로 계산.
- `sigmoid(B)`도 고정소수점 룩업.
- 최종: `S_i = a_T,i * (1 + 0.25*σ(B_i) + 0.20*(importance-1)/2 + 0.10*tone/2)`.
  (모두 bp 곱셈, 정수 반올림). **곱셈형**이라 맥락 없는 씨앗이 체력만으로 올라오지 않는다.

### 5) 재인(recognition) 상태와 출력

- `S_1` 최고점, `S_2` 두 번째(없으면 0). margin `r = S_1 / (S_2 + 0.01)`.
- `S_1 < 4000bp` 또는 (`단서 커버리지 < 4000bp` 그리고 `S_1 < 7000bp`) → `miss` (결과 빈 목록, 부작용 없음).
- `S_1 >= 4500bp` 그리고 `r >= 1.00` → `recollected` (상위 `min(limit, 3)`개 반환). 2위 대비 마진은 사실상 해제(동률·거의 동률만 제외)해 복수 정답 상황에서도 학습·클러스터 반환이 가능하게 함; 이후 Z 기반으로 대체 예정.
- 그 외 → `familiar` (상위 `min(limit, 7)`개; title·cues 요약 중심으로 Thinker가 재탐색하게).
- 단서 커버리지 = 질의 내용 토큰 중 하나 이상의 특징(정확/2·3-그램)이 맞은 토큰 비율(`coverage_bp`로 결과에 포함). 실사용 30문항 평가로 조정한 임계값.
- `recall` 부작용: **`recollected`일 때만** 반환된 씨앗의 `hits+1`·`recent_recalls` 추가(8개 유지)·
  `last_recalled_at=now`·history 기록과 헤브 강화를 한다. `familiar`/`miss`는 읽기 전용(브리프·평가와
  동일하게 부작용 없음 — 불확실한 인출이 가중치를 오염시키지 않게). `recall --id`는 단일 씨앗의 hits/
  recent_recalls/last_recalled_at만 갱신하고 강화는 하지 않는다. `search`는 항상 부작용 없음.
- 직접 단서 매칭(`a0_i > 0`) 없이 확산으로만 오른 결과는 `inferred: true`.
- `memory.retrieve(state, query, limit, now_ns) -> Retrieval { status, margin_bp, top: Vec<RankedSeed> }`
  를 새로 두고, `RankedSeed { seed, score_bp, inferred }`.
- 기존 `search`/`recall`은 내부적으로 `retrieve`를 사용하는 호환 래퍼로 남긴다(brief의 attention은
  `search` 그대로). `recall`은 hits·recent_recalls 갱신과 헤브 강화를 수행한다.
- CLI:
  - `maeum recall "<q>"` 사람용: 상태 줄 + 씨앗 출력 (`familiar`면 요약).
  - `maeum recall "<q>" --json`: `{"status":"...","margin":1.42,"results":[{"seed":{...},
    "score":0.42,"inferred":false}]}` (기존 배열에서 객체로 변경; 문서·테스트 갱신).
  - `maeum recall --id <id>`는 그대로.

### 6) 헤브 학습·감쇠·항상성

강화는 `recall` 시점에 일어난다(브리프의 `search`는 부작용 없음).

- **동시 인출 강화**: `recollected`로 반환된 상위 3개(최대)의 쌍 `(u,v)`에 대해
  (반환된 씨앗이 1개면 쌍이 없으므로 강화 없음)
  `w' = decay(w) + eta_co * (1 - decay(w)) * phi(v)`, `eta_co=0.15`,
  `phi(v) = 1 + 0.15*(imp_v-1) + 0.10*tone_v`. 방향: 직접 매칭된 쪽 → 확산으로 온 쪽이 1.5배.
  없던 쌍은 `learned` 시냅스로 생성. 상한 24개 초과 시 약한 learned 제거.
- **약한 공활성화**: 확산 3회에서 이미 존재하는 시냅스 양 끝이 임계 `a >= 0.30`이면
  `eta_spread = 0.02`로 약하게 강화.
- **지연 감쇠**: 시냅스 읽기/갱신/수면 때 `dt`일 경과분을 한 번에 곱한다.
  `w *= 2^(-dt / tau)`, `tau = 30 * avg_imp`일(양 끝 importance 평균; 최소 30일). 반감기 룩업 테이블 +
  선형 보간(일 단위)로 고정소수점 계산. `explicit` 엣지는 하한 1500bp(0.15) 유지.
- **가지치기**: `learned` 중 감쇠 후 `w < 500bp`(0.05) 제거.
- **항상성**: 노드 아웃고잉 합 `S_u > 40000bp`(4.0)이면 모든 아웃고잉을 비례 축소.
- `links`가 없는 기존 v1 씨앗은 Thinker가 준 explicit 링크만으로 시작하고, recall이 쌓이며 learned가 자란다.

### 7) 수면·이력·스냅샷

- **적용 순서(수면 완료 호출)**: 응답 검증 통과 후
  ① 스냅샷 → ② 로컬 유지보수(전체 시냅스 감쇠를 `now` 기준으로 영속화하고 감쇠 후 가중치에
  `last_reinforced_at=now` 재설정, learned 가지치기, 항상성 스케일) → ③ `seed_ops` 적용 →
  ④ 새 씨앗 저장 → ⑤ `forget_excess` → ⑥ history 기록. 새로 만든 시냅스는 `last_reinforced_at=now`라
  같은 호흡의 감쇠에 영향받지 않는다.
- `maeum sleep`의 **대기 생성 호출**에서는 스냅샷·유지보수를 하지 않는다. 응답이 검증을 통과해
  상태를 바꾸기 직전(완료 호출)에만 `<state>/snapshots/<seq>/memory/`로 씨앗 디렉터리와
  `forgotten.jsonl`을 복사한다. 같은 `seq`의 스냅샷이 이미 있으면 다시 만들지 않는다(재시도 멱등).
  최근 7개(`seq` 기준)만 유지. iCloud 미러 스크립트는 `snapshots/`를 제외한다.
- 지표(`overrated`/`underrated`)는 기존 `calibration`을 유지한다.
- **이력 로그**: `<state>/memory/history.jsonl` append-only. 한 줄 = `{at, kind, ids, ...}`;
  kind: `seed_stored`, `seed_updated`, `seed_forgotten`, `recalled`, `reinforced`, `sleep_maintained`.
  파라미터 튜닝 시 리플레이/분석용(개인 데이터이므로 git·iCloud 밖으로 내보내지 않음 — 단 iCloud
  state 미러에는 포함 가능).
- Thinker의 `seed_ops`(update/forget)·`seeds` 저장 동작은 그대로.

### 8) 평가 러너

- `maeum eval [--file <path>] [--json]` — 기본 파일 `<state>/evals/retrieval.json`(상태 로컬, git 아님).
- 데이터 형식:
  `{"cases":[{"id","category","query","must_include_top3":[],"must_include_top5":[],
  "bonus_associative":[],"must_not_top3":[],"expected_status":"recollected|familiar|miss",
  "shift_days":0}]}`.
- 결정론·읽기 전용: 각 케이스는 `retrieve`만 호출한다(hits/강화/history 없음). `shift_days`(>0이면 미래)는
  **인출 시계 전체**(기저 활성화 나이·`last_recalled_at`·시냅스 감쇠)를 `now + shift_days*일`로 이동해 평가한다.
- **케이스 통과 조건**: `expected_status`와 실제 상태가 같고, `must_include_top3`의 모든 id가 상위 3위 안에,
  `must_include_top5`의 모든 id가 상위 5위 안에 있으면서, `must_not_top3`의 어떤 id도 상위 3위 안에 없다.
  `bonus_associative`는 통과 조건이 아니라 지표용 보너스다.
- **지표 정의**:
  - Recall@3 = (must_include_top3가 있는 케이스 중 모든 기대 id가 top3에 든 케이스 수) / (해당 케이스 수).
  - Recall@5 = 같은 방식(k=5, must_include_top5 기준).
  - MRR = 기대 id 집합(must_include_top3 ∪ must_include_top5) 중 가장 먼저 나온 것의 역순위 평균(기대 id가
    없는 케이스는 제외).
  - associative_hit = bonus_associative가 있는 케이스 중 하나 이상이 top5에 든 케이스 비율.
  - miss_accuracy = expected_status==miss인 케이스 중 실제 miss인 비율.
  - top5_exposure = 결과가 있는 모든 케이스의 상위 5위 등장 id 중 가장 자주 나온 id의 점유율(낮을수록 건전).
- 출력: 요약 지표 + 케이스별 pass/fail. repo에는 합성 테스트 픽스처만 둔다. 실사용 30문항 세트는
  `~/.maeum/evals/retrieval.json`에 만든다.

### 9) Thinker 지시문·문서

- `cues` 3계층 권장(직접 키워드 / 상황·감정 / 추상 원리·예시 질문)을 learn·breathe·sleep 지시문에 명시.
- `links`는 **명시적 연결(explicit)** 로 저장됨을 문서화. `recent_recalls`·시냅스 가중치는
  Thinker가 만지지 않는다(로컬 엔진이 학습). 브리프의 씨앗은 `BriefSeed` 뷰(`links`는 id 문자열)로만
  보이고 가중치는 보이지 않는다.
- `docs/agent-protocol.md`·README·`docs/notes/mental-models.md`에 상태·시냅스·평가 설명 추가.

## 단계별 구현 순서 (마일스톤)

1. **M1 측정·안전 기반**: 평가 러너 + 합성 픽스처/테스트, history.jsonl, sleep 전 스냅샷, iCloud 미러 제외.
2. **M2 인출 엔진**: schema v2 로더(하위 호환), BM25+2/3-그램+cues, PPR 3회, ACT-R 기저 활성화,
   재인 상태·`retrieve`·CLI `--json` 객체화, 문서·테스트 갱신.
3. **M3 훈습**: 가중 시냅스·동시 인출 강화·약한 공활성화·지연 감쇠·가지치기·항상성, sleep 유지보수.
4. **M4 실사용 보정**: 실사용 30문항 평가 세트로 베이스라인 측정 → 파라미터 점검, sleep으로 기존
   씨앗에 cues·links 보강.
5. **이후(v3+)**: 수면 병합 후보 추출·`dormant` 휴면/재활성화, 1,000개 돌파 시 임베딩 사이드카·RRF,
   원본 로그+파생 인덱스 분리.

## 남은 결정 (구현자 재량)

- BM25 IDF·거듭제곱·시그모이드·반감기 룩업 테이블의 구체적 해상도(일/스텝)와 상수 테이블 값 — 위 수식과
  고정소수점 원칙을 지키는 범위에서 테스트 가능한 수준으로 정한다.
- `familiar`일 때 CLI 사람용 출력의 정확한 줄 형식.
- 시냅스 상한 24개·탐색 상위 8개 세부 튜닝(평가 세트 결과로 조정).

## 검증 기준

- 기존 테스트 130개가 모두 통과하고, 새 기능에 단위·통합 테스트가 추가된다(v1→v2 로드, 재인 상태 경계,
  PPR 정규화·허브 억제, 헤브 갱신·감쇠·항상성·가지치기, 미재인, 스냅샷, 이력 로그, 평가 러너).
- 결정론: 같은 상태·질의·시각으로 두 번 평가/검색하면 비트 단위 같은 점수·순위가 나온다(시계 주입).
- 실사용 평가 세트에서 현재(v1) 대비 Recall@3/5가 악화되지 않고, `miss` 케이스 오탐이 0에 가깝다.


## builder-check 반영 결정 요약

1. 저장은 v2 구조, Thinker 브리프는 `BriefSeed` 뷰(링크 id 문자열·가중치 숨김), `seeds --json`·`recall --json`은
   v2 전체 노출.
2. 인출·검색·평가는 읽기 전용이며 `now` 기준 가상 감쇠 가중치를 사용; 영속 감쇠는 `recall`·`sleep` 때만
   적용하고 `last_reinforced_at`을 재설정한다. `shift_days`는 인출 시계 전체를 이동.
3. `recollected`만 부작용(hits·recent_recalls·강화)이 있고 `familiar`/`miss`는 읽기 전용. `recall --id`는
   hits/recent_recalls만 갱신. 반환 씨앗이 1개면 쌍 강화 없음.
4. 수면 완료 호출에서만, 응답 검증 직후·상태 변경 전에 `snapshots/<seq>/` 스냅샷; 유지보수 → seed_ops →
   새 씨앗 → forget_excess → history 순서. 같은 seq 재시도는 스냅샷을 다시 만들지 않는다.
5. v1 마이그레이션: `last_recalled_at`이 있으면 `recent_recalls=[last_recalled_at]`, 나머지 hits는 생성 시각 근사.
6. 평가: 통과 조건·지표 공식 확정, `shift_days` 명칭 사용(기본 0). `age_days`는 쓰지 않는다.
