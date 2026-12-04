# Product SSOT — Growth Opt Playbook

> **지위**: 제품의 **대외 사실·UX 계약·접근성 계약**의 단일 출처(SSOT).
> **작성 근거**: 2026-08-19 외부 검토 4건(Manus)을 코드에 대조해 확정. 대조 결과 틀린 주장은 채택하지 않았고, 확인 못 한 주장은 "확인 필요"로 남겼다.
> **적용 범위**: `growthoptplaybook.com` 전 공개 화면(홈·`/start`·전 분석 도구·대시보드·블로그·가이드·용어사전·비교·공유/다운로드)과 대외 노출물(`llms.txt`·JSON-LD·외부 디렉터리·AI 답변).

---

## 0. 문서 지위와 다른 문서와의 관계

### 운영 플래너의 CSV 캠페인 효율 진단 · Operations planner

- 첫 화면은 아래의 이전 홈 구성보다 이 진단을 우선한다. 전체 도구와 가이드 탐색에서 기존 허브를 열 수 있다.
- 국문 홈과 영문 홈에서 일별 또는 주별 캠페인 CSV로 두 주의 비용, 같은 정의의 성과 건수, 가중 CPA를 비교한다. 예시와 실제 파일은 같은 계산을 쓰고 분석 이벤트에서 구분한다. 기존 도구·가이드로도 이동할 수 있다.
- 지출이 늘어난 매체에서는 두 기간의 관측 변화와 다음 집행안의 예측을 구분한다. 성과를 입력하지 않은 행은 0건으로 처리하지 않는다. 자료가 부족하면 계산이 보류된 이유를 표시한다.
- Korean and English homepages accept one campaign CSV. The first diagnosis screen scans all ordered source–outcome pairs. It compares pooled CPA and average weekly outcome changes with the preceding weeks, using configured budget where consecutive settings exist and actual spend otherwise. In the evidence scatter, a point is one week, x is outcome-channel spend, y is outcome-channel CPA, and all weeks use identical circles. Fill follows a continuous pale-to-dark blue scale using only actual source-channel spend in each plotted week. Equal spend has equal color regardless of week-over-week changes. The tooltip includes actual source spend. An optional organic count or creative ID enables additional checks within the same report.

- 공용 탐색의 첫 링크는 운영 플래너이며, 내 프로젝트는 바로 아래에 둔다. 분석 도구, 블로그·자료실, 계정·데이터는 접을 수 있고 현재 페이지가 속한 묶음은 처음부터 펼친다. 모바일 메뉴도 같은 순서를 사용한다.
- 홈에서 읽은 파일은 같은 브라우저 탭에서 운영 플래너로 이동해도 이어진다. 블로그와 다른 도구의 통합 분석 CTA는 해당 언어의 운영 플래너로 간다. 가이드의 기존 404행 예시도 동일한 원본·필터·선택 기간으로 효율 진단을 연다.
- 한 결과에서 캠페인 효율 진단과 집행 계획·기록을 전환한다. 매체별 시뮬레이션의 차이가 작아 현 배분 유지 판정이면 일별 캠페인 집행안도 한도 0%에서 시작한다. 설치·가입 외의 성과를 고르면 해당 성과 이름을 유지한 캠페인 시나리오를 계산한다. 예시와 실제 파일을 구분하고 저장·내보내기에는 기존 이용 권한을 적용한다.

### 운영 변화·액션 루프 (2026-11-04)

- KO: 운영 플래너는 업로드한 전체 기간에서 관측 변화 후보를 찾고, 직접 기록한 액션을 같은 이력에서 출처·계획/실행 상태와 함께 보여 준다. 지출 변화는 실제 예산 설정 변경으로 확정하지 않는다. EN: Scan the entire uploaded history for observed change candidates and show manual actions alongside them with source and planned/executed state. Spend changes do not confirm budget-setting changes.
- KO: 소재 투입·종료·교체의 CPRR 증감량을 예측하거나 약속하지 않는다. 소재는 대응 필요성을 제시한다. CPRR 설명은 관측된 성과 비중·개별 성과 단가의 변화 분해와 지출–단가 산점도 추세의 조건부 예측으로 한정한다. EN: Do not predict CPRR gains or losses from creative launches, removals or replacements. Creative signals indicate actions to consider. Explain CPRR through observed changes in outcome shares and individual unit costs, plus conditional spend–unit-cost trend predictions.
- KO: 실행일·실제 변경량·검토일을 기록하고, 동일 대상·통화·지표·완전한 날짜 범위에서 후속 관측을 비교한다. 누락을 무지출로 채우지 않으며 과거 실측과 예측의 차이를 재배분 효과로 부르지 않는다. EN: Record execution date, actual change and review date; compare follow-up observations only with matching scope, currency, metric and complete dates. Missing observations are not zero spend; observed-to-predicted gaps are not reallocation effects.
- KO: 주 행동은 액션 기록과 다음 검토다. 예산·성과 비중과 단가 변화·산점도 근거는 같은 화면의 선택 가능한 상세 보기로 보존하고 보고서 받기는 보조 행동으로 둔다. 기존 무료 분석·Pro 저장 계약은 유지한다. EN: Action recording and follow-up review are primary. Budget, outcome-share and unit-cost changes, and scatter evidence remain selectable on the same page; report downloads are secondary. Existing free-analysis and Pro-storage terms remain.
- KO: 운영 플래너의 분해 라벨은 실제 대상·성과 기준으로 쓴다. 설치·소재 기준이면 ‘소재별 설치 비중 변화’와 ‘소재별 설치당 비용 변화’로 표시하며, 금액은 전체 CPI 변화에 더해진 몫임을 설명한다. 비중은 광고비 비중이 아니며 인과효과도 아니다. EN: Use the actual entity and outcome in decomposition labels: “Change in install share by creative” and “Change in cost per install by creative.” Values are contributions to the overall CPI change, not spend shares or causal effects.
- KO: 산점도에는 실제 적합에 사용한 날짜·관측 수를 표시하고 이전 구간·제외 관측을 구분한다. 적합선은 같은 관측과 지출 범위에서 그린다. 예산 계산용 범위·곡선 보정값을 관측 적합선으로 표시하지 않는다. EN: Identify the dates and observations actually used for fitting; distinguish earlier and excluded observations. Draw the fitted trend over that observed spend range. Do not label range- or shape-adjusted budget predictions as the fitted trend.
- KO: 아직 기록하지 않은 제안은 결과 상단의 ‘실행할 액션 고르기’ 표와 소재 목록이 소유한다. 실행·검토 목록은 기록한 액션만 ‘검토할 결과 / 진행 중 / 완료’로 다루고, 기록이 없으면 안내 한 줄만 둔다. 같은 제안을 다른 단위(기간 합계/하루)로 두 곳에 싣지 않는다(2026-11-05). 상태 안에서는 액션별로 묶고 그룹 제목은 구분선·글자 크기로 개별 대상과 구분한다. 한 페이지면 페이지 숫자를 표시하지 않는다. EN: Unrecorded proposals live in the “Choose the actions to run” table and the creative list. The execution list covers recorded actions only — review results, in progress and completed — and shows a single line when nothing is recorded. Never repeat a proposal in a second place or unit. Group by action type with distinct headings; omit pagination when all items fit on one page.
- KO: 예산은 사람이 고른다(2026-11-05). 추천안을 미리 골라 두되 캠페인마다 실행 여부와 기간 예산을 바꿀 수 있고, 바뀐 선택은 추천안과 같은 모형으로 예상 성과(설치·가입, CPI·CPA)를 다시 계산한다. 고르지 않은 캠페인은 현재 지출 유지로 계산한다. 금액은 캠페인별 관측 지출 범위 안에서만 예측하며, 밖이면 범위를 보여 주고 합계·저장을 막는다. 저장은 고른 변경마다 기록 하나를 같은 계획 ID로 묶어 한 번에 남기고, 각 기록에 하루 계획 지출·예상 결과와 계획 전체 합계를 담는다. 변경 전 예산 설정값은 관측 지출과 다를 수 있어 비워 둔다. 실행일부터 같은 기간 데이터가 다 들어오면 예상과 실제(지출·결과·단가)를 나란히 보여 주고, 검토 기간을 바꾸거나 금액을 고친 기록은 예측과 비교하지 않는다. 진행 중인 예산 기록이 있는 캠페인은 다시 고를 수 없다. 소재 추가·교체·종료는 예상 성과를 계산하지 않고 이력만 남기며, 교체 검토 신호(피로·부진·14일 안 피로 예상)는 소재 목록에 표시한다. EN: People choose the budget. The recommendation is preselected, but each campaign's inclusion and period budget can change; the same model recalculates expected outcomes and unit cost. Unselected campaigns keep current spending. Amounts are forecast only within each campaign's observed spend range; otherwise the range is shown and totals and saving are blocked. Saving stores one record per chosen change, linked by a plan ID, each with daily planned spend, expected outcomes and the plan totals; the previous budget setting stays empty because observed spend may differ. Once data covers the same period from execution, expected and actual spend, outcomes and unit cost are shown side by side; records with a changed review window or amount are not compared with the forecast. Campaigns with an open budget record cannot be chosen again. Creative launches, replacements and stops record history without outcome forecasts; replacement signals (fatigue, underperformance, fatigue expected within 14 days) are flagged in the creative list.
- KO: 홈의 저장된 운영 액션은 현재 프로젝트의 검토 예정·진행 건수를 요약하고 플래너로 연결한다. 같은 기록을 기존 결정 요약에 중복 표시하지 않는다. 실제 성과 판정은 플래너에서 데이터와 대조한다. 공개 미리보기는 ‘운영 액션’을 먼저 보여 주고 전체 이력의 가상 데이터에서 계산한 제안임을 밝힌다. 미리보기의 예산·성과는 플래너 기본 적용 기간(다음 7일) 합계로 보여 플래너에 도착했을 때와 같은 숫자다. 파일 업로드·상황 선택 입구는 유지한다. EN: Home summarizes due and in-progress operating actions for the current project and links to the planner without duplicating them in the general decision summary. Observed results are evaluated against data in the planner. The public preview starts with operating actions calculated from explicitly fictional full-history data, using the planner's default next-7-day totals so the numbers match on arrival, preserving the file and situation entry points.

### 거래·행동·실험 확장 계약 (2026-10-21)

- KO: 거래 분석은 환불 후 순매출·변동비와 같은 관측 기간의 고객 코호트를 사용한다. 미회수·미성숙·획득비 누락을 0이나 회수 성공으로 처리하지 않는다. EN: Transaction analysis uses refund-adjusted net revenue, variable costs and equal observation horizons; unrecovered, immature and missing-cost states remain explicit.
- KO: 순서형 사용자 퍼널은 엄격한 이벤트 시각 순서, 리텐션은 UTC 날짜와 관측 완료 모수를 쓴다. EN: Ordered user funnels require strictly increasing timestamps; retention uses UTC calendar days and fully observed denominators.
- KO: CUPED·프로모션·CRM 업리프트는 배정 단위, 무작위 배정 및 사전 정보 조건을 확인한다. 관측 차이와 개인 인과효과를 혼동하지 않는다. EN: CUPED, promotion and CRM uplift require declared assignment units, randomization and pre-treatment information; observed differences are not individual causal effects.
- KO: BG/NBD·Gamma–Gamma 예측은 학습/평가 기간을 분리한다. 예상 평균의 모수 구간과 개인의 실제 미래 값 예측구간을 구분한다. EN: BG/NBD and Gamma–Gamma separate calibration from evaluation; parameter intervals for expected means are not individual predictive intervals.
- KO: 지역 실험은 사전 학습·검증, 고정 합성 대조, 조건부 HAC 구간·위약 비교·검정력 근사를 제공한다. GeoLift 패키지와 동일한 구현이라고 주장하지 않는다. EN: Geo analysis provides pre-period training/validation, fixed synthetic controls, conditional HAC intervals, placebos and approximate power; it does not claim to reproduce GeoLift.
- KO: B2B는 미종결·후퇴·재개와 첫 종결을 구분한다. 컨조인트는 선호와 시장 점유율을 구분하며 가격 계수 식별 실패 시 금액 교환가치를 보류한다. EN: B2B distinguishes open, regressed, reopened and first-closed deals. Conjoint preferences are not market shares; unidentified price effects withhold monetary trade-offs.
- KO: 장바구니 연관은 인과효과가 아니다. 도달 경계는 신뢰구간이 아니며 공통 식별자 확인 없이 중복 제거 도달을 만들지 않는다. 트래픽 이상은 부정행위 확정이 아니다. EN: Basket association is not causal. Reach bounds are not confidence intervals; exact cross-platform deduplication requires verified common identity. Traffic anomalies do not establish fraud.
- 공통: 원본·식별자·설정값은 브라우저 안에서만 처리한다. 오류 사유는 KO/EN으로 제공하고 서버 분석 이벤트에 원문 값을 보내지 않는다. 계산 불가 값은 빈 상태와 사유로 남긴다. 환율 변환 없이 CSV의 단일 통화 단위를 표시한다.

이 문서는 **"무엇을 지켜야 하는가"(계약)** 를 소유한다. **"어떻게 구현하는가"(상세)** 는 기존 문서가 계속 소유한다. 같은 문장을 두 곳에 적지 않는다 — 계약이 바뀌면 여기만 고치고, 상세 문서는 여기를 참조한다.

| 문서 | 소유 범위 | 이 문서와의 관계 |
|---|---|---|
| **`docs/product-ssot.md`(본 문서)** | 대외 사실·한계·도구 카탈로그 정의·UX/접근성 **계약**·품질 게이트·부채 백로그 | 상위 계약. 충돌 시 이 문서가 기준 |
| `AGENTS.md` | 에이전트 작업 규칙·함정·레시피 | 계약을 **집행**. §2·§7·§12에 요약만 두고 상세는 여기 링크 |
| `v2-migration/claude-ux.md` | 비전문 유저용 결론·흐름·평어 문구 원칙 | 본 문서 §5의 상세 |
| `docs/frontend-tool-design-guide.md` | 레이아웃·토큰·컴포넌트 시각 명세(1,549줄) | 본 문서 §6·§7의 상세 |
| `docs/aao-geo-operating-model.md` | 블로그 발행 계약·월간 측정 루프 | 본 문서 §2·§12의 상세 |
| `src/lib/brandFacts.js` | 코드에서 읽는 브랜드 사실 문자열 | **본 문서 §2가 정본, 코드가 사본**. 문구 변경은 여기 먼저 |
| `src/lib/routeSeo.js` | 도구별 제목·설명·URL | **코드가 정본**. §4 표는 대외 축약 설명일 뿐 |

**충돌 처리 규칙**: 실제 컴포넌트 동작과 이 문서가 다르면, 사용자가 겪는 동작을 *사실*로 인정한다. 다만 그 동작이 본 문서의 필수 기준에 못 미치면 **문서를 낮추지 않고 제품을 고치는 항목을 §10에 올린다.**

---

## 1. 제품 정의 SSOT

### 1.1 확정 사항

| 항목 | 확정값 | 근거 |
|---|---|---|
| 대외 제품명 | **Growth Opt Playbook** | 코드·도메인·외부 프로필 실사용 80곳. `Growth Optimization Playbook`은 2곳뿐(§10 D-02에서 정리) |
| 한국어 표기 | **Growth Opt Playbook**(원문 유지) | "그로스 최적화 플레이북"은 **설명 문구로만** 사용. 제품명 자리에 쓰지 않는다 |
| 공식 도메인 | `https://growthoptplaybook.com` | `routeMap.js` `SITE_URL` |
| 제품 범주 | 앱·웹 퍼포먼스 마케팅용 **브라우저 기반 분석·의사결정 지원 도구** | — |
| 도구 수 표기 | **"33개 분석 도구"** | `getPublishedToolCount()` 파생값. 5-32~5-43 고객·실험·영업·상품 분석이 추가됐다. 증액 여력(5-22)은 예산 상세 설계(5-3)의 보기로 흡수돼 세지 않는다(§4.2a). 잠식 상세는 기존 잠식 진단의 보기로 도구 수에 중복 산입하지 않는다. 이 표와 라우트의 정합은 `src/lib/productSsotCatalog.test.js`가 강제한다. |

**도구 수를 손으로 세지 말 것.** 화면 카피는 `PUBLISHED_TOOL_IDS`(`lib/toolIndex.js`)에서 파생한다(현재 `LandingPage.jsx`의 `T.questionDeck(PUBLISHED_TOOL_IDS.length)`). `brandFacts.getPublishedToolCount()`는 같은 수를 계산하는 두 번째 경로이므로 이제 그것을 재노출한다 — 세는 곳은 하나다. 이 수는 제품 구조가 바뀌면 함께 바뀐다 — 실제로 2026-08-19 하루 사이에 14에서 18이 됐다. **문서·커밋·외부 프로필에 수를 적을 때는 그 시점의 파생값을 확인하고 적는다.**

### 1.1a 라이브러리 홈과 공용 탐색 (2026-09-09 승인)

- KO/EN 공용 서체: 제목은 로컬 Pretendard(600 — 위계는 크기로), 본문·조작 UI는 Wanted Sans, 코드용 고정폭 서체는 기존 역할을 유지한다. 홈·분석·주간 리뷰·블로그·SOP·구독에서 같은 제목 위계를 사용한다. (2026-11-09: 재설계에서 명조·고정폭을 일부에만 입혔다가 한 화면에 글꼴 셋이 섞여 되돌렸다 — 글꼴은 고딕 하나, 숫자는 tabular-nums.)
- KO 홈 제목: “성과는 왜 바뀌었고, 다음엔 뭘 해야 할까?” / EN: “Why did it change? What should you do next?”
- 홈 설명: “실무 가이드로 기준을 잡고, 내 데이터로 확인하세요. 성과 분석부터 다음 주의 판단까지 한곳에서 이어갑니다.” / EN: “Build your baseline with practical guides and check your data. Connect performance analysis to next week’s decisions in one place.”
- CSV가 있는 방문자는 “CSV로 가능한 분석 한 번에”, 파일이 없는 방문자는 “질문에서 시작하기” 또는 샘플 체험으로 진입한다. 가능한 기본 분석을 묶어 실행하며 모든 분석의 무조건 실행을 약속하지 않는다.
- 블로그·실무 가이드(SOP)·통합 결과·주간 리뷰·프로젝트·저장 관리·구독은 공용 사이드바에서 도달 가능해야 한다. 기존 도구와 자료의 전체 목록, 언어·테마·검색·복원·다운로드 기능을 보존한다.
- 마스코트(도치)는 쓰지 않는다(2026-11-06 사용자 결정 — 인사 오버레이·데이터 접수처·말풍선·캐릭터 이미지 제거). 데이터 준비는 업로드·매핑·실행 게이트가 안내하며 동일 데이터 전달 계약은 그대로다. / No mascot: onboarding overlays, intake dock, speech bubbles and character art were removed; the upload, mapping and run gates guide data preparation.
- EN has equivalent CSV, question and sample entry points, persistent content/workspace navigation and on-demand Dochi help. Existing data gates, storage, settings and exports remain available.

### 1.1b 검색 주제와 분석 진입 (2026-10-14)

- 핵심 검색 주제는 **퍼포먼스 마케팅**과 **마케팅 분석**이다. `/compare`는 마케팅 분석의 질문·필요 데이터·방법·실행 경로를 묶는 대표 페이지이고, `/blog/performance-marketing-analysis-order`는 퍼포먼스 마케팅의 목표 설정·지표 확인·분석·재검토 순서를 설명한다. 기존 URL을 유지하고 서로 연결한다. EN도 같은 역할을 제공한다. 공용 탐색의 이름은 “마케팅 분석” / “Marketing analysis”로 맞춘다.
- 검색 소개: KO “퍼포먼스 마케팅을 위한 무료 마케팅 분석 도구” / EN “Free marketing analysis tools for performance marketing”. 분석 실행은 무료이며 CSV는 브라우저에서 처리한다. 성과 개선이나 검색 순위 상승을 보장하지 않는다.
- `/compare`의 질문 선택은 공개 합성 데이터로 계산한 성과 변동·포화도 예시와 직접 입력하는 ROAS 계산을 보여준다. 예시는 실제 고객 성과나 미래 성과 보장이 아니다. 포화도는 배분 결과가 아니라 예산 검토 전의 추정 근거로 표시한다. 결과 옆에 데이터 조건·해석 한계·해당 분석 진입을 함께 둔다. / Question selection shows computed synthetic variance and saturation examples plus an editable ROAS calculation. Samples are neither customer outcomes nor future guarantees. Saturation is estimated evidence before budget review, not an allocation result; keep requirements, limits and the matching analysis entry beside the result.
- `/blog/marketing-analysis-example`은 한 CSV의 합계·캠페인별 변화·판단 보류·다음 검토를 따라가는 마케팅 분석 실습 글이다. `/compare`의 방법 선택 및 퍼포먼스 마케팅 대표 글과 상호 연결하며, KO/EN에서 같은 공개 예제를 재현한다. / The marketing analysis walkthrough follows totals, campaign changes, withheld conclusions and a next review using the same public CSV in both languages.
- 분석 입구는 질문 → 필요한 데이터 → 확인할 결과 → 해당 분석 순서로 보여 준다. 예시는 실제 계산값과 합성 데이터 표시를 함께 두고, 예시 보기와 내 CSV 분석을 구분한다. / Entry points connect a question, required data, expected output and the matching analysis; calculated synthetic examples remain distinct from analysis of the user's CSV.
- ROAS 글에서는 광고비와 귀속 매출로 ROAS를 직접 계산한 뒤 채널별 예산 분석으로 연결한다. ROAS는 매출÷광고비이며 이익률·증분 효과가 아니다. 광고비 0이나 누락·음수·비정상 입력은 계산 불가다. / The ROAS article calculates attributed revenue divided by ad spend before linking to channel budget analysis; this is neither profit nor causal lift. Zero spend and missing, negative or invalid inputs are uncomputable.

### 1.1c 찾기·준비·보고서 리빌딩 (2026-10-26 승인)

사용자 결정: 아래 네 가지를 모두 추천안대로 확정했다. 근거는 2026-10-26 실측(같은 질문에 답하는 입구 7곳, 공개 분석 34개가 요구하는 데이터 그룹 25종, 예시 결과의 결론 카드가 데스크톱 585~947px·폰 694~1,100px에서 시작)이다. 단계는 0 계약 → 1 결과 보고서(상위 5개 도구) → 2 분석 찾기 → 3 데이터 준비 → 4 전 도구 확장 순이다. / Approved on 2026-10-26: all four recommended options. Phases: contract → report layout (top five tools) → single analysis finder → data preparation → remaining tools.

| 결정 | 확정 | 적용 단계 |
|---|---|---|
| 입구 통합 범위 | 앱 안 입구(홈 목록·`/start`·분석 방법 둘러보기·`/data-guide`)를 **분석 찾기** 하나로 모은다. `/compare`·`/guide` 분석 지도·`/diagnose`는 검색 유입 페이지로 두고 분석 찾기로 연결만 한다. 기존 주소는 유지하거나 301로 보존한다. | 2 |
| 홈 첫 화면 주 행동 | **운영 플래너로 할 수 있는 일 + 계산된 예시 체험**. 내 데이터 진입은 같은 도구로 연결하고, 상황별 분석 찾기와 공용 업로드는 아래에 둔다(2026-11-05 사용자 방향 적용). | 2 |
| 고급 분석 12개(5-32~5-43) | 숨기지 않고 상황 안에 함께 두되, 같은 상황에서 광고 운영 분석 뒤에 놓는다. | 0 |
| 결과 화면의 설정 블록 | 결과가 있으면 기간·지표·대상을 **맥락 한 줄 + `조건 바꾸기` 창**으로 접는다(`MappingEditorDialog`와 같은 방식). | 1 |

**상황 분류(0단계 적용).** 공개 분석은 `TOOL_JOURNEY`의 7개 상황에 정확히 한 번씩 속한다: 성과가 흔들렸다, 왜? · 예산을 어디에 얼마나 · 광고가 진짜 효과가 있었나 · 광고와 오가닉이 겹치나 · 소재·스토어를 고치고 싶다 · 들어온 유저가 남고 돈이 되나 · 상품·가격·영업. 상황은 순서가 아니므로 화면에 “이전/다음 단계”로 표시하지 않는다. 이름표는 번호(01~07)만 쓰고 영어 대문자 이름표를 쓰지 않는다. / Every published analysis belongs to exactly one of seven situations; situations are not a sequence.

**필요한 파일 표기(0단계 적용).** 필요한 데이터는 컬럼보다 먼저 **어디서 받는 파일인지**로 말한다. 데이터 그룹(`TOOL_GROUP`)마다 사용자용 파일 이름과 출처 묶음 6종(광고 매체·MMP 리포트, 직접 정리하는 집계표, 스토어 콘솔, 제품 이벤트·사용자 기록, 주문·고객·영업 기록, 실험·설문 결과)을 `src/lib/dataSources.js` 한 곳이 소유한다. 출처 묶음의 매체 이름은 실제로 그런 파일을 내보내는 곳의 예시이며, 그 매체의 내보내기 헤더를 자동 인식한다는 약속이 아니다(인식 범위는 `lib/platformExports.js`). / Name the source file before columns; platform names are examples, not a promise of automatic header recognition.

**분석 카드 계약(2026-11-16 밀도 개선).** 카드 한 장 = 쓰는 상황(사용자 말) · 받게 될 보고서의 결론 예시(예시 데이터의 실제 엔진 결과에서 파생, 지어낸 수치 금지) 또는 결과 항목 · 필요한 파일 이름 · `예시 보고서 보기`와 `내 파일로 하기` · `준비 방법`. 출처·필수 열·있으면 더 좋은 열과 같은 파일로 되는 다른 분석은 준비 방법 창에서 확인한다. 방법 이름(CUPED·RFM·VIF 등)은 부제와 검색어로 남긴다. / Cards show the question, computed example conclusion or output items, file name, example/file actions and preparation entry. The preparation dialog owns source details, required/optional fields and same-file alternatives; method terms remain searchable.

**결과와 행동의 틀(2026-11-05 사용자 확장 요청).** 맥락 한 줄 → 결론과 핵심 수치 → 지금 정할 액션과 검토 조건 → 그 판단의 그림·세부 근거 순으로 읽는다. 홈은 운영 플래너로 할 수 있는 예산 계획·소재 점검·실행 후 검토를 먼저 소개하고 예시로 바로 진입하게 한다. 내 파일·다른 분석 찾기는 함께 제공하되 같은 무게의 여러 시작 버튼으로 경쟁시키지 않는다. §5.5의 확인 N·XLSX·보류 계약은 유지한다. / Outcome and action first: context, conclusion and key figures, next action and review criteria, then supporting evidence. Home leads with the operations planner and a direct example; file entry and analysis discovery remain available.

**1단계 적용(2026-10-27).** 맥락 줄과 창은 `ds/ReportContext` 하나다. 결과가 있을 때만 접고, 판단할 대상이 하나도 없으면 접지 않는다(바로 고쳐야 하는 상태). 분석 설정 입력창과 `분석 대상` 버튼은 머리에 남긴다 — 결과를 보며 바로 고쳐 보는 경로라 창에 넣으면 흐름이 끊긴다(§5.5a). 창에는 기간·지표·표시 기준과 (5-22) 파일·매핑이 들어간다. 해석을 바꾸는 기간 경고는 결과 위에 남긴다. 결론 문장은 한 문장이고 화면의 판정에서 파생한다: 5-21 `lib/report/pvmHeadline`(전체 변화와 **같은 방향** 중 최대 기여만 원인으로 지목), 5-22 `lib/report/saturationHeadline`. 5-31은 이미 이 틀(분석 조건 한 줄 + 변경)이다. 5-3은 실행안이 있을 때 예산·지표·실행 방식·비교 기준·금액 단위·데이터를 맥락 한 줄과 `조건 바꾸기` 창 하나로 접고(창 위에 지금 결론을 함께 보여 준다), 분석 기간·배분 대상은 머리에 남긴다. 실행안이 없으면 예산 칸과 사유를 본문에 펼치고, 그 칸을 고치는 동안에는 접지 않는다. 5-2는 폰(≤720px, 또는 터치 입력 ≤1000px)에서 하위 보기 9개를 `보기: 이름 ▾` 한 줄로 바꾸고, 누르면 묶음·한 줄 설명과 함께 모든 보기가 나온다(가로로 밀어 숨기지 않는다). 예시 데이터 안내는 머리 줄이 먼저 말하므로 결론 뒤로 옮겼다. 결론 문장이 첫 화면 안에 있는지는 `e2e/report-first-viewport.spec.js`가 5개 도구 × 3폭 × KO/EN으로 잰다(2026-10-27 사용자 결정: 추천안대로). / ReportContext folds periods, metrics and view options after a result; the command input and scope stay visible. Headlines derive from the on-screen verdicts. 5-3 folds all plan settings once a plan exists; the 5-2 phone view uses a one-line view picker.

**3단계 적용(2026-10-27).** 데이터 준비는 두 입구와 한 판정이다. ① 업로드 전 분석 찾기에 `어떤 파일을 갖고 계세요?`(출처 묶음 6종, 주소 `?file=`)를 둔다 — 고르면 그 출처의 분석을 **파일별로** 묶어 보여 준다. 상황과 파일 종류는 서로 다른 입구라 하나를 고르면 다른 하나는 풀린다. ② 파일을 놓으면 맨 위 한 줄이 파일 · 행 수 · 실제 기간 · 확인된 내보내기 형식(`lib/platformExports`의 열 이름이 **전부** 있을 때만)을 말한다. ③ 분석은 세 칸이다: **바로 가능**(돌려서 판정을 냈다) · **조금만 더 채우면 되는 분석**(요구 열이 대부분 있고 한두 개만 빠졌으면 그 열과 그 열이 보통 있는 파일을, 열은 맞는데 행·기간·비교 대상이 모자라면 그 사유를) · **다른 파일이 필요한 분석**(접어 두고 파일별로 묶음, 위 두 칸이 비면 펴 둔다). 판정은 새로 하지 않는다 — 자격 판정과 실제 실행의 판정 불가 사유를 `lib/assistant/dataReadiness`가 나눌 뿐이다. 광고비는 grain에 따라 키가 둘(cost·spend)이라 자격 판정이 같은 열로 본다(그 전에는 소재 단위 광고 파일에서도 소재 피로도가 늘 막혀 있었다). 매체별 내보내기 메뉴 경로는 검증할 수 없어 적지 않는다(§8). / Data preparation: a file-type entry before upload; after upload a one-line file summary and three groups — ready, almost ready (which column or how much more data, and which file usually has it) and needs a different file (collapsed, grouped by file).

**4단계 적용(2026-10-27 진행 중).** 보고서 틀을 나머지 도구로 넓힌다. ① 결론 예시가 없는 분석 카드는 "받게 될 결과"를 쉬운 말로 쓴다(`lib/finder/finderPlainCopy` — 원문은 검색어로 남고, 방법 약어가 카드에 남으면 테스트가 막는다). ② 5-4 실험 분석은 판독이 나오면 데이터·설계를 맥락 한 줄로 접고, 결론은 한 문장이다(`lib/report/abHeadline` — 유의하면 차이와 "우연으로 보기 어렵다", 아니면 "지금 표본으로는 우연과 구분되지 않는다", 배정 비율이 어긋나면 판단 보류). ③ 사용자가 선언하는 실험 설계·비교 조건(5-23·5-24·5-18 계열)은 결과 위에 선택칸을 펼치지 않고 **한 줄 요약(몇 개 답했는지·지금 상태) + `확인하기` 창**으로 둔다(`ds/DeclaredConditions`). 판단 규칙은 그대로다 — 조건이 갖춰지기 전에는 결론 문장이 숫자와 함께 "탐색용 수치"라고 말한다. ④ 분석 설정 입력창은 포커스가 없을 때 안내 문장을 숨긴다. ⑤ 입력(파일·행 수)은 한 번만 말한다 — 분석이 끝나면 맨 위 `현재 입력` 줄을 두지 않고 접힌 업로더 줄이나 맥락 줄이 말한다. ⑥ 결과가 나오면 결론 위의 요약·방법 소개(핵심 요약, 무엇을 가르나, VIF 해석, 소재 해석 한계)는 결론 뒤로 옮긴다. ⑦ 5-23은 결과가 나오면 샘플 안내·데이터 줄·차단 기간(또는 비교 설정)을 맥락 한 줄 + `조건 바꾸기` 창으로 접는다. 칸을 고르는 중에는 접지 않고, 창 안에서 바꾸다 결과가 잠시 비어도 창은 닫히지 않는다. ⑧ 5-26은 판정 기준(일 예산·목표 CPA·목표 CPT)을 맥락 한 줄로 접고, 전환 집계 질문은 선언 조건 한 줄이다. ⑨ 5-18 계열(추세·잠식·기여·예측)은 데이터·표시 통화를 맥락 한 줄로 접는다 — 환산이 일어나면 고정 환율 고지는 창 안이 아니라 그 줄에 남는다. 단독 도구 화면에서는 `마케팅 반응 분석 · 단계` 이름표를 다시 쓰지 않는다. 타깃이 하나뿐이면 상단 막대 없이 맥락 줄이 타깃을 말하고 분석 패키지는 그 줄 옆에 둔다. 단독 기여(MMM) 화면의 표시 기간·모델 선택(정보 prior)은 조건 바꾸기 창 안에 있고, 줄이 지금 값을 말한다. ⑩ 5-20 결과 평가 시점은 선언 조건 한 줄이다. ⑪ 5-29는 읽은 방식(날짜·인원·축)과 비교 기간·범위를 맥락 한 줄로 접고 `다르게 읽혔다면 고치기`는 그 줄 옆에 둔다. ⑫ 9-1은 결과가 나오면 샘플 안내·열 지정을 맥락 한 줄(성과 지표·요소 수)로 접는다. ⑬ 폰(≤480px)에서는 결론 문장을 16px로 쓴다 — 20px 한 문장이 5줄이 돼 첫 화면 밖으로 밀렸다. ⑭ 5-28은 결과가 나오면 관측 기준·이탈 정의·가치 계산을 맥락 한 줄로 접는다. ⑮ 5-18 유입 변화맵은 열 확인을 맥락 한 줄로 접고 결론 → 그림 → 정밀 진단 링크 순서로 둔다(카드가 같은 수치 셋을 말하므로 위 요약 칸은 없앴다). `e2e/report-first-viewport.spec.js`가 발행 도구 전부를 320·980·1440, KO·EN에서 잰다 — 2026-10-28에 남은 도구(`KNOWN_GAPS`)가 0이 됐다. 새 도구도 같은 검사를 받는다. / Phase 4: plain-language card outputs; 5-4 folds data and design into the context line with a one-sentence verdict; declared design and comparison conditions become a one-line summary plus an answer dialog; remaining tools are tracked by a derived known-gaps list.

