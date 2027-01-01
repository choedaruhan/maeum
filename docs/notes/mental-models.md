# 인간 정신작용 모델 조사 노트

마음(maeum)은 인간의 정신작용을 본뜨고 싶다. 불교 아비담마(팔식·심소)를 뼈대로 삼되, 인지과학·인지 아키텍처의 모델도 함께 참고한다.

## 1. 불교 아비담마

- **상좌부 아비담마**: 마음(citta) + 심소(cetasika, 52가지) + 색(rūpa) + 열반(nibbāna).
  52 심소 = 7 보편(sabbacitta: 접촉·수·상·사·일경성·명근·작의) + 6 간헐(pakiṇṇaka: 일으킴·지속·결정·정진·희열·욕구) + 14 불선 + 25 미량.
  인식 과정(citta-vīthi)은 17찰나: 과거 존재상 → 진동 → 정지 → 5문 전향 → 감각식 → 수령 → 추구 → 결정 → 자와나(7) → 등록(2).
- **유식(Yogācāra)**: 팔식(전5식·6식·7말나·8아뢰야) + 51 심소. 세친 『백법명문론』의 五位百法 = 심법 8 + 심소법 51 + 색법 11 + 심불상응행법 24 + 무위법 6.
- **오온**: 색·수·상·행·식. **오변행**: 촉·작의·수·상·사.
- 핵심 원리: 연기, 삼법인(무상·무아·열반적정), 사성제(고집멸도), 팔정도, 계정혜, 훈습·종자·현행, 전식득지.

## 2. 인지과학·인지 아키텍처

- **인지 아키텍처**: ACT-R, Soar, LIDA, CLARION (Newell, *Unified Theories of Cognition*; Kotseruba & Tsotsos, "40 years of cognitive architectures").
  - **ACT-R**: 선언적 버릇(조각/activation) + 절차적 버릇(생산규칙) + 작업버릇 버퍼(goal/retrieval/imaginal 등). 활성도(activation)로 인출.
  - **Soar**: 작업버릇 + 생산규칙. **청킹(chunking)** — 문제 해결 결과를 새 규칙으로 컴파일해 다음에는 자동으로.
  - **LIDA**: 인지 주기(cognitive cycle ≈ 260–390ms): perceive → attend → broadcast → retrieve → act → learn.
- **작업버릇** (Baddeley & Hitch): 중앙집행기 + 음운루프 + 시공간잽이 + 에피소드 버퍼, 용량 제한.
- **장기버릇 분류**: 일화(episodic) / 의미(semantic) / 절차(procedural).
- **전역 작업공간 이론(GWT)** (Baars; Dehaene): 의식 = 정보가 전역 작업공간에 방송되어 여러 모듈이 접근하는 것. 주의 경쟁에서 이긴 내용이 의식에 오른다.
- **예측처리/예측코딩** (Friston, Clark): 뇌는 예측 기계, 예측 오차 최소화; 자유에너지.
- **이중과정 이론** (Kahneman): System 1(빠름·자동·무의식) / System 2(느림·노력·통제).
- **메타인지**: 모니터링(내 상태 파악)과 통제(전략 조정).

## 3. 마음(maeum)에의 대응 (현재 구현)

| 정신작용 | 모델 | 마음 |
| --- | --- | --- |
| 감각·지각 | 전5식, 五門 | `events`(오문 관찰 — 도구 실패·세션 오류·드롭 파일) |
| 작업버릇·전역 작업공간 | Baddeley, GWT, LIDA 지각→주의→방송 | `brief` — 한 호흡의 무대(용량 제한: events 50, seeds 10/50) |
| 주의·현저성 | GWT 주의 경쟁, ACT-R activation | `importance`(1~3), `focus`, `hits`, `last_recalled_at` |
| 장기버릇(의미·일화) | semantic/episodic | 씨앗(`memory/seeds`), 일지(`journal`) |
| 절차버릇 | procedural | 하네스 관리 블록·`skills/maeum` (체화된 규칙) |
| 학습·청킹 | Soar chunking, 훈습 | `learn` 증류 → 씨앗; `learn --focus` |
| 수면 통합 | systems consolidation (replay, 가지치기) | `sleep` + `seed_ops`(승격·병합·망각) |
| 예측오차·고(苦) | 예측처리, 사성제 고 | 실패 이벤트, `checks` 기준선·검증 |
| 메타인지 | monitoring/control | 질문·고민 일지, `ask_human`, sleep 검토, `recall` |
| 이중과정 | System 1/2 | System 1 = 체화된 하네스 규칙(로드 없이 따름), System 2 = Thinker 고민·후보·검증 |
| 행동 | — | 검증 통과 후보만 `apply`, `revert` |