**공용 파일 업로드 전 안내.** 용량은 `CSV_IMPORT_LIMITS.maxFileBytes`·`XLSX_IMPORT_LIMITS.maxFileBytes`에서 파생해 파일 선택 전에 함께 보여 준다(현재 CSV 100MB·XLSX 25MB, 기존 1024²바이트 기준). KO: “또는 클릭하여 파일 선택 · CSV {csvMB}MB · XLSX {xlsxMB}MB 이하”, “파일이 크면 필요한 기간·채널만 내보내거나 쓰지 않는 컬럼을 제외해 주세요.” EN: “or click to choose a file · CSV up to {csvMB}MB · XLSX up to {xlsxMB}MB”, “For large files, export only the periods or channels you need, or remove unused columns.” 기존 용량 초과 차단·브라우저 처리·오류 후 재시도 경로는 유지한다. 파일을 줄여도 분석에 필요한 기간·컬럼 조건은 별도로 충족해야 한다.

### 1.2 승인 소개문 (그대로 복사해 사용)

판매자 표시 정보(2026-09-09 사용자 제공, 2026-09-14 제공 이미지의 주소 원문 반영): 상호 공드리공작소 · 대표자 신기훈 · 사업자등록번호 856-07-03210 · 주소 서울특별시 동대문구 천호대로41길 26, 402호(용두동, 천우네오젠) · 고객센터 010-8829-9034 · 이메일 gondry.montauk@gmail.com. 주소는 사용자가 제공한 이미지의 원문을 전사했다. 통신판매업 신고번호는 미제공이며 임의 생성하지 않는다. KO/EN 모두 법적 이름과 주소 원문을 보존한다. 코드 사본은 `src/lib/sellerFacts.js`가 소유한다.

**25단어 이하**

| 언어 | 승인 문구 |
|---|---|
| KO | 무료 캠페인 CSV 분석과 Pro의 결정 기록·다음 주 결과 검토를 연결하는 마케팅 워크스페이스입니다. |
| EN | A marketing workspace connecting free campaign CSV analysis with Pro decision records and next-week outcome reviews. |

**60~80단어**

| 언어 | 승인 문구 |
|---|---|
| KO | Growth Opt Playbook은 주간 성과를 점검하고 예산·소재·채널·실험의 다음 행동을 정하려는 앱·웹 퍼포먼스 마케터를 위한 무료 브라우저 기반 도구입니다. 가입 없이 CSV를 올려 가능한 분석을 확인하고, 성과 변동·포화·예산 배분·소재 피로도·A/B 테스트·증분성·마케팅 반응을 검토할 수 있습니다. 원본 행은 서버에 저장하지 않으며, 결과에는 적용 조건과 해석 한계를 함께 표시합니다. |
| EN | Growth Opt Playbook is a free browser-based toolset for app and web performance marketers making weekly decisions about budgets, creatives, channels, and experiments. Without signup, users can upload a CSV, see which analyses fit their data, and explore performance variance, saturation, allocation, creative fatigue, A/B tests, incrementality, and marketing response. Source rows are not stored on a server, and outputs are presented with their applicable conditions and limitations. |

---

## 2. 제품 사실 카드 (F)

- 분석 후 전환: 현재 결과로 만든 무료 보고서 미리보기를 결과 화면에서 바로 제공한다. 결론·수치·한계를 확인한 뒤 Word/Excel 다운로드로 이어지며 Pro 범위를 명시한다. 다음 행동·검토일을 정하는 목적은 이후 데이터에서 실제 변화와 배운 점을 기록하는 것이다. 보고서 추가 완료 표시는 현재 결과와 실제 초안이 일치할 때만 유지한다. / Offer a direct free preview of the current result with transparent Pro downloads. Explain follow-up value and show a result as added only while it matches the actual draft. 저장 피드백은 짧게 한 번만 강조하며 동작 줄이기 설정에서는 움직이지 않는다.

- NICEPAY 결제수단: 운영 승인된 수단만 표시한다. 카드, 무통장입금(가상계좌), 네이버페이(카드 전액·포인트 미지원), 카카오페이, 휴대폰 결제를 지원하는 연동을 제공한다. 가상계좌는 24시간 유효하며 계좌 발급으로 이용권을 활성화하지 않는다. 검증된 입금 완료 뒤 이용권이 시작된다. / Show only merchant-approved NICEPAY methods. Virtual accounts expire after 24 hours; issuance does not activate a pass. A pass starts after verified payment. Naver Pay supports card payment only, without points. 자동 갱신과 환불정책은 결제수단 추가로 변경하지 않는다.

**`조건·한계` 열을 만족하지 못하는 주장은 공개하지 않는다.** 이 표가 `src/lib/brandFacts.js`의 정본이다.

| ID | 승인 문구 (KO) | 조건·근거·금지 확장 | 코드 상태 |
|---|---|---|---|
| F-01 | 모든 분석 도구는 무료입니다. | 분석 실행·화면 결과 확인 무료. 첫 프로젝트의 첫 리뷰 저장 1회는 무료(Google 계정당 1회·기한 없음), 그 다음 저장·다음 CSV로 이어 보기는 Pro. 분석 결과 다운로드는 5,900원 1개월 구매 이용권 대상. 기존 기록 읽기·백업 내보내기는 만료 후에도 유지. "영구 무료"는 쓰지 않는다. | ✅ `BRAND_FACTS.price` 일치 |
| F-02 | 분석은 가입이나 로그인 없이 시작합니다. | 계정 없이 CSV 분석 가능. 리뷰·결정 기록 저장은 로그인과 유효 Pro가 필요하다. 공개 Google Sheets 접근은 **공개 URL 전제**이며 광고 계정 연동을 뜻하지 않는다. | `account` 일치 |
| F-03 | 업로드한 CSV는 브라우저에서 처리됩니다. | 파싱·계산이 클라이언트에서 실행되고 원본 행을 서버로 전송·저장하지 않는다는 의미. 브라우저 확장·사용자 네트워크·외부 공개 URL까지 포괄하는 절대 보안 주장은 하지 않는다. | ✅ 2026-08-19 완화 적용(D-03) |
| F-04 | 원본 파일은 이 기기에서 처리합니다. | 원본 파일은 서버로 보내지 않는다. 유효 Pro와 기기 저장 설정이 있어야 새 파일을 보관한다. 기기 저장본은 마지막 사용 후 90일 만료 대상이다. §5.1.3에 따라 계정 보관을 제공할 때 사용자가 선택한 결정 메모만 별도로 서버에 저장하며 직접 삭제할 수 있다. | `persistence` 일치 |
| F-05 | 같은 입력은 같은 결과를 재현하도록 설계되었습니다. | `Math.random` 미사용·고정 격자 수치계산(§8 결정론). 브라우저·제품 버전이 달라도 항상 동일하다고 과장하지 않는다. | ✅ `determinism` 일치 |
| F-06 | **추정 결과는 불확실성과 함께 해석해야 합니다.** | 신뢰구간·식별 실패 사유를 함께 보여주는 것이 원칙. **"모든 숫자에 95% CI가 있다"는 보편 문장은 금지** — PVM 분해·Aha 그리드·ASA 키워드처럼 CI가 정의되지 않는 출력이 있다. | ✅ 2026-08-19 조건부로 교체(D-01) + `compareContent.test.js` 가드 |
| F-07 | 한국어와 영어 공개 경로를 제공합니다. | 도구별 EN 완결성은 `EN_READY_TOOL_IDS`가 게이트한다. "완전히 동등한 두 언어 경험"은 검증 전 사용 금지. | ✅ `locale` 일치(문구 보수적 유지) |
| F-08 | 광고 계정에 직접 연결하지 않습니다. | 매체 export CSV 업로드 방식. 실시간 API 동기화·자동 갱신·다계정 권한 관리 없음. | ✅ `BRAND_LIMITS.integration` 일치 |

### 2.1 주간 리뷰 V1 계약 (2026-09-09)

- 2026-09-30 사용자 확정: Pro 분석 설정(레시피)은 이름 붙여 계정에 저장하며 도구 id·이름·설정 단어 목록만 담는다. 데이터 값이 든 설정·원본 행·파일명은 보내지 않는다(매핑 안 된 컬럼으로 나눠 보기를 고르면 그 컬럼 이름은 포함 — 매핑 동기화와 같은 수준). 저장·변경은 유효 Pro, 만료 후 열람·내보내기·삭제 유지. §5.5a.
- 2026-09-21 사용자 확정: Pro 컬럼 매핑은 계정에 컬럼 이름과 연결 규칙만 저장하며 다른 기기의 CSV·Google Sheets 업로드에도 재사용한다. 원본 행·값 프로파일·파일명은 보내지 않는다. 저장·변경·자동 적용은 서버에서 유효 Pro를 확인하며 만료 후 열람·내보내기·삭제는 유지한다. 기존 기기 규칙은 사용자가 선택해 가져온다. / Pro column mappings sync only header names and field rules across devices, for CSV and Google Sheets. Never upload source rows, value profiles or filenames. Saving, editing and applying require server-verified active Pro; existing rules remain readable, exportable and deletable after expiry. Import old device rules only by explicit choice.
- 접기/펼치기형 안내는 사용하지 않는다. 핵심 정보는 바로 표시하고 긴 설정은 이름이 분명한 별도 편집 화면으로 제공한다. 도움말은 마우스·키보드·터치로 접근 가능해야 한다. / Show essential information directly; use clearly named editing surfaces for longer settings instead of disclosure lists. Help must support pointer, keyboard and touch.

- 요금제 표시 이름은 Free(무료) / Pro이며, Pro는 기존 5,900원 1개월 보고서 이용권의 표시명이다. 새로운 등급·자동 갱신 상품을 추가한 것이 아니다. 무료는 분석 실행·화면 결과 확인과 첫 무료 저장(계정당 1회)이며, Pro는 그 다음 저장 — 저장된 프로젝트에 다음 CSV를 넣어 이어 보기, 결정 기록 추가·수정, 새 프로젝트 — 을 제공한다. 일괄 보고서 보기·브랜딩 저장도 유효 Pro 범위이며, 분석 보고서 다운로드·인쇄는 별도로 유효한 구매 이용권이 필요하다. 기존 기록의 열람·백업 내보내기는 만료 후에도 유지한다. 저장 한도는 두 플랜에 동일하게 적용한다. 화면의 파일 구성 예시는 실제 분석 결과나 고객 사용 실적으로 표시하지 않는다.

- 환불정책(사용자 확정): 자동 갱신 없는 5,900원 1개월 이용권. 결제 후 7일 이내 사용 여부와 관계없이 전액 환불, 이후 미사용 기간 일할 환불, 위약금·결제 수수료 차감 없음. 환불 요청일을 미사용일에 포함하고 실제 결제액×남은 일수÷전체 이용 일수로 계산해 원 미만 올림. 접수일 기준으로 계산하며 처리 지연일을 사용일로 추가하지 않는다. 요청 후 3영업일 이내 환급 처리 및 원 결제수단 취소 요청. 법정 청약철회·하자 관련 권리를 제한하지 않는다. `/subscription#refund-policy`와 EN 대칭 경로에 접히지 않는 전문을 두고 이용약관에서 연결한다. 문의 페이지의 기존 이메일 경로를 사용하며 CSV·카드번호 전체·비밀번호는 요구하지 않는다. 상품·환불 조건을 먼저 설명하되 실제 결제 기능이 없는 관심 버튼을 결제 버튼으로 표시하지 않는다.
- 무료 분석 실행은 유지한다. 2026-09-09 사용자 요청으로 분석 결과 다운로드를 5,900원 1개월 이용권으로 전환한다. 자동 갱신은 없다. Word·Excel, 여러 프로젝트·일괄 보고서·브랜딩이 유료 범위다. 라이브 결제는 상점 설정과 결제 검증이 끝난 경우에만 활성화한다.
- 결제 화면 표시: 상품·기간·금액을 요약하고 현재 가능한 결제 행동을 먼저 둔다. 심사 경로가 열려 있어도 구매 불가 사유와 무료 샘플 대안은 결제 칼럼 맨 위에 유지한다(2026-09-14 결정). 심사 경로 때문에 그 고지를 감추면 운영 환경의 일반 방문자가 구매 경로도 사유도 없이 테스트 결제 버튼만 보게 된다. 로그인 필수 안내는 결제 행동 옆에 바로 표시하며, 심사용 결제 버튼은 보조 버튼으로 둔다. KO: “로그인 없이 결제창을 확인할 수 있습니다. 실제 청구·결제 승인·이용권 발급은 진행되지 않습니다.” / EN: “Preview the checkout without signing in. No actual charge, payment approval or pass is issued.” 갱신·분석 임시 보관·계정 복원 설명은 “구매·이용 안내 / Purchase details”에 바로 표시한다. 자동 갱신 없음·금액·환불정책 링크와 테스트 여부는 접지 않는다.
- 구매 흐름 보완(2026-09-20): Pro 구매는 보고서 다운로드 → 근거를 포함한 결정 저장 → 관측과 후속 결정이라는 사용 흐름을 함께 안내한다. 로그인 계정 이메일은 결제 내역 식별을 위해 NICEPAY에 전달하며 결제 전에 고지한다. 이름·전화번호는 수집하거나 임의 생성하지 않는다. 결제창 종료는 결제 실패로 단정하지 않고 상태 확인을 먼저 제공한다. / Pro checkout explains report delivery, evidence-backed decisions and follow-up observations. The signed-in email is sent to NICEPAY for payment identification, disclosed before checkout; names and phone numbers are not invented or collected. Closing the payment window prompts a status check rather than an assertion of failure.
- PG 전환(2026-09-20): 신규 구매 중단은 기존 이용권 복원·취소 통보 처리를 막지 않는다. 기존 주문은 발급 당시 PG로 확인한다. 화면을 연 뒤 PG/모드가 바뀌면 결제를 제출하지 않고 새로고침을 안내한다. KO: “결제 설정이 변경됐습니다. 페이지를 새로고침한 뒤 결제해 주세요. 결제는 요청하지 않았습니다.” / EN: “Checkout settings changed. Refresh this page before paying. No payment was submitted.”
- 심사 결제창 확인(2026-09-14): 운영 환경에 해당 상점의 테스트 클라이언트 키가 설정돼 있으면 같은 구독 페이지에서 로그인 없이 신형 결제위젯과 선택 결제수단의 테스트 창을 열 수 있다. 상품명·금액은 실제 이용권 상품과 같다. 이 경로는 실결제 주문·승인 API·Pro 발급·구매 분석 이벤트에 연결하지 않는다. 테스트 창 복귀는 승인 성공으로 표현하지 않으며 제공자 결제 식별자를 공개 페이지로 전달하지 않는다. 화면 정본 문구는 §2.1의 결제 화면 표시 항목 하나가 갖는다(KO “…실제 청구·결제 승인·이용권 발급은 진행되지 않습니다.” / EN “…No actual charge, payment approval or pass is issued.”) — 같은 문장을 여기에 다시 적으면 두 정의가 갈린다. 일반 가입 제한과 실구매의 로그인 필수 정책은 유지한다.
- 심사용 아이디·비밀번호 로그인(2026-09-14): 카드사 심사는 소셜 로그인 대신 일반 아이디·비밀번호를 요구한다. 아이디는 계정에 등록된 이메일이며 Google로 만든 계정은 그 Google 이메일이 곧 아이디다. 비밀번호 로그인은 `ACCOUNT_PASSWORD_LOGINS`에 나열된 계정에만 열리고, 값이 없으면 기능과 화면이 함께 닫힌다 — 공개 비밀번호 가입이 아니므로 F-02의 "분석은 가입·로그인 없이"는 그대로다. 비밀번호는 scrypt로 저장하고 저장소·로그·화면에 남기지 않으며, 계정 생성은 `scripts/provision-review-account.mjs`가 환경변수로만 받는다. 심사 계정은 첫 무료 저장·구매 없이 무료 상태로 두어 심사자가 무료 화면과 구매 유도를 그대로 본다. 심사가 끝나면 환경변수를 비우는 것으로 닫는다.
- CSV 업로드·분석 실행 → 기간과 KPI 확인 → 지난 결정 검토 → 사용자가 다음 결정 저장 → 보고서 복사/인쇄 → 다음 기간 CSV로 재검토한다. 첫 프로젝트는 첫 무료 저장으로, 그 뒤의 프로젝트·저장은 유효 Pro로 만들며 프로젝트마다 파일·집계·결정을 분리한다. 기존 프로젝트 열기·내보내기는 권한 만료로 회수하지 않는다. CSV·프로젝트 전체의 서버 동기화는 없다. 선택한 결정 메모의 계정 보관은 §5.1.3의 별도 활성화 조건을 따른다.
- 기본 비교는 데이터 최대 날짜까지의 ISO 주와 전주 같은 요일이다. 저장한 집계는 시작·종료일과 통화가 일치할 때만 비교에 재사용한다. 주간 합계를 일별로 잘라 추정하지 않는다. 기간 길이가 다르면 화면과 보고서에 경고하고 결정 자동 판정을 보류한다.
- Pro가 유효하고 기기 저장이 켜지면 캠페인별 집계·프로젝트 설정을 기존 IndexedDB에 보관한다. 90일 만료 항목은 다음 저장소 접근 때 삭제하며, 저장소의 전체 삭제에 포함한다. 저장 실패 시 다음에는 두 기간 CSV가 필요함을 알린다. 원본 파일 보관은 기존 F-04 계약을 따른다.
- 5%·z 1.5·30전환(2일 이하 60)은 잠정 운영 기준이다. 통계적 유의성·동등성·인과효과 검정이 아니다. 변동성 이력이 부족하면 그 사실을 표시하며, 유지 목표는 사전 동등성 범위 없이 성공으로 판정하지 않는다.
- KO 승인: “설정한 확인 기준을 넘는 변화가 없습니다. 성과 동등성이나 효과 없음을 뜻하지 않습니다.” EN 승인: “No change crossed the configured review thresholds. This does not establish equivalence or no effect.”
- 과거 결정의 기준 기간·통화·전환 기준이 현재 비교와 다르면 판정 보류한다. CPA 산술 분해의 믹스는 **결과 비중**이며 비용 비중이나 인과 원인으로 바꿔 설명하지 않는다. 보고서에는 실제 저장한 결정만 포함한다.
- 공개 진단 글의 KO/EN CTA는 주간 리뷰로 연결할 수 있다. 집계 이벤트는 진입·업로드·매핑·분석 완료/차단·저장·복사/인쇄·비교 데이터 출처와 소요 시간 구간만 전달하며 파일명·캠페인명·프로젝트명·실제 지표값은 보내지 않는다.
- 주간 리뷰의 프로젝트 기준·목표 차이·캠페인 비교는 같은 집계를 사용한다. KPI 또는 전환 기준을 바꿀 때 기존 목표를 새 지표의 목표로 재해석하지 않는다. KO: “목표와의 관측 차이이며, 절감 가능액이나 인과효과의 추정이 아닙니다.” EN: “This is an observed gap to your target, not an estimate of savings or causal impact.”
- 결과 작업대에서 이미 확인한 캠페인 데이터를 주간 리뷰로 넘길 수 있다. 캠페인 비교표와 팀 공유 보고서는 사용자가 선택한 KPI·통화·기간 및 저장한 결정을 반영한다. 비교 불가·새 캠페인·이번 기간 관측 없음은 각각 표시하며 미관측을 0으로 채우지 않는다.
- 결과 작업대는 첫 분석의 준비를 돕고, 주간 리뷰는 비교→결정 기록→다음 데이터로 재검토하는 반복 흐름이다. 홈의 두 진입점을 함께 노출한다. 리뷰는 공통 본문 여백·작업 표면·버튼 스타일을 사용하고 업로드 안내에 대시보드 전용 결과를 약속하지 않는다.
- ‘유지’ 목표는 동등성 범위가 없으므로 저장 전에 자동 판정 불가를 안내한다. 판정 불가여도 계산 가능한 가드레일 관측은 보존한다. CPA 표시의 유효성은 비용이 아니라 전환 분모로 판별한다.

## 3. 제품 한계 카드 (L)

면책이 아니라 **AI 답변·외부 채널이 제품을 과장하지 않게 하는 SSOT**다. 도구 추천과 **같은 문단 또는 바로 다음 문단**에 노출한다.

| ID | 승인 한계 문구 | 사용 규칙 |
|---|---|---|
| L-01 | 회귀 결과는 연관을 보여줄 뿐, 무작위 배정이나 적절한 준실험 설계 없이는 인과를 증명하지 않습니다. | "광고 효과의 원인을 확정한다"고 쓰지 않는다. |
| L-02 | 통계적으로 유의하지 않은 결과가 "효과 없음"을 뜻하지는 않습니다. | 표본 부족·변동성·짧은 관찰 기간 가능성을 함께 설명한다(§8 입증책임 비대칭). |
| L-03 | 채널 지출이 심하게 공선이면 채널별 기여를 신뢰성 있게 분리할 수 없습니다. | 식별 실패 시 추정치를 꾸미지 않고 판단 보류와 사유를 먼저 말한다. |
| L-04 | 예산 배분·예측은 과거 관측 기반 시뮬레이션이지 미래 성과 보장이 아닙니다. | 전액 즉시 적용을 권하지 않고 작은 단계 검증을 권한다. |
| L-05 | 어트리뷰션 기준의 품질이 결과 해석을 좌우합니다. | 서로 다른 매체 기준을 자동으로 '단일 진실'로 통합하지 않는다. |
| L-06 | Growth Opt Playbook은 어트리뷰션 플랫폼이나 실시간 광고 운영 시스템이 아닙니다. | 특정 상용 제품의 "대체재"라고 쓰지 않는다. "CSV 기반 통계적 의사결정 지원 레이어"로 설명한다. |

L-02 보조 설명(KO): 표본 부족·변동성·짧은 관찰 기간으로 탐지하지 못할 수 있으며, 유의하지 않다는 사실만으로 효과 없음을 증명하지 않습니다.

L-02 detail(EN): Limited samples, variability, or short observation windows can prevent detection; a non-significant result does not prove the absence of an effect.

### 분석 실행 전 점검 (2026-09-08)

- KO: 입력 품질 통과는 설계·인과·모델 건강 검증을 뜻하지 않습니다. 관측 단위와 모형이 도구 전용이면 상세 화면에서 확인한 뒤 분석합니다.
- EN: Passing input checks does not validate design, causality, or model health. Confirm tool-specific observation units and models in the detailed tool.
- SRM은 중복 없는 배정 단위와 사전 계획 비율을 사용한 두 집단 Pearson 점검이다. 기대 빈도 5 미만은 보류하고 경고 기준 p<0.001을 공개한다. 경고 없음이 설계 전체의 합격은 아니다. / SRM uses distinct assigned units and a preplanned two-arm allocation; expected counts below 5 are insufficient. The disclosed alarm threshold is p<0.001. No alarm does not validate the entire design.
- 선택 동등성은 사전 선언한 ±%p 범위와 대표본 90% 구간으로만 판독한다. 양 집단 성공·실패 각각 10건 미만이면 근사 판정을 보류한다. 효과 0의 증명이나 결과를 본 뒤 정하는 허용 범위로 사용하지 않는다. / Optional equivalence compares a predeclared ±percentage-point margin with a large-sample 90% interval, requiring at least 10 successes and failures per arm. It does not prove zero effect; margins must not be selected after reading outcomes.

### 3.1 AI 답변·외부 프로필 표현 규칙

분석 품질 표시 추가 계약(2026-09-08):
- ASO 분해값의 단위는 설치당 조회 수이며 CVR의 %p가 아니다. 비중은 설치 기준이다. 믹스/효율 분류는 변화 방향이나 인과 판정이 아니며, flat은 산술 변화 0이지 통계적 무효과가 아니다. 노출·조회·다운로드 집계 비율은 동일 사용자의 순차 전환 확률이나 Apple 공식 전환율과 구분해 화면·CSV·워크북에 고지한다. / ASO decomposition effects use views per install, not CVR percentage points; shares use installs. Mix/efficiency classification establishes neither direction nor causality, and flat means zero arithmetic change, not statistical equivalence. Distinguish aggregate ratios from linked-user transition probabilities and Apple’s official conversion rate in UI, CSV and workbooks.
- 추세·유입 변화맵·잠식 진단은 추적/어트리뷰션 기준·계절성/프로모션·광고 중단/예산 전환을 입력자가 확인한다. 미확인 또는 변경된 조건은 패턴만 표시하고 운영 행동 초안을 보류한다. 같은 집계는 실제 유료 증가와 단순 분류 변경 모두에서 나올 수 있으므로 확인된 선언도 인과효과 식별이 아니다. 입력·분석 범위 변경 시 초기화하고 워크북에 선언을 남긴다. / Trend, paid/organic movement and cannibalization analyses request tracking, seasonality/promotion and delivery/budget-change declarations. Unknown or changed conditions withhold operating drafts while keeping descriptive patterns. Identical totals can come from paid growth or reclassification; declarations do not identify causality. Reset on input/scope changes and preserve them in workbooks.
- 생존 분석의 관측 성숙도 근거는 선택 horizon까지 관측된 에피소드, 그 전 확인된 이탈, 그 전 중도절단, 아직 관측 진입 전인 에피소드를 구분한다. 조기 이탈은 결과가 확인된 사례이며 조기 중도절단 이후 결과는 알 수 없다. 전체·세그먼트별 같은 집계를 결론·CSV·워크북에 남기며 이를 미래 성숙도 예측으로 부르지 않는다. / Survival follow-up evidence separates episodes observed through the horizon, earlier observed exits, earlier censoring, and delayed entries after the horizon. Early exits are known outcomes; post-censoring outcomes are unknown. Preserve the same overall and segment counts in the conclusion, CSV and workbook; this is not a prediction of future maturity.
- 추천은 1차 후보이며 상세 입력 품질 검사 전에는 미검사라고 표시한다. 사용자가 확인을 요청하면 실행 직전과 같은 검사를 수행해 모든 차단·주의 사유를 보여준다. 입력·매핑 변경 시 확인 결과를 초기화하며, 실행 결과와 다운로드에도 같은 주의사항을 보존한다. / Recommendations are initial candidates; detailed quality is unreviewed until requested. The same execution preflight exposes all blockers and cautions. Input or mapping changes reset the review; executed results and downloads retain the cautions.
- 증분·브랜드 분석은 배정/관측 단위, 비교 설계, 사전 기간·중단 규칙, 추적 정책·프로모션·계절성 등의 동시 변경을 입력자가 확인한다. 집계 이항 홀드아웃의 행동 판단에는 무작위 사람/기기 배정과 전체 기간 중복 없는 단위 수 선언이 추가로 필요하다. 미확인·오염·집단 단위는 행동 보류이며 선언 자체를 인과 검증으로 부르지 않는다. 데이터·선택 범위가 바뀌면 선언을 초기화하고 내보내기에 남긴다. / Incrementality and brand analyses request declarations of unit, design, preplanned window/stopping, and concurrent tracking/promotion/seasonality changes. Aggregate binomial holdout actions additionally require randomized person/device units and unique full-window counts. Unknown, contaminated, or clustered designs withhold action; declarations are not causal verification. Reset on data/scope changes and preserve declarations in exports.
- 기간 민감도는 선택 날짜를 겹치지 않는 전·후반으로 나눠 명시 실행한다. 예산은 같은 총예산·모형 설정을 사용한다. 각 대상/기간 최소 4개 유효 관측과 공통 지출 범위를 요구하며 채널 누락·제약 실패는 비교 불가다. 방향 유지는 인과효과나 미래 안정성이 아니다. 화면과 별도 근거 CSV에 같은 기간·판정·관측 범위를 기록한다. / Period sensitivity explicitly reruns non-overlapping chronological halves using the same budget and model settings. Each entity/half needs four usable observations and overlapping spend ranges; missing channels or failed constraints are not comparable. Matching directions do not establish causality or future stability. UI and evidence CSV share periods, directions, and observed ranges.
- 공통 분석 범위 증거는 결론 계산에 실제 사용한 기간·행/셀 수·분모·통화·필터를 표시한다. 전처리 입력의 빈 값/비정상 값 비율과 원본 파일 전체 품질을 구분한다. 집계에서 복원할 수 없는 범위 결측률은 미집계로 표시하며 0으로 만들지 않는다. / Shared scope evidence reports the periods, row/cell counts, denominators, currency, and filters actually used for the conclusion. Missing or invalid values in preprocessed inputs are distinct from whole-file quality. Missingness that cannot be recovered from aggregates is unmeasured, not zero.
- 소재 피로 비율은 기존 노출 기준과 관측 기간을 충족한 소재만 분모에 포함한다. 해당 소재가 없으면 판단 보류이며, 낮은 노출·기간 부족을 건강함으로 표현하지 않는다. 운영 노출 기준은 통계적 유의성 기준이 아니다. / Creative fatigue shares include only items meeting the existing exposure and history criteria. No eligible items means withheld; low exposure or short history is not a healthy verdict. The exposure heuristic is not a significance threshold.
- 반복 단위를 선언한 콘텐츠 데이터는 행 무작위 교차검증의 예측 승자를 표시하지 않는다. 단위별 분리 검증이 필요하며 혼합모형 적합 자체가 이를 대신하지 않는다. / Content data with declared repeated units must not receive a predictive winner from random row validation. Validation must separate units; fitting a mixed model does not substitute for that check.
- KO: ASA는 보고 기간의 전환 성숙도를 확인하지 않으면 조치를 보류한다. 일별 합계로 지연 분포를 추정하지 않는다. Aha는 행동 관측 종료가 선언한 전환 평가 시작보다 이른 열만 개입 후보에 사용하며, 헤더로 실제 이벤트 시점을 검증했다고 주장하지 않는다. MMM의 예산 권고에는 기존 식별·시간순 검증·모델 건강도 실패를 함께 반영한다.
- EN: ASA holds actions when reporting-period conversion maturity is unconfirmed; daily totals cannot recover a delay distribution. Aha intervention candidates require behavior windows ending before the declared outcome start; headers do not verify actual event timing. MMM budget recommendations incorporate existing identification, time-ordered validation, and model-health failures.
- KR: 콘텐츠 예측 비교는 반복 단위 선언 시 단위가 겹치지 않는 검증을 사용한다. 날짜 선언 시 앞 80% 날짜로 학습하고 뒤 20% 날짜에서 비교하며, 반복 단위를 함께 선언하면 검증 단위의 과거 행을 학습에서 제외한다. 분리 후 표본이 부족하면 보류한다. 날짜를 선언하지 않은 검증은 미래 성과 검증이 아니다. 소재 분석은 같은 소재 ID를 1행으로 합치지만 서로 다른 ID의 독립성까지 확인한 것은 아니다.
- EN: Content predictive comparison separates declared repeated units across validation folds. A declared date uses the first 80% of dates for training and the last 20% for validation; with repeated units, past rows of validation units are excluded from training. Insufficient remaining support is held. Validation without dates does not validate future performance. Creative analysis aggregates each creative ID into one row but cannot verify independence across different IDs.
- KR: MMM은 같은 시간순 검증 구간의 마지막 관측값 기준선보다 오차가 낮은지도 확인한다. 구간을 복원할 수 없으면 비교 미확인으로 보류한다. 학습 구간의 90% 참고범위 포함률은 미래 구간 커버리지 검증이 아니며, 독립된 미래 포함률을 측정하지 않았다면 미실측으로 표시한다.
- EN: MMM also checks whether error is lower than a last-observation baseline on the same time-ordered validation windows. Unrecoverable windows leave the comparison unconfirmed and the decision held. Training coverage of a 90% reference range does not validate future coverage; independent future coverage is reported as unmeasured when unavailable.
- KR: VIF 엔진이 반환한 계산 불가는 수학적 무한대로 바꾸지 않는다. 화면·CSV·워크북에 해당 채널과 계산 불가 상태를 남기며, 빈칸을 0으로 읽어 경고가 해제되는 수식을 사용하지 않는다.
- EN: An uncomputed VIF is not mathematical infinity. The screen, CSV, and workbook preserve each affected channel and its uncomputed status; blank-to-zero formulas must not clear a warning.
- KR: 예산 배분·소재 분석은 업로드만으로 계산하지 않는다. 매핑을 확인하고 분석하기를 눌러야 결과를 계산하며, 입력 변경으로 기존 분석이 무효화되면 결과를 닫고 재확인을 기다린다.
- EN: Budget allocation and creative analysis do not calculate on upload alone. Confirm mapping and run Analyze to calculate results; input changes that invalidate the analysis close the results until reconfirmed.
- 글→도구 퍼널은 GA 사용 가능 시 실제 CTA 클릭의 공개 slug·유형·언어·대상 도구만 세션 저장소에 30분 보관한다. 같은 도구·언어의 업로드/결과 이벤트에만 연결하며 CSV·파일명·헤더·쿼리를 보관하거나 전송하지 않는다. / The editorial funnel keeps only a clicked public slug, content type, locale, and target tool in session storage for 30 minutes when GA is available. Attribution requires the same tool and locale; CSV, filenames, headers, and queries are excluded.