## 4. 아직 비어 있는 자리 (다음 후보)

1. **작업버릇의 ‘방송’**: 지금 brief는 매 호흡 새로 만들어지지만, 주의 경쟁(어떤 씨앗이 무대에 오를지)이 단순 정렬이다. focus+열린 질문+최근 사건으로 recall한 씨앗을 함께 올리는 “주의 경쟁”을 강화.
2. ~~정서·가치(受·想·行의 受)~~ (완료): 씨앗 `tone`(0 neutral·1 prefer·2 caution) 추가 — 같은 importance면 tone이 큰 씨앗이 먼저.
3. ~~절차버릇과 선언버릇의 분리~~ (완료): 지시문·문서로 분리 — 씨앗=선언버릇, 관리 블록·스킬=절차버릇(검증된 `rule`/`skill` 후보로만).
4. ~~예측오차의 환류~~ (완료): 체크로 거부된 후보는 `prediction_error` 사건으로 `events.jsonl`에 남아 다음 호흡이 느낌.
5. ~~메타인지 보정~~ (완료): sleep 브리프 `calibration`(overrated/underrated) + 지시문으로 importance와 hits의 어긋남을 점검.
6. ~~인지 주기(LIDA) 대응~~ (완료): 아래 5절 참고.

## 5. 인지 주기(LIDA)와 마음의 호흡

LIDA의 인지 주기(perceive → attend → broadcast → retrieve/remember → act → learn)를 마음의 호흡에 대응시킨다.

| LIDA 주기 | 불교 | 마음 |
| --- | --- | --- |
| perceive | 전5식·촉 | `events` 수집 (드롭 파일·`events.record`, prediction_error 포함) |
| attend | 작의·현저성 | **주의 경쟁**: importance → tone → hits → 최신성 + focus·열린 질문·최근 사건 질의(`retrieval.search`) → brief `seeds`/`attention` |
| broadcast | 전역 작업공간 | `inbox/brief-<n>.json`을 Thinker에게 방송 (전역 작업공간) |
| remember | 상·사 | Thinker가 journal op·`seeds`(importance·tone·`cues` 인출 단서·`links` 연결)로 버릇 갱신 |
| act | 행·사 | `candidates` → 격리(`quarantine`) → `checks` 선택 → `apply` (검증 통과만) |
| learn | 훈습 | `learn` 증류·`versions` 기록·`prediction_error` 사건 환류 → 다음 호흡의 perceive로 |
| (수면) | 적정·수면 통합 | `sleep`: `seed_ops`(승격·병합·망각) + 메타인지 `calibration`(overrated/underrated) |

- **ACT-R**: 선언적 조각 = 씨앗, 활성도 = BM25 1차 점화 + 정규화 확산(PPR) + 기저 활성화(최근 인출·빈도·중요도·정서, 곱셈형), 생산규칙 = 하네스 관리 블록·스킬, 버퍼 = brief. 인출 결과는 `recollected`/`familiar`/`miss`(재인).
- **헤브 학습·시냅스**: 씨앗 사이 `links`는 가중 시냅스(명시/학습) — 동시 인출 강화, 약한 공활성화, 지연 감쇠, 가지치기, 항상성(아웃고잉 합 상한). 버릇=훈습의 수학화.
- **Soar 청킹**: `learn`이 자료를 씨앗으로 컴파일; 검증된 것만 `rule`로 체화(System 2 → System 1).
- **상좌부 심로과정**: 한 호흡 = 접촉 → 전향 → 수령·추구 → 결정 → 자와나(후보·검증) → 등록(씨앗·버전).
- **예측처리**: `checks` 기준선·결과가 예측오차로 환류(prediction_error 사건) → 다음 호흡의 고민·주의를 바꿈.

## 6. 참고

- Wikipedia: Cognitive architecture; Soar (cognitive architecture); Abhidharma; Mental factors; Theravada Abhidhamma.
- Kotseruba & Tsotsos, “40 years of cognitive architectures” (2018).
- Baars, *A Cognitive Theory of Consciousness* (GWT); Dehaene의 global neuronal workspace.
- Baddeley & Hitch (1974) working memory model.
- Kahneman, *Thinking, Fast and Slow* (2011).
- Abhidhamma 52 cetasikas chart (abhidhamma.com); Yogācāra 百法 (五位百法).