| 분류 | 표현 | 규칙 |
|---|---|---|
| 허용 | "무료 브라우저 기반 마케팅 분석 도구" | F-01~F-03 충족 시 |
| 허용 | "CSV로 예산·소재·실험·증분성 분석을 지원" | 도구 URL 또는 §4 카탈로그와 함께 |
| 조건부 | "95% 신뢰구간을 표시한다" | **해당 도구·출력에서 실제로 표시될 때만.** 제품 전체 일반화 금지 |
| 조건부 | "한국어와 영어 지원" | 해당 도구가 `EN_READY_TOOL_IDS`에 있을 때만 |
| 금지 | "AI가 광고를 자동 최적화한다" | 자동 집행 기능 없음 |
| 금지 | "광고 계정 데이터를 실시간 통합한다" | 제품 범위 밖 |
| 금지 | "모든 채널의 진짜 기여도를 정확히 계산한다" | L-03·L-05 무시 |
| 금지 | "추천을 따르면 ROAS가 오른다" | 성과 보장 |
| 금지 | "개인정보를 절대 다루지 않는다" | 사용자 CSV 내용을 일반화할 수 없음 |

---

## 4. 도구 카탈로그 정의

**정본은 `routeSeo.js`이고 이 표는 대외 축약 설명이다.** 이름·설명을 여기서 새로 만들지 않는다(§7 "목록을 두 곳에 나열하지 말고 파생시켜라").

### 4.1 도구 수의 정의

```
공개 분석 도구 = ROUTES 중 id가 5-/9- 이면서 publication ∉ {subtool, preview}
                 → 2026-09-01 기준 20개 (5-29 구성 변화 분석 추가)
subtool  = 사이드바·목록에서 숨기되 검색 랜딩은 갖는 라우트 (현재 5-18 허브 하나)
preview  = 미완성이라 어느 쪽에도 세지 않는다 (9-2·9-3·9-7)
```

**PR #696으로 관계가 뒤집혔다.** 이전에는 5-18(마케팅 반응 분석)이 정식 도구이고 그 아래 다섯 분석이 subtool이었다. 지금은 다섯 분석이 각각 정식 도구이고 **5-18 허브가 subtool**이다 — 사용자가 찾는 단위가 "마케팅 반응 분석"이 아니라 "잠식 진단"·"MMM 기여도"이기 때문이다. 내부 id(`5-18-*`)는 §4.1 규칙대로 불변이다.

### 4.2 공개 분석 도구 33개

멀티터치 맵은 설치 raw의 관측된 클릭 contributor와 귀속 매체의 중복을 보여준다. 앱×AppsFlyer ID의 파일 내 가장 이른 설치를 기준으로 하며, 누락·제한된 contributor는 접촉이 없었다는 증거가 아니다. 최대 3개 contributor의 경로이며 전체 접촉이나 인과 기여율을 복원하지 않는다. CTIT는 유효한 귀속 클릭 시각에서 설치까지, probabilistic 비교는 같은 설치 분모의 contributor 포함 범위만 바꾼다. / The multi-touch map describes observed click contributors and the attributed install source. It uses the earliest installation per app × AppsFlyer ID in the file. Missing or restricted contributors are not evidence of no contact. Up to three contributors do not reconstruct a complete journey or causal credit. CTIT uses valid attributed-click timestamps; probabilistic comparisons retain the same installation denominator.

잠식 상세 보기(`/tools/cannibalization-diagnosis/detail`)는 주간 국가·OS별 전년 동주차 증감에서 연속 반대 움직임과 직전 8주 중앙값 대비 반대 움직임을 탐색한다. 채널·캠페인 변화량·동행 주차·성별/연령 변화 구성의 겹침은 기술 통계이며 잠식률이나 인과 판정이 아니다. 누락 주차는 구간을 끊으며 미기록 채널·캠페인을 0으로 읽는 설정은 사용자가 직접 선택한다. / The detail view scans same-ISO-week year-over-year changes within country and OS for consecutive opposite signs or movement against a preceding eight-week median. Channel/campaign changes, co-moving weeks and demographic overlap are descriptive, not causal displacement. Missing weeks break stretches; interpreting absent entities as zero is an explicit user setting.

| ID | 도구 | URL |
|---|---|---|
| 5-2 | 마케팅 운영 대시보드 | `/dashboard` |
| 5-3 | 예산 상세 설계 (배분 설계·증액 여력) | `/tools/budget-allocation` |
| 5-21 | 캠페인 성과 변동 분석 | `/tools/campaign-variance` |
| 5-4 | A/B 테스트 분석 | `/tools/experiment-analysis` |
| 5-18-paid-organic | Paid·Organic 변화맵 | `/tools/paid-organic-trend` |
| 5-18-trend | 마케팅 추세 분석 | `/tools/marketing-trend` |
| 5-18-cannibal | 유료·오가닉 잠식 진단 | `/tools/cannibalization-diagnosis` |
| 5-30 | 멀티터치 맵 | `/tools/multitouch-map` |
| 5-18-mmm | MMM 기여도 분석 | `/tools/mmm-contribution` |
| 5-18-forecast | 마케팅 회귀 예측 | `/tools/marketing-forecast` |
| 5-20 | 핵심 가치(Aha) 발굴 | `/tools/aha-moment` |
| 5-23 | 증분 효과 분석 | `/tools/incrementality` |
| 5-24 | 브랜드 캠페인 증분 분석 | `/tools/brand-campaign-incrementality` |
| 5-25 | VIF 다중공선성 진단 | `/tools/vif-multicollinearity` |
| 5-26 | ASA 키워드·CPT 진단 | `/tools/asa-keyword-finder` |
| 5-27 | ASO 스토어 전환 분석 | `/tools/aso-store-conversion` |
| 5-28 | 핵심 액션 생존·이탈 분석 | `/tools/subscription-survival` (기존 URL 유지) |
| 5-29 | 구성 변화 분석 | `/tools/segment-composition-change` |
| 5-31 | 운영 플래너 | `/tools/operations-planner` |
| 5-32 | 고객 수익성·RFM | `/tools/customer-economics` |
| 5-33 | 사용자 퍼널·리텐션 | `/tools/user-funnel-retention` |
| 5-34 | CUPED 실험 보정 | `/tools/cuped-experiment` |
| 5-35 | 고객가치 예측 | `/tools/predictive-customer-value` |
| 5-36 | 지역 실험·합성 대조 | `/tools/geo-experiment` |
| 5-37 | CRM 업리프트 | `/tools/crm-uplift` |
| 5-38 | B2B 파이프라인 | `/tools/b2b-pipeline` |
| 5-39 | 컨조인트·가격 선호 | `/tools/conjoint-pricing` |
| 5-40 | 프로모션 공헌이익 | `/tools/promotion-profit` |
| 5-41 | 장바구니 연관 | `/tools/basket-association` |
| 5-42 | 도달·빈도 | `/tools/reach-frequency` |
| 5-43 | 트래픽 품질 | `/tools/traffic-quality` |
| 9-1 | 콘텐츠 요소 분석 | `/content/element-analysis` |
| 9-6 | 광고 소재 피로도 분석 | `/content/freshness` |

### 4.2a 다른 도구의 보기로 흡수한 도구 (5-22, 2026-11-06)

| ID | 옛 주소 | 지금 |
|---|---|---|
| 5-22 | `/tools/campaign-saturation` | 예산 상세 설계(5-3)의 **증액 여력 / Headroom** 보기(`/tools/budget-allocation?view=headroom`). 옛 주소는 KO·EN 모두 영구 이동(301)한다. 같은 효율 CSV·같은 곡선 엔진을 쓰는 예산 결정의 일부라 별도 도구로 두지 않는다(2026-11-06 사용자 결정 "한 번에 진행"). 내부 id `5-22`는 §4.1대로 불변이며 분석 엔진·레시피·저장한 결정 기록·결과 작업대 분석 이름이 계속 쓴다 — 옛 기록은 그대로 읽힌다. 도구 목록·사이트맵·도구 수에서는 빠진다. / Headroom is now a view of Budget detail (5-3). The old URL permanently redirects in KO and EN. The internal id stays for engines, recipes, saved records and workbench analyses; it leaves lists, the sitemap and tool counts. |

### 4.3 목록에서 내린 허브 (5-18)

| ID | 라우트 | 상태 |
|---|---|---|
| 5-18 | `/tools/marketing-response` | `publication: "subtool"` — 사이드바·도구 인덱스에서 숨기되 검색 랜딩과 canonical은 유지한다. 위 다섯 도구가 공유하는 CSV·매핑 허브이고, 각 도구는 `<MarketingResponse initialStage=… isolated />`로 렌더된다. |

> **routeMap의 `component`는 파일 이름이 아닐 수 있다.** `5-18-trend`의 `component`는 `MarketingResponseTrend`지만 그런 파일은 없고, 실제 디스패치는 `PageClient`가 `routeId`로 한다. 컴포넌트 파일을 라우트에서 찾는 도구·테스트는 이 사실을 알아야 한다(`ds/downloadEscape.test.js`가 디스패치에서 파생한다).

### 4.4 마케팅 분석 지도 (2026-10-20)

- `/guide`·`/en/guide`에서 기존 SOP와 함께 분석 질문·필요 데이터·해석 한계·참고 문헌을 탐색한다. 분류와 설명은 `src/lib/marketingAnalysisLibrary.js`, 실행 도구의 이름·주소는 기존 `toolIndex`·`routeMap`에서 가져온다.
- 상태는 **연결 도구 있음 / Tool linked**, **내부 가이드 / Internal guide**, **외부 참고 자료 / External reference**로 구분한다. 연결 도구는 카드에 명시한 범위만 지원한다. 외부 참고 문헌의 모든 방법을 구현했다는 뜻이 아니며 지도 항목 수를 제품의 도구 수에 더하지 않는다.
- KO: “질문에 맞는 분석과 필요한 데이터를 찾으세요. 연결 도구의 지원 범위와 참고 자료를 구분해 안내합니다.”
- EN: “Find analyses and data for your question. Tool capabilities are distinguished from reference material.”
- KR/EN의 방법·참고 자료·실행 링크는 동등하게 제공한다. 분야·검색·상태 필터는 브라우저 안에서만 처리하고 검색어를 계측하지 않는다.
- 새로운 통계 엔진·자동 실행·CSV 업로드 계약은 이 지도에 추가하는 것만으로 생성되지 않는다. 입력 단위, 식별 가정, 회귀 검증과 실제 사용자 경로를 구현한 뒤에만 실행 도구를 연결한다.

## 5. UX 계약

### Library 광고 정책 / Publisher advertising (2026-11-22)

한국어·영어 전 화면에서 본문과 분석 도구에 지면을 돌려준다. 게시자 광고 스크립트, 제휴 배너, 광고 레일과 노출 이벤트를 제거한다. / Both locales use the full content area for articles and analysis. Publisher ads and affiliate placements are retired.

- 홈 추세의 날짜별 값은 차트에 마우스를 올렸을 때 나오는 툴팁으로 확인한다. 차트 아래에 날짜 슬라이더·날짜 선택·별도 CPI 표시를 추가하지 않는다. 최근 28일/전체 이력 전환과 캠페인별 전후 비교 값은 유지한다. / Inspect daily values through the homepage chart’s hover tooltip. Do not add a date slider, date selector or separate CPI readout below the chart. Retain recent-28-day/full-history switching and campaign-level period comparisons.

- 홈의 소개는 제목과 세 진입 버튼을 담는 열린 영역이며, 계산된 결과 미리보기와 가까이 둔다. 미리보기만 콘텐츠 면으로 구분하고 모바일은 제목 → 세 행동 → 미리보기 순서를 유지한다. 공용 `···` 팝오버는 안내·데이터 관리·환경 설정을 구분선으로 묶은 행 목록이다. 모든 행의 글자 기준선과 터치 영역을 맞추고 테마·분석가 모드의 현재 상태를 표시한다. 프로젝트 설정 창은 팝오버를 닫은 뒤 열며 종료 시 `···`로 포커스를 돌린다. / Present the homepage introduction as an open area with the title and three entry actions, close to the calculated preview. Give only the preview a content surface; preserve title → three actions → preview on mobile. The shared More settings popover groups help, data management and preferences with separators and consistently aligned touch targets. Display current theme and analyst-mode states. Close the popover before opening Project settings and return focus to its trigger when the dialog closes.

### 5.1 한 화면, 한 결정

#### 독립 운영 플래너 / Standalone operations planner

- 분석 전에는 데이터 준비를 펼친다. 결과가 있으면 적용 기간·파일/가상 예시·원본 행 수·지표·원본 통화·대상을 요약하고 업로드·매핑·필터·기간 설정은 기본 접힌 `분석 조건 / Analysis settings`에서 바꾼다. 결과는 `지금 할 일 / Actions & reviews`, `전체 변화 이력 / Full change history`, `근거 살펴보기 / Explore evidence`로 묶는다. 첫 화면은 액션과 다음 검토이며 차트·전체 표·단계별 지표는 근거 보기에서 보존한다. 저장 설정 적용·검토 알림과 실제 분석 게이트는 유지한다. / Keep data preparation open before analysis. With results, summarize periods, file/sample origin, source rows, metric, source currency and scope; edit data, mappings, filters and periods in collapsed Analysis settings. Organize results into Actions & reviews, Full change history and Explore evidence. Prioritize actions and next reviews; retain charts, complete tables and stage metrics in the evidence view. Retain saved-setup notices and the real analysis gate.

- `/tools/operations-planner`의 **운영 플래너 / Operations planner**는 독립 도구다. 홈 첫 화면의 내 데이터·예시 버튼에서 직접 연결하며 `/start`의 분석 목록에도 포함한다. 공용 셸·효율 CSV·기간·필터·지표·통화를 재사용한다. 전체 이력의 변화 확인 → 예산·소재 액션 결정 → 실제 실행 기록 → 전후 관측 → 후속 액션으로 이어진다. 동일 예산의 배분·장기 실측 추세·캠페인별 단가·단계/소재 분해·소재별 비용/성과와 상세 표는 근거 보기에 보존한다. / Operations planner is a standalone tool linked from the homepage’s data and example actions and listed in Start. Reuse the shared shell, efficiency data, periods, filters, metric and source currency. Connect full-history changes to budget/creative decisions, actual execution, before/after observations and follow-up actions. Retain same-budget allocation, observed trends, campaign costs, decompositions, creative outcomes and detailed tables in the evidence view.
- **운영 플래너는 광고 운영의 출발점이다**(2026-11-06 사용자 결정). 같은 광고 성과 파일을 쓰는 도구는 플래너 단계의 상세다: ① 무엇이 바뀌었나 → 성과 대시보드(주간 성과 점검 5-2)·성과 변동 원인(5-21) ② 예산 → 예산 상세 설계(5-3: 배분 설계·증액 여력) ③ 소재 → 소재 피로도(9-6, 별도 소재 파일). 플래너의 각 단계는 해당 상세 도구로 가는 `자세히 보기` 링크를 가지며, 같은 효율 CSV·공용 필터를 그대로 쓴다(9-6은 같은 파일을 소재 분석용으로 넘기고, 이미 올린 소재 파일이 있으면 덮지 않는다). 상세 도구는 제목 위 한 줄로 `운영 플래너 › 단계 상세`를 말하고 플래너로 돌아가는 링크를 둔다(예산 상세 설계는 같은 줄에서 `예산 배분 / 증액 여력` 보기를 고른다). 폰(≤720px)에서 결과가 나오면 결론이 첫 화면 안에 있어야 하므로 이 줄은 결과 뒤로 옮긴다. 프로젝트 저장(Pro)은 이 줄에 따로 적지 않는다 — 조건은 각 결과의 저장 행동 옆에 있다. 플래너의 예산 상세 링크 옆에는 예산 상세 설계가 국가·OS 계층과 요일까지 반영해 금액이 다를 수 있다고 적는다. 링크 이름은 도구 목록·화면 제목과 같은 레지스트리 이름이다. 검토 화면은 지금처럼 플래너 실행·검토 목록과 결정 검토함으로 따로 둔다. 분석 찾기는 같은 파일을 쓰는 도구를 한 카드로 묶는다: 광고 성과 파일 → 운영 플래너 카드(상세 3개), 주간 채널 패널 → 한 카드(분석 5개). / The operations planner is the starting point. Tools sharing the same ad-performance file are step details: changes → performance dashboard (5-2) and change drivers (5-21); budget → budget detail (5-3, allocation and headroom); creatives → creative fatigue (9-6, separate creative file). Each step links to its detail tool with the same efficiency data and filters (9-6 receives the same file prepared for creative analysis without overwriting an existing creative upload). Detail tools show a one-line planner context with a link back (Budget detail also switches between its Allocation and Headroom views there; on phones it moves below a shown result so the conclusion stays in the first screen); the Pro save condition stays beside each result's save action. The planner's budget link notes that Budget detail also models country/OS levels and weekdays, so amounts can differ. Link names match the registry names used in lists and page titles. Review surfaces stay separate. The finder groups tools that share a file into one card.
- 예산·캠페인·소재의 검토 후보는 운영 액션 입력으로 연결한다. 계획과 실제 실행을 구분하고 확인한 예산·소재·실행일·검토 조건을 기존 결정 저장 경로에 보존한다. 모형 예측을 기준 실적이나 설정 예산으로 저장하지 않는다. 새 구조화 기록은 운영 플래너에서 저장한 대상·통화·성과 기준·실행일의 완전한 전후 관측을 대조한다. 소재 액션의 관측도 소속 캠페인 범위이며 소재의 인과효과가 아니다. 대상 조건 없는 이전 기록은 자동 대조하지 않는다. 주간 리뷰의 원본 도구 링크는 운영 플래너로 이어진다. 예시는 미리보기만 제공하며 저장 권한·세션/기기 보관은 기존 제품 계약을 따른다. / Review candidates open the operating action editor. Separate planned and executed states and persist confirmed budgets, creatives, execution dates and review criteria through the existing decision-saving flow. Do not save model forecasts as observed baselines or configured budgets. The planner compares complete before/after observations for the saved scope, currency, outcome and execution date. Creative actions also use their campaign scope; this is not a causal creative effect. Older records without scope are not automatically matched. Weekly review links back to the planner. Samples provide previews only; existing save permissions and retention contracts apply.
- 개선치는 같은 이력 모형으로 계산한 유지안과 조정안의 조건부 예측 차이다. 최근 관측 단가와 모형 예측 단가를 구분하고, 모든 집행 대상에 대해 일별 관측·적합도·관측/안전 지출 범위가 확인될 때만 전체 개선치를 표시한다. 주간 집계·결측·성과 0·국가 혼합·낮은 적합도는 사유와 함께 보류한다. / Improvements compare conditional maintenance and revised predictions from the same historical models. Separate observed and predicted unit costs; show portfolio predictions only when daily coverage, model fit and safe observed spend ranges are verified for every active entity. Withhold weekly/incomplete data, zero outcomes, mixed countries and insufficient fit with reasons.
- 운영 플래너의 `지표와 입력 근거 / Metrics and input evidence`는 현재 분석 기간·공용 필터·설치/가입 기준을 사용한다. 비용·성과·노출·클릭으로 계산 가능한 기존 지표만 연결하며, 지표를 선택하면 실제 원본 컬럼·합계·결측/음수/매핑 충돌·분모 0 사유를 확인한다. 누락을 0으로 대체하거나 매출·마진·소재 이미지를 생성하지 않는다. 매핑 수정은 기존 분석 조건으로 연결하며 결과 게이트를 유지한다. / Metrics and input evidence uses the current period, shared filters and outcome basis. Connect existing metrics from spend, outcomes, impressions and clicks; selecting a metric reveals source columns, totals and unavailable reasons, including missing/negative values, mapping conflicts and zero denominators. Never fill missing data with zero or invent revenue, margins or media. Mapping edits use existing analysis settings and retain the analysis gate.
- 지표 선택 목록은 간결하게 두고 선택 결과·분자/분모 합계·표시 단위 배율을 계산식으로 연결한다. 실제 합계는 계산식에서, 원본 컬럼과 검증 상태는 이어지는 표에서 확인한다. `표시값은 반올림하며, 계산에는 원본 합계를 사용합니다. / Displayed values are rounded; calculations use the original totals.` / Keep the metric selector compact and connect the selected result to its numerator, denominator and display multiplier. Show totals in the equation and source columns and validation status in the following table.
- `관측 검토 목록 / Observed review queue`는 기존 캠페인 비교의 단가 변화 순서를 사용하고 비교 기간·관측일·대상 범위를 함께 표시한다. 목록 선택은 같은 ID의 기존 캠페인 분석을 선택하며 예산 비교는 기존 동일 예산 조정안으로 연결한다. 목표 CPA·인과 원인·자동 중단 명령을 생성하지 않는다. / Observed review queue follows the existing campaign CPR-change order and shows periods, observed days and scoped identity. Selecting an entry opens the existing analysis for the same ID; budget comparison links to the existing same-budget plan. Do not invent target CPA, causes or automated pause commands.
- 캠페인·소재 식별자는 국가·플랫폼·채널·유입 구분을 포함해 묶는다. 소재의 첫 관측은 업로드 이력 기준이며 생성·추가 시점은 미확인이다. 구성/효율 분해와 단계별 기여는 관측 단가 변화의 산술 설명이며 원인을 확정하지 않는다. / Scope campaign and creative identifiers by country, platform, channel and source. A creative’s first observation is within uploaded history; creation/addition dates are unverified. Mix/rate decomposition and stage contributions explain observed unit-cost changes arithmetically and do not establish causation.
- 예산의 공통 조건·요약은 두 차트 위에 두고 추정 보류 시 실측 추세를 전체 폭으로 표시한다. 두 캠페인 분해가 모두 유효할 때만 나란히 배치한다. 소재 차트 옆에는 `선택한 소재 / Selected creative`의 실제 비용·성과·단가·관측일·`업로드 이력의 첫 관측일 / First observed in uploaded history`·가능한 `기존 소재 대비 / vs established creatives`를 표시하며 신규 소재 목록은 전체 폭에서 선택한다. 기존 소재에는 신규 대비 수치를 만들지 않는다. / Place shared budget conditions and summaries above the two charts; use full width for observed trends when forecasts are withheld. Show campaign decompositions side by side only when both are available. Pair the creative chart with the selected creative’s actual spend, outcomes, unit cost, observed days, first observation and available same-campaign reference; place the first-observed creative list at full width below. Never invent a new-versus-established comparison for an established creative.

- 예시는 긴 일별 이력과 복수 캠페인·소재를 가진 결정적 가상 데이터다. 홈 미리보기·도구 내 예시·CSV 다운로드가 같은 원본을 사용한다. 클릭하면 실제 계산 결과로 연결되며 데모임을 표시한다. / Use one deterministic fictional daily history across the home preview, in-tool sample and CSV download. An explicit sample click opens actual calculated results, with a sample label.
- 홈 첫 화면은 제목·짧은 설명과 내 데이터·데모·데이터 양식의 세 버튼, 운영 플래너 결과 미리보기 순서다. 내 데이터가 주 행동이며 버튼별 접근 가능한 설명을 제공한다. 미리보기는 캠페인·예산·소재를 동등한 보기 탭으로 전환한다. 같은 가상 원본과 직전·최근 7일로 캠페인 CPI, 동일 예산 유지/조정 모형 예상, 새로 관측된 소재 단가를 계산한다. 캠페인 추세의 단가 축은 0부터 시작하며 선택한 캠페인의 실제 값 범위에 맞춘다. 네 캠페인의 전후 값·변화율·비교 날짜는 함께 보존한다. 모형 예상과 실측을 구분하며 소재 관측일 수·동일 캠페인의 기존 소재 대비를 표시한다. 원인 분해와 세부 조건은 도구 결과에서 확인한다. / Order the home as a title and short explanation with three buttons (my data, demo, data requirements), then an operations preview. My data is primary; provide accessible descriptions. Switch between peer campaign, budget and creative views. Use the same fictional source and prior/recent seven-day windows for CPI, conditional maintenance/revised model predictions and first-observed creatives. Start the trend cost axis at zero and adapt its range to the selected campaign's observed values; retain all four before/after comparisons, changes and dates. Distinguish modeled predictions from observations, show creative observation days and same-campaign references, and leave decomposition and detailed settings in the tool.

홈 소개 문구는 "성과는 왜 바뀌었고, 다음엔 뭘 해야 할까?"와 "최근 효율과 새 소재를 보고, 다음 예산을 정하세요."다. EN은 "Why did performance change? What should you do next?"와 "Review recent efficiency and new creatives, then plan your next budget."를 사용한다. 캠페인 미리보기는 실제 일별 추세를 기본으로 최근 28일/전체 이력을 전환한다. 직전·최근 구간과 직전 7일의 가중 단가 기준선을 구분하고 날짜별 값을 마우스·키보드로 탐색한다. 네 캠페인의 전후 비교값을 보존하며 추세를 변화점 검출이나 인과 증거로 표현하지 않는다. 예산 조정은 공통 0 기준의 증감 방향과 실제 금액을 함께 표시한다. / Preview observed daily trends with recent-28-day/full-history views, distinguish prior/recent windows and the prior weighted unit-cost reference, and allow pointer/keyboard date inspection. Preserve all four campaign comparisons without claiming change-point detection or causality. Show budget changes around a common zero with their actual amounts.

홈의 가상 데이터 추세 캔버스는 제품 미리보기 삽화이며 `FigurePngButton` 적용의 개별 예외다. 사용자 분석 결과·다운로드 화면이 아니므로 홈에는 PNG 받기를 붙이지 않는다. 기존 데모 버튼으로 실제 운영 플래너를 열면 공통 분석·PNG 다운로드 계약을 그대로 적용한다. 이 예외는 `landing/OperationsHomeTrend.jsx` 한 파일에만 적용하며 전체 차트 가드를 제외하거나 느슨하게 하지 않는다. / The fictional homepage trend canvas is a product-preview illustration, exempt from FigurePngButton in this one file. Keep PNG controls off the home entry screen; opening the actual planner through View demo retains the shared analysis/export contracts. Scope the exception to landing/OperationsHomeTrend.jsx without weakening global coverage.

#### 입력·비교 기준의 정확성 (2026-09-13)

- 공개 Sheets 입력은 이미 공개된 자료에만 사용한다. 비공개·사내 자료는 공유 권한을 바꾸도록 안내하지 않고, CSV로 내려받아 업로드하도록 안내한다. / Public Sheets import is for data already shared publicly. For private or company data, keep sharing permissions unchanged and upload a downloaded CSV.
- Sheets 도움말은 공개 탭 URL(`gid` 포함) 불러오기·수동 재조회, 비공개 탭 CSV 내려받기, 사용자 환경의 BigQuery 예약 쿼리→Connected Sheets 추출·예약 갱신을 구분한다. BigQuery/Sheets 준비 자동화와 사이트의 수동 가져오기·분석하기는 별개이며 자동 동기화·비공개 OAuth 연결을 약속하지 않는다. Google 권한·과금·추출 행수 및 최신 갱신 확인을 안내한다. / Sheets help distinguishes public-tab import and manual refresh, private-tab CSV upload, and user-managed BigQuery schedules with Connected Sheets extracts and refresh schedules. Preparing data automatically does not automate importing or analyzing it here; private OAuth access is not supported.
- 주간 리뷰의 평소 변동 범위에는 같은 통화·기간 길이의 과거 집계 중 서로 겹치지 않는 최신 기간을 사용한다. 현재 기간과 겹치는 집계는 제외한다. 저장 건수와 판정에 사용한 기간 수를 구분하고, 실제 기간·지표값을 접힌 근거에서 확인하게 한다. 이력이 부족한 경우와 모든 값이 동일한 경우를 구분하며 정상·유의성으로 단정하지 않는다. / Weekly review uses recent, non-overlapping historical aggregates with matching currency and period length, excluding overlap with the current period. Show the periods and metric values actually used in expandable evidence, distinguish insufficient history from identical values, and do not claim normality or statistical significance.
- 미래 예측의 총예산·채널별 제약·채널 예산은 원본 CSV 통화로 입력한다. 표시 통화를 바꿔도 입력·모델 예산은 달라지지 않는다. 환산된 결과는 기존 고정 참고 환율을 고지하며 실시간 시세로 표현하지 않는다. / Forecast totals, channel limits and channel budgets use the source CSV currency. Changing display currency does not change inputs or model budgets. Converted output retains its fixed reference-rate disclosure and is not a live quote.

제품이 제공하는 선택지는 많아도 **한 화면에서 사용자가 내려야 하는 결정은 하나**다. 첫 방문자에게 선명해야 하는 것은 'CSV를 올린다' 또는 '문제를 진단한다' 중 하나이며, 라이브러리·테마·설정·전체 도구 인덱스는 그 행동과 경쟁하지 않는다.

### 블로그 첫 체험 계약 (2026-09-27)

- 글의 첫 행동은 파일 준비 없이 해볼 수 있는 해당 주제의 예시 분석 또는 두 질문 점검이다. 상단과 본문 초반에서 제공하며, 샘플 실행은 결과까지 이어진다. / Offer a relevant sample analysis or two-question check at entry and early in the article, without requiring a file. Sample execution leads to results.
- 검증된 공개 샘플을 명시적으로 선택한 경우에만 도구의 기존 예시 실행과 동일하게 입력 게이트를 통과시킨다. 계산·판정은 도구의 검증을 따르며, 조건 부족은 보류 결과로 표시한다. 실제 업로드와 설계·성숙도 선언은 자동 승인하지 않는다. 기존 데이터 교체도 사용자 확인을 유지한다. / Only explicit selection of a verified public fixture uses the tool’s existing sample execution contract. Tool validation still determines whether a result can be estimated or must be withheld. Never auto-confirm uploaded data, design/maturity declarations, or replacement of existing data.
- 버튼은 다음 화면에서 볼 내용을 말한다. 글과 샘플의 지표가 다르거나 사전 점검 그림을 쓰면 그 범위를 같은 자리에서 밝힌다. / Button copy describes the destination. Disclose different metrics or prerequisite previews beside the example.
- 모든 발행 글의 진입점은 글별 확인 내용과 다음 행동을 함께 보여 준다. 예시 분석은 글과 연결되는 확인 내용을 상단·본문 초반에서 공유하고 지표 차이를 클릭 전에 밝힌다. 두 질문 점검은 글별 점검 제목과 응답 뒤 이어질 자료를 안내한다. / Every published article pairs a topic-specific check with its next action. Sample entries share their scope at entry and early in the body, disclosing metric differences before the click; two-question entries name their check and the follow-up resource.
- 본문 이동·샘플 시도·샘플 결과 조회·실파일 선택·실제 분석은 별도 계측한다. 샘플은 실제 분석 활성화와 합산하지 않는다. / Measure section jumps, sample attempts, sample result views, file selection and real analysis separately. Sample use is not real-data activation.

### 파일 없이 하는 업리프트 계산 (2026-10-14)

- 업리프트 계산기는 실험군·대조군에 배정된 전체 인원과 전환 인원을 받아 전환율 차이(%p)와 상대 업리프트(%)를 계산한다. 같은 기간·전환 정의로 집계한 고유 인원을 사용하며, 각 그룹의 전환 인원은 전체 인원을 넘을 수 없다. / The uplift calculator uses assigned participants and unique converters in treatment and control to calculate the conversion-rate difference (percentage points) and relative uplift (%). Use the same observation window and conversion definition; converters cannot exceed participants.
- 기본 숫자는 예시임을 입력 옆에 표시한다. 빈 값·잘못된 인원은 계산하지 않으며, 대조군 전환율이 0이면 상대 업리프트는 계산 불가로 표시하고 절대 차이는 유지한다. / Label default numbers as an example. Reject missing or invalid counts. With zero control conversions, retain the absolute difference and mark relative uplift unavailable.
- 결과는 관측 차이이며 유의성·광고의 인과 효과를 판정하지 않는다. 결과 옆에서 한계를 밝히고 증분 분석의 설계·불확실성 점검으로 연결한다. 입력 숫자·결과값은 전송하지 않으며, 사용자가 값을 변경해 유효한 결과가 나온 경우에만 계산기 사용 이벤트를 기록한다. / Results are observed differences, not significance or causal-effect verdicts. State this beside the result and link to incrementality analysis for design and uncertainty checks. Never send input or result values; record calculator use only after a user edit produces a valid result.

### 5.1.0 결과 읽기와 보조 안내 (2026-09-23)

- 결과는 결론 → 주요 지표 → 선택한 지표의 기간 비교 → 다음 행동 순서다. 지출 증감은 중립, CPA·CPI 상승은 악화로 표시하며 원본 통화를 환산하지 않는다. 노출·클릭 등은 전체 수치에서 확인한다. / Read conclusion, key metrics, selected-period comparison, then next action; spend changes are neutral and increasing CPA/CPI indicates deterioration. Preserve source currency.
- 유입 설문은 첫 결과를 본 뒤 본문 아래의 일반 문서 흐름에 표시한다. 화면에 고정하거나 분석 결과·조작을 덮지 않으며 자동 스크롤·포커스 이동을 하지 않는다. 답변·다시 묻지 않기는 영구 저장하고, 나중에·닫기는 세션 동안 다시 표시하지 않는다. / Show the source survey in normal document flow below the content after a result. Never pin it over results or controls, auto-scroll or move focus. Persist answers/opt-out and suppress dismissals for the session.
- 블로그 보조 안내는 **첫 번째 글부터 두 번 아래로 스크롤한 뒤** 표시한다. 연속 스크롤 이벤트는 한 동작으로 묶는다. 각 글에서 중앙 안내로 해당 글에 맞는 분석을 우선 연결하며 예제·준비 양식도 제공한다. 닫기는 해당 글에만 적용하고, 오늘 다시 보지 않기는 기기 현지 자정까지 모든 글을 숨긴다. / Each article shows a centered helper linking primarily to its relevant analysis, with practice and preparation links. Dismiss per article, or hide all helpers until local midnight.

### 5.1.1 홈 진입과 도구 탐색

홈·분석 화면의 우하단은 **튜토리얼 / Tutorial** 물음표 버튼으로 안내한다. 업로드 전에도 **업로드 방법 보기 / How to upload** 진입점을 제공한다. 설문·동의·모달이 열린 동안 플로팅 버튼은 숨기며, 일반 버튼에 포커스가 있다는 이유만으로 숨기지 않는다. 실제 입력 조작과 겹치면 물러나고 업로드 영역의 안내는 유지한다.

홈 제목은 §1.1a를 유지한다. 제목 아래 주 행동은 **상황 고르기 + 파일 놓기**다(§1.1c 결정 2, 2026-10-27 적용). 왼쪽 **어떤 상황인가요? / What is going on?**은 7개 상황(`TOOL_JOURNEY`)을 번호·이름·분석 수와 함께 보여 주고, 누르면 분석 찾기(`/start?situation=<id>#finder`)가 그 상황의 카드로 열린다. **분석 N개 모두 보기**는 전체 목록으로 간다. 오른쪽 **파일로 시작 / Start with a file**은 공용 업로더 하나이며, 놓은 파일로 되는 분석을 결과 작업대(`/dochi-result`)에서 계산한다. 예시는 **데모 보기 / View demo**(운영 플래너 예시) 텍스트 링크, 파일이 없을 때는 계산기·질문에서 시작 링크를 한 줄로 둔다. 운영 플래너 미리보기는 그 아래에 둔다. 히어로에 파란 주 버튼을 여럿 두지 않는다. 홈 아래쪽의 전체 분석 목록(구 `HomeToolFinder`)은 분석 찾기로 합쳤다. 내부 도구 번호를 화면에 표시하지 않는다. / Home's primary actions are a seven-situation picker and one file drop; situations open the finder filtered to that situation, the file opens the result workspace. The old home directory moved into the finder.

**분석 찾기(`/start`, 2026-10-27 적용).** 앱 안 입구 넷(홈 목록·내 데이터로 시작·분석 방법 둘러보기·`/data-guide`)을 한 화면으로 합쳤다. 위는 상황으로 찾기(7개 + 전체 + 저장한 분석) | 파일로 찾기(업로드 → 매핑 확인 → 명시적 분석하기, 결과 이후 입력은 편집 가능한 한 줄 요약), 아래는 검색과 상황별 분석 카드다. 카드는 §1.1c 분석 카드 계약을 따른다: 이름 · 질문 · 결론 예시(`lib/finder/finderExamples.json` — 도구 예시 데이터로 실제 엔진이 계산한 문장만, 없으면 "받게 될 결과" 한 줄) · 필요한 파일 이름 · `예시 보고서 보기`/`내 파일로 하기`/`준비 방법`. 출처·필수 열·추가 열과 같은 파일로 되는 다른 분석은 준비 방법 창에서 보여 준다. `준비 방법` 창은 옛 `/data-guide` 상세(행 단위·출처·필요한 값과 쓰임·가상 예시·준비 주의·빈 CSV 양식·5-23 비교 방식)를 그대로 담고, 고른 비교 방식을 예시·도구 주소로 넘긴다. 카드마다 파란 주 버튼을 두지 않는다(이 화면의 주 행동은 파일 놓기). `/data-guide`·`/en/data-guide`는 `/start`로 영구 이동하고, `?view=methods`는 같은 화면이다. 사이드바 항목은 **분석 찾기 / Find an analysis** 하나다. / The finder merges four entries: situations | file drop on top, searchable situation-grouped cards below; the old data guide lives in each card's preparation dialog; old addresses redirect.



분석 찾기가 한 열로 배치되는 화면에서는 ‘파일로 찾기’ 바로가기와 도구명·지표명 검색을 첫 화면에 둔다. 입력 중에는 검색 결과가 입력창 바로 아래에 나온다. / In the single-column finder, place the file shortcut and tool or metric search in the first viewport. Show matches directly under the input while searching.

**목적별 분석 도구 / Analyses by purpose**는 `toolIndexByStage()`가 파생하는 `TOOL_JOURNEY` 상황 분류(§1.1c)와 공개 도구를 처음부터 모두 보여주고, 도구마다 필요한 파일 이름을 함께 표시한다. 별도 홈 전용 분류를 만들지 않는다. 검색·즐겨찾기는 유지하며 검색/저장 목록은 기본 목록을 대체한다. / Show every published tool under its existing journey stage; retain search and saved tools without duplicating the directory.

히어로에는 도구와 같은 가상 운영 이력의 기간별 CPI 비교와 변화율, 가상 데이터·기간·범위를 표시한다. 도구 다음에는 기록·재검토, 실제 발행 글·가이드, 이용 조건 순으로 배치한다. 첫 기록 저장은 계정당 1회 무료, 그 다음 저장은 Pro, 보고서 다운로드는 구매 이용권 전용임을 구분한다. / Follow tool discovery with review, published reading and service terms; the one free first save, Pro saving and purchased-pass downloads remain distinct.

신규 방문자에게 주간 리뷰는 **분석한 결정을 저장하고, 다음 주 결과를 검토하세요 / Save your decision and review next week’s results**라는 짧은 다음 단계 안내로 제공한다.

**진입 화면의 정보 밀도 (2026-11-16).** 홈은 계산된 플래너 예시를 유지하고, 설명과 같은 내용을 반복하는 실행 순서 문장은 없앤다. 검토 예시의 관찰·행동·검토 시점은 하나의 순서 있는 기록으로 보여 주며 완료 상태로 꾸미지 않는다. 읽을거리는 해당 언어의 발행 글에 실제 실린 첫 그림과 제목으로 연결한다. 이용 범위는 분석 / 기록 저장 / 보고서 다운로드를 나란히 비교하며 첫 무료 저장의 범위(1회)를 숨기지 않는다. 분석 찾기 카드는 이름·질문·결론 예시 또는 결과 항목·필요한 파일·행동을 먼저 보여 준다. 필수·추가 열과 같은 파일의 다른 분석은 기존 준비 방법 창으로 옮기며, 묶음 분석의 개별 링크·검색·저장은 보존한다. / Keep the computed planner preview, remove repeated process prose, show the illustrative observation–action–review sequence without completed states, and link articles through their own localized figures and titles. Compare analysis, saved records and report downloads with the single free first save stated. Finder cards prioritize names, questions, actual example conclusions or output items, file names and actions; required/optional fields and same-file links remain in the preparation dialog. Preserve grouped analysis links, search and saved analyses.

**시각적 분석 진입 (2026-11-17 사용자 승인).** 설명을 지워 홈을 빈약하게 만들지 않는다. 홈의 제품 목적·예산/소재/실행 역할, 실제 플래너의 네 보기, 상황 선택·파일 업로드·기록·자료를 유지한다. 예산 예시는 같은 기간의 현재 배분과 조정안을 공통 0 기준으로 비교하고 모형 예상 성과와 관측 실적을 구분한다. 분석 카드는 검증된 공개 예시가 있으면 결과 그림을 먼저 보여 준다. 전환율은 그룹 비교, 구성은 전체의 분할, 소재는 실제 상태 수, 추정 구간은 점과 범위로 표현하며 서로 다른 단위를 한 축에 섞지 않는다. 숫자·0·부호·보류·해석 한계를 보존하고 그림이 없는 분석에 임의 차트를 만들지 않는다. 묶음의 일부 분석을 예시로 보여 주면 이름을 밝히고 그 예시 버튼도 같은 분석으로 연결한다. / Preserve the full home context and all four planner views. Compare current and proposed budgets over the same period from zero, distinguishing model estimates from observed performance. Finder previews use verified public examples: group rates, composition shares, creative counts and estimate intervals retain their proper meanings, units and limits. Never invent a chart for an unsupported example. A grouped card names the specific illustrated analysis and opens that same example.

### 5.1.2 블로그 안의 경량 CSV 확인

발행 글은 `blogInsightRegistry`에서 한·영의 관련 H2 섹션 또는 CSV 부적합 사유를 명시한다. CSV로 확인할 수 있는 글은 그 자리에 **예시 결과**(실제 엔진을 공개 예시 데이터에 돌린 결과 한 줄 + 막대, 캡션에 "예시 데이터" 명시)를 먼저 보이고 "내 CSV로 같은 분석 보기"를 둔다. 부적합한 글은 본문 문장만으로 만든 **두 문항 30초 점검**을, 모든 글 끝에는 **상황 확인**(세 갈래 → 한 줄 답 + 도구·글 링크)을 둔다. 예시 결과에서 도구로 넘어가면 도구 첫 줄이 출처("「글」의 예시 데이터로 연 결과")와 두 갈래(내 CSV로 바꾸기·글로 돌아가기)만 말하고 데모 안내 모달·유입 설문은 띄우지 않는다. **이 내용을 내 CSV로 확인 / Check this with your CSV**은 기존 분석 엔진 결과와 차트 하나를 보여 준다. 별도 실험 설계가 필요한 글의 **이 문단의 데이터 먼저 살펴보기 / Inspect the data behind this section**은 열을 선택한 기술적 집계(합계·합계의 비율)이며 모형 결과로 부르지 않는다. 퍼널 집계는 동일 사용자의 이탈률로 해석하지 않는다. 빈칸·비숫자를 0으로 바꾸지 않는다. 5MB·2만 행 이하 CSV를 브라우저 메모리에서 처리하고, 상세 이동 때 같은 파일·전체 도구 매핑을 전달하되 분석 게이트는 유지한다. 기존 도구 데이터가 있으면 교체를 확인받는다. 계측에는 공개 글 식별자·도구·상태만 보내며 원본·파일명·열 이름은 보내지 않는다.

### 5.1.3 계정 결정 보관과 첫 무료 저장 (2026-09-11 구현 · 2026-12-04 7일 체험을 첫 무료 저장으로 대체)

- 구매 전 보고서 확인: 실제 분석 결과의 결론·수치·범위·한계를 브라우저 화면에서 무료로 미리 본다. 요약 미리보기이며 Word/Excel 전체 파일이나 재계산 실행 결과로 표현하지 않는다. 원본·미리보기는 서버 또는 분석 이벤트에 보내지 않는다. 파일 다운로드의 구매 조건은 유지한다. / Before purchasing, users can preview their actual conclusion, metrics, scope and limitations in the browser for free. This is a summary preview, not the full Word/Excel file or a recalculation. Source data and preview content are never sent to the server or analytics. File downloads still require an active purchased pass.
- 검토일이 있는 메모는 저장 시 검토일·Pro 만료 안내에 한 번의 명시적 선택으로 동의할 수 있다. 기본값은 미선택이며 메모 저장과 서비스 알림 설정은 같은 트랜잭션으로 반영한다. 실패 시 둘 다 취소한다. 기존 마이페이지의 수신 해제와 Pro 이용기간 조건을 유지한다. / A dated memo can enroll review-date and Pro-expiry reminders with one explicit, unchecked-by-default choice. Memo persistence and service-reminder enrollment commit together and both roll back on failure. My account opt-out and active-Pro conditions remain unchanged.
- 유입·입력 안내: 기존 템플릿 목록에서 작업별 사례 → 입력 조건 → 분석으로 연결한다. 민감한 Google Sheets는 공개하지 않고 CSV로 내려받아 업로드한다. 실습이 있는 글의 상단 요약에는 도구 CTA를 중복 배치하지 않으며, 별도 준비 안내와 본문 실습을 연결한다. / Task-based examples connect to input requirements and analysis through the existing template collection. Confidential Sheets are downloaded as CSV without making them public. Articles with an inline exercise use a separate preparation block instead of repeating a tool CTA inside the opening summary.

- 계정 보관함은 `계정에 저장한 결정 / Saved account decisions` 목록과 `검토 이어하기 / Continue review`가 중심이다. 빈 목록은 `아직 저장한 결정이 없습니다 / No saved decisions yet`와 첫 결정 기록 진입을 제공한다. `계정에 보관하기 / Save to account`에서만 로컬 결정 선택·보낼 메모·동의를 펼친다. CSV 미동기화 고지는 유지하며 알림·로그아웃은 접힌 `계정 설정 / Account settings`에 둔다. 불러오는 중에는 빈 목록으로 단정하지 않는다. 현재 리뷰의 단계는 다른 기록 수나 방문 라우트로 완료 처리하지 않으며 진행 표시의 다음 리뷰를 별도 활성 링크처럼 강조하지 않는다.

- 헤더 요금제 링크는 `Pro 안내 / About Pro`로 표시하고 가격은 요금제·구매 화면에서 안내한다. 계정 이메일과 이용권 상태는 별도 행으로 구분한다. 알림 선택은 `이메일 알림 받기 / Email reminders` 아래 `선택한 검토일과 Pro 만료일을 알려드려요. / Get reminders for selected review dates and Pro expiry.`와 `선택 사항 · 마케팅 메일 아님 / Optional · No marketing emails`을 보조 문구로 제공한다. 체크박스와 본문을 별도 열에 두어 다음 줄도 본문 시작점에 정렬하며 이메일만 필요할 때 강제 줄바꿈한다.

- 프로젝트 리뷰 흐름(2026-09-20): 기본 진입은 모든 도구의 결정 목록이며 CSV 없이 결과 검토를 시작할 수 있다. 주간 성과 비교는 명시적으로 선택한다. 결정 행에서 관측·효과 근거·다음 행동을 같은 상세 화면에서 다룬다. 분석 결과를 기존 결정에 직접 연결하며 새 결정 수를 늘리지 않는다. 연결 시 지표·기간·대상 일치 여부를 확인하고 미확인을 일치로 표시하지 않는다. 후속 결정은 행동·목표·검토일부터 입력하고 수치 목표·실험 설계·유지 조건은 펼쳐 설정한다. 예정일 전 중단은 종료 사유로 기록하며 효과 판정과 구분한다. 보고서는 사용자가 도구·검토 기간·결정 흐름을 선택하고 이전 결정 포함 범위와 제외 수를 확인한다. / Project review opens the cross-tool decision agenda without requiring a CSV. Weekly performance comparison is an explicit task. A single decision detail contains observations, effect evidence and follow-up actions. Link analysis evidence directly without creating another decision; show metric, period and population compatibility, including unknowns. Follow-up starts with action, goal and date; numeric targets, experiment design and guardrails are expandable. Early closure records a reason, not an effect verdict. Reports allow tool, review-date and decision-thread selection with ancestor context and explicit coverage.
- 프로젝트 진입(2026-09-12): `내 프로젝트 / My projects`는 목록이며 프로젝트를 열면 그 이름을 H1으로 사용한다. 리뷰와 관리를 동급 탭으로 두지 않는다. 프로젝트가 없으면 `첫 리뷰 시작하기 / Start your first review`로 분석부터 시작하며, 첫 명시적 저장에서 프로젝트 이름을 정한다. 개별 도구의 결정도 저장 시 기존 프로젝트 또는 새 프로젝트를 선택한다. 취소·실패는 작성 중인 입력을 초기화하지 않는다. CSV를 다른 프로젝트로 자동 이동하지 않으며 저장 위치 변경을 파일 동기화로 표현하지 않는다. 진행 표시는 업로드 전에는 데이터 준비, 분석 결과에서는 근거 확인, 결정 저장 후에는 다음 검토로 실제 상태를 따른다.

- 작업 화면 계약: 프로젝트가 주간 리뷰의 소유 단위다. `/weekly-review`는 현재 프로젝트 선택·이번 주 리뷰·프로젝트 관리를 한 화면에서 제공하고, 기존 `/projects`도 같은 작업 화면의 관리 진입으로 유지한다. 프로젝트 전환은 기존 파일·설정·결정 복원 절차를 거치며 관리 화면을 열었다 닫아도 현재 리뷰 입력은 유지한다. CSV와 프로젝트 전체는 계속 로컬이다.
- 작업 화면은 보이는 H1 하나만 사용한다. 목록은 `내 프로젝트 / My projects`, 프로젝트 안에서는 프로젝트 이름, 아직 프로젝트가 없으면 `새 리뷰 / New review`다. 중복된 영문 상단 라벨·주간 리뷰 대제목을 붙이지 않는다. 마이페이지는 닫기 버튼, 명확한 로그인 버튼, 아이콘과 이름이 있는 관리 링크를 제공하며 기본 밑줄 링크 나열로 표현하지 않는다. 로그인 복구와 개인정보 링크는 보조 위계로 유지한다.
- 공통 헤더 오른쪽 `마이페이지 / My account`는 Google 로그인·이메일 복원, 계정·Pro 상태, `내 프로젝트 / My projects`, `저장·백업 설정 / Storage & backup settings`, 요금제·로그아웃을 제공한다. 계정 저장·로그아웃·알림 변경 후 같은 화면의 모든 계정 표시를 갱신한다. 계정 전체 메모와 현재 로컬 프로젝트의 기록은 동일한 저장소인 것처럼 표시하지 않는다.
- 모든 명시적 리뷰 저장은 로그인 필수다(개별 분석의 결정·주간 결정·주간 보고서·검토 결과 수정/완료·리뷰 가져오기). 분석·작성은 익명으로 가능하고, 저장 직전에 세션을 다시 확인한다. 로그인 취소·실패 시 초안을 유지하며 입력만으로 기존 기록을 변경하지 않는다. CSV·전체 보고서는 계속 기기에만 저장하고, 결정 메모의 계정 보관은 별도 선택·동의를 받는다. / Every explicit review save requires sign-in; analysis and drafting remain anonymous. Source CSVs and full reports stay on this device. Account memo storage requires separate selection and consent.

- B안: CSV 원본은 로컬 처리한다. 사용자가 미리 확인하고 선택한 결정 메모만 계정에 보관한다. 분석 입력·결과 데이터셋·파일명·매핑·스냅샷은 계정 저장 API의 허용 필드에 포함하지 않는다.
- 첫 무료 저장(2026-12-04, 7일 Pro 체험 대체 — 사용자 결정): Google 계정당 1회, **첫 프로젝트를 만드는 첫 리뷰 저장 한 번**을 무료로 제공한다. 기한은 없다. 저장 시점의 결정 기록·원본 파일·분석 설정이 기기에 저장된 뒤 서버가 `starter_used_at`을 서버 시각으로 한 번 기록하며, 동시 저장·기기 변경·재로그인으로 다시 열리지 않는다. 기기 저장이 실패하면 소진하지 않는다. 이미 7일 체험을 시작한 계정은 첫 무료 저장을 쓴 것으로 본다(체험 시작 = 첫 프로젝트 생성). 체험은 즉시 폐지하며 진행 중이던 체험도 그때 끝난다. 체험 중에 구매한 기간은 배정된 날짜를 그대로 유지한다. 자동 결제는 없다. / First free save (replaces the 7-day Pro trial): one per Google account — the first review save that creates the first project, with no time limit. After the local save completes, the server records `starter_used_at` once on server time; concurrent saves, device changes and re-sign-in do not reopen it, and a failed local save does not use it up. Accounts that started the trial count as having used it. Active trials end immediately; periods purchased during a trial keep their dates. No automatic payment.
- 무료/유료 구분(2026-12-04): 무료는 분석 실행·화면 결과 확인과 첫 무료 저장이다. **그 다음 행동** — 저장된 프로젝트에 다음 기간 CSV를 넣어 지난 결정·집계와 이어 보기, 결정 기록 추가·수정·완료, 새 프로젝트, 파일·분석 설정·기간 집계 보관, 백업 복원 — 은 유효 Pro가 필요하다. 저장된 프로젝트가 열린 상태에서 Pro 없이 새 CSV를 올리면 `이 프로젝트에 이어 보려면 Pro가 필요합니다 / Continuing this project requires Pro` 창을 띄우고 ① `Pro 이용권 보기 / View Pro plans` ② `프로젝트와 연결하지 않고 분석만 하기 / Analyze without this project` ③ 취소를 준다. 이 창은 파일을 바꾸는 첫걸음인 `CSV 변경`에서도 프로젝트 파일을 지우기 **전에** 뜬다(지운 뒤에 막으면 저장된 파일만 잃는다). ②는 프로젝트 기록을 지우지 않고 이번 화면에서만 떼어 내 분석을 무료로 유지한다(기록은 프로젝트를 다시 열거나 새로고침하면 보인다). 예시 데이터와 기기에 저장된 파일 복원은 이 창을 띄우지 않는다. 기존 기록의 열람·내보내기·백업·삭제는 계속 무료다. 계정 메모 보관은 Pro이며 첫 무료 저장의 조건이 아니다. 원본·전체 보고서는 계정에 보내지 않는다. 실패·취소 시 초안을 유지한다. / Free covers analysis, on-screen results and the first free save. The next action — adding the next period's CSV to a saved project to continue from past decisions and aggregates, adding or updating decisions, new projects, retaining files, setups and period aggregates, and restoring backups — requires active Pro. Uploading a new CSV while a saved project is open without Pro opens `Continuing this project requires Pro` with View Pro plans, Analyze without this project, and Cancel; `Change CSV` opens it before the project's saved file is removed. Analyzing without the project never deletes its records; it only detaches them from this session. Sample data and restoring files saved on this device do not open the dialog. Existing records remain readable, exportable, backed-up and deletable for free. Account memo storage is Pro and not a prerequisite. Source files and full reports never go to the account. Drafts survive failure or cancellation.
- 분석자료 다운로드는 현재 유효한 구매 이용권이 있어야 한다. 첫 무료 저장·로그인만으로는 허용하지 않으며 구매 이력이 있어도 만료된 이용권은 거절한다. 구매 권한이 없으면 파일을 생성·전달하지 않고 구독 구매 안내를 연다. Word·Excel·분석 CSV/PNG·보고서 PDF/인쇄에 같은 조건을 적용한다. 기존 결정 기록 내보내기·프로젝트 백업·캘린더·무료 샘플은 별도 계약대로 유지한다. / Analysis downloads require an active purchased pass, not just sign-in or the first free save. Expired purchases do not qualify. Existing record exports, project backups, calendars and free samples remain available under their existing rules.
- 구매 진입 계약: 다운로드 게이트와 요금제는 첫 무료 저장 조건(Google 계정당 1회 · 첫 프로젝트의 첫 리뷰 저장 · 기한 없음)을 안내하고, 아직 쓰지 않은 계정에 `분석하고 첫 리뷰 무료로 저장하기 / Analyze and save your first review free`를 제공한다. 비로그인 상태에서는 자격을 확정하지 않고 조건만 안내한다. 이미 쓴 계정에는 이 안내를 내지 않는다. 요금제 상단은 플랜·가격에 집중하고 계정 메모 목록을 넣지 않는다. 복원·기기 이전은 `이미 구매한 이용권 복원 / Restore an existing purchase` 아래로 접되 결제 성공 후 복귀·복원 코드 보관은 바로 제공한다. 무료 카드에는 분석·화면 결과 확인·첫 무료 저장 1회를 나열한다. Pro 카드에는 다음 CSV로 이어 보기·리뷰와 결정 기록·계정 메모 저장을 명시하고, 만료 후 기존 기록 읽기·내보내기는 별도 안내한다.
- 만료 후 계정의 기존 메모 열람·내보내기·삭제는 무료다. 새 계정 저장과 변경은 Pro 권한을 확인한다. 계정당 메모 상한은 2,000개다. 로컬 기록은 자동 업로드하지 않고 개별 선택으로 이전한다.
- 구매 안전성(2026-09-12): 운영 빌드에서는 테스트 키로 신규 주문·승인·이용권 발급을 허용하지 않는다. 결제 준비와 구매 의도를 분리하며 `begin_checkout`은 사용자가 결제를 진행하는 동작에서만 기록한다. 로그인 실패는 KR/EN 안내와 원래 화면 복귀 경로로 처리하고, 허용목록 제한·다른 브라우저의 이메일 링크·구매 이용권 없음을 서로 구분한다. 구매 보류 응답은 모달을 강제로 닫지 않고 접수 확인을 표시한다. 계정 권한의 오프라인 검증 유예는 결제 이용권과 같은 최대 72시간이며 실제 이용기간 만료를 넘지 않는다. 이는 이용기간 연장이 아니며 계정 저장은 서버에서 매번 권한을 확인한다.
- 표시 문구 KO: 분석은 가입 없이. 결정 메모 보관은 로그인으로. / EN: Analysis needs no signup. Sign in to save decision memos.
- 표시 문구 KO: CSV 원본은 서버에 보내지 않습니다. 저장하기로 선택한 결정 메모만 계정에 보관됩니다. / EN: Source CSVs are never sent to our server. Only the decision memo you choose is stored in your account.
- Google 식별자·검증된 이메일은 계정·첫 무료 저장·이용권 용도다. 마케팅 동의는 뉴스레터에서 별도로 받는다. SMTP가 구성되면 연결된 실결제 주문 안내, 사용자가 선택한 검토일 안내와 이용기간 종료 D-7 안내를 발송한다. 메모 내용·CSV는 메일에 싣지 않고 로그인한 보관함으로 연결한다. 검토·만료 안내는 별도 선택 동의 및 해제 경로를 제공하며 구매 여부를 과장하지 않는다. 발송 성공은 SMTP 수락이지 받은편지함 도착을 뜻하지 않는다. 자동갱신은 켜지 않는다.
- 기존 Google 계정은 같은 검증 이메일로 일회용 로그인 링크를 요청할 수 있다. Google 로그인으로 등록되지 않은 이메일은 새 계정을 만들지 않는다. 링크는 10분·1회·요청한 브라우저에서만 유효하며 마케팅 동의로 사용하지 않는다.
- 서비스 메일 위탁 제공자는 Resend(Plus Five Five, Inc.)다. 발송 요청 시 TLS HTTPS로 수신 이메일·발신 주소·제목·본문(주문번호·금액·이용기간 또는 일회용 로그인 링크)과 발송 식별자를 전달한다. CSV와 결정 메모 내용은 제외한다. 발송 경로는 일본 도쿄(ap-northeast-1), 메일 본문·배달 로그·계정 기록 저장은 미국으로 서로 구분한다. 일반 플랜의 이메일·로그는 30일, 백업은 7일 보관하며 Resend 서비스 계약 종료 후 잔여 고객 데이터는 90일 이내 삭제한다. 선택 알림은 보관함에서 해제하고, 메일 처리 중단·삭제 요청은 고객센터로 받는다. 메일 처리를 원하지 않으면 이메일 로그인·알림을 이용할 수 없으며 계정 삭제를 요청할 수 있다. 익명 CSV 분석은 계속 이용할 수 있다. 이 고지는 계정 DB의 처리 지역 확인을 대체하지 않는다. 근거: [Resend GDPR](https://resend.com/security/gdpr), [Privacy Policy](https://resend.com/legal/privacy-policy), [Sending regions](https://resend.com/docs/dashboard/domains/regions) (2026-09-11 확인).
- `ACCOUNTS_ENABLED`의 일반 공개는 OAuth 설정·DB 마이그레이션·운영 개인정보 고지 및 실계정 스모크 검증 뒤에만 한다. 검증용 선행 활성화는 서버의 `ACCOUNT_ALLOWED_EMAILS`에 운영자가 승인한 이메일만 지정한 경우에 한한다. Google 테스트 사용자 설정만으로 접근 제한을 보장하지 않는다. 허용 목록은 Google 검증 이메일·이메일 복원·기존 세션에 적용하며 빈 목록은 모두 거부한다. 목록 제거는 별도 일반 공개 승인 뒤에만 한다. 설정 미완료 상태를 로그인 가능·메일 발송 완료로 표시하지 않는다. 기존 익명 구매와 복원 코드 계약을 유지한다.
- 계정 저장 호스팅은 Railway이며 운영 PostgreSQL 리전은 네덜란드 암스테르담(EU West, `europe-west4-drams3a`)이다. 로그인·계정 저장 요청 시 계정 식별자·이메일·첫 무료 저장 사용 시각/세션 정보와 사용자가 선택한 메모를 처리한다. 보관 기간과 삭제 방법은 위 계정 계약을 따른다. Google 로그인은 Google이 처리하며 Google의 전 세계 서버 처리·보관 정책을 따른다. Google에는 CSV·결정 메모를 보내지 않으며 요청 권한은 openid·email뿐이다. 계정 처리를 원하지 않으면 로그인·계정 저장을 이용하지 않고 익명 분석은 계속 이용할 수 있다. 로컬 저장을 포함한 리뷰 저장에는 로그인이 필요하다. 근거: [Railway Regions](https://docs.railway.com/deployments/regions), [Google Privacy](https://policies.google.com/privacy) (2026-09-11 확인). 운영 콘솔의 리전 경고를 이유로 저장 국가를 임의 변경하지 않는다.
- 신규 결제는 반드시 로그인한 검증 이메일 계정에 연결한다. 계정 기능이 꺼지면 신규 결제도 차단하며 운영 변수로 익명 결제를 우회하지 않는다. 계정 허용 목록은 이 정책을 바꾸지 않는다. 로그인 전 분석은 무료이며 기존 익명 실구매의 코드 복원은 지원한다. 마케팅 동의는 요구하지 않는다.
- 재구매는 현재 이용기간의 만료일 뒤에 1개월을 더한다. 이미 만료됐다면 승인 시점부터 1개월이다. 달력 월 기준이며 다음 달에 같은 날짜가 없으면 말일로 맞춘다. 주문별 이용기간은 최초 승인 반영 때 한 번만 배정하고 재조회·재시도로 늘리지 않는다. 취소한 이전 주문의 기간을 뒤의 주문이 무료로 메우지 않는다. / Renewing adds one calendar month after your current access expires. After expiry, the month starts at payment approval. Periods are allocated once per order. A later purchase does not fill a cancelled earlier period for free.
- 이용기간 만료 즉시 Pro 기능을 잠그되 만료를 이유로 데이터를 삭제하지 않는다. 기존 기록 열람·내보내기·백업은 유지하며 나중에 재구매하면 다시 이어 쓴다. 7일 후 자동 삭제 정책은 채택하지 않는다. 브라우저 저장소의 별도 90일 미사용 정리·사용자 직접 삭제는 이 계약과 구분해 안내한다. / Pro features stop at expiry, but expiry does not delete your records. Existing records remain readable and exportable; renew later to resume. Separate local-browser retention and user-initiated deletion still apply.
- 지연 입금은 `입금 확인을 기다리고 있습니다 / Waiting for your deposit`로 표시하고 입금 전에는 Pro를 발급하지 않는다. 주문번호를 표시하며 `입금 상태 확인 / Check deposit status`로 재조회한다. 입금 대기 소유권 쿠키는 짧은 승인 대기 쿠키와 분리해 유지한다. 계정에 연결된 주문은 결제 쿠키 없이도 해당 계정으로 승인·복원할 수 있다. 연락처가 없는 기존 익명 주문에서 쿠키와 코드가 모두 소실된 경우 자동 복구를 보장하지 않는다. 가상계좌 실입금·메일 전달 실측 전 일반 판매를 열지 않는다.
- 결제 원천 재조회는 최근 5분 검증을 재사용한다. 공급자 장애 때만 마지막 성공 검증 시점으로부터 최대 72시간을 허용하며 새 조회로 유예를 연장하지 않는다. 실제 만료·확인된 취소는 유예 대상이 아니다.
- 운영 내부 메일 작업은 기동 후와 15분마다 영수증·옵트인 알림을 확인한다. 계정·메일 설정이 활성일 때만 실행하며 개발·빌드에서는 보내지 않는다. 앱 중단·제공자 장애로 지연될 수 있고 API 수락을 실제 배달로 표현하지 않는다. / The production server checks receipts and opted-in reminders on startup and every 15 minutes when account mail is enabled. Outages can delay delivery; provider acceptance is not proof of inbox delivery.

### 5.2 모든 도구 화면의 읽기 순서

| 순서 | 요소 | 사용자가 얻는 답 |
|---|---|---|
| 1 | 현재 문맥 | 지금 어떤 분석을 보는가 (도구명 + 데이터·기간을 **텍스트로**) |
| 2 | 분석 범위 | 이 결과가 무엇을 다루는가 |
| 3 | 판단 상태 | 지금 결론을 낼 수 있는가 (§5.4의 **이름**으로) |
| 4 | 결론 | 무엇이 핵심인가 (전문용어 최소 평어 한 문장) |
| 5 | 핵심 수치 | 왜 그런 결론인가 (3~5개, 단위·기간·비교 기준 포함) |
| 6 | 다음 행동 | 지금 무엇을 할까 (primary action 1개) |
| 7 | 근거·방법론 | 얼마나 믿고 어떻게 검증할까 (본문 하단 또는 도움말 팝오버) |

### 5.3 제거 또는 하향할 요소

영상 사용 안내는 클릭 후에만 열고 재생은 사용자가 시작한다. CSV 입력·매핑·Sheets·대시보드·분석 조건·주간 리뷰·결정 저장·프로젝트 백업·보고서의 공통 작업을 KO/EN 실제 화면과 가상 데이터로 설명한다. 도구마다 다른 입력 계약은 현재 도구 안내를 우선하며, 영상 속 계정 동작은 로컬 시연이다. 영상·포스터는 안내를 열기 전 요청하지 않고, 단계별 텍스트·자막·키보드 닫기·호출 버튼으로 포커스 복귀를 제공한다. / Video help opens only on request, with explicit playback. KO/EN walkthroughs use actual app screens and synthetic data; account actions are simulated locally. The current tool’s input contract takes precedence. No media is requested before opening; transcripts, captions, keyboard closing and focus restoration are provided.

| 금지 패턴 | 대체 |
|---|---|
| 첫 화면에 **동급으로 보이는** CTA 여럿 | primary 1개(채운 배경·큰 글자) + 외곽선 보조 + 텍스트 링크. 금지되는 것은 개수가 아니라 **위계 없음**이다 — 목적이 다른 진입점 3개는 위계가 있으면 정당하다 |
| 설명 카드와 입력·결과가 같은 내용 반복 | 한 줄 목적 + 행동 + 접이식 도움말 |
| 수식·통계 용어가 결론보다 먼저 노출 | 평어 결론 → 수치 → 근거 → 방법론 |
| 글로벌 설정·라이브러리가 업로드 CTA와 경쟁 | 설정은 후순위 레일·`•••`로 |
| 모바일에서 핵심 행동 `display:none` | 구조를 바꾸되 업로드·오류 수정·결론 확인·저장은 보존 |

### 5.4 분석 도구 상태 SSOT

상태를 CSS 클래스나 색으로만 표현하지 않는다. **이름·설명·다음 행동을 함께** 쓴다.

| 상태 | 승인 제목 | 필수 설명 | primary action | 금지 |
|---|---|---|---|---|
| 빈 상태 | 데이터를 준비하세요 | 필요한 최소 컬럼 | CSV/XLSX 선택 | "분석 대기"만 표시 |
| 업로드 중 | 파일을 읽고 있습니다 | 파일명·처리 단계·취소 가능 여부 | 취소/대기 | 무한 spinner |
| 매핑 검토 | 컬럼을 확인해 주세요 | 자동 매핑 결과와 누락·충돌 사유 | 매핑 확인 후 분석 | "오류"만 표시 |
| 분석 중 | 분석을 계산하고 있습니다 | 현재 단계, 오래 걸리는 이유 | 취소/대기 | 확정된 것처럼 보이는 수치 |
| 결과 | 이번 데이터에서 확인된 결론 | 결론·근거·조건·다음 행동 | 다음 행동 1개 | 방법론이 결론보다 먼저 |
| 판단 보류 | 지금 데이터만으로는 결론을 정하기 어렵습니다 | 표본 부족·공선성·기간 부족 등 **구체 사유** | 필요한 데이터·실험 설계 안내 | "효과 없음"·"문제 없음" 단정 |
| 오류 | 분석을 완료하지 못했습니다 | CSV가 남아 있는지, 무엇을 고치면 되는지 | 수정·재시도 | 재업로드 필요 여부 숨김 |
| 오래된 결과 | 현재 필터/데이터와 결과가 다를 수 있습니다 | 무엇이 바뀌었는지 | 다시 분석 | 이전 결과를 최신처럼 표시 |

### 5.5 결과 카드 계약

- 예산 상세 설계(5-3)의 결론 변화율·핵심 수치·대상별 효율·핵심 그림은 같은 곡선에서 현재 지출과 변경 지출을 평가한 **현재안(모형) → 변경안(모형)** 비교다. 실제 관측 성과는 `관측`으로 별도 표시하며 관측→예측 차이를 조정 효과로 부르지 않는다. 모형 비교가 불가능한 대상이 있으면 전체 비교 수치·변화율은 `추정 불가`로 둔다. / Budget detail design compares current and proposed spend on the same curve across the headline, key figures, target efficiencies and core visual. Label observations separately; observed-to-predicted gaps are not allocation effects. Withhold aggregate modeled outcomes and changes when any target lacks a model comparison.

| 층위 | 필수 요소 | 작성 규칙 |
|---|---|---|
| 1층 | 평어 결론 한 문장 | 원인·효과를 과장하지 않고 판단 상태를 반영 |
| 2층 | 핵심 수치 3~5개 | 단위·기간·비교 기준·불확실성 상태 포함 |
| 3층 | 다음 행동 1개 | '증액'·'보류'·'추가 데이터'·'실험 설계' 중 지금 가능한 것 |
| 4층 | 다음 검토일 또는 검증 조건 | 언제·어떤 수치로 재검토할지 |
| 상세 | 근거 차트·표·가정·제약 | 주요 그림은 결론 바로 뒤에, 추가 차트·표는 하단에 둔다. **분석 범위·분모·신뢰도·방법·실행 정보는 화면에 늘어놓지 않는다**(2026-09-24 사용자 결정) — 확인할 점이 있을 때만 결론 옆 중립적인 `확인 N` 버튼(`ds/IssueMark`, 2026-10-01 사용자 수정)가 어느 기간·열·칸이 문제인지 말하고, 전체 기록은 상세 워크북(XLSX)의 `00_README`·`04_SCOPE`에 남긴다 |

- 순서(2026-11-05): 머리(결론 + 확인할 점 버튼) → 핵심 수치 → 다음 행동·검토 조건 → 핵심 그림 → 세부 근거·기록·보조 기능. 다음 행동은 해당 도구가 실제로 계산한 제안에서 가져온다. 제안이 없으면 임의 추천을 채우지 않는다. 핵심 그림은 결론과 같은 면에 두고, 같은 문장·수치를 타일이나 불릿으로 반복하지 않는다. / Read the conclusion, key figures, next action and review criteria, core visual, then detailed evidence and record utilities. Actions come from the tool's actual proposal; absent proposals are not fabricated.
- 요약에서 상세로 이동하면 실제 계산에 쓴 기간·지표·필터를 전달한다. 다른 비교 조건으로 조용히 전환하지 않는다. 날짜는 완전한 날짜 단위로 묶고 분석/비교 기간은 별도 행으로 표시한다. 결론과 행동은 의미상 다른 문단이며 화면 폭에 맞춘 강제 줄바꿈은 넣지 않는다. / Preserve calculated periods, metric and filters on drill-down. Keep dates intact, separate current/prior period rows, and use semantic paragraphs for conclusion and action.
- 핵심 그림을 일부만 보여 주면 전체/표시 개수와 전체보기 동작을 제공한다. VIF는 심각도순이며 미계산 값을 정상으로 간주하지 않는다. PNG에도 표시 범위가 남는다. / Partial figures disclose shown/total counts and provide a full view; rank VIF by severity, keep unknowns explicit, and retain coverage in PNGs.
- `/start`에서 분석할 수 있는 도구는 품질 검사·승인 단계 없이 `분석 열기` 한 번으로 연다. 확인할 점은 도구 결과의 확인 버튼가 말한다.
- 예시 데이터 결과에서는 핵심 그림과 다음 행동 뒤에 **다음 기간 결과와 비교하기 / Review this decision next period**(`ds/DecisionReviewPreview`)를 둔다. 문구: **예시 결과는 저장되지 않습니다. 내 데이터로 분석하면 결론·핵심 수치·검토일을 저장할 수 있습니다. / Sample results are not saved. Analyze your own data to save the conclusion, key figures and review date.** 조건: **저장에는 로그인이 필요합니다. 첫 리뷰 저장 1회는 무료이고 그 다음부터는 Pro입니다. 분석은 무료입니다. / Saving requires sign-in. Your first review save is free; later saves need Pro. Analysis is free.** `내 데이터로 분석하기`·`Pro 안내`를 제공하며 입력 폼은 두지 않는다(가짜 결정 금지).
- 분석이 끝난 도구의 업로드·매핑은 **한 줄 요약 + `데이터·매핑 편집` 대화상자**(`ds/MappingEditorDialog`)로 고친다. 접기·펼치기가 아니라 이름 있는 편집 화면이다(§4). 결론 카드 위에 매핑 선택상자가 보이면 안 된다.
- 결과 아래 '이어서 볼 수 있는 분석'은 지금 되는 것 3개 + `전체 분석 보기` 링크.
- 첫 화면의 읽기 순서와 설정 블록 접기는 §1.1c **결과와 행동의 틀**을 따른다(2026-11-05 공용 결과 카드로 확대).

#### 5.5.0 운영 플래너와 서비스 공통 적용 (2026-11-05)

- 예산 계획은 유지·재배분 / 증액 / 감액을 구분한다. 증액안은 현재 지출보다 줄이는 캠페인 없이, 감액안은 늘리는 캠페인 없이 같은 예측 곡선과 관측 범위 안에서 계산한다. 총예산 변경을 포함한 예상 성과는 순수 재배분 효과라고 부르지 않는다. / Separate reallocation, increases and cuts, with direction constraints and a common model baseline.
- 적용 기간·기간 총액과 캠페인별 금액을 함께 표시한다. 월은 실제 달력 일수이며, 실행 기록의 하루 환산액과 원래 기간·총액을 구분해 보관한다. 관측 지출은 확인된 예산 설정값이 아니다. / Show period and total together; preserve period context alongside daily execution equivalents.
- 일·주·월 집계는 원본 날짜 형식으로 구분한다. 주·월 합계를 일별 관측으로 복제하지 않고 불완전한 구간은 추세 계산에서 제외한다. 월별 추세의 30일 환산과 실제 월 합계는 명시적으로 구분한다. / Respect source interval grain; never fabricate daily observations from aggregates.
- 소재는 모든 항목을 선택할 수 있고, 우선 표시 이유·실제 성과 합산 기간·파일 첫 관측일을 구별한다. 성과 비중 변화는 예산을 더 배정한 효과가 아니다. 기존 소재의 성과 비중·단가, 새로 성과가 있는 소재·성과가 없어진 소재의 기여를 분리하되 투입·종료의 인과 효과나 예상 개선으로 해석하지 않는다. / Keep observation and causal claims distinct, including four-part creative contributions.
- 공용 결과 수치는 바뀐 최종 값에만 짧게 전환한다. 가짜 중간 숫자, 장식용 무한 반복, 감소 모션 선호를 무시하는 움직임을 사용하지 않는다. 비분석 화면은 문서 찾기·계정 설정 등 원래 과업을 우선한다. / Animate changed final results only and respect reduced motion; preserve each non-analysis page's original task.
- 이 흐름에서 실행·검토 영역, 선택한 소재의 상세, 관측 전후 값, 스크롤 가능한 캠페인 표는 목적이 다른 하위 구획으로 허용한다. 액션 종류 제목과 선택한 캠페인의 판단은 선택 행과 구별해 강조하고, 예상 성과·전체 예상 단가에는 지표 이름을 값 옆에 붙인다. 예외는 해당 요소의 사유 있는 DOM 표식으로 한정하며 정렬·겹침·대비 검사는 유지한다. / Allow task-specific subgroups for actions, selected-creative details, observed comparisons and scrollable campaign tables. Keep labels and emphasis meaningful; scoped DOM annotations do not waive alignment, overlap or contrast checks.

#### 5.5.1 상세 XLSX 계약

공개 분석 도구의 `ResultActionCard`는 예외 없이 **상세 워크북(XLSX)** 액션을 제공한다. 이 파일은 사용자가 명시적으로 다운로드할 때 브라우저에서만 생성하며, 원본 행을 서버·분석 이벤트·로컬 저장소로 우회 전송하거나 보존하지 않는다.

| 시트 | 계약 |
|---|---|
| `00_README` | 읽는 순서·계산 구분·재계산 경계·개인정보 안내 |
| `01_SUMMARY` | 화면과 같은 결론·핵심 수치·근거·다음 확인 |
| `02_RAW_DATA` | 업로드한 원본 전체. 문자열은 수식으로 승격하지 않는다 |
| `03_MAPPING` | 원본 열→표준 필드와 실제 분석 사용 여부 |
| `04_SCOPE` | 기간·채널·국가 등 결과 필터 |
| `05_CALCULATIONS` | 원본 완전성 검사와 추가 계산 시트 연결 수식 |
| `06_ENGINE_OUTPUT` | 브라우저 분석 엔진이 만든 화면 수치의 명시적 경계 |
| `07_RESULTS` | 엔진 출력 또는 계산 입력을 참조하는 살아 있는 결과 수식 |
| `08_METHOD_LIMITS` | 방법·가정·버전·통계 한계·수식 경계 |

계산 구분은 둘뿐이다.

- **전처리 이후 수식 재계산**: 매핑·필터·그룹 목록은 브라우저 분석 시점의 스냅샷이고, 그 이후 계산은 워크북 수식으로 재현한다. 원본 시트만 수정하면 자동 재매핑되지 않는다.
- **엔진 출력 + 살아 있는 후속 수식**: MMM·AR(1)·회귀·시계열 등 복잡한 적합은 `ENGINE_OUTPUT`에 명시하고, 이후 비율·차이·표·차트용 값은 수식으로 연결한다. 원본 변경만으로 모델이 재학습된다고 말하지 않는다. 변경 데이터는 사이트에서 다시 분석해 새 워크북을 받아야 한다.

직접 Google Sheets 파일을 생성하는 OAuth/API 연동과 원본 변경만으로 MMM을 재학습하는 VBA·매크로 워크북은 이 계약의 범위가 아니다. 내려받은 XLSX는 Excel에서 열거나 Google Sheets로 가져올 수 있다.

### 5.5a 분석 설정 입력창 — 레시피 (2026-09-30, 5-21·5-22)

설계 `docs/result-autonomy-spec.md`. 유저 데이터에 도구를 맞추는 공용 부품(`ds/RecipeCommandInput`).
- 입력창에 치면 단어 사전 후보가 아래에 뜨고, 고르면 칩으로 남아 바로 적용된다. 칩을 누르면 빠진다. **자유 문장은 해석하지 않는다**(LLM·외부 API 없음, 데이터가 기기 밖으로 나가지 않는다 — F-04 불변).
- 단어는 입력 범위와 표시만 바꾼다. 엔진 숫자를 고치거나 판정을 바꾸는 단어는 없다. 쓸 수 없는 단어는 숨기지 않고 흐리게 + 필요한 컬럼(`필요: …` / `Needs: …`).
- "분석"과 "보기"를 라벨로 가른다: `Meta만 분석`(해당 행만 다시 계산 — 숫자가 바뀐다) / `Meta만 보기`(계산은 전체, 표에서만 가림). 보기 설정으로 가린 행이 있으면 표 아래에 `보기 설정으로 N개 행을 가렸습니다. 합계(Σ)는 가린 행까지 포함한 값입니다. / N row(s) hidden by view settings. The Σ check still includes them.`
- 대소문자·앞뒤 공백만 다른 값은 같은 값으로 합치고(대표 = 가장 많이 나온 표기) 합친 사실을 입력창 아래에 알린다. `대소문자 구분하기 / Keep case differences`로 되돌린다.
- 결론의 근거(첫 분해표·항등식 확인)는 숨기기 단어 자체가 없다.
- 다운로드 한계 문구는 기본 포함. `한계 문구 빼고 받기`를 고르면 Word·XLSX의 분석 한계 자리에 `작성자가 분석 한계 N건을 제외했습니다. / The author excluded N analysis limitation(s) from this file.` 한 줄만 남는다. 보고서 공통 고지(관측 차이 ≠ 인과)는 이 선택과 무관하게 남는다.
- **자리와 조작**(2026-09-30 사용자 승인): 입력창은 공용 필터와 같은 상태를 사용하되 모든 필터를 중복 펼치지 않는다. 대상 필터는 필요할 때 열고, 선택한 대상은 칩으로 남긴다. 5-21 분석 기간·비교 기간은 각각 날짜 자체가 편집 버튼이며, 5-22는 분석 기간만 제공한다. 날짜 입력은 적용/취소, 실제 날짜·순서 검증, 겹침·기간 길이 차이 안내를 제공한다. 수동 날짜와 기간 명령 중 마지막 명시적 조작이 적용되며 다른 조건은 보존한다. / Use one shared filter state; disclose segment filters on demand and retain selected-scope chips. Edit each displayed PVM period directly; saturation has only an analysis period. Validate dates and order, provide apply/cancel, and disclose overlap or unequal lengths. The latest explicit period operation wins without changing unrelated settings.
- **결과 화면의 시각적 구분**(2026-09-30 사용자 수정): ‘분석 대상’은 삼각형 문서 토글 대신 필터 아이콘 버튼 → 선택 패널을 사용한다. 패널의 대상 선택은 즉시 반영되며 선택 조건은 기존 칩에 남는다. PVM은 채널별 이름·총 기여·성분 막대를 하나의 카드로 구분한다(이 목적의 결과 카드 내부 채널 카드 허용). 범례는 성분 색상과 설명을 연결하고, 방향 안내는 0을 중심으로 상승/하락을 나눠 표시한다. 결론·핵심 그림·상세 표를 반복하는 추가 변동 근거는 제거하고, 인과 해석 한계는 그림 옆에 유지한다. / Use a filter button and selection panel, individually grouped contribution cards, a color-linked legend and a zero-centered direction guide. Remove duplicated variance summaries; retain the causal limitation beside the figure.
- **다음 검토 안내 구조**: ‘내 데이터 분석 → 판단 저장 → 다음 기간 검토 / Analyze your data → Save the decision → Review next period’의 실제 사용 순서를 보여준다. 안내용이며 완료된 단계처럼 표시하지 않는다. ‘예시 결과는 저장되지 않습니다 / Sample results are not saved’와 로그인·Pro 조건을 행동 영역에 붙인다. 저장 단계에는 결론·핵심 수치·검토일을 명시한다. 이 안내 구획은 결과와 구분되는 배경을 허용한다.
- **단계별 단가 설명**(2026-09-30 사용자 수정): 노출 단가·노출→클릭·클릭→설치·설치→가입 중 현재 지표와 데이터로 식별 가능한 집계 비율을 보여준다. 각 단계는 직전/최근 값, 상대 변화율, CPI/CPA 변화에 대한 통화 기여를 함께 표시한다. 기여는 곱셈 항등식의 모든 단계 교체 순서에서 한계 차이를 평균한 값(Shapley)이다. 원래 PVM 채널별 Mix·Rate 분해와는 별도의 전체 집계 분해이며 합계는 같은 단가 변화에 일치한다. 누락·불완전·0인 중간 집계는 구간을 합치고 분리 불가를 알린다. 같은 기간 집계 비율을 동일 사용자의 퍼널 전환율로 부르지 않으며 인과 원인·교정 성공을 단정하지 않는다. / Show available aggregate funnel stages, previous/current rates, relative changes, and order-averaged monetary contributions. Identify merged steps, preserve the unit-cost identity, and disclose aggregate rather than tracked-cohort rates and non-causal interpretation.
- **결과 하단**(5-21·5-22): 공유·보고서 추가는 같은 기준선의 보조 버튼 행이다. 하단은 연결 계약에서 파생한 다음 분석 최대 2개를 기본 노출한다. 분석 방법·FAQ·관련 링크는 명확한 버튼으로 여는 읽기 창에서 접근하며, 프로젝트 연결과 다른 분석 찾기는 보조 행동으로 제공한다. 중복 추천·전체 여정을 기본 화면에 다시 나열하지 않는다. / Align result utilities in one row. Show at most two next analyses; keep methods, FAQ and resources in an accessible reading dialog, with secondary project and analysis discovery actions.
- **기존 분석의 밀도 유지**: 예시 화면을 복사하지 않는다. 기존 핵심 그림·성과 변화·계층별 분해표·포화도 지도·응답곡선과 해석은 유지하고 중복 제목·설정·설명의 위치와 정렬을 정리한다. 표의 열 편집은 추가하지 않는다. 결과 바로 옆에 필요한 조작을 두며, 날짜·버튼은 44px 이상 클릭 영역을 갖고 편집 중 적용 행동만 주로 강조한다. / Preserve existing evidence, charts, tables and interpretation; use the mockup's interaction principles rather than copying its reduced content. Do not add column editing. Keep relevant controls nearby and date targets at least 44px high.
- **분석 화면의 구획**(2026-11-09 사용자 결정, 2026-09-30 흰 면 규칙 대체): 페이지는 따뜻한 종이(`--paper`), 주요 분석·검증·저장·다음 행동 구역은 흰 상자가 아니라 투명 바탕 + 위쪽 머리카락 선의 열린 구획이다. 결론 카드는 잉크색 윗선, KPI 줄은 세로 구분선. 제목·설명·차트·행동은 같은 구획에 묶는다. 채널 비교·분석 찾기 카드처럼 소속을 전달하는 내부 그룹은 허용한다. 상단 띠는 잉크색, 사이드바 메뉴는 글자만(아이콘 없음), 홈 히어로에 장식 곡면 없음. / Pages sit on warm paper; major sections are open, transparent regions opened by a hairline rule instead of white cards. The conclusion has an ink top rule; KPI rows are divided by vertical hairlines. The top band is ink, sidebar menus are text-only and the home hero has no decorative artwork.
- **5-22 평균·한계 비교의 읽기 기준**: 평균·한계 값은 각각 점 바로 아래 표시하며 근접 시 라벨만 다른 줄로 배치한다. 각 카드의 두 값에 맞춘 0 시작 X축 범위와 하단 눈금을 모바일에서도 유지한다. 카드마다 범위가 다름을 명시하고, 대상 간 비교는 선 길이가 아닌 실제 수치·포화지수로 한다. 평균은 채운 회색 점, 한계는 파란 빈 원으로 범례·그림·값의 의미를 일치시킨다. 판정 색은 상태에 사용하고 점의 종류를 바꾸지 않는다. / Label each average and marginal marker directly below it, staggering nearby labels without moving data points. Use a zero-based bottom axis fitted to each pair, including on mobile. Disclose that ranges differ between cards; compare entities using values and saturation indices, not line lengths. Keep filled gray average and hollow blue marginal markers consistent with the legend; status color stays separate.
- **5-22 관측 효율 지도**: 비용 축은 실제 금액의 선형 눈금이며 값 범위에 맞는 간격·자릿수를 사용한다. 비용 중앙값과 가중 효율 기준은 실제 위치의 점선으로 구분하고 정확한 기준값을 함께 표시한다. 사분면 설명은 플롯 밖에 배치해 축 라벨과 겹치지 않는다. / Use a linear cost axis with readable tick spacing and precision. Dashed references retain the actual median cost and blended efficiency, with explicit values. Keep quadrant captions outside the plot and tick labels.
- **5-3 예산 배분 작업 흐름**: 성과 지표는 예산·목표 입력에서 한 번 선택한다. 날짜 자체에서 곡선 적합에 사용할 분석 기간을 편집하고 최근 N일 기준은 그 기간 내 현재 지출·KPI의 일평균에 사용한다. 배분 대상은 버튼과 명명된 선택 패널에서 검토·적용하며 기존 국가 단일 제약과 곡선 검증 경로를 유지한다. 계획 입력 → 현재·변경안 → 효율·추세선 산점도 → 상세 배분 → 비중·시나리오·응답곡선 → 기간/모형 검증 순서로 흰색 콘텐츠 면 안에 정렬한다. 계산식은 명명된 대화상자에서, 다음 분석은 연결 계약에 따른 소수 후보로 제공한다. 핵심 예산 비교는 대상별로 현재·변경 금액과 직접 라벨 막대, 증액/감액 상태, 하루 변화액을 묶는다. 금액 비교를 위한 공통 축척을 고지하며 0은 길이 0으로 표현한다. 순지출 차이의 절댓값은 ‘총지출 변화’로 표시하며 채널 간 이동액으로 부르지 않는다. / Select the objective once beside budget/target inputs. Edit the analysis dates directly; fit curves over that period and use the recent-day window for the current daily-average spend and KPI. Apply scope through a named panel, preserving the single-country rule and curve verification path. Order content as planning input, current/plan comparison, efficiency/trend scatterplot, detailed allocation, shares/scenarios/response, then period/model checks. Use distinct content surfaces, a named formula dialog, and a small set of contract-derived next analyses. Group current/plan amounts, directly labeled bars, increase/decrease status, and daily change by entity. State the shared currency scale and render zero with zero length. Label the absolute net spend difference as total spend change, not money moved between channels.
- **5-3 효율·비중 비교**: 대상별 현재·예상 CPI/CPA/ROAS와 상대 개선/악화율을 배분 금액 옆에 표시한다. 도구의 현재 기준은 관측 실적이며 어시스턴트의 모형 기준은 별도로 명시한다. 채널 비중은 명시적 채널 필드로 합치고 현재·계획 각각의 총액을 분모로 사용한다. / Show current/projected efficiency and relative improvement or deterioration beside each allocation. Distinguish the tool’s observed baseline from the assistant’s modeled baseline. Roll up shares by explicit channel identity, with separate totals for current and planned allocations.
- **5-3 산점도 기본 보기**: 배분안 다음에 효율·추세선 분석을 놓고 국가·채널별을 기본으로 한다. OS를 합친 일별 비용/성과를 먼저 합산한 뒤 단가를 계산하며 보기 단위 변경은 실제 배분 단위·금액을 바꾸지 않는다. / Place the efficiency/trend scatterplot after the allocation result, defaulting to country/channel. Aggregate daily spend and outcomes across OS before computing unit cost. Chart grouping does not change allocation units or amounts.
- **5-3 산점도 국가 선택**: 차트의 전체·국가별 버튼은 해당 국가의 표시 대상을 함께 켜고 끈다. 개별 채널을 일부 선택하면 국가/전체 버튼도 일부 선택 상태와 개수를 표시한다. 국가는 CSV 필드에서 파생하고 차트 선택은 배분 범위나 금액을 바꾸지 않는다. 전체 해제는 빈 선택 안내로 표시한다. / All/country buttons toggle their chart targets together. Partial channel selections propagate to the country/all buttons and counts. Derive countries from CSV fields; chart selection does not alter allocation scope or amounts. Show an empty-selection message when all are off.
- **5-3 설정 레시피**: 날짜·계획 기준·예산·최근 일수·분석 대상·모형·차트 선택·표 묶기·보기/다운로드 옵션은 레시피 단계에서 복원한다. 구 프로젝트 입력은 첫 진입·재적용 때 단계로 이관하며 검증 승인·계산 결과는 복원하지 않는다. 예산·목표액·날짜·대상 이름은 기기 저장에만 남기고 계정 설정은 공용 옵션만 동기화한다. 계정 설정 적용은 현재 기기 전용 값을 유지한다. 별도 입력창은 기존 조건을 중복 나열하지 않고 보조 차트 숨기기·다운로드 설정과 이름 저장을 제공한다. 결론·배분표·계산 근거는 숨길 수 없다. / Restore planning, model, scope and presentation settings from recipe steps. Migrate legacy project inputs, never verification approvals or computed results. Keep monetary inputs, dates and entity names on-device; named account setups sync public options and preserve current device-only values on apply. Existing direct controls retain ownership; the command bar offers supplementary chart visibility, export options and named saving. Conclusion, allocation table and calculation evidence are locked.
- **5-2 주간 비교·설정**: 주간 결론과 스코어카드는 같은 분석·비교 날짜를 사용한다. 기본값은 최근 N개 관측일이며 직접 지정한 두 기간의 합계는 기간 길이로 보정하지 않는다. 겹침·길이 차이·관측일 수를 표시하고 한쪽 데이터가 없으면 비교를 보류한다. 시각화 KPI와 추이는 ‘차트 데이터 기간’을 따른다. 계정 레시피는 탭·비교 관측일 수·코호트·보조 블록·출력 옵션을 저장하며 원본 값·날짜·대상 이름은 동기화하지 않는다. 기기 프로젝트는 공용 날짜·필터를 함께 보관한다. / Weekly conclusions and scorecards use the same two selected periods. Defaults use the last N observed dates; custom-period totals are not duration-normalized. Show overlap, differing lengths and observed-day counts; withhold comparisons if either side has no data. Visualization KPIs and trends use the chart data period. Account recipes save the view, observation window, cohort, supporting blocks and export options, excluding raw values, dates and entity names. Device projects also retain shared dates and filters.
- **5-3 하단 차트 국가 범위**: 비중·시나리오·응답곡선의 국가 버튼은 한 상태를 공유한다. 국가별 보기만 바꾸고 전체 배분을 다시 최적화하지 않는다. 시나리오는 전체 예산 배수별 원래 계산 결과에서 선택 국가의 비용·결과를 합산한다. 비중은 선택 국가 내 각 안의 총액이 분모다. 전체 해제는 빈 상태이며 국가·대상 이름을 내보내기에도 보존한다. / Shares, scenarios and response curves share country selection. Filter already optimized outputs without reallocating the global budget. Scenario multipliers refer to the whole plan; displayed spend/results are selected-country subtotals. Shares use each selected-country total. Preserve scope in exports and show an explicit empty selection.
- **5-3 기간별 추천 비교**: 전체 배분 대상의 관측 날짜를 겹치지 않는 전·후반으로 나눠 같은 전체 일예산·설정으로 재계산한다. 실행 전에 실제 날짜·고정 예산을, 실행 후 기간별 기준 지출·추천 일예산·증감 방향·비교 불가 사유를 제시한다. 미래 성과 검증으로 표현하지 않는다. / Split observed dates into disjoint chronological halves and rerun the full allocation scope with the same daily budget/settings. Show dates and fixed budget before execution, then baseline/recommended spend, direction and unavailable reasons. This is not a future-performance validation.
- **5-3 응답곡선 진단**: 관측 범위 밖 연결선으로 포화 시작이나 최적 예산을 추론하지 않는다. 관측 첫 구간부터 한계비용 기준을 초과하면 시작 지출액을 식별할 수 없다고 표시한다. ‘효율 최적’ 대신 최대 한계효율 대비 50% 지점임을 명시한다. / Do not infer saturation onset or an optimal budget from extrapolated segments. If the marginal-cost threshold is exceeded at the beginning of the observed range, state that the crossing spend is unidentified. Label the 50%-of-peak marginal-efficiency marker literally, not as an optimum.
- **5-22 결과 흐름**: 데이터 출처·매핑은 한 곳에서 관리하고, 설정 헤더는 결과를 가리지 않도록 고정하지 않는다. 결론 → 평균·한계효율 비교 → 상세 순위·선택 대상 곡선 → 관측 효율 지도 → 기간 검증 순서로 제공한다. 평균은 현재 관측 성과, 한계는 추가 지출에 대한 모델 참고값이며 지도의 검토 순서를 증액 보장으로 표현하지 않는다. 채널별 평균·한계 카드는 개별 범위와 명시된 눈금을 사용하고, 기간 검증 조건은 실행 버튼 옆에 배치한다. / Keep one data/mapping entry and a non-sticky setup header. Show conclusion, average/marginal comparison, ranking and selected curve, observed-efficiency map, then period validation. Separate observed averages from modeled marginal references; neither guarantees improvement. Group average/marginal pairs with labeled individual scales and place validation requirements beside its action.

- **다운로드 설정**(2026-09-30 사용자 결정 C, 설정을 넘긴 도구만 — 지금은 5-21): 입력창 단어로 고른다.
  - PNG 머리글 `PNG에 제목·기간·출처 넣기`(기본: 제목·분석/비교 기간·`데이터: 파일명`·growthoptplaybook.com) / `PNG에 제목만 넣기` / `PNG에 머리글 넣지 않기`. **예시 데이터·판단 보류 줄은 어느 경우에도 남는다.**
  - `보고서에서 {핵심 수치·근거·다음 행동·그림·계산 표} 빼기`. 결론·분석 범위·방법은 뺄 수 없다. 계산 표는 Word에서만 빠지고 Excel 워크북(원본·계산식 근거)에는 남는다.
  - `파일 이름: 도구_기간` / `프로젝트_도구_기간` / `날짜_도구`. 기간은 결과가 실제로 쓴 기간(비교 시작~분석 끝)이며 모르면 그 칸을 뺀다(다운로드 날짜로 대신하지 않는다). 기본은 기존 이름.
  - 다운로드 이용권 게이트(F-01)는 그대로다.
- 매핑이 함께 필요한 단어(`채널별 — '매체'를 채널로 지정`)는 고르면 기존 매핑 스토어에 매핑을 쓰고 축을 적용한다. 레시피에는 매핑을 저장하지 않는다.
- 공용 필터의 마지막 선택값까지 제외하는 명령은 기존 범위를 유지하고 `분석할 값이 남지 않아 적용하지 않았습니다. 필터에서 다른 값을 선택해 주세요. / Not applied because no values would remain. Select another value in the filter.`를 화면과 접근성 상태로 알린다. 성공 안내는 하지 않는다.
- 저장: 칩 목록은 도구 입력으로 저장되어(Pro 저장한 분석·프로젝트) 다음 CSV에 다시 적용된다. 필요한 컬럼이 빠진 칩은 남기되 `적용 안 됨: 필요한 컬럼이 없음`을 보인다.
- **이름 붙여 계정에 저장**(2026-09-30 사용자 결정 "이름 붙여 저장"): 입력창 `이 설정 저장 / Save this setup` → 이름 입력 → 계정(`/api/account/recipes`, `gop_account_recipes`)에 도구·이름·단어 목록만 저장. 어느 기기에서든 입력창에 이름을 치면 `저장한 설정 · 이름 / Saved setup · name`이 맨 위에 뜨고 고르면 칩 목록이 바뀐다. 데이터 값이 든 칩은 빼고 보내며 뺀 개수를 알린다(서버도 값 단계를 거절). 저장·변경은 유효 Pro, 만료 후 열람·내보내기·삭제 유지(매핑과 같은 규칙). 계정당 100개. 관리는 마이페이지 `내 분석 설정 / My analysis setups`. 로그인 전·Pro 아님은 저장 대신 로그인·Pro 안내.

- **5-22 증액 여력 진단**: 날짜·비용·설치/액션과 채널·캠페인·OS·국가 중 한 축이면 시작한다. 이후 매핑된 축 또는 원본 범주 컬럼으로 단축 분석한다. 입력창 예시는 `예: OS별, 포화만 보기, Meta만 분석 / e.g. By OS, Show saturated only, Analyze Meta only`. 주간 비교 단어는 제공하지 않는다.
  - `포화만 보기 / Show saturated only`, `증액 여유만 보기 / Show headroom only`는 선택 지표의 엔진 판정을 기준으로 순위표만 거른다. `보기 설정으로 순위표 N개 행을 가렸습니다. 요약·그림·다운로드 계산 표는 전체 분석 결과입니다. / N ranking row(s) hidden by view settings. Summary, charts and downloaded calculation tables retain the full analysis.`를 표시한다.
  - 숨길 수 있는 것은 증액·감액 지도와 응답곡선. 요약·평균/한계효율 근거·순위표·판정 보류 사유는 유지한다. 보기·지표·다운로드 설정은 곡선을 재적합하지 않는다.
  - 계정 저장 및 다운로드 설정은 공용 B/C를 쓴다. 판정 보류 사유는 파일의 방법에 남겨 한계 문구를 제외해도 지워지지 않는다. PNG와 파일 이름의 기간은 실제 적합에 쓴 관측 날짜이며 모르면 비운다.

- **5-2 Pro 화면 편집**(2026-09-30 사용자 승인): 기본 분석·공통 기간/대상·각 탭의 분석 설정은 무료다. 9개 탭의 구역 순서/폭/차트 높이/숨김, 개별 대상·기간, 사용자 차트 추가/복제/표현 편집, 이름 붙인 보드 저장은 Pro에 속한다. 편집은 미리보기이며 저장·취소·되돌리기를 제공한다. 만료 시 저장된 구성은 열람하고 기본 배치로 볼 수 있으며 변경은 저장하지 못한다. / Basic analysis, shared filters and analytical controls remain free. Pro enables block layout, individual scope, custom charts and named boards across all nine tabs, with preview, save, cancel and undo; expired layouts stay readable.
- **보드 전달·통합 보고서**(2026-09-30 후속 승인): 보드 계정 동기화와 팀 전달은 배치·차트 종류·표준 지표만 담는 별도 템플릿을 쓴다. 실제 대상값·고정 날짜·사용자 차트 제목·사용자 수식·원본 행·결과는 제외하며 수신 기기의 공통 필터로 적용한다. 계정 저장·적용 및 파일 가져오기는 Pro, 만료 후 계정 목록 열람·삭제는 유지한다. 팀 공유는 설정 파일의 복사본 전달이며 자동 발송이나 실시간 공동 편집이 아니다. 현재 탭의 표시 구역·차트·표·실제 범위는 사용자 행동으로 기기 내 통합 보고서에 담고 다른 도구의 결과와 함께 Word/Excel·브라우저 인쇄로 출력한다. / Portable board templates contain layout, chart types and standard metrics only, excluding scope values, fixed dates, custom titles/formulas, source rows and results. Recipients apply their own shared scope. Pro enables account save/apply and file import; expired accounts retain list/delete access. Team sharing transfers a file copy, without automatic delivery or live collaboration. Users can collect the current tab’s displayed blocks, charts, tables and scope into a local report alongside other tool results for Word/Excel or browser printing.
- **구역의 범위와 저장**: 대상은 공통 필터와 교집합, 개별 기간은 공통 날짜 대신 명시한 기간을 사용한다. 충돌·빈 기간은 데이터 없음으로 표시한다. 특수 분석 차트는 분모·기준선·진단 의미를 유지하고, 일반 차트는 호환되는 형태·색·범례·값 표시를 편집한다. 기존 전문 분석은 구역 단위로 조건을 적용하며 한 구역 안의 관련 그림들은 같은 범위를 따른다. 보드·필터의 실제 값은 기기와 로컬 프로젝트 설정에만 저장하며 계정 레시피 API에는 보내지 않는다. 개별 PNG에는 해당 구역의 실제 날짜·대상을 기록한다. / Scope dimensions intersect shared filters; explicit dates override shared dates. Empty intersections are never interpreted as all data. Specialized analytical blocks retain their original semantics; related plots within a block share its scope. Boards and actual filter values remain on-device and in local project settings, outside account recipe APIs. PNG metadata records the block's actual scope.

### 5.6 차트·표 계약

동일 예산 조정안의 요약은 예산과 모형 예상 성과를 각각 라벨·값·비교 설명으로 묶는다. 이 두 비교 구획만 운영 계획 면 안에서 내부 면으로 허용한다. 두 구획이 나란히 놓일 때 세 행의 기준선을 공유하고, 좁으면 전체 구획을 세로로 배치한다. 예산의 비교 설명은 `유지안·조정안 동일` / `Same for both plans`, 성과의 변화율은 `유지안 대비` / `vs. keep plan`을 붙여 기준을 밝힌다. / The same-budget summary groups budget and modeled outcomes into label, value and comparison context. These two distinct comparison groups may form inner surfaces within the operating plan. Side-by-side groups share row alignment; narrow layouts stack complete groups. Comparison text states the common budget and the keep-plan reference for the modeled change.

2026-10-12 승인: 모든 페이지의 차트·표는 기존 사이트의 파랑·회색을 공통으로 사용한다. 주요 데이터/조정안은 파랑, 직전/현재 비교는 회색, 캠페인 분류는 고정된 파란 계열이다. 개선·악화·주의는 기존 success/danger/warning 의미 토큰을 유지한다. 축·범례·툴팁은 사이트 sans를 공유하고, 차트 종류별 막대·선·라벨 표현은 구분한다. 표는 수치·헤더 정렬과 행 간격을 공유한다. PNG는 제목 옆 작은 보조 버튼으로 표시하고 전용 행이나 고정 높이로 다른 요소를 밀어내지 않는다(2026-10-13 사용자 수정). 구매 조건은 버튼의 접근 가능한 설명과 마우스·키보드 도움말, 실제 다운로드 권한 안내에서 확인한다. 계산·축 범위·관측점·구간 의미·사용자가 저장한 차트 표현은 보존한다. / Approved on 2026-10-12: charts and tables across pages share the site's blue/gray palette. Primary data and proposals are blue; prior/current comparisons are gray; categories use consistent blue-family colors. Existing success/danger/warning semantics remain. Axes, legends and tooltips use the site sans, with chart-specific marks and labels. Tables share numeric/header alignment and row spacing. Following the user's 2026-10-13 correction, PNG is a compact action beside the title, without a reserved row or fixed-height spacer. Purchase conditions remain in the accessible description, hover/focus help and the download gate. Preserve calculations, axis domains, observed coordinates, interval semantics and saved custom chart choices.

PNG 버튼의 표시 문구는 `PNG`, 접근 가능한 이름은 `PNG 받기` / `Download PNG`다. 실제 다운로드는 기존 구매 이용권 조건을 유지한다. 운영 플래너의 추세 설명은 `전체 이력의 일별 실측` / `Daily observations across the uploaded history`다. / Keep the existing purchased-pass eligibility and distinguish observations from modeled budget outcomes in the planner.

| 대상 | 규칙 |
|---|---|
| 차트 제목 | '무엇을 보여주는가'가 아니라 **'무슨 판단에 답하는가'** |
| 축 레이블 | 직교 좌표 차트는 x·y 모두 축 제목을 갖고 **단위를 함께** 적는다(KO/EN). 눈금만 있으면 `0~9`가 무엇인지 알 수 없다 |
| 텍스트 대체 | 핵심 결론·수치·비교 대상을 차트 **밖** 본문·표에서도 확인 가능 |
| 범례 조작 | 범례 필터링이 가능하면 키보드·스크린리더로도 같은 조작 가능 |
| 색상 외 구분 | 선 스타일·마커·직접 레이블·표 병행 |
| 불확실성 | 예측·추정에는 구간과 **그 의미를 텍스트로** |
| 표 구조 | 실제 데이터는 `<table>`/`<th>`, 숫자 우측 정렬, 단위 명시 |
| 다운로드 정합 | 화면·다운로드·인쇄의 결론·필터·기간·단위가 일치 |

### 5.7 문구의 역할

모든 문장은 아래 넷 중 하나여야 한다. 어느 것도 아니면 삭제하거나 상세로 보낸다.

| 역할 | 예시 |
|---|---|
| 상태·결론 | "지난 7일 CPA는 전주 대비 12% 높아졌습니다." |
| 다음 행동 | "증액 전 이 채널의 한계 CPA를 먼저 확인하세요." |
| 오해 방지 | "이 결과는 관측 데이터 기반이며 인과를 확정하지 않습니다." |
| 오류 해결 | "날짜 컬럼이 두 개입니다. 기준 날짜를 선택하세요." |

| 피할 문구 | 승인 문구 |
|---|---|
| "모형이 불안정합니다." | "채널 지출이 함께 움직여 채널별 기여를 나누기 어렵습니다." |
| "p-value가 유의하지 않습니다." | "현재 표본만으로 차이가 있다고 판단하기 어렵습니다." |
| "업로드 실패" | "파일은 읽었지만 날짜 컬럼을 찾지 못했습니다. 기준 날짜 열을 선택해 주세요." |
| "데이터 없음" | "이 분석에는 날짜·비용·전환 열이 필요합니다. 현재 파일에는 전환 열이 없습니다." |

---

### 프로젝트 성과 알림 / Project performance alerts

- 운영 플래너에서 문장형 조건을 만들고 내 프로젝트에서 여러 조건을 관리한다. 효율 CSV의 전체 또는 한 채널, CPR(비용 합계÷선택한 설치/가입 합계) 또는 선택한 숫자 컬럼의 합계/행 평균을 지원한다. 최근 3·7·14·28일을 바로 앞의 같은 길이 기간 또는 고정 목표와 비교한다. 상대 변화율은 기준값이 양수일 때만 계산한다. / Create sentence-based conditions in Operations Planner and manage multiple conditions in My projects. Efficiency CSV rules cover all rows or one channel, CPR (total cost divided by selected installs/actions), or a numeric column total/row average. Compare the latest 3/7/14/28 days with the adjacent equal-length period or a fixed target. Relative changes require a positive reference.
- 로그인·유효 Pro·기기 저장을 켠 프로젝트가 저장 조건이다. 이 기기의 브라우저(IndexedDB)에 프로젝트별로 저장되며, 다른 기기·브라우저와 자동 동기화되지 않는다. 조건 최대 20개, 조건별 일별 집계 최대 366일을 보관하며 프로젝트 백업·삭제·90일 미사용 정리 계약을 따른다. / Saving requires sign-in, active Pro, and a project with device storage enabled. Conditions are stored per project in this browser’s IndexedDB and do not automatically sync across devices or browsers. Keep up to 20 rules and 366 daily aggregates per rule; project backup, deletion and 90-day inactivity cleanup apply.
- 실제 효율 CSV의 매핑을 확인하고 분석할 때 현재 프로젝트의 활성 조건을 검사한다. 데모는 미리보기만 가능하다. 공용 화면 필터와 별개로 조건에 명시한 채널 및 업로드 전체 행을 사용한다. 일별 집계 이력의 겹치는 업로드 기간은 최신 파일로 교체하며 빠진 날짜를 이전 값으로 메우지 않는다. 원본 CSV·컬럼·채널·집계는 서버로 보내지 않는다. / Check enabled rules in the current project after a real efficiency CSV’s mapping is confirmed for analysis. Demo supports preview only. Rules use their explicit channel scope over all uploaded rows, independently of view filters. Replace the overlapping upload interval in daily history; never fill missing dates from old values. Do not send CSV rows, columns, channel values or aggregates to a server.
- 저장한 원본 헤더 집합·역할 매핑·통화가 같아야 이력을 잇는다. 계열의 실제 동일성은 파일만으로 보장할 수 없으므로 같은 프로젝트에는 같은 데이터 계열을 업로드하도록 안내한다. 날짜 누락·주/月 집계·모호한 날짜·무효 숫자·음수·분모 0·없는 채널·기준 0은 확인 불가이며 알림 미발생과 구분한다. 기준일은 업로드의 마지막 관측일이다. / Continue history only with matching source headers, role mappings and currency. Files alone cannot establish dataset identity; instruct users to upload the same data series within a project. Missing days, weekly/monthly grain, ambiguous dates, invalid or negative values, zero denominators, absent channels and zero references are unavailable, distinct from no trigger. Anchor windows to the latest uploaded observation.
- 84일 추세를 기본으로 28·56·84일 표시, 주 단위 구획과 직전/최근 기간·기간 집계·최근 구간의 임계선을 함께 보여준다. 그래프는 실측이며 알림은 기간 집계로 판정한다. 새 CSV를 분석할 때 화면에서 확인하는 기능이며 이메일·푸시·백그라운드 감시는 제공하지 않는다. / Default to an 84-day observed trend with 28/56/84-day views, weekly divisions, prior/current windows, period aggregates and a threshold limited to the current window. Evaluate period aggregates. Checks happen on screen when a new CSV is analyzed, with no email, push or background monitoring.

## 6. 접근성 계약

준수 목표는 **WCAG 2.2 AA**. 단 Focus Appearance(AAA)는 제품 기본 규칙으로 채택한다.

### 6.1 키보드와 포커스

`outline: none`만 적용하거나 포커스 위치를 알 수 없는 미세 색 변화는 허용하지 않는다. 제품 기본값은 **2px 이상 가시 윤곽선 + 상태 대비 3:1 이상**이다.

구현은 `globals.css`의 전역 `:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px }` 하나가 소유하고, 폼 필드는 `:where(input…):focus-visible`이 `!important`로 덮는다. **개별 규칙이 이를 취소하지 않는다** — `outline: none|0`을 다시 넣으면 `app/focusVisible.test.js`가 막는다. "몇 개 남았나"를 세는 검사로는 안 잡힌다: 취소가 실제로 유효한지는 특이도와 소스 순서로 갈린다.

| 대상 | 키보드 계약 | 포커스 계약 |
|---|---|---|
| 버튼·링크 | `Tab` 도달, `Enter`/`Space` 실행 | 2px 이상 윤곽선 또는 동등 |
| 모달·드로어 | 열릴 때 첫 유효 요소 포커스, `Tab` 순환, `Escape` 닫기 | 닫으면 **호출 요소로 복귀** |
| 탭 | ←/→·`Home`·`End`, 선택 상태↔패널 동기화 | `tablist`의 **직접 자식** `tab`, `tabpanel`의 `aria-labelledby` |
| 라디오형 pill·세그먼트 | 화살표·`Home`·`End`로 한 항목 선택 | `radiogroup`·`radio`·`aria-checked` 일치, roving tabindex |
| 콤보박스·⌘K | 화살표 이동, `Enter` 실행, `Escape` 닫기 | `combobox`/`listbox`/`option`/`aria-activedescendant` |
| 파일 업로드 | 드래그앤드롭 **외에** 클릭·`Enter`·`Space` | 드롭존 역할·상태·제한을 텍스트로 |
| 차트 범례·필터 | hover 전용 금지 | 키보드 조작 결과가 텍스트로도 반영 |

고정 헤더·푸터·모달은 포커스된 요소를 가리면 안 된다(WCAG 2.2 Focus Not Obscured).

### 6.2 대비·색상·테마

색은 의미를 **보조**할 수 있지만 단독으로 상태를 전달하지 않는다. 모든 상태는 라벨·아이콘·패턴·위치 중 하나 이상을 병행하고 **라이트/다크 각각 검증**한다.

첫 방문은 OS 설정과 관계없이 다크 모드로 연다. 이 기기에 저장된 라이트·다크 선택은 그대로 복원하며, 첫 페인트·헤더·차트·모바일 브라우저 색을 같은 테마로 맞춘다. / First visits use dark mode regardless of the OS preference. Restore an explicit light or dark choice saved on this device, keeping the initial paint, header, charts and mobile browser color in sync.

| 요소 | 기준 |
|---|---|
| 본문·라벨 | 4.5:1 이상. 안내·오류·필수 라벨·버튼 문구에 `muted` 금지 |
| 큰 텍스트 | 3:1 이상 |
| 비텍스트 UI | 선택됨·오류·경고·포커스·차트 시리즈가 색만으로 구분되지 않게 |
| 포커스 표시 | 상태 변화 3:1 이상, glow 단독 금지 |
| `--primary` 배경 위 글자 | **`--on-primary` 고정**(`app/buttonContrast.test.js`가 강제) |
| 차트 색 | `CHART_THEME` getter만. canvas는 `var()`를 못 읽는다 |

### 6.3 의미 구조와 스크린리더

| 상황 | 승인 | 금지 |
|---|---|---|
| 페이지 이동 | `<a>` | `div onClick` 라우팅 |
| 동작 실행 | `<button type="button">` | 클릭 가능한 아이콘·텍스트만 |
| 입력 | `<label>` 연결 | placeholder만 라벨로 |
| 현재 위치 | `aria-current="page"` | 색만으로 활성 표시 |
| 알림 | `role="status"`/`aria-live` | 화면에만 잠깐 뜨는 toast |
| 오류 | 입력과 연결된 원인·수정 방법 | "오류 발생"만 |
| 도움말 | 버튼으로 열리는 설명 또는 inline | **`title` 단독** |
| 장식 아이콘 | `aria-hidden="true"` | 의미 없는 기호 낭독 |
| 차트 | 결론·수치·표 텍스트 대체 | hover만으로 핵심 정보 |

**`title` 단독은 어포던스가 아니다.** 터치·키보드에서 발견 불가하고 보조기술 전달이 일관되지 않는다. 약어·지표 정의·범례·파일명·히트맵 셀처럼 **판단에 필요한 정보**는 inline 설명 또는 포커스 가능한 `ⓘ` 버튼으로 제공한다.

### 6.4 터치·드래그·모바일

기본 타깃은 **44×44 CSS px**(WCAG 2.2 AA의 24px보다 보수적인 제품 기준).

| 대상 | 기준 |
|---|---|
| 아이콘 전용 버튼 | 44×44 hit area + `aria-label` |
| 드래그앤드롭 | 클릭 선택 + 키보드 실행 **필수 병행** |
| 재정렬·슬라이더 | 단일 포인터·키보드로 같은 결과 도달 |
| 하단 고정 CTA | 포커스·결과·오류 메시지를 가리지 않음 |

### 6.5 반응형·테마 검증 기준

| 환경 | 반드시 완료할 과업 |
|---|---|
| 320px | 파일 선택·오류 수정·분석 시작·결론 확인 |
| 768px | 필터·탭·표·모달·차트 조작, 2열 전환 시 포커스 순서 보존 |
| 1440px | 중복 sticky KPI·사이드 레일 경쟁 없음 |
| 라이트/다크 | 본문·라벨·상태·차트·포커스 대비 각각 |
| 200% 확대 | 홈·업로드·도구 결과·모달에서 겹침·조작 불가 없음 |
| 키보드 전용 | skip link·Tab 순서·Escape·focus return |
| 스크린리더 | 제목·랜드마크·상태·오류·차트 대체 정보 |

---

## 7. 컴포넌트 계약

### 예산 소진 플래너 (2026-10-08)

- 주간 자료는 주 시작 날짜의 7일 합계를 일평균으로 환산한다. 관측 개수는 주 단위로 유지하고 겹치는 주·선택 기간의 일부만 포함된 주를 나눠 쓰지 않는다. 추출 기준일이 없으면 완료·D7 성숙 여부는 미확인이다. D7은 코호트 마지막 날+7일 종료 이후 기준일로 보수적으로 판정한다.
- 최근 효율 패턴 변화는 운영 후보이며 인과·유의성 검정이 아니다. 전체 기간·자동 후보 이후·직접 시작일 중 선택하고 실제 적합 기간을 표시한다.
- 기존 유지+증감분과 전체 재배분은 같은 목표 예산·관측 상한·저신뢰 유지 조건으로 비교한다. 제약 충돌·모델 부족·미배분은 0 성과나 정상 상태로 표시하지 않는다.
- Excel `COST_INPUT`에서 Cost를 바꾸면 현재 곡선의 계수와 안전 구간을 사용해 예측한다. 그룹별 보기끼리는 독립적이며 합산하지 않는다. 곡선 재적합·자동 예산 재배분은 사이트에서 실행한다. 관측 범위 밖은 경계 효율 연장 가정으로 표시하고, 모델 없음·잘못된 입력은 예측 공란으로 유지한다.
- 결과는 배분안·예산 비교·곡선·확인의 한 작업 영역에서 전환한다. 배분 그림·전체표·비중은 같은 결과의 대체 보기이고, 효율 관측점과 지출·성과 곡선도 한 영역에서 전환한다. 데이터·범위·방법의 확인 항목은 하나의 실제 개수로 모은다. 배분 점검과 기간 민감도는 확인 탭, 판단 저장·다음 기간 검토·공유는 분석 영역 뒤에 둔다.

### 전 구역의 디자인 판단 기준 (2026-09-27)

장식 제거만으로 전문적인 제품이 되지 않는다. 사용자가 **이해 → 비교 → 판단 → 기록**할 때 필요한 내용과 순서가 디자인을 결정한다. 홈·자료실·분석·프로젝트·계정·구독·정책·다운로드 모두 같은 의미 규칙을 따른다.

- **제목은 위치와 내용을 식별한다.** 질문은 선택이 필요한 곳에만 쓴다. 같은 질문을 제목·설명·그림에서 반복하지 않는다. 그림 제목은 짧은 명사구, 결론은 실제 관측을 말하는 한 문장이다.
- **판정은 하나다.** 결론이 설계 미확인·판단 보류이면 그림과 PNG도 보류다. 구성 비중의 증가·감소는 목표가 없으면 중립이다. 성공색은 단순한 양수 표시가 아니다. 수학 엔진의 값을 바꾸지 않는다.
- **정보 순서는 과업별로 다르다.** 홈은 시작·다시 열기, 자료는 답·본문·관련 자료, 분석은 결론·수치·핵심 그림·행동·저장·상세, 계정은 실제 상태·가능한 조작, 구독은 제공 범위·가격·조건·구매, 정책은 항목별 본문을 중심으로 한다. 모든 화면을 똑같은 카드나 단계도로 만들지 않는다.
- **문단 하나는 역할 하나다.** 결론·행동·주의·자격 조건을 긴 문장에 섞지 않는다. 의미가 바뀌면 별도 문단으로 나눈다. 시각 맞춤용 `<br>`나 문장 자동 분할로 해결하지 않는다. 제목은 균형 있게, 본문은 단어 단위로 줄바꿈하며 날짜·금액은 하나의 값으로 보존한다.
- **먼저 읽을 수 있게 한다.** 보관·공유·내보내기는 근거와 다음 행동 뒤에 둔다. 실제 실패·설계 한계·가격 조건은 접어서 감추지 않는다. 부가 설명만 상세로 내린다.
- **결과 이미지는 독립된 문서다.** 제목과 확인 가능한 분석 기간·대상·단위·판정 주의사항을 함께 담는다. 미확인 기간을 오늘 날짜로 대신하지 않는다. 화면 조작 요소는 제외하고 숫자·판정·표시 범위는 화면과 동일하게 유지한다.
- **CSV 관측 기간의 직접 선택**: 분석·비교 기간 필터는 현재 파일의 유효 분석 날짜에서 최소·최대 경계를 구하고 달력과 적용 단계에서 함께 검사한다. 범위 밖 입력은 기존 조건·결과를 바꾸지 않고 허용 범위를 알린다. 다른 필터를 좁혀도 파일 경계는 줄어들지 않는다. 멀티터치는 최초 클릭 귀속 설치와 선택한 보고서 시간대 기준이며, 원본 교체·시간대 변경 시 경계를 다시 구한다. 예측·계획·검토일과 생존 분석의 관측 종료 선언은 CSV 행을 거르는 기간 필터와 구분한다. / Direct analysis and comparison date filters use the current file's valid observation boundaries. Both calendar and apply handlers validate them; out-of-range drafts leave applied conditions and results unchanged. Other filters do not shrink file-wide bounds. Multi-touch uses earliest click-attributed installs in the selected report time zone and rebuilds bounds for a new source or time zone. Forecast, planning and review dates, and declared survival censoring dates have separate semantics.
- **시각 언어는 기존 토큰을 유지한다.** 밝은 바탕(`#f4f5f7`)·짙은 글자(`#111827`)·행동 파랑(`#2b6cb0`), 어두운 바탕(`#121212`)·밝은 글자(`#f8fafc`)·행동 파랑(`#adc6ff`). 상태색은 기존 의미 토큰만 사용한다. 본문·제목·수치는 공용 sans와 400/600/700 위계, 숫자 비교에는 tabular-nums를 쓴다. 새 팔레트·장식 모션으로 개성을 대신하지 않는다.

공용 CSS는 읽기·줄바꿈·정렬을, 공용 결과/내보내기 컴포넌트는 판정과 문맥을 책임진다. 화면별 테스트는 실제 과업과 결과의 일치를 검증한다. 특정 CSS 문자열이나 장식 개수를 통과했다고 사용성이 입증된 것으로 간주하지 않는다.

신규 화면은 공용 컴포넌트를 **먼저** 쓴다. 레거시 화면을 고칠 때도 새 계약을 별도 구현하지 않고 공용으로 이관한다. (아래는 `src/components/ds/`에 **실재하는** 컴포넌트만 적는다.)

| 기능 | 정본 | 최소 계약 |
|---|---|---|
| 모달 | `ModalDialog` / `GlobalModals` | accessible name·portal·초기 포커스·Tab trap·Escape·backdrop·focus return |
| 선택 그룹 | `PillGroup` | radiogroup/radio·roving tabindex·화살표/Home/End·44px |
| 레거시 pill | `LegacyPillGroupA11y` | **이관 전 호환용.** 신규 화면에서 `.ab-pillgroup` 직접 작성 금지 |
| 결과 카드 | `ResultActionCard` | §5.5의 4층 + 상세 |
| 상태·증거 | `AnalysisStatusBadge`·`EvidenceStatusBadge`·`EvidenceHint` | 색 외 라벨·아이콘·텍스트 |
| 도움말 | `HelpTip` | `InfoPopover` 기반 `ⓘ` — 마우스 올리기·키보드 Enter/Escape·터치로 이용. 설명을 `title`에만 두지 않는다 |
| 업로드 가이드 | `CsvGuide`·`ToolBrief`·`ToolTemplateAction` | 입력 조건·예시·템플릿·키보드 실행·오류 경로 |
| 표 | `DataTable` | thead 강제·숫자 우측·빈 상태·모바일 대체·다운로드 일치 |
| 다운로드 | `ResultActionCard` + `DownloadHub` + `lib/analysis-export/*` | 단일 드롭다운, 전 공개 도구 공통 XLSX, 원본·매핑·수식 경계·결과 정합 |
| 의미 토글 | `UiSemantics` | `aria-pressed` 등 역할을 상태와 동기화 |
| 도구 목록 | `ToolIndex`(`lib/toolIndex.js` 파생) | 새 목록을 만들지 않는다 |

### 7.1 절대 금지

| 금지 | 이유 | 대체 |
|---|---|---|
| `div`/`span` 클릭 핸들러로 버튼 | 키보드·역할·상태 누락 | 네이티브 `<button>`/`<a>` |
| `outline: none` 단독 | 포커스 위치 상실 | 일관된 `:focus-visible` |
| 색상만으로 상태 전달 | 색각·저대비 사용자가 구분 불가 | 라벨·아이콘·패턴 병행 |
| `title` 단독 도움말 | 터치·키보드·보조기술에 불완전 | `ⓘ` 버튼·팝오버·inline |
| 드래그만 가능한 업로드/재정렬 | 과업 완료 불가 | 클릭·키보드 대안 |
| 모바일 `display:none`으로 핵심 기능 제거 | 반응형이 기능 격차가 됨 | 구조 재배치·단계적 공개 |
| 중첩 고정 영역 | 포커스·결과·CTA를 가림 | 상단 sticky는 문맥·필터·탭으로 제한 |
| 근거 없는 "확실"·"정답"·"효과 없음" | 신뢰 과장 | 조건·범위·판단 보류 포함 |
| 상자 안 상자 (2026-09-24) | 위계가 흐려지고 가장자리가 어긋난다 | 바깥 상자 하나, 안쪽은 선으로 구분 |
| 세로로 쌓인 형제 상자의 좌우 가장자리 불일치 | 어디는 튀어나오고 어디는 좁아 보인다 | 같은 폭·같은 가장자리 |
| 제목 바로 위 12px 라벨(eyebrow·kicker) | 폰에서 안 읽히고 제목과 경쟁한다 | 제목 한 줄에 합치거나 제목 아래 본문으로 |
| 굵기 400·600 밖의 값 | 사이값은 구분되지 않고 위계만 흐린다. 굵은 제목(700+)은 화면마다 소리쳐 생성형 UI 티로 읽힌다(2026-11-09) | 본문 400 · 제목·라벨·버튼 600, 위계는 크기·색으로 |
| 왼쪽 굵은 색 막대 + 바탕 안내 상자 | 전형적인 생성형 UI 모양, 모든 안내가 경고처럼 보인다 | 얇은 네 변 테두리 또는 본문 글자 |
| 본문 위에 떠 있는 버튼(고정 위치) | 스크롤 위치마다 결과·CTA를 덮는다 | 헤더·본문 흐름 안에 둔다(읽기 바처럼 대상이 보이면 숨는 예외만) |
| 본문(14~16px)보다 작은 제목 | 위계가 뒤집힌다(12px 소제목이 실제로 있었다) | 글자 네 단: h1 26 · h2 20 · h3/h4 16 · 본문 14~16. 폰에서는 12·13px 단이 14px로 오른다 |
| 매핑 칸 이름을 용어로(전체 모수·세그먼트 축 선언·멤버) | 무엇을 고르라는지 모른다 | "이 파일에서 ~는 어느 열인가요?" 질문 + 선택 목록은 `추천`(값으로 판단)과 `기타(파일 순서)` 두 묶음. 설계 확인은 예/아니오로 답하는 문장, 기본값은 `아직 모름` |
| 페이지 가로 넘침 | 폰에서 화면이 좌우로 밀린다 | 표는 스크롤 래퍼, 화면낭독용 표는 `div.sr-only`로 감싼다(표는 1px 폭을 무시한다) |
| 신뢰도·방법·분석 범위·실행 정보 블록, 신뢰도 배지 | 쓸 곳이 없는 정보가 결과보다 길다 | 확인할 점이 있을 때만 결론 옆 `확인 N` 버튼(`ds/IssueMark`) — 누르면 기간·열·칸 |
| 분석 전 품질 검사·승인 단계 | 분석할 수 있는데 허들이 된다 | 바로 결과로. 확인할 점은 결과의 확인 버튼 |
| 그림 이모지(💡🧪📁🎯 등) · CSS 대문자 라벨 · 숫자 고정폭 글꼴 | 생성형 UI 티, 결과가 터미널처럼 보인다 | 상태 기호(✓ ⚠ ↗ ✕)만 허용, 대소문자 그대로, 숫자는 본문 글꼴 + tabular-nums |
| 고정된 표면의 그림자 · 장식 그라디언트 · 올라오는 hover (2026-09-24) | 모든 카드가 떠 보이고 누를 수 있는 것처럼 보인다 | 그림자는 떠 있는 층(메뉴·팝오버·대화상자)만, 바탕은 단색, hover는 색 변화만 |
| 누를 수 없는 글자에 알약 모양(바탕+둥근 모서리) | 버튼과 구분되지 않는다 | 색 글자 또는 "·"로 이은 본문. 알약은 누르는 컨트롤만 |
| 글자색에 토큰 밖 색(hex 리터럴) | 테마마다 대비가 갈리고 색이 늘어난다 | `--text-*`·`--primary`·`--danger`·`--success`·`--warning` 토큰. 차트 데이터셋만 `CHART_THEME` |
| 같은 목적지 CTA를 한 화면에 두 번 | 어느 쪽을 눌러야 하는지 고민하게 된다 | 목적지 하나에 버튼 하나(홈 샘플·진단은 각 한 곳) |
| 빈 보관함에 도구·설명을 늘어놓기 | 처음 온 사람이 할 일이 안 보인다 | 빈 `내 프로젝트`는 한 문장 + `분석 시작` 버튼 하나 |
| 이 파일로 계산하지 않은 분석을 "지금 이 파일로 되는 분석"에 세기 (2026-09-25) | 샘플에서 20개가 되는 척했지만 숫자는 1개만 나왔다 | 되는 분석 = 이 파일로 실제 계산된 것만. 나머지는 아래 묶음에 줄마다 필요한 값 한 문장(`lib/toolDataNeeds.js`) 또는 돌렸지만 판정 못 한 사유 |
| 안 되는 분석 줄에 예시 결과 문장 | 이 파일의 결과로 읽힌다 | 필요한 값 한 문장만. 컬럼 이름(전환수 (분자))이 아니라 들어 있어야 할 값("실험군·대조군별 방문자 수와 전환 수") |
| 결과 머리·결론을 배경에 흩어 두기 | 결론보다 약한 하단 안내가 먼저 보인다 | 결과 요약은 흰 면 하나: 제목·입력 요약 → 결론·핵심 수치/그림·행동 → 공통 설정. 수치는 가용 폭에 맞춰 4·2·1열로 배치하고 날짜/금액 중간 줄바꿈과 잘림을 피한다. 다음 프로젝트 안내도 같은 흰 면·보조 버튼 |
| 진행 단계가 배경에 흩어지거나 현재만 탭처럼 보임 | 작업 순서와 현재 위치를 읽기 어렵다 | 하나의 테두리 면 안에 네 단계를 구획하고 번호·이름을 모두 표시한다. 현재는 바탕·굵기로, 실제 완료만 ✓로 구분한다. 폰에서도 2×2로 이름을 유지하며 이동 가능한 리뷰에만 링크를 둔다. / Group all four named steps in one bordered surface; use a 2×2 layout on phones, and mark only known completed tasks. |
| 페이지 제목이 채운 면 가장자리에 붙음 | 제목과 바탕의 경계가 어긋나 보인다 | 공통 페이지 제목 면의 좌우 안쪽 여백은 데스크톱 24px, 폰 16px 이상으로 유지한다. / Inset shared page titles by 24px on desktop and at least 16px on phones. |
| PNG 받기·권한 안내가 제목·수치·조작을 밀어냄 | 근거보다 내보내기가 강해지고 비교 수치를 읽기 어렵다 | 제목 옆 작은 PNG 보조 버튼을 두고 12px 가로 간격을 확보한다. 조건은 접근 가능한 설명·마우스/키보드 도움말로 제공하고 PNG 전용 행·고정 높이·큰 구매 문구로 본문을 밀지 않는다. 모바일 터치 영역은 유지한다. / Use a compact PNG action beside the title with 12px horizontal spacing. Keep purchase conditions in accessible descriptions and hover/focus help, retain touch targets, and avoid reserved export rows or fixed-height spacers. |
| 분석마다 같은 막대·꺾은선으로 결과 그리기 (2026-09-25) | 무엇을 답하는 분석인지 그림에서 사라진다 | 분석별 핵심 그림: 성과 변동=직전→비중→효율→최근 다리+채널별 두 성분, 포화=평균↔한계 단가, 예산=지금↔바꾼 안, 채널 중복=VIF 기준선, 소재=상태 띠, 생존=계단 곡선+95% 띠 |

---

## 8. 품질 게이트

### 8.1 PR 전 자동 검증 (현행)

`npm run test:all` · `npm run lint`(0 errors) · `npm run build`. 관련 가드 테스트:

| 가드 | 파일 | 강제 내용 |
|---|---|---|
| 버튼 대비 | `src/app/buttonContrast.test.js` | `--on-primary` 사용·라이트/다크 대비 |
| 타이포 하한 | `src/app/typographyFloor.test.js` | 9.5px 하한 · 1차 표면 12px 하한(CSS + JSX 인라인, 스케일 토큰을 값으로 풀어 검사) |
| 크기·반경 스케일 | `src/app/typeScale.test.js`·`designTokenSingleSource.test.js` | 글자 `--fs-xs`~`--fs-3xl` 8단·모서리 `--radius-*` 5단 밖 px 금지, 토큰 중복 정의 금지, 표면 재질 위계 |
| 굵기 2단 | `src/app/fontWeightScale.test.js` | CSS·인라인 굵기는 400·600만(`@font-face` 범위 제외) |
| 렌더 디자인 규칙 | `e2e/design-rules.spec.js` | 겹침·고정 요소 가림·상자 안 상자·가장자리 불일치·제목 위 라벨·굵기·색 막대 상자·**본문보다 작은 제목·가로 넘침**을 3개 폭·정적/예시 결과 화면에서 측정, 예시 결과는 **결론 카드 위 매핑 선택상자 0개**(예외는 `data-design-exempt="규칙: 사유"`) |
| 차트 축 | `src/app/chartAxisTitle.test.js` | 직교 좌표 차트의 x·y 축 제목(예외는 `CHART_AXIS_TITLE_EXEMPT` 표식 + 사유) |
| 앱 셸 시맨틱 | `src/app/appShellSemantics.test.js` | 랜드마크·셸 구조 |
| 콘텐츠 레지스트리 | `lib/contentRegistry.test.js`·`topicClusters.test.js`·`aeoAnswer.test.js` | 블로그 6곳 배선 |
| 라우트 SEO | `routeSeo.test.js`·`toolOg.test.js`·`redirects.test.js` | 파생 커버리지 |
| 브랜드 사실 | `lib/compareContent.test.js` | 사실·한계 KO/EN 대칭, 도구 수 파생 |

### 8.2 추가해야 할 가드 (§10 백로그와 연동)

| 가드 | 강제할 내용 |
|---|---|
| ~~`titleAffordance.test.js`~~ | ✅ 완료 — 전부를 금지하지 않는다(보조 설명은 정당). **title이 유일한 경로일 때만** 잡는다: 포커스 불가한 `ⓘ` 글리프 + `th`/`td` 어포던스 규칙 존재 |
| ~~`focusVisible.test.js`~~ | ✅ 완료 — 개수를 세는 대신 **캐스케이드로 유효한 취소**만 잡는다(D-06) |
| `toolStateCoverage.test.js` | 공개 도구 14개가 §5.4의 상태 8종 문구를 갖는지(파생) |
| ~~`brandClaimScope.test.js`~~ | ✅ 완료 — 별도 파일을 만들지 않고 계약 주인 파일(`lib/compareContent.test.js`)에 넣었다(같은 계약을 두 파일이 나눠 갖지 않는다) |

**가드는 반드시 SSOT에서 파생시킨다.** 손으로 쓴 배열을 도는 가드는 가드가 아니다(§7 — 이미 `toolOg`·`routeSeo`에서 두 번 재발).

### 8.3 사람 검증이 필요한 릴리스 체크

새 분석 도구·새 공용 컴포넌트·고정 UI 변경·색 토큰 변경은 아래를 통과해야 한다.

| 여정 | 통과 기준 |
|---|---|
| CSV 시작 | 키보드만으로 파일 선택·요구 컬럼 확인·오류 수정·분석 실행 |
| 결과 해석 | 결론·핵심 수치·조건·다음 행동을 스크롤 초반에 이해 |
| 모달 | 열림·닫힘·focus return·배경 조작 차단·SR 이름 정상 |
| 탭·필터 | 선택 상태↔결과 동기화, 화살표·Home·End·포커스 정상 |
| 차트·표 | hover 없이 핵심 결론·수치·기간·단위 확인 |
| 모바일 | 320px 핵심 과업 완료, sticky가 포커스를 안 가림 |
| 테마 | 라이트/다크 상태·텍스트·포커스 구분 |

### 8.4 결함 심각도

| 심각도 | 정의 | 배포 기준 |
|---|---|---|
| **P0** | 핵심 과업 완료 불가 또는 결과를 **위험하게 오해**하게 함 | 수정 전 배포 불가 |
| **P1** | 과업은 가능하나 일부 사용자 부담·오류가 큼 | 같은 릴리스 또는 명시된 다음 릴리스 |
| **P2** | 일관성·밀도·읽기 흐름 저해 | 백로그 기록 후 개선 |

---

## 9. 거버넌스와 변경 프로토콜

제품 사실을 바꾸기 전에 **기능·정책·공개 문구 셋**을 함께 본다. 예를 들어 광고 계정 연동을 추가하면 F-08 한 줄만 고치는 게 아니라 개인정보처리방침·데이터 흐름·`llms.txt`·외부 프로필·도구 페이지·FAQ·테스트를 동시에 검토한다.

| 변경 유형 | 필수 검증 | 갱신 대상 |
|---|---|---|
| 새 도구 공개 | 입력 조건·결과 한계·KO/EN 경로·구조화 데이터 | `routeSeo`·sitemap·`llms.txt`·§4 카탈로그 |
| 가격·가입 정책 | 결제·계정 흐름·FAQ·법적 문서 | F-01·F-02·홈·외부 프로필 |
| 데이터 처리 | 실제 네트워크 요청·저장소 | F-03·F-04·개인정보처리방침·FAQ |
| 통계·모형 | 재현 테스트·경계 사례·해석 문구 | F-05·F-06·L-01~L-04 |
| 도구 수 | publication 분류 확인 | §4.1 정의·`llms.txt`·외부 프로필 |
| UX/접근성 계약 | 공용 컴포넌트 실동작 | §5~§7 + 해당 가드 테스트 |

---

## 10. 확정 백로그 (실측 기반)

아래 수치는 2026-08-19에 **직접 grep으로 센 것**이다. 완료를 선언하기 전에 다시 센다(§7).

### P0 — 정직성·핵심 과업

| ID | 항목 | 실측 | 완료 정의 |
|---|---|---|---|
| ~~**D-01**~~ | `BRAND_FACTS.uncertainty`가 95% CI를 **보편 주장**으로 `llms.txt`에 방출 | — | ✅ **2026-08-19 완료**. F-06 조건부 문구로 교체 + `compareContent.test.js`에 보편 주장 금지 가드(도구별로 갈리는 출력 단위 주장·절대 표현·조건 없는 95% 언급을 차단) |

### P1 — 접근성·일관성

| ID | 항목 | 실측 | 완료 정의 |
|---|---|---|---|
| ~~**D-02**~~ | 브랜드명 2표기 공존 | 80곳 vs 2곳 | ✅ **2026-08-19 완료**. `BRAND.name`·`ko.shortName`을 확정값으로 교체. `llms.txt` H1을 리터럴 대신 `BRAND.name`에서 파생시켜 재발을 가드. **잔여도 해소(2026-08-19)**: `BRAND`를 제거하지 않고 **기계가 읽는 정체성**에 배선했다 — `RootDocument`의 `WebSite`·`Organization` JSON-LD, `openGraph.OPEN_GRAPH_SITE_NAME`, `authorProfile.PUBLISHER_NAME`. 사람이 읽는 카피의 이름 리터럴(~70곳, "문의하기 | …"처럼 합성된 것 다수)까지 파생시키지는 않았다. 가드가 확장형 표기의 잔존을 막고, 실제로 `en.shortName`에 하나 남아 있던 것을 잡아냈다 |
| ~~**D-03**~~ | F-03 문구가 절대 표현 | `brandFacts.js` privacy | ✅ **2026-08-19 완료**. "브라우저에서 처리되며 원본 행을 서버로 전송·저장하지 않습니다"로 완화 |
| ~~**D-04**~~ | `title` 단독 어포던스 | **부분 완료(2026-08-19)**. 먼저 수를 다시 셌다 — `grep title=` 249곳 중 **58곳은 React 컴포넌트 prop**(`ResultActionCard title=` 등)이라 접근성과 무관하다. 실제 DOM 속성은 **191곳**, 그중 대체 경로 없는 것이 **180곳**. | ✅ **해결**: 화면에 `ⓘ` 하나만 있고 설명 전체가 title에 있던 **6곳**을 `ds/HelpTip`(details 기반 — 키보드·터치·SR이 네이티브로 동작)으로 이관하고 죽은 CSS 3블록을 제거. 표 헤더·셀 **59곳**에 어포던스 규칙(`th[title]`·`td[title]`) 추가. `app/titleAffordance.test.js`가 재발을 차단. ✅ **잔여도 완료(2026-08-19)**: 55곳을 다시 훑어 보니 대부분은 보이는 글자 + 부연이라 정당했고, **비활성 사유가 조건부 `title`에만 있던 8곳**이 진짜 결함이었다 — disabled 버튼은 포커스도 못 받으므로 터치·키보드에서는 왜 막혔는지 알 길 자체가 없다(§5.4 위반). `ds/BlockedOptionsNote`로 화면에 꺼내고 중복된 title은 지웠다. `MarketingResponse` 1곳은 사유가 이미 인접 문장으로 보여 예외이며, 그 문장이 사라지면 예외도 무너지도록 함께 단언한다. **AGENTS.md §7의 "전역 규칙 1개가 전부를 덮는다"는 서술은 정정 완료** |
| ~~**D-05**~~ | legacy pill 이관 | **기준선부터 틀려 있었다** — 래칫이 `className="ab-pillgroup`로 세면서 라벨 span까지 함께 셌다(94 = 컨테이너 45 + 라벨 49). 실제 대상은 45곳 | ✅ **2026-08-19 완료**. 단일선택 라디오 그룹 **35곳을 전부 `ds/PillGroup`으로 이관**했다. 남은 10곳은 PillGroup을 쓰면 **안 되는** 자리다 — pill이 0~1개인 레이아웃 컨테이너 6곳, 다중선택 2곳, 선택기가 셋 든 복합 1곳, ON/OFF 토글 1곳. **앞서 "다중선택 그룹 0곳"이라고 보고한 것은 틀렸다**: LtvTab의 성숙 기준일·표시 방법 두 그룹이 다중선택인데 어댑터가 radiogroup으로 만들어 "여럿 켜졌는데 하나만 선택됨"으로 읽히고 있었다. ARIA가 틀리게 붙는 것은 안 붙는 것보다 나쁘다 — `data-pillgroup="multi"` 표식과 `aria-pressed`로 고쳤다. 가드는 개수 세기에서 **계약 검사**로 바꿨다: 손으로 쓴 단일선택 그룹이 새로 생기면 잡는다. `PillGroup`에는 `ariaLabel`·`labelTitle`을 더했다(이관 때 접근名과 어포던스 툴팁을 잃지 않도록) |
| ~~**D-06**~~ | 전역 포커스 링을 취소하는 규칙 | `globals.css`에 전역 `:focus-visible { outline: 2px solid var(--primary) }`가 이미 있는데(L4946) **12곳이 그것을 취소**하고 테두리색·밑줄 변화로 대체하고 있었다 | ✅ **2026-08-19 완료**. 12곳에서 `outline: none|0`을 제거해 전역 링이 적용되게 했다(hover 스타일은 그대로). `input` 3곳은 `:where(input…):focus-visible { … !important }`가 덮으므로 예외. `src/app/focusVisible.test.js`가 ① `:focus-visible` 규칙의 취소 ② 전역 규칙보다 뒤에 선언된 기본 규칙의 취소를 CSS에서 파생해 차단하고, input 예외의 **근거 규칙 존재**도 함께 단언한다 |
| ~~**D-07**~~ | 다운로드 경로 불균일 | 14개 도구 전부 `ResultActionCard` 보유. `DownloadHub` 미사용은 5-26·5-18 본체·`PaidOrganicTrend`였다 | ✅ **2026-08-19 당시 완료**. 5-26은 섹션 헤드의 직접 다운로드 버튼을 결론 카드의 `DownloadHub`로 옮겼다. 당시에는 원천 데이터 반환을 금지해 `PaidOrganicTrend`를 예외로 뒀다. **2026-08-25 §5.5.1이 이 정책을 대체했다**: 사용자가 명시적으로 요청한 상세 XLSX에는 원본 전체를 브라우저에서만 포함하며 공개 도구 예외는 0이다. 과거 판정 문장은 당시 근거 기록으로만 남긴다 |
| ~~**D-08**~~ | 첫 행동 과밀(홈·`/start`) | **전제가 낡았다**(2026-08-19 확인). 외부 검토는 커밋 #690~#695 이전 화면 기준이다. 현재 히어로는 목적 CTA 3개 중 하나만 `--primary`(채운 배경·16px·그림자)이고 나머지는 외곽선 14px이며, 보조 진입점은 텍스트 링크다. `/start`도 "업로드 먼저"를 스모크가 이미 강제한다 | ✅ **2026-08-19 완료**. 재설계 대신 **계약을 고정**했다 — `LandingPage.smoke.test.jsx`가 KO/EN 모두에서 primary가 정확히 하나이고, 목적 CTA가 3개를 넘지 않으며, 보조 진입점이 버튼으로 승격되지 않는지 검사한다. 3열 균등 배치는 §12.28에 기록된 의도된 설계이므로 뒤집지 않았다 |

| ~~**D-13**~~ | PR #696으로 승격된 도구의 다운로드 탈출구 | `5-18-trend`·`5-18-forecast`가 독립 도구가 됐는데 허브 안에서 형제 단계가 주던 탈출구 없이 랜딩만 있었다 | ✅ **2026-08-19 당시 완료**. 두 단계의 결론 카드에 계산 결과 CSV를 붙였고 CSV 조립은 `utils/download.js`로 모았다. 당시의 "원천 데이터는 돌려주지 않는다" 정책은 **2026-08-25 §5.5.1의 사용자 요청형 상세 XLSX 계약으로 대체**됐다. 기존 개별 CSV는 기타 파일로 유지한다 |
| ~~**D-19**~~ | 전 도구 상세 XLSX | 공개 분석 도구 19개 모두 `ResultActionCard`를 쓰며 공통 워크북 액션 예외 0. 1차에 5-2·5-21·5-24·5-26·5-27을, 2차에 나머지 14개를 배선해 발행 도구 전수가 도구별 계산 시트를 갖춘다 | ✅ **2026-08-25 완료**. 전 도구에 원본 전체·매핑·범위·화면 결론·엔진 경계·후속 수식을 같은 구조로 제공하고 워커에서 생성한다. 단순 집계·비율·계산 검증은 살아 있는 XLSX 수식으로, MMM·회귀·부트스트랩·홀드아웃 추정과 같은 복잡 모델은 §5.5.1의 `엔진 출력 + 살아 있는 후속 수식` 경계로 정직하게 구분한다 |

### 외부 참고 도입 (PRISM MMM Explorer 검토, 2026-08-19)

**2026-08-19 다섯 건 모두 반영 완료.** 사내 다른 팀의 Meridian 기반 MMM 대시보드를 읽고 **우리 코드에 대조해** 골랐다. 대조에서 드러난 공통 패턴: **신호는 이미 계산하고 있는데 판정에 쓰지 않는 자리**가 많았다 — 5-3의 채널 신뢰도(R²·점 수)는 표시만 했고, MMM의 커버리지 비율은 계산만 하고 게이트는 절대 개수만 썼다. 우리 구조(사용자 CSV·브라우저 계산)와 그쪽 구조(오프라인 학습 후 정적 JSON 베이크)가 다르므로 파이프라인은 가져오지 않고, **판정·정직성·해석 장치**만 본다.

| ID | 항목 | 우리 현재 | 왜 가져오나 |
|---|---|---|---|
| ~~**D-14**~~ ✅ | **저신뢰 채널로 예산을 옮기지 않는다** | `budgetAllocTool.js`·`allocationMath.js`에 신뢰도 기반 게이트가 **0건**(grep 확인). `xMax`·∩형 vertex clamp만 있다 | 그쪽은 `confidence == Low` 채널을 현재 지출에 고정한다(기본 ON). 추정이 가장 불확실한 곳으로 예산을 옮기는 것은 §8.6(입증책임 비대칭)에 정면으로 어긋난다. 우리는 이미 `REG_STATS.ols`의 `regularized` 플래그와 CI 폭을 갖고 있으므로 **신호는 있고 배선만 없다** |
| ~~**D-15**~~ ✅ | **적합도를 평어 등급으로** | WMAPE·OOS WMAPE를 **숫자로만** 표시(`MarketingResponse.jsx:4803`) | 35.8%가 좋은지 나쁜지 사용자가 알 수 없다. 그쪽은 ≤5% Strong / ≤12% Fair / >12% Weak로 라벨한다. §12.17(쉬운말 우선)에 어긋나는 자리이고 렌더층 변경이라 싸다 |
| ~~**D-16**~~ ✅ | **MMM 화면의 구조적 한계 3종** | 인과·공선성 한계는 있으나 아래 셋은 없다 | ① **브랜드는 구조적으로 과소평가된다** — 장기 효과가 baseline으로 흘러가므로 "Performance가 N배 효율"은 측정된 몫일 뿐이다 ② **큰 오가닉 baseline은 정상이다** — 유료 기여가 10%여도 성숙 브랜드에서 흔하며 마케팅이 안 되는 게 아니다 ③ **두 시간축이 섞인다** — 효율은 당해 기간, 포화·반응곡선은 전체 윈도우. 셋 다 사용자가 반드시 오해하는 지점이고 L 카드에 넣을 값이다 |
| ~~**D-17**~~ ✅ | **효율 악화를 매체가와 소재로 가른다** | 5-21 PVM은 물량·효율·믹스로 나눈다. 9-6이 CPM 추세를 따로 보지만 **분해로 이어져 있지 않다** | `%ΔCPA ≈ %ΔCPM − %Δ반응률`. "비싸진 이유가 매체가가 올라서인가, 소재·타게팅이 나빠져서인가"는 마케터가 다음 행동을 고르는 갈림길인데 지금은 답이 없다 |
| ~~**D-18**~~ ✅ | **신뢰도를 두 축으로 게이팅** | 효과 신뢰도는 BIC 가중 posterior 하나로 판정 | 그쪽은 **사후확신도 AND 활성 주 비율**을 동시에 요구한다(High = 0.90 & 25%). 데이터가 얇은 채널이 우연히 높은 등급을 받는 것을 막는다 — §7의 "희소 채널 음수 탄력성은 노이즈지 잠식이 아니다"와 같은 문제를 사전에 차단하는 장치다 |

**가져오지 않는 것**: 오프라인 학습 후 정적 JSON 베이크(우리는 클라이언트 계산이라 필요 없고 신선도 문제도 없다) · LTV 상수 하드코딩(수동 갱신이라 낡는다 — 실제로 그쪽에서 60% 어긋난 전례가 문서에 기록돼 있다) · 브랜드×시장 다중 모델(우리는 사용자 CSV 하나) · S자 곡선의 오목 상포락선 그리디(우리 곡선은 poly2 계열이라 ∩형 꼭짓점 clamp로 다르게 처리한다. **다만 곡선이 볼록한 구간에서 고정 스텝 그리디가 equimarginal을 깨뜨린다는 사실 자체는 Hill 계열로 갈 때 필요하므로 여기 기록해 둔다**).

### P2 — 측정·문서

| ID | 항목 | 완료 정의 |
|---|---|---|
| ~~D-09~~ | 탭 ARIA·키보드 계약 | ✅ **2026-08-19 완료**. 5개 tablist 중 **9-6 하나만** 계약이 통째로 빠져 있었다(화살표 키·`aria-controls`·로빙 tabindex·panel 연결 전부 없음) — 나머지 넷이 완비돼 있어 "탭은 되어 있다"로 보였다. 배선 후 `app/tabContract.test.js`가 전수로 강제한다 |
| 🟡 D-10 | 모바일 실기기 검증 증거 부재 | **현재 자동화**: `app/mobileTaskIntegrity.test.js`의 핵심 조작 CSS 가드와 `playwright.config.js`의 브라우저 검사가 있다. CI는 Chromium에서 첫 진입·업로드·결과·키보드·디자인 계약을 검사한다. 브라우저 뷰포트 에뮬레이션은 실기기 검증이 아니다. **남음**: Safari/iOS 등 실제 기기·보조기술의 조작·표시·저장소 동작을 릴리스 시 확인한다. 과거(2026-08-19)의 Playwright 미도입 결정은 현재 상태가 아니다. |
| 🟡 D-11 | AEO/GEO 측정 | 대상은 `scripts/aeo-prompts.mjs`에서 파생한다(2026-09-14: KO 24 + EN 24). `docs/aeo-runs/README.md`에서 실행 원문·누락·보고서별 집계 계약을 관리한다. 실제 AI 응답과 Search Console Generative AI 보고서는 확보 전까지 미측정이다. 접근 가능 여부를 실제 인용 성과로 기록하지 않는다. |
| ~~D-12~~ | 문서 드리프트 | ✅ **2026-08-19 완료**. `ARCHITECTURE.md`의 "단일 파일"은 `globals.css` 얘기라 드리프트가 아니었고, `worklog.md`의 index.html 언급도 과거 기록으로서 정확하다. 실제 위험은 **복사해 실행하라고 만든 핸드오프 프롬프트** 한 블록이 "단일 index.html SPA"를 현재형으로 말하던 것 — 시점 경고와 현재 진입점을 붙였다 |

---

## 11. 측정 루프

**측정 없이 "개선했다"고 적지 않는다.** 단일 결과로 성공·실패를 단정하지 않는다(AI 답변은 변동성이 크다).

| 지표 | 정의 | 경고 신호 |
|---|---|---|
| 브랜드 정의 정확성 | AI 답변이 제품명·범위·프라이버시·한계를 SSOT대로 설명한 비율 | "실시간 광고 계정 연동"·"AI 자동 최적화" 오답 |
| 공식 도메인 인용률 | 답변에 `growthoptplaybook.com`이 출처로 연결된 비율 | 외부 디렉터리만 인용 |
| URL 정확성 | 질문에 맞는 도구·가이드 URL 제시 비율 | 홈으로만 보냄 |
| 비브랜드 검색 성과 | 주제 클러스터별 노출·클릭·CTR·순위 | 브랜드 검색만 증가 |
| 콘텐츠→도구 전환 | 답변형 글에서 도구를 열고 **실행**한 비율 | 클릭은 있으나 업로드·분석 시작이 낮음 |

**해석 규칙(GSC 실측 기반)**: 순위 상위 + CTR 0 = 스니펫·콘텐츠 문제 / 노출 많음 + 순위 낮음 = 분량·깊이 문제. EN은 랭킹 문제라 스니펫 손질이 안 통하며, 이미 25~38위인 클러스터에 집중한다.

---

## 12. 신규 화면 제출 체크리스트

- [ ] **단일 목적** — primary action이 하나이고 첫 화면에서 보인다
- [ ] **상태** — empty·importing·mapping·analyzing·result·blocked/error의 제목·설명·다음 행동이 있다
- [ ] **결론** — 평어 결론 + 핵심 수치 + 다음 행동 + 조건/한계
- [ ] **키보드** — Tab/Shift+Tab/Enter/Space/Arrow/Home/End/Escape가 §6.1 계약대로
- [ ] **포커스** — 명확하고 sticky·모달에 안 가려지며 닫은 뒤 복귀
- [ ] **의미** — 네이티브 우선, label·role·aria가 실제 상태와 동기화
- [ ] **대비** — 라이트·다크에서 본문 4.5:1, 큰 텍스트 3:1, 포커스 3:1
- [ ] **터치** — 44px 타깃, 드래그 대안, 320px 과업 완결
- [ ] **데이터** — 차트 텍스트 대체, 표 구조·단위, 다운로드 일치
- [ ] **도움말** — `title` 단독이 아니며 터치·키보드·SR에서 접근 가능
- [ ] **정직성** — 인과·예측·불확실성·한계를 행동과 함께 설명, F/L 카드와 모순 없음
- [ ] **문구** — 각 문장이 §5.7의 네 역할 중 하나
- [ ] **KR/EN** — 외부 노출은 같은 작업에서 동등하게(§2.11)

---

## References

- WCAG 2.2 — https://www.w3.org/TR/WCAG22/
- What's New in WCAG 2.2 — https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
- Understanding Focus Appearance — https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html
- Understanding Contrast (Minimum) — https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- Google AI optimization guide — https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
- 내부: `docs/system-audit-2026-08-12.md` · `docs/frontend-tool-design-guide.md` · `v2-migration/claude-ux.md` · `docs/aao-geo-operating-model.md`

### 프로젝트·보고서 이용권 (2026-09-09)
- KO: “분석 도구는 무료이고 첫 리뷰 저장 1회도 무료입니다. 그 다음 저장·다음 CSV로 이어 보기·보고서 다운로드·브랜딩은 5,900원 1개월 이용권으로 제공합니다. 자동 갱신은 없습니다.” EN: “Analysis tools are free, and so is your first review save. Later saves, continuing with the next CSV, report downloads and branding are included in a KRW 5,900 one-month pass without automatic renewal.”
- `/projects` 및 `/en/projects`: 프로젝트별 IndexedDB 파일·매핑·주간 집계·결정·보고서·브랜딩. `/subscription` 및 `/en/subscription`: 무료 범위, 이용권 요금, 결제·복원, 실제 기기 저장량 안내. 현재는 preview/noindex이며 sitemap/RSS에서 제외한다.
- 기본 무료 범위는 분석 도구 전체·화면 결과 확인과 첫 무료 저장 1회(첫 프로젝트 생성 포함, §5.1.3). Pro 범위는 그 다음 프로젝트 생성·다음 CSV로 이어 보기·리뷰와 결정 기록 저장·수정·파일과 설정 보관·백업 복원·일괄 보고서·브랜딩이며 분석 결과 다운로드는 구매 전용이다. 만료 후 기존 기록 읽기·내보내기·백업·삭제는 유지한다. 개수 제한 해제는 저장 공간 무제한을 뜻하지 않는다.
- 저장 한도: 원본 파일당 25 MiB, 프로젝트 원본 합계 100 MiB, 브라우저 전체 원본 합계 250 MiB, 프로젝트 기록 JSON 10 MiB, 로고 1 MiB 및 4096px, 프로젝트 백업 150 MiB. 최신 파일은 데이터 종류마다 1개, 기간 집계는 최대 16개. 한도는 분석 성능·행 수·실제 브라우저 할당량을 보장하지 않는다.
- 화면의 원본 크기는 실제 Blob 합계, 기록 크기는 JSON 직렬화 크기, 사이트 사용량/할당량은 StorageManager의 추정값이며 서로 동일한 측정이 아니다. 프로젝트·파일은 90일 미사용 시 다음 정리 시점에 삭제된다. 브라우저 삭제/정리·기기 변경에 대비해 백업을 권한다.
- 백업에는 원본 파일·필터·사용자 지표/차트 설정·운영 메모가 포함되며 사용자 기기에서만 생성/복원한다. 라이선스·키는 포함하지 않는다. 복원 전 미리보기, 기존 프로젝트 교체 시 확인, 트랜잭션 실패 시 기존 저장 데이터 보존. 이전 설정만 내보내는 파일과 완전 백업은 별개 형식이다.
- 프로젝트 소속은 사용자가 선택하며 파일명·기간으로 고객을 추정하지 않는다. 다른 이름의 다음 기간 파일도 같은 프로젝트에서 분석 가능하다. 새 파일은 기존 파일을 교체하고 집계 스냅샷은 보존한다. 컬럼·통화 차이와 기간 겹침·공백은 안내하며 행을 자동 이어 붙이지 않는다.
- 리뷰 수정·완료는 기기 보관이 성공한 뒤에만 완료로 표시한다. 실패하면 입력 초안을 유지하고 재시도할 수 있어야 한다. 기기 저장이 꺼져 있으면 같은 저장창에서 명시적으로 켤 수 있다.
- 미저장 리뷰 입력이 있으면 프로젝트를 바꾸기 전에 확인한다. 이미 보관한 파일만 있는 경우에는 매번 확인하지 않는다. 전환 취소는 오류로 표시하지 않는다.
- 계정 메모 조회 실패는 빈 목록과 구분하고 다시 불러오기를 제공한다. 계정 보관 성공 후 갱신 실패를 저장 실패로 바꾸지 않는다. 같은 ID의 기기/계정 내용이 다르면 두 내용을 비교한다. 계정 내용을 기기에 가져올 때는 별도 기록으로 저장하여 기기에만 있는 상세 검토 이력을 보존한다. 기기 내용으로 계정 메모를 갱신하는 동작은 명시적으로 선택한다. 계정 메모는 원본 파일·전체 프로젝트 자동 동기화가 아니다.
- 주간 자동 검토는 도구 종류와 무관하게 저장한 기준 기간·전환 기준·통화·필터 범위를 확인한다. 집계로 재현할 수 없는 범위는 판정을 보류한다. 아직 검토일이 오지 않은 기록이나 조건이 없는 최신 기록 때문에 비교 가능한 결정을 숨기지 않는다.
- CSV 없이 모델 입력만 저장한 설정은 파일 업로드·CSV 비교를 요구하지 않는다. ‘확인한 설정 적용 / Apply checked setup’ 후 복원된 입력을 확인하고 분석한다.
- 관심 이벤트는 가격 제시 후의 관심이지 결제율이나 반복 매출이 아니다. 게이트 조회 source=project_limit은 Pro 없이 프로젝트 생성·저장을 시도한 경우로 해석한다. 이름·파일명·CSV·금액 지표·키·로고·결제키·복원 코드는 GA에 보내지 않는다. 테스트와 실결제 활성화 이벤트를 구분한다.
- 결제 개인정보 계약: 주문번호·상품·금액·결제 상태·이용 기간·복원 코드 해시를 서버에 보관한다. 계정 보관 활성화 시 로그인한 구매 또는 명시적인 기존 이용권 연결에 계정 ID를 추가한다. 카드 입력은 선택된 결제대행사(나이스페이 또는 기존 토스페이먼츠)의 결제 화면에서 처리한다. 신규 결제대행사는 서버 설정으로 선택하며 기존 주문은 원래 결제대행사에서 조회한다. 나이스페이는 서버 승인·Basic 인증 모델의 카드 1회 결제를 준비하며, 계약·테스트 검증 전 실결제를 활성화하지 않는다. CSV·분석 수치·프로젝트명·파일명은 결제 서버에 보내지 않는다. 결제 복원은 프로젝트 동기화가 아니다. 결제 기록 보관은 법정 의무에 따라 별도 운영하며 브라우저 90일 정책과 구분한다.

### 2026-09-10 감사 보완: 구매와 작업 복귀

- 결제 미구성/조회 실패 시 유료 범위를 무료로 해제하지 않는다. 구매 준비 상태를 표시하고 무료 샘플 보고서로 연결하며 분석을 계속할 수 있게 한다. 고객센터는 구독 페이지에서 접근할 수 있다.
- 운영 브리프 Markdown은 저장된 결정 기록의 이동 형식으로 무료 유지한다. 분석 보고서 Word/Excel/인쇄와 구분한다. EN: Decision notes (.md) remain free; formatted analysis reports require a pass.
- 구매 진입 전 도구의 공개 라우트를 세션에 보관한다. 결제 실행 버튼은 현재 프로젝트의 분석 입력·필터·결정·화면 설정을 이 브라우저 IndexedDB에 임시 보관한 뒤 결제창을 연다. 저장 실패 시 결제를 시작하지 않는다. 보관 동작은 버튼 앞에서 고지하고 장기 저장 동의는 변경하지 않는다. 결제 후 ‘진행하던 분석으로 돌아가기’에서 복원하며 다른 프로젝트나 새 작업을 덮어쓰지 않는다. 임시본은 복원 후 삭제하고, 미복원본은 24시간 뒤 다음 정리 시점에 삭제한다. CSV는 서버로 전송하지 않는다.

### 2026-09-11 구매·모바일 진입 보완

- 가격은 헤더의 1단 메뉴에 `Pro 5,900원` / `Pro · KRW 5,900`으로 노출한다. 가격은 SUBSCRIPTION에서 파생하며 기간·비자동갱신 안내는 구매 화면에 유지한다.
- 구매 화면은 결제수단 위젯을 자동 준비하고 결제 버튼 하나로 실행한다. 준비 실패 시 ‘다시 불러오기 / Reload checkout’를 제공한다. 주문 준비를 실제 구매로 계측하지 않는다. 구매 미제공 상태에서도 무료 샘플과 분석 복귀가 가능하다.
- 구매 보류 이유는 선택 응답 `price / identity / trust / refund / later`만 계측한다. 자유 입력·이메일·파일 정보는 보내지 않고 응답은 구매/닫기의 필수 조건이 아니다.
- 모바일은 계산기·진단·템플릿·뉴스레터를 먼저 제시한다. PC에서 이어하기는 공개 현재 페이지 링크 복사이며 CSV 전달이나 기기 동기화가 아니다. 모바일 업로드 기능은 유지한다.
- 환불정책 전문과 구매 전 접근성은 유지하되 ‘유료 기능 사용 여부 무관’ 강조를 상단 보증에서 제거하고 정책 전문에 둔다. 권리·금액·기간은 변경하지 않는다.
- GA에는 검증된 상품 가격·통화·공개 거래 ID만 구매 집계 용도로 보낸다. CSV 금액 지표·결제키·복원코드 전송은 금지한다.

### 2026-09-10 사용자 작업 연결

- 성공한 실제 데이터 분석은 다음 행동을 결정으로 기록하는 CTA를 제공한다. 샘플에는 실제 결정 기록을 강요하지 않는다.
- 결정 저장 후 프로젝트 보관과 검토일에 다시 확인할 경로를 제공한다. 기록이 있는 홈은 지난 결정 검토·프로젝트 열기를 앞에 표시한다.
- 구매 전 미저장 분석이 페이지 전환으로 사라질 수 있음을 KO/EN으로 안내하고 프로젝트 보관·백업 경로를 제공한다. 자동 저장으로 오해하게 하지 않는다.

### 2026-09-10 홈 고민 선택 확장

- 홈 고민 선택은 3개 대분류 대신 TOOL_JOURNEY의 7개 업무 질문으로 표시한다: 성과 변화, 유입 추세, 예산 조정, 소재·콘텐츠·행동, 앱 검색·스토어, 효과·이탈 검증, 채널 기여·예측.
- 각 질문의 KO/EN 문구는 toolConnections.js의 homeQuestion, 연결 도구는 기존 stage.tools에서 파생한다. 전체 공개 도구가 질문 선택으로 도달 가능해야 한다.

### 도구 탐색·재사용 (2026-09-10)

- 홈 샘플 미리보기는 내장 효율 데모의 실제 기간·채널·비용·전환 계산을 표시한다. 대표 채널은 CPA 상승률 기준이며 전체 성과로 일반화하지 않는다. KO/EN 모두 체험용 데이터임을 명시한다.
- 모바일 홈은 CSV 없이 샘플 결과를 체험하는 동선을 우선 제공한다. 계산기·진단은 바로 열고, 템플릿·PC 링크 복사는 보조 경로로 둔다. PC 링크는 사용자 CSV를 전달하지 않는다.
- 홈 첫 화면은 메시지와 제품 미리보기의 두 영역으로 구성한다. 주요 행동은 ‘샘플로 체험하기 / Explore a sample’와 CSV 업로드이며, 질문·학습·모바일 보조 경로는 다음 위계에 둔다. 샘플은 실제 제품 화면 전체가 아닌 계산 결과 미리보기라고 명시하고 도치는 브랜드 이미지로 사용한다.
- 홈 결과 설명과 공통 콘텐츠 버튼은 14px 이상, 입력 필드는 16px, 보조 메타 정보는 12px 이상을 기준으로 한다. 차트의 실제 수치와 기간은 줄바꿈·축약으로 숨기지 않는다.
- 홈 질문 탐색은 공개 도구 SSOT에서 파생한다. 질문·도구명·결과·필요 데이터 검색을 제공하며 검색어는 서버나 분석 이벤트로 전송하지 않는다.
- 도구 선택 전에 확인할 결과와 필요한 데이터의 요약을 표시한다. 데이터 충족이나 분석 가능성을 자동 보장하지 않는다.
- 자주 쓰는 도구는 이 브라우저에 도구 ID만 저장한다. 데이터나 이용권 저장이 아니며 다른 기기와 자동 동기화되지 않는다. 저장 실패는 화면에 안내한다.
- KO/EN에 같은 검색·저장·해제 기능을 제공한다.

### 프로젝트 재방문 흐름 (2026-09-11)

- 프로젝트별 다음 CSV 분석과 결정 검토 진입을 제공한다. 검토일이 있으면 실제 저장된 날짜를 안내하며, 데이터 갱신 여부를 추정하지 않는다.
- 분석 설정 저장은 프로젝트별 최대 20개이며 매핑·공통 필터·지원하는 도구 입력을 포함한다. 지원 필드는 `src/lib/analysis-settings/toolInputs.js`에서 관리한다. 결과·검증 승인·이용권은 포함하지 않는다. 기기 저장이 켜진 프로젝트에서만 저장하며 프로젝트 백업에 포함한다.
- 저장 컬럼명이 모두 있어야 복원하며 추가 컬럼은 안내한다. 알려진 통화·전환 기준이 다르면 적용을 막는다. 새 CSV 선택 시 이전 기간 필터 해제, 현재 기간 유지, 저장한 기간 적용을 구분한다. 적용 전 입력을 확인하고 계산을 다시 실행한다.
- 구독 페이지의 무료 Word·Excel 샘플과 화면 발췌는 내장 데모의 실제 계산만 사용한다. 실제 내보내기 생성기로 만들며 사용자 데이터나 결제 권한을 참조하지 않는다. Word에는 차트 이미지, Excel에는 편집 가능한 차트가 포함된다.
- 자동 갱신 결제는 도입하지 않는다. 기존 1개월 이용권 계약을 유지한다.

### 반복 분석과 이용권 분실 대응 (2026-09-11)

- 수동 입력 도구도 프로젝트에서 지원 입력 설정을 저장할 수 있다. 원본 관측값과 검증 완료 상태는 재사용 대상으로 삼지 않는다.
- 결정 저장 후 검토일을 ICS 파일로 캘린더에 추가할 수 있으며, 프로젝트에는 검토 기한이 도래한 실제 기록 수를 표시한다. 자동 알림 발송을 약속하지 않는다.
- 코드·쿠키를 모두 잃은 경우 고객센터에서 구매 증빙을 확인한 뒤 운영자 전용 재발급 도구를 사용한다. 주문번호만으로 자동 재발급하지 않는다. 운영 절차는 `docs/payment-pass-recovery.md`를 따른다. 재발급은 기존 만료일을 연장하지 않는다.

### 첫 결과와 반복 검토 (2026-09-12)

- 홈·진입 화면의 ‘샘플로 체험하기 / Explore a sample’는 내장 데이터에서 CPA 상승률이 가장 큰 유료 채널과 최근 7일·직전 7일을 선택한다. 미리보기·결과·주간 리뷰는 동일 원본 범위와 actions 기준으로 시작한다. 실제 업로드는 기존 컬럼 확인·분석 게이트를 유지한다.
- ‘샘플 데이터 / Sample data’와 채널·비교 기간을 결과에 표시한다. 샘플 주간 리뷰에는 실제 프로젝트의 저장 설정·집계·결정을 혼합하지 않는다. 샘플 설정은 실제 프로젝트에 저장하지 않는다.
- 결과는 핵심 판단을 먼저 보여주고, 분석 준비 설명과 실행 상태는 보조 위계에 둔다. 품질 한계·보류 사유·추가 분석에 계속 접근할 수 있어야 한다.
- 예시는 곧장 결과다(2026-09-24): 도구의 ‘예시 데이터로 결과 바로 보기’와 홈 샘플은 매핑 확인·분석하기 클릭·안내 창 없이 결론 카드까지 연다. 샘플 CSV 하나로 모든 도구를 돌릴 수는 없으므로(도구마다 행의 뜻이 다르다), 샘플 결과 화면에서는 모든 분석을 ‘가능’으로 두고 샘플이 못 채우는 도구는 그 도구의 예시 데이터로 연다. 예시가 사람의 선언을 대신해야 하는 입력(5-23 차단 기간·전환 시점, 5-28 이탈 이벤트 정의)은 예시 데이터가 함께 싣고, 내 데이터는 계속 직접 지정한다. 데모 안내 창은 없앴다. `e2e/example-straight-to-result.spec.js`가 발행 도구 전체에서 파생해 강제한다.
- 원본 데이터 통화는 묻지 않고 채운다(2026-09-24): 로그인 계정에 기억한 선택 → 이 브라우저의 마지막 선택 → 화면 언어(한국어 원, 그 밖은 달러). 선언은 환산이 아니며, 업로드 화면의 통화 버튼으로 바꾸면 그 값이 다음 기본값이 된다. 로그인 상태면 선택 하나(KRW|USD)만 계정에 저장한다.
- 이름(2026-09-24): 저장한 결정을 모아 보는 곳은 **내 프로젝트 / My projects** 하나다(구 주간 리뷰·지난 결정·결정 검토함·프로젝트 리뷰). 결과를 프로젝트로 만드는 모든 버튼은 **다음 마케팅 프로젝트로 만들기 / Make it my next marketing project**다(구 리뷰 저장·다음 검토 약속 만들기·다음 검토로 저장·프로젝트로 넘기기·주간 리뷰 만들기). 기존 결정 갱신은 ‘내 프로젝트에 저장’, 필드 이름(다음 검토일 등)은 그대로다.
- 주간 리뷰 결론 옆 ‘요약 복사 / Copy summary’는 기간·KPI·판단·저장한 결정과 해석 한계를 복사한다. Slack·Notion으로 자동 전송하지 않는다. 전체 보고서 복사도 무료이며 유료 다운로드 계약은 유지한다.
- 결정 기록은 대상·행동·검토일을 먼저, 목표·가드레일은 선택적으로 펼친다. 가드레일 미설정 시 자동 판정 불가를 계속 알린다. 다음 CSV 진입은 업로드 영역을 실제로 펼치며 기존 프로젝트·매핑 복원과 새 데이터 검증을 재사용한다.
- 준비 전 필수 컬럼 수를 알 수 없으면 ‘파일 확인 후 필요한 컬럼 안내 / Required columns shown after checking your file’로 표시한다. 필수 컬럼이 0개라고 안내하지 않는다.
- 유입 콘텐츠는 기존 실무 글·공개 사례·도구 계약을 연결한다. 체험 이벤트를 실제 활성화·재방문으로 집계하지 않으며, 리뷰 계산 완료와 사용자가 결정 검토를 완료한 행동을 구별한다.

### 블로그 선택 실습 (2026-09-14)

- 예제 CSV가 있는 글은 본문 밖에 ‘읽기 전 준비 / Before you read’를 표시한다. 안내는 ‘데모를 받아두거나, 본문 실습에서 바로 열어 확인해 보세요. / Download the demo or open it directly in the practice section.’이며 ‘학습용 합성 데이터 · CSV / Synthetic practice data · CSV’를 명시한다. ‘데모 CSV 받기 / Download demo CSV’와 ‘본문 실습으로 / Jump to practice’를 제공한다.
- 도입부에 재현 절차를 끼워 넣지 않는다. 관련 개념을 설명한 뒤 ‘선택 실습 / Optional practice’ 영역에서 ‘데모로 분석 도구를 바로 열거나 CSV를 선택하세요. 파일은 이 브라우저에서 처리합니다. / Open the analysis with demo data or choose a CSV. Files are processed in this browser.’라고 안내한다. 상세 순서는 ‘실습 안내와 해석 범위 / Steps and interpretation’로 접어 둔다.
- ‘데모로 분석 열기 / Open analysis with demo’는 등록된 합성 예제만 상세 도구의 분석 전 상태로 전달한다. 기존 데이터 교체는 확인을 거치며, 프로젝트가 바뀌거나 요청이 취소되면 쓰지 않는다. 다운로드·업로드·본문 실습 경로는 유지한다.
- 한영 블로그의 공개 저자·검토자·발행자 표기는 Growth Opt Playbook으로 통일한다. 판매자 정보의 실명이나 개인 경력은 글에 사용하지 않는다. 저자 표기·소개·JSON-LD는 같은 저자 정보를 사용한다. 블로그 JSON-LD의 citation은 본문 또는 본문 직후 ‘출처·검토 / Sources and review’ 영역에서 실제 링크로 확인할 수 있어야 한다. 명시된 검토일은 표시하고 글쓴이와 같은 검토자 이름은 반복하지 않는다. / Identify 신기훈 as the author and Growth Opt Playbook as the publisher. Use the same author information in the byline, profile and JSON-LD. Show citation links in or directly after the article, preserve explicit review dates and omit the duplicate name for self-review.
- 예산 포화도 예제는 채널별 관측 부족, ASO 예제는 소스 구성 변화, ASA 예제는 전환 성숙도 확인 전후를 다룬다. 분석 보류를 오류나 정상 판정으로 바꾸지 않는다. ASA 성숙도 선언은 상세 도구에서만 가능하며, 실습용 선언을 실제 계정 데이터에 그대로 적용하도록 안내하지 않는다. 수치의 검증 기준은 기존 editorialExamples.test.js와 합성 CSV를 유지한다.
- CSV 실습 대상은 발행 글의 `blogInsightRegistry` 배치에서 파생한다. 개별 재현 예제가 없는 글은 해당 분석 도구의 기존 합성 데모를 브라우저에서 CSV로 생성한다. 단순 집계가 글의 모형 결과처럼 보이지 않도록 새 실습은 상세 도구의 매핑·분석 조건 확인으로 이어진다. 설정·커리어 등 CSV 부적합 사유가 있는 글에는 데모 안내를 만들지 않는다.
- 공통 안내: ‘데모를 바로 열거나 CSV를 선택한 뒤 상세 도구에서 필요한 열과 분석 조건을 확인하세요. / Open the demo or choose a CSV, then check the columns and analysis settings in the full tool.’, ‘예제는 분석 흐름을 익히기 위한 합성 데이터입니다. 글의 수치나 실제 계정의 효과를 재현하는 자료가 아닙니다. / This synthetic example teaches the analysis workflow. It does not reproduce the article’s figures or effects in a real account.’ 도구별 질문·결과 항목은 `toolIndex`의 기존 문구를 재사용한다.
- 모든 발행 글 하단에 해당 도구·CSV 컬럼 준비를 연결한다. 실습 대상 글은 ‘본문 데모 실습으로 / Try the article’s demo’로 연결하고, 주간 리뷰는 효율 데이터 그룹을 다루는 실습 글에만 제공한다. 다른 데이터 그룹의 파일이 주간 리뷰로 그대로 이어진다고 약속하지 않는다.

### 프로젝트 의사결정·전달 품질 (2026-09-20)

- 프로젝트 리뷰는 효율 CSV 하나의 재분석 화면에 한정하지 않는다. 실제 저장된 모든 도구의 결정을 도구별 검토 목록으로 제공한다. 검토 대기·관측 완료·후속 결정은 실제 기록으로 집계하며 성공률이나 품질 점수를 임의 생성하지 않는다.
- 결정 저장 시 화면에서 확인한 결론·핵심 수치·근거·비교 범위·분석 상태를 작은 선택한 근거 기록으로 함께 보존한다. 원본 행·파일명은 근거 기록과 공유 링크에 넣지 않는다. 과거 기록에 근거가 없으면 미보관으로 표시한다. 계정 보관을 선택하면 검토 설계·선택한 근거 요약·관측 이력도 메모와 함께 보관한다. 원본 행·파일명·데이터셋 스냅샷은 보내지 않는다.
- 관측 결과와 배운 점을 저장한 결정에서 후속 결정을 만들 수 있다. 부모 결정과 연결하되 이전 결정의 결과·이력을 덮어쓰지 않는다. 새 결정의 검토일·행동은 사용자가 확정하며 과거 비교 범위를 새 실험의 자동 판정 기준으로 재사용하지 않는다.
- 보고서와 공유 브리프는 결론, 실제 핵심 수치와 비교 기간·통화, 근거, 저장된 결정·검토 조건, 방법과 한계를 전달한다. 현재 결과와 과거 결정의 작성 시점을 구분한다. Word·미리보기·Excel은 같은 전달 데이터를 사용한다.
- 넓은 표를 Word의 앞 6열로 잘라 핵심 결과를 숨기지 않는다. 열을 나누어 첫 식별 열과 함께 모두 보여 주고, 행 제한과 전체 Excel 범위를 명시한다. 수식 결과를 계산하지 못하면 추정하지 않는다. 계산 모드·입력 출처·결측·통계적 한계를 함께 남긴다.
- KR/EN 동등 제공. 복사·다운로드 성공 이벤트는 실제 동작 성공 뒤에만 전송하고 원자료나 결정 내용은 이벤트에 포함하지 않는다. / The review loop preserves source evidence and links observations to a separate next decision; reports and shared briefs retain scope, real results and limitations without inventing missing data.

### 도구별 목표와 실험 후속 검토 (2026-09-20)

- 공개 분석 도구의 결정 및 후속 결정은 해당 도구의 목표 목록을 제공한다. 기여 분석에서는 오가닉 전환수·사용자 수도 선택할 수 있다. 목표를 바꾸면 이전 지표의 기준값을 새 목표에 전용하지 않는다.
- 성공 기준은 목표값 이상·이하, 기준 대비 상대 % 증감, 절대 수량 증감을 구분한다. 기준값·목표값·측정 단위를 함께 보관한다. 5,000명 대비 10% 증가는 5,500명이며, 10명 증가와 다르다.
- 홀드아웃·대조군 실험 계획은 대상 채널·집단, 비교군, 관측 기간을 기록한다. 기여 추정에서 인과효과를 단정하지 않으며 증분 분석으로 이동할 경로를 제공한다. 실험 집행은 자동화하지 않는다.
- 수치 목표 및 실험 계획은 일반 효율 집계로 자동 성공 판정하지 않는다. 동일 범위의 실제 관측값을 입력해 수치 기준을 대조하고 가드레일·통계적 유의성·인과효과는 별도로 검토한다.
- 계획과 관측값은 기기 내 결정 기록·CSV·보고서에 보존한다. 계정 메모나 분석 이벤트에 자동 전송하지 않는다.
- KR/EN 동등 제공. / Tool-specific goals, relative and absolute targets, experiment scope and observations persist through follow-up reviews and reports. Numeric threshold compliance is not proof of causal lift or statistical significance.

### 운영 목표와 실험 효과의 분리 (2026-09-20 보완)

- 운영 목표값은 통계적 효과 탐지 기준이 아니다. 목표 미달을 카니발 없음·효과 없음으로 표현하지 않는다. 목표를 넘어도 인과효과가 확인됐다고 표현하지 않는다.
- 리뷰는 효과 추정치·불확실성·설계 근거를 운영 목표 비교와 분리해 제공한다. 관측 변화량과 상대 변화, 운영 목표 진행률은 실제 입력값에서 계산하며 진행률을 카니발 회복률이나 통계적 신뢰도로 부르지 않는다.
- 예: 기준 5,000명·상대 증가 목표 10%·관측 5,300명이면 관측 변화 +300명(+6%), 운영 목표 진행률 60%다. 이것만으로 카니발 유무를 판정하지 않는다. 유효한 오가닉 회복 실험에서 양의 추정치와 불확실성이 제시되면 목표보다 작은 부분 회복도 해당 근거와 함께 읽는다.
- 같은 프로젝트에 저장한 후속 분석의 근거 사본을 명시적으로 선택해 연결한다. 원본 분석의 추정치·신뢰구간·기간·설계 한계를 보존한다. 연결만으로 지표·처치 방향·집단·기간의 일치나 설계 타당성을 검증했다고 간주하지 않는다. 광고 순증분과 오가닉 회복은 서로 다른 추정 대상이다.
- 근거가 없으면 불확실성 추정 불가로 남긴다. 0을 포함하는 구간은 효과 없음의 증거로 취급하지 않는다. 수학 엔진이나 구간을 임의로 완화하지 않는다.
- KR/EN 및 기기 저장·CSV·Word·Excel·보고서에 동일 적용. 연결 근거는 계정 메모나 분석 이벤트에 자동 전송하지 않는다. / Operating targets do not define statistical detection. Preserve partial observed changes and linked experimental estimates, intervals and design limitations without inventing causal conclusions.

## 데이터 작업대 개편 (2026-09-22)

- 데이터로 적용하기: 분석 찾기(2026-10-27, 옛 내 데이터로 시작·분석 방법 둘러보기를 합침). 내 워크스페이스: 마이페이지 / 내 프로젝트 / 이 기기 데이터 / 구독 및 서비스. 기존 도구 주소와 계산을 유지한다.
- 파일·시트 업로드 → 매핑 확인 → 명시적 분석하기. 실행 후 입력은 요약 카드로 줄이고 수정 시 이전 결과를 무효화한다.
- 분석 목록은 한 번만 표시한다. 선택한 카드에 근거·그래프·한계·다음 행동을 제공한다. 내부 번호·대기열·결정 테이프는 공개하지 않는다.
- 추천 행동과 근거를 프로젝트로 추적한다. 근거 없는 증액률·목표를 생성하지 않는다.
- EN: Start with my data / Browse analyses; My account / My projects / Data on this device / Plans & service. Upload → confirm mapping → explicitly analyze. Show one catalog and selected evidence; preserve computation and privacy.

### 2026-09-30 후속 분석 도구의 보기·저장 범위

5-18의 다섯 분석, 5-23·24·4, 5-25·26·27·28·29·20, 9-6·1은 `followupSpecs.js`에서 결과 근거와 보조 그림을 구분한다. 판정·불확실성·검증·분해 원장은 숨기지 않는다. 보기 및 다운로드 레시피는 계정에 이름 붙여 저장하며 기존 Pro 권한 계약을 따른다. 2026-10-01부터 `followupInputs.js`가 공개 분석 옵션과 기기 전용 입력을 구분한다. 방법·타깃·검정력·사전분포·예측 기간 등 허용된 옵션은 보기·다운로드와 함께 계정 레시피에 저장한다. 예산·절대 날짜·CSV 열 이름·대상 값·경제성 입력은 기기 프로젝트 설정에만 남으며 계정 레시피를 적용해도 현재 값을 보존한다. CSV 매핑은 기존 프로젝트 저장 계약을 따른다. 별도 모델 옵션이 없는 VIF·ASO·유입 변화맵은 보기·다운로드만 계정에 저장한다. 실험 확인·성숙도 선언·분석 승인·학습된 후보 선택·원본 수동 관측값은 레시피에 포함하지 않는다. 분석 도구별 필수 입력은 유지하고, 분석 방법·FAQ는 하단 읽기 창에서 제공한다.

### 브랜드 증분 분석의 비용 표시 (5-24, 2026-10-01)

- `미집행 시 추정 성과 / Estimated outcome without campaign`: 사전 추세로 추정한 기준선이며 인과효과를 확정하지 않는다.
- 선택적 `cost` 열은 날짜별 브랜드 캠페인 비용만 담는다. 분석에 사용한 ON 기간 비용 합계 ÷ AR(1) 프로파일 추정 증분 성과로 `증분 성과당 비용 / Cost per incremental outcome`을 계산한다. 통화는 원본 단위 선언이며 환산하지 않는다.
- 비용 누락·음수·분석 제외 행이 있으면 부분 합계를 쓰지 않는다. 증분이 양수가 아니거나 95% 구간에 0이 포함되면 단가는 추정 불가다. 탐색적 결과·설계 미확인에서는 참고값임을 표시한다. 합산 가능한 검색·가입·설치 등 선택한 성과 지표의 1단위당 비용이며 ROI나 확인된 획득 비용이 아니다.
- 화면·CSV 요약·상세 워크북에서 비용 열, 통화, 비용 합계, 증분 단가와 해석 상태를 함께 제공한다. 비용 설정은 ITS 추정에 영향을 주지 않는다.


### 2026-10-01 후속 분석 레시피 복원 계약

- 저장 시 화면의 실제 입력값을 수집한다. 한 번도 바꾸지 않은 기본 옵션도 포함하며, 잘못 입력한 옵션은 저장하지 않고 안내한다. 원본 데이터가 바뀌면 이전 데이터에서만 마운트됐던 입력은 새 설정에 섞지 않는다.
- 불러오기는 Pro 권한을 확인하고 도구별 허용 값 전체를 검증한 뒤 적용한다. 잘못된 옵션 하나가 있으면 입력·보기 모두 바꾸지 않는다. 계정 API도 알 수 없는 입력, 다른 도구의 입력, 비공개 값을 거절한다.
- 입력과 프로젝트 저장은 기존 `useSavedToolInput`의 단일 상태를 사용한다. 복원 후 직접 바꾼 값을 다시 저장하며 이전 레시피 값으로 되돌리지 않는다. 예측 기간·미래 이벤트의 실행값과 편집값은 함께 복원한다. 편집만 하고 적용하지 않은 값이 있으면 먼저 분석 조건을 적용한 뒤 저장하도록 안내한다.
- 생존 분석은 변경된 조건으로 다시 분석해야 한다. 아하 모먼트의 저장된 성과 관측 시작일은 화면에 복원하되 현재 데이터에 다시 적용해야 평가창 선언으로 사용한다. 레시피는 실험 설계나 데이터 적합성을 승인하지 않는다.
- EN: Save actual reusable analysis options with view/export settings. Budgets, absolute dates, source columns, entity values and economics stay in the device project. Applying a Pro recipe validates all options atomically, preserves current private inputs and never restores study approval or completed-analysis state. Tools without independent model controls save view/export settings only.


### 2026-10-08 Dots UX 감사 보완

- 예산 결과 허브의 미리보기는 매핑된 전체 기간·일평균 예산·한계효용 배분·저신뢰 대상 고정 없음 기준이다. 상세 도구는 자체 기간·방식·제약으로 다시 계산한다. 이동 전 차이를 안내하고, 상세에는 이전 실제 요약과 현재 조건을 함께 표시한다. / Allocation previews use all mapped dates, average daily budget and marginal-utility allocation without low-confidence holds. Explain recalculation before navigation and show the actual prior summary alongside current tool settings.
- 템플릿의 필수 개수는 필수 역할 수다. `oneOf` 열은 ‘다음 중 하나 이상 / One of’로 구분한다. 자유 역할 도구는 결과 역할과 숫자 행동·요소 역할을 설명하며 식별자·예시 열 이름을 필수로 오인시키지 않는다. / Count required roles and distinguish alternatives; explain custom outcome and feature roles separately from optional identifiers.
- `/start`에서 분석 가능 도구가 없으면 ‘분석 준비 완료’로 표시하지 않는다. 파일 읽기 상태와 분석 가능 상태를 구분하고 컬럼 재연결·템플릿으로 복구한다. / Separate file loading from analysis readiness and provide remapping and template recovery when no analysis is supported.
- 결과 이후 설문은 결과 노출 신호부터 최소 60초 뒤 표시한다. 같은 세션에서 닫은 상태와 영구 거절은 유지한다. / Wait at least 60 seconds after result exposure before the source survey; retain session and permanent dismissal.
- 핵심 그림 PNG 버튼은 ‘구매 이용권 필요 / Purchased pass required’를 클릭 전에 표시한다. 구매 안내는 요청 형식이 PNG임을 설명한다. PNG도 공용 다운로드 계측으로 시도·권한 차단·생성 성공·실패를 구분하며, 파일명·원문·그림 제목은 이벤트에 넣지 않는다.
- 템플릿 상세도 공용 셸과 `main-content` 건너뛰기 목적지를 제공한다. 주간 성과 진입은 실제 `weekly-performance` 영역의 시작점으로 포커스를 옮긴다. 저장 창은 상단 닫기와 기존 Escape·포커스 복귀를 제공한다. / Template details share the shell and skip target; weekly entry focuses its real start; save dialogs expose a top close control with Escape and focus return.
- 블로그가 특정 비교 기간을 설명하면 예시 그림과 상세 도구가 그 기간을 사용한다. 사용자가 올린 새 파일에는 기사 기간을 강제하지 않는다. / Carry editorial comparison periods into the sample figure and detailed tool, never into an unrelated user upload.
