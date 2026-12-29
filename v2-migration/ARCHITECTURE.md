# V2 CODE MAP — 어디에 무엇이 있는가

> 경로 매핑 전용. 규칙·함정·레시피는 [루트 지침](../AGENTS.md) 참조.
> **새 도구·엔진·경로·상태 슬라이스를 추가/이동/삭제하면 같은 작업에서 이 파일도 갱신**(AGENTS.md §15).

<a id="atlas-v2"></a>
## 로컬 Playbook V2 · Atlas

- 진입 · `src/components/RootDocument.jsx` → `guided/Preview.jsx` → `atlas/Workspace.jsx`. 글은 `blog/BlogConversionEntry.jsx`와 `atlas/Scout.jsx`. 이하 화면은 `src/components/atlas/` 기준.
- 홈 · `DecisionLab.jsx` → `TopicCases.jsx`·`topicRoutes.js`·`CustomerJourney.jsx`. 예시 계산은 `funnelCase.js`·`returnCohorts.js`·`decisionModel.js`. 파일은 `TopicIntake.jsx`·`IntakeSlot.js` → `../CsvUploader.jsx`.
- 진단 · `ExportView.jsx`·`DiscoveryPanel.jsx` → `exportModel.js`·`reportDiscovery.js`. 상세는 `Deep.jsx`·`Lens.jsx`·`nextLook.js`. 도구 연결은 `ReportFlow.jsx`·`ReportEvidence.jsx`·`joinModel.js`.
- 차트 · `../ds/ResultActionCard.jsx` → `Explorer.jsx`·`visualModel.js`·`ChartSurface.jsx`. 시행·비교는 `Weeks.jsx`·`../guided/Journal.jsx`·`../../lib/weeklyLoop.js`. 모니터는 `../guided/MonitorDesk.jsx`·`../../lib/spendMonitor.js`.
- 예산 목표 · `../tools/BudgetAllocation.jsx`의 두 안 → `../ds/ResultActionCard.jsx` → `useInstallGoal.js`·`installGoal.js`. 그래프와 주간 보고서가 같은 비교를 사용한다. 보고서 초안은 `../../lib/reports/draftBlocks.js`를 따른다.
- [작업 기준](../docs/harness/playbook-v2.md) · 별도 로컬 HTML 조립은 `build/atlas/pack.cjs`, 검수는 `build/atlas/paths/`. 두 경로 모두 Git 제외.

## 고객·실험·커머스 확장 (2026-10-21)

- `lib/advanced-marketing/registry.js`: 5-32~5-43 도구·라우트·그룹·입력·설정 정본. `fields.js` 입력/의미 역할, `catalog.js` 검색·가이드·여정, `demo.js` 합성 예시.
- `lib/advanced-marketing/reading.js`: 도구별 방법·해석·입력 설명. `workedExamples.compute.js` → `workedExamples.json`·`guideSummaries.json`: 기존 데모·엔진의 계산 예제와 공용 안내용 첫 문장. `workedExamples.test.js`에서 재계산 일치 검증(UPDATE_ADVANCED_EXAMPLES=1로 갱신). 전체 해설은 해당 도구·서버 템플릿에서 읽는다.
- `components/tools/AdvancedMarketingAnalysis.jsx`: 공용 업로더 → 명시 분석 → 취소 가능한 worker → 결과 카드·상세표·다운로드. `advanced-marketing/AdvancedFigure.jsx` 결과 표에서 파생한 SVG.
- `lib/advanced-marketing/{input,execute,analysis.worker,errors}.js`: 원본 셀 보존, 엔진 디스패치, 작업 격리, KO/EN 오류. 기존 수학 엔진은 사용 경로를 변경하지 않음.
- `utils/advanced-marketing/`: 거래·RFM(`transactionMath`), 순서 퍼널(`eventMath`), CUPED/프로모션/CRM(`experimentMath`), BG/NBD·Gamma–Gamma(`clvMath`), 지역 합성 대조(`geoMath`), B2B(`pipelineMath`), 조건부 로짓(`conjointMath`), 장바구니/도달/품질(`commerceMath`). `commonMath`는 새 엔진 전용 엄격 파서·추정 도구.
- `lib/analysis-export/svgSnapshots.js`: 내보내기 시 명시된 SVG만 브라우저에서 PNG로 변환. 설정과 전체 결과는 XLSX 계산 시트에 보존.
- 검증: `utils/advanced-marketing/engines.test.js`, `lib/advanced-marketing/catalog.test.js`, `AdvancedMarketingAnalysis.smoke.test.jsx`, `e2e/advanced-marketing.spec.js`.

## 1. 디렉토리 트리 (핵심)

결제 기간 migration: `scripts/payment-periods.sql` ← `scripts/migrate-payment-periods.mjs` (npm prestart). 계정 연장 구간: `gop_paid_until` SQL 함수. 운영 알림: `src/instrumentation.js` → `lib/account/accountMailWorker.js` → `accountMail.js`.

```
v2-migration/
├─ src/
│  ├─ app/                          # App Router — KR/EN을 route group으로 분리
│  │  ├─ (ko)/[[...slug]]/          # ★ KR dispatch: page.js + PageClient.jsx + error.js + not-found.js
│  │  ├─ (en)/en/[...slug]/         # ★ EN dispatch: page.js + PageClient.jsx + error.js
│  │  ├─ (ko|en)/blog/·glossary/    # 블로그·용어사전 (fs MD 파이프라인, routeMap 밖) + blog/tag/
│  │  ├─ (ko|en)/calculator/        # 계산기 허브 + [slug]
│  │  ├─ (ko|en)/diagnose/·contact/·privacy/·terms/·templates/
│  │  ├─ (ko|en)/weekly-review/·weekly-report/   # 주간 리뷰(핵심) · 주간 리포트
│  │  ├─ sitemap.js·rss.xml/·(en)/en/rss.xml/·llms.txt/  # SEO 파생(공개 routeMap + 발행 콘텐츠, 개수 하드코딩 금지)
│  │  ├─ layout.js·global-error.js               # 폰트·SEO 메타·GTM/GA4·초기 테마·<GaPageviews/>
│  │     └ 소셜 카드는 public/og-card.png 한 장 (scripts/build-og-card.mjs로 재생성, 빌드타임 생성 없음)
│  │  └─ globals.css                             # ★ 전 디자인 시스템 (단일 파일, 쪼개지 말 것)
│  ├─ store/useDataStore.js         # ★ SSOT: Zustand — IA·csvGroups·csvData 미러·필터·라우트·viewConfig
│  ├─ utils/                        # ★ 순수 통계엔진 (*Math.js, 수학 불변·골든) + 표시/데이터 헬퍼
│  │  └─ metrics/                   # 지표 SSOT: metricRegistry·customMetric·chartBuilder·metricView
│  ├─ lib/                          # 도메인 로직 (라우팅·SEO·데이터임포트·분석라우터·analysis/webr 고급엔진…)
│  ├─ workers/                      # dataPreparation·xlsxParse·dashboardVerdict·forecastSelection
│  └─ components/
│     ├─ ds/                        # ★ 공용 데이터 UI (§12.21·§12.27)
│     ├─ assistant/                  # 결과 작업대 UI(구 도치 — 마스코트는 2026-11-06 제거) (분석 엔진/원본 데이터 소유 안 함)
│     ├─ VideoTutorialHelp.jsx       # RootDocument 공용 영상 도움말 + CsvUploader/Sheets 인라인 진입. lib/videoTutorials.js → 문구·주제·자막 SSOT, scripts/tutorials/ → 실제 UI 시연·정적 영상 생성
│     ├─ tools/                     # route별 도구 1 컴포넌트
│     ├─ dashboard/                 # 5-2 운영 대시보드 + 필터바 + 커스텀차트
│     ├─ data-import/               # 업로드 후 판정 UI (기준바·가능분석·품질리포트·이력)
│     ├─ landing/·seo/·calculators/·sops/
│     ├─ SubscriptionPage·SubscriptionPlanComparison·SubscriptionReportPreview·SubscriptionFirstSaveOffer  # Free/Pro 구분·첫 무료 저장 안내·결제 진입 (KO/EN 공용)
│     ├─ ProjectContinuationGate  # 저장된 프로젝트 + Pro 없음 + 새 CSV(또는 CSV 변경) → Pro / 프로젝트와 떼어 분석 / 취소 (lib/project/continuation, store admitProjectImport)
│     ├─ SubscriptionCheckout       # 위젯 준비→클릭 시 주문·계측 / 입금 대기→상태 조회→계정·쿠키 이용권 복원
│     ├─ AccountArchive             # lib/account/accountServer·accountClient: 계정·허용목록·HTML 콜백 실패 안내
│     ├─ blog/                      # 블로그 읽기 계측(BlogReadTracker) + 넛지 A~E: BlogCsvAnalysis+BlogExampleChart(A 예시 결과, lib/blogExamples/data.json)
│     │                             # BlogReadingBar(C) · BlogSelfCheck(D, lib/blogSelfCheck) · BlogSituationCheck(B, lib/blogSituationCheck) · BlogArrivalStrip(E, 도구 첫 줄)
│     │                             # lib/blogPracticeData.js → demoData + download.csvBody 브라우저 합성 CSV·원본 일치 확인; growthUseCases → 발행 글 하단 후속 경로
│     ├─ ToolPageOutro.jsx      # ★ 하단 마감 박스 = 경계선 + 다음단계·참고자료·관련글 (§12.30)
│     ├─ GuideAnswer.jsx        # 가이드 질문·한 문장 답 (본문 위, 접기 바깥)
│     └─ Header/Sidebar/Footer/CsvUploader/GlobalModals/StartGate/WeeklyReview…  # 셸
├─ content/blog(-en)/·glossary(-en)/   # 발행 원고 (fs가 SSOT)
├─ ARCHITECTURE.md (이 파일) · claude-ux.md (UX 원칙)
└─ package.json  # test=vitest --project golden · test:smoke=--project smoke · test:all=둘 다
```

## 2. 라우트 → slug → 컴포넌트
**Path 라우팅**: URL → `src/lib/routeMap.js`(slug↔id SSOT) → `PageClient`가 컴포넌트 디스패치. **route id 불변**(AGENTS.md §4.1), slug↔id 매핑층뿐. 사이드바=`<Link href>`, store `currentRouteId`는 URL 미러. `sitemap.js`는 `isRoutePublished()`+발행 콘텐츠에서 파생(개수 하드코딩 금지).
`publication` 필드: 없으면 공개 · `"subtool"`(5-18 하위 진입) · `"preview"`(9-2·9-3·9-7, IA에서 `hidden:true`) · `legacy:true`(구 id → 현 도구 redirect).

| slug (URL) | id | 컴포넌트 |
|---|---|---|
| `/` | home | LandingPage → 상황 고르기(`lib/finder` 7개 상황 → `/start?situation=`) + 파일 놓기(CsvUploader dochi 변형 → `/dochi-result`) + landing/OperationsSamplePreview + HomeReading(서버 발행 글) |
| `/tools/operations-planner` | 5-31 | OperationsPlanner → lib/operations/operationsIntervals · operationsScenario(추천안) · operationsSelection(사람이 고른 실행안·예측·저장 초안) · operationLoop(기록·검토·예측 대조) · actionContract(기록 계약) → OperationsPlanBoard · OperationsPlanSaveDialog · OperationsDecisionEvidence · OperationsActionLoop/Queue · OperationsForecastCheck · OperationsMetricEvidence |
| `/dashboard` | 5-2 | Dashboard → dashboard/* |
| `/tools/campaign-variance` | 5-21 | tools/CampaignPvm.jsx (PVM) |
| `/tools/budget-allocation` | 5-3 | tools/BudgetAllocation.jsx · `?view=headroom` → tools/MarketingEfficiency.jsx(증액 여력, 내부 id 5-22 — 옛 `/tools/campaign-saturation`은 301). 보기 판정 `routeMap.resolveBudgetView`, 흡수 판정 `absorbedToolIds`·`analysisToolIds`·`hostToolId` |
| (운영 플래너 흐름) | — | `lib/operationsFlow`(단계↔상세 도구 표) · 상세 도구 제목 위 `ds/OperationsFlowNav`(PageClient KO/EN, 5-3 보기 고르기) · 플래너 단계의 `tools/OperationsDetailLinks`(9-6은 소재 그룹으로 넘기되 올린 소재 파일은 덮지 않음) · 분석 찾기 묶음 카드 `lib/finder/analysisFinder` `FINDER_CARD_GROUPS` |
| `/tools/experiment-analysis` | 5-4 (+5-7·5-15 legacy) | tools/AbTestHoldout.jsx (A/B) |
| `/tools/incrementality` | 5-23 | tools/Incrementality.jsx (통제군·전후 on/off) |
| `/tools/brand-campaign-incrementality` | 5-24 | tools/BrandCampaignIncrementality.jsx (ITS·AR(1)) |
| `/tools/vif-multicollinearity` | 5-25 | tools/MulticollinearityChecker.jsx (채널 지출 VIF·상관) |
| `/tools/asa-keyword-finder` | 5-26 | tools/AsaKeywordFinder.jsx (Exact 승격·CPT 조정) |
| `/tools/aso-store-conversion` | 5-27 | tools/AsoStoreConversion.jsx (스토어 퍼널·믹스 vs 효율 분해) |
| `/tools/marketing-response` | 5-18 | tools/MarketingResponse.jsx (MMM·회귀·예측) |
| `/tools/paid-organic-trend` | 5-18-paid-organic | tools/PaidOrganicTrend.jsx |
| `/tools/marketing-trend` · `/tools/cannibalization-diagnosis` · `/tools/mmm-contribution` · `/tools/marketing-forecast` | 5-18-{trend,cannibal,mmm,forecast} | MarketingResponse.jsx (stage 진입) |
| `/tools/aha-moment` | 5-20 | tools/AhaMomentFinder.jsx |
| `/content/element-analysis` | 9-1 | tools/ContentElementAnalyzer.jsx |
| `/content/freshness` | 9-6 | tools/CreativeAnalyzer.jsx (소재, 구 5-6 통합) |
| `/content/killer-content` | 9-2 | tools/KillerContentFinder.jsx → AhaMomentFinder `domain="content"` |
| `/content/traffic-variance` | 9-3 | tools/ContentTrafficVariance.jsx → CampaignPvm `domain="content"` |
| `/content/dashboard` | 9-7 | tools/ContentDashboard.jsx → Dashboard `domain="content"` |
| `/start` | start-gate | StartGate.jsx = 분석 찾기: finder/AnalysisFinder(상황·파일 종류(`?file=`)·검색·카드·저장, 카드의 준비 방법 창 = finder/AnalysisDataPrep) + 업로드 → 제출 뒤 파일 한 줄(`lib/data-import/uploadSummary`) + AssistantWorkspace 세 칸(`lib/assistant/dataReadiness` → `ds/ToolIndex nearInfo`). `/data-guide`는 301 |
| `/guide` | guide-index | GuideIndex.jsx |
| `/guide/<kebab>` | 1-x~4-x·8-1 | sops/SopContent.jsx |
| `/weekly-review` | — | `ProjectReviewWorkspace.jsx`(프로젝트 목록/이름 H1) → `weekly-review/WeeklyReviewScreen.jsx` → `WeeklyReview.jsx`(결정 인박스). 저장=`ReviewSaveDialog.jsx`(로그인·유효 Pro·프로젝트 선택; 첫 체험은 선택한 초안 메모의 계정 보관 동의 후 시작) → `lib/project/saveReview.js`(이름+결정 원자 저장); 열기=`ProjectReviewLink.jsx`(저장한 프로젝트 복원 후 이동). 저장 시 CSV 이동 없음 |
| `/weekly-report` · `/diagnose` · `/calculator[/slug]` | — | WeeklyReport · DiagnoseRouter · calculators/* |
| `/growth-funnel` | — | GrowthFunnelReport (noindex — sitemap 제외) |
| `/blog[/slug]` · `/blog/tag` · `/glossary[/slug]` | — | fs MD 파이프라인 (routeMap 밖). `lib/blogTags.mjs` → 태그 분류·구 태그 이동(`next.config.mjs`); EN 태그는 블로그 목록으로 |
| `/templates` · `/templates/[slug]` | — | TemplateDownloadCard · 템플릿 상세(`lib/templateCatalog.js`) · 플랫폼 파일 그대로 올리기(`PlatformExportGuide` ← `lib/platformExports.js`) |
| `/compare` · `/compare/[slug]` | — | ComparePage.jsx · 방법 비교 SSOT(`lib/compareContent.js`) |
| `/manuals` · `/share` | — | 방법론 PDF 공개 · 결론 공유 수신(`SharedDecision`, noindex) |
| `/privacy` · `/terms` · `/contact` | — | PolicyPage |

**Content Analytics(9-x)**: 퍼포먼스 엔진의 도메인 리라벨 — 수학 불변, 라벨팩 SSOT=`utils/contentDomain.js`, CSV 격리 그룹 `content_*`. PageClient 폴백 가드 `!startsWith("9-")`(SopContent 누수 차단). SECTIONS는 `analysis`로 흡수(사이드바 자동), slug `/content/*`는 SEO·북마크 보존.

### 결과와 이미지의 해석 맥락 (2026-09-27)

`ResultActionCard`의 `scopeEvidence`가 화면 기간과 내보내기 기간을 함께 공급한다. 가벼운 `figureContext`를 `AnalysisExportProvider`로 넘기며, PNG를 위해 전체 워크북을 계산하지 않는다. `FigurePngButton` → `figureExportContext`가 제목·확인된 기간·예시 여부·판단 보류를 정리하고, `chartUtils`와 `figureImage`가 같은 줄바꿈·머리말 그리기를 사용한다. 미확인 기간을 다운로드 날짜로 대체하지 않는다. 구성비는 방향성 없는 `lowerIsBetter: null`, 증분 그림은 카드와 같은 설계 확인 조건을 사용한다.

## 3. 도메인 매핑 (도구 UI ↔ 순수 엔진)
| 도구 (UI) | 엔진 (`utils/`) | 비고 |
|---|---|---|
| BudgetAllocation.jsx | 배분 엔진 = `lib/budgetPlanner/allocationAdapter`(→ `runBudgetPlanner`) · 관측·곡선 그림은 `allocationObservations` · `allocationModels` · `allocationRegime` · `allocationConfidence` | 실행 방식(이번 실행안/목표 배분)·주간/D7·최근 구간·기존 유지 비교. 플래너 근거 구역 `tools/AllocationPlannerPanels.jsx`(결론 카드 `AllocationActionSummary` · 자세히 보기의 예측·상태·분해·소재). 조건은 한 줄 + "조건 바꾸기" 창. `analysis-export/allocationCostWorkbook` → Cost 입력 수식 예측 |
| MarketingEfficiency.jsx | `satMath.js`(SAT_MATH·satBuildPoints) + allocationMath | 포화지수 = 한계÷평균 |
| (계층형 예산 플래너 — 5-3 엔진) | `lib/budgetPlanner/*` 준비 `preparePlanner`·배분 `allocatePlanner` · 5-3 연결 `allocationAdapter` · 시나리오·경고 `plannerScenarios` · 결론 카드 할 일·확인할 점 `allocationActions` · 계획 대비 실적 `planReview`(직렬화 `planSnapshot` — 결정 기록 v16 `allocationPlan`) · 화면 이름 `plannerLabels` · 규칙 SSOT `plannerConfig` | 요일 백피팅 곡선·범위 적합성·신규 소재 수명주기·PVM 연결·원인 판정·제약 배분·예측/백테스트. 결과 작업대 5-3 카드도 어댑터를 쓴다. `/weekly-review`가 `planReview`로 저장 배분안을 효율 CSV와 대조. 기존 ALLOC_MATH·PVM_MATH·CREATIVE_* 재사용, 수정 없음. 스펙 `docs/hierarchical-budget-planner-spec.md` |
| CampaignPvm.jsx | `pvmMath.js` (PVM_MATH) + `pvmExport.js` | Bennet 분해·rollup. 별도 `efficiencyStages.js`가 집계 CPM·클릭·설치·가입 비율의 순서 평균 단가 기여를 계산하고 `PvmEfficiencyStages.jsx`가 단계별 전후 값·변화·기여를 표시 |
| CreativeAnalyzer.jsx | `creativeMath.js` (CREATIVE_MATH/FATIGUE/STATS) + `factorialAnovaMath.js` + `creativePredictiveModel.js` + `lib/analysis/webr/randomForest.js`·`svm.js` | WLS·피로도 + Concept Matrix 조합 상호작용(Type II ANOVA). 독립 소재 grain으로 집계한 뒤 표본·변수 조건을 충족할 때만 RF/SVM을 같은 5-fold에서 비교하고, 채널 통제 후 전역 Shapley R²를 속성별로 배분한다. RF 중요도와 Shapley R²는 예측/설명력이며 방향·인과·개별 소재 SHAP이 아님 |
| AbTestHoldout.jsx | `abTestMath.js` (STATS) | z-test·bayesian·powerCurve·`fisherExact2x2`(저전환 구간에서 판정 기준을 정확검정으로 이동)·`holmAdjust` |
| Incrementality.jsx (5-23) | `incrMath.js`(통제군) + `incrPrePostMath.js`(전후·DiD·Welch) | 3방법 탭, CSV 그룹 독립 |
| BrandCampaignIncrementality.jsx (5-24) | `brandIncrementalityMath.js` | ITS·AR(1) 추론·HAC 소표본 보정·rho 프로파일 구간 |
| MulticollinearityChecker.jsx (5-25) | `modelDiagnostics.js` (`computeVif`·`correlationMatrix`) | MMM 전 지출 패널의 VIF·Pearson/Spearman 상관 강건성 진단. 높은 VIF는 기여도 분리 거부 신호 |
| AsaKeywordFinder.jsx (5-26) | `asaKeywordMath.js` | 검색어별 Exact 승격·제외 검토, 예산 소진률·목표 CPA 기반 CPT 증감 후보 |
| AsoStoreConversion.jsx (5-27) | `asoStoreMath.js` → `pvmMath.js` | 조회=cost·설치=result로 PVM에 위임. 스토어 전환율 변화를 트래픽 구성(mix) vs 소스별 효율(rate)로 분해 + `dailyConversionSeries` 추이 차트. 유입 소스는 `store_source`(광고/오가닉 `source`와 다른 축) |
| SubscriptionSurvivalAnalysis.jsx (5-28) | `subscriptionSurvivalMath.js` | 핵심 액션 관측 에피소드별 Kaplan–Meier·Greenwood 구간·이산 해저드·RMST·log-rank·관측기간 반복 가치. 구독은 입력 프리셋 중 하나이며, 중도절단을 반영하고 분류 모델이나 장기 외삽은 하지 않음 |
| SegmentCompositionChange.jsx (5-29) | `segmentCompositionMath.js` ← `lib/segment-composition/segmentPanel.js`(SegmentPanelV1 정규화)·`profileSegmentCandidates.js`·`mappingSignature.js` + `data-import/SegmentRoleMapper.jsx` | 세그먼트 축을 표준키로 고정하지 않고 **사용자가 원본 컬럼에 역할을 선언**한다. long/wide/rate 세 shape을 한 계약으로 정규화한 뒤 분포 TVD·멤버 %p·Mix/Rate/Interaction 무잔차 분해·순증 구간을 계산. 관측 분해이며 인과가 아니고, 표본 미달·비배타 축은 숫자 대신 사유 코드를 돌려준다 |
| └ 자동 선언 (5-29) | `lib/segment-composition/autoDeclare.js` | 업로드 즉시 기간·인원수·비용·단위·범위·축을 잡고 **남은 구분 컬럼 전부**를 축으로 돌린다. 애매한 컬럼(0/1·연속형·다중값)은 확인 목록으로 남기고, 사용자가 매퍼를 건드리면 멈춘다 |
| └ 운영 지문·인과 확인 (5-29) | `segmentOpsMath.js` · `segmentCausalMath.js` ← `regMath.js`(REG_STATS.ols) | 비용 이동·CPA×볼륨 2×2·기간 스캔·반복성은 **가설을 좁히는 관측 신호**. 인과는 대조 범위가 선언됐을 때만 열리고(단위·기간 FE + 단위 군집 견고 SE), 사전 추세 위반·위약 실패면 결과를 닫는다. 매개 경로는 식별 불가로 제공하지 않음 |
| MarketingResponse.jsx + marketingResponseModel.jsx | **엔진이 두 벌이다** — 기본·예측 경로는 `mmmMath.js`(기여분해+`mmmForecast`), `mmmMode`가 `classic`·`prism`이면 `mmmMathPr416.js`(PR #416 시점 모델의 동결 스냅샷, `MMM_PRISM_MODEL_CONFIG` 보유). 두 파일은 module-level 심볼 708개를 **같은 이름·같은 본문**으로 공유하므로 한쪽만 고치면 다른 모드에 반영되지 않는다 — 통합하지 말 것(핵심 알고리즘 17개는 의도적으로 갈려 있고 classic 재현성이 그 이유다). 대신 `mmmEngineDivergence.test.js`가 공유 심볼의 분기를 감지한다. 그 외 `regMath.js`·`responseCannibRank.js`·`mmmPriorMath.js`·`mmmBusinessSeasonality.js`·`krLunarHolidays.js`(설·추석 주 달력 — 예측의 미래 명절 더미·연간 유사 정렬) + `lib/analysis/webr/mmmElasticNet.js`. `regForecastMath.js`(`REG_FORECAST`)·`regLabMath.js`는 화면이 쓰지 않는다(예측은 `mmmBayesianForecast`) | UI/상태와 모델·차트·export 분리. WebR glmnet은 동일 시간창의 **예측 챌린저**일 뿐 기여·인과 모델을 자동 대체하지 않음 |
| AhaMomentFinder.jsx (5-20·9-2) | `ahaMath.js` (AHA_STATS) | gridSearch·F1/Lift. `domain` prop로 공용 |
| ContentElementAnalyzer.jsx (9-1) | `regMath.js` (REG_STATS.ols) + `utils/outcomeType.js` + `lib/analysis/webr/logisticRegression.js`·`rateRegression.js`·`countRegression.js`·`mixedModel.js`·`randomForest.js` | **종속변수 척도로 모형을 고른다**: 0/1=binomial · 0~1 비율=beta(로짓) · 카운트=Poisson→과산포면 negbin · 그 외=기존 JS HC3·BH. 반복 단위 열을 고르면 lme4 random intercept(수동 실행). 100행+이면 Random Forest와 동일 교차검증으로 예측력 비교. RF 승리는 예측 레이어 후보일 뿐 회귀 추론은 유지 |
| dashboard/* (5-2) | `dashboardAggregator.js`(getMappedRows·KPI)·`ltvMath`·`funnelMath`·`segmentMath`·`anomalyMath`·`pacingMath`·`cohortMath`·`seasonalityMath`·`responseMath` | 탭별 순수 math 추출 완료(골든 커버) |
| 결론 카드 (전 도구) | `dashboardVerdict.js`·`analysis-results/*QuickSummary.js` | 판정은 **도구별 렌더 유틸**, 공용은 카드 셸뿐(§12.27) |
| (공통) | `chartUtils.js`·`format.js`·`download.js`·`toolGuide.js`·`demoData.js`(seededNoise)·`testFixtures` | 차트·표시포맷·CSV출력·업로드 설명·픽스처 SSOT |
| (공통) | `lib/toolDemo.js`(예시 슬라이스 조립 — 도구 예시·홈 샘플 공용) · `lib/sourceCurrencyPreference.js`(원본 통화 기본값: 계정 → 브라우저 → 화면 언어, 스토어 `withDefaultSourceCurrency`가 효율 업로드에 채움) | 예시 곧장 결과 · 통화 선언 생략 |
| (공통 그룹 비교) | `groupComparisonMath.js` | Welch·대응 t·순위 검정·Welch ANOVA/Games–Howell·Kruskal–Wallis/Dunn-Holm·χ²/Fisher. 방법은 결과 척도와 사용자가 선언한 설계/추정대상으로만 선택 |
| (지표/커스텀) | `utils/metrics/`: `metricRegistry.js`(파생지표 SSOT)·`customMetric.js`(N항 조립, eval 없음)·`chartBuilder.js`·`metricView.js`(hidden/order/sizes) | UI=`ds/CustomMetricBuilder`·`CustomChartBuilder`·`InlineCardEditor`·`MetricConfigPanel`. 스펙: `../docs/custom-metrics-data-config-spec.md` |
| (모델 진단) | `modelDiagnostics.js` + `lib/analystCapabilities.js` | 기존 적합 불변, 잔차·영향점·VIF·HC3 민감도. capability 선언 화면만 `ds/ModelDiagnosticsPanel` 렌더(현재 9-1) |
| (데이터 임포트) | `lib/data-import/*` + `csvConstants.js` | V1 프로파일·정규화·**도구 스코프 매핑 후보/충돌**·xlsx·wide→long·헤더행 탐지. V2=`data-import/schema/*`(전역 canonical registry·legacy migration·파생 도구 인벤토리) → `profiler/*` → `semantic-mapper/*` → `canonical-v2/*`; 업로드 시 병행 생성하지만 V1 엔진 입력은 아직 불변 |
| (결과 자율화 — 레시피·단어 사전) | `lib/recipe/recipe.js` + `lib/vocabulary/*` | 명령 입력창 단어(`commonWords` + 도구 전용 단어) → 레시피 단계 `{id, params}` → `foldSteps`가 기본값에서 데이터·보기·내보내기 상태를 파생(단계만 저장). 한글 매칭 `hangulMatch`(접두·IME 자모·초성·조사). CSV → 단어 context `dataContext`(매핑된 축=우리 용어+컬럼 힌트, 매핑 안 된 컬럼=이름 그대로, 대소문자 자동 합치기, 매핑+축 한 번에 `toSelection`). 도구 전용 단어 `vocabulary/tools/*`. 화면 부품 `ds/RecipeCommandInput`(콤보박스·칩). 5-21 어댑터 `lib/recipe/pvmRecipe.js`(축 keys·행 준비·보기·지난달 비교·한계 제외) → `CampaignPvm` `buildPvmCache`. 매핑 한 컬럼 변경 SSOT `lib/data-import/applyMappingChange.js`(CsvUploader와 공유). 도구별 사전 등록 `lib/recipe/toolVocabulary.js`. 계정 저장 `app/api/account/recipes` + `lib/account/recipeContract.js` + `lib/recipe/useAccountRecipes.js` + `account/UserRecipeSettings`. 다운로드 설정 `lib/analysis-export/exportOptions.js`(→ `ResultActionCard exportOptions`). 총괄 계획 `docs/result-autonomy-roadmap.md`. 사용자 데이터 값 단계는 `partitionForSync`로 기기 전용. 스펙 `docs/result-autonomy-spec.md`. 5-21·5-22 배선. 5-22=`saturationRecipe.js`·`saturationWords.js`, 공용 행/필터=`recipeRows.js`·`sharedFilters.js`. `figureExportSettings` + `AnalysisExportProvider`로 카드 밖 그림에도 옵션 연결. 다음 5-3 → 5-2 |
| (분석 라우터) | `lib/analysis-router/*` | 도구별 필수 개념·행수·기간 계약 → 가능/주의/불가 + 추천 우선순위. `analysisMethodRouter.js`는 canonical outcome profile·사용자 선언 설계·추정대상에서 방법 후보/명시 실행 WebR 메타를 고르며, `toolId`·원본 헤더로 설계를 추측하지 않는다. `foreignGrain` 계약(5-20·9-1)은 grain이 달라 항상 차단하되 필요한 컬럼을 `TOOL_GUIDE`에서 파생해 안내 |
| (WebR 고급 분석) | `lib/analysis/webr/*` | `kind:"advanced"` registry만 허용. `rateRegression`(betareg·0~1 비율)·`countRegression`(MASS·Poisson→과산포면 negbin)·`mixedModel`(lme4·random intercept, **가장 무거운 다운로드 — 자동 실행 금지**). 척도 판별은 `utils/outcomeType.js`. 단일 lazy R/Wasm runtime+직렬 작업 큐. `sandwich` 로지스틱·`randomForest` 예측 챌린저·`svm` RBF 비선형 챌린저·`glmnet` MMM 시간순 챌린저. 같은 검증창에서 5%+ 개선과 복수 fold가 있어야 예측 교체 **후보**, 기여·인과 엔진은 불변 |
| (결정 검토) | `lib/decisionReview.js`·`decisionComparableActual.js`·`decisionComparisonScope.js`·`forecastReview.js` | 결정 기록 스키마(v11: 관측 이력 `episodes` — 한 결정은 여러 번 관측되고 `actual`·`learning`은 최신 관측의 미러다, §12.24b / v10: 가드레일 목록 `guardrails`)·기준일+N일 비교 후보·데이터 범위 스코프 |
| (결정 목표) | `lib/decisionGoals.js` | 도구별 목표·가드레일 후보 SSOT. 방향을 추측하지 않고 도구가 선언한다. 자동 판정 밖 목표는 `rerun:` 접두사로 구분. 커버리지는 `publishedToolIds()` 파생 가드 |

## 4. 상태 & 데이터 흐름 (SSOT)
- **전역 상태 = `src/store/useDataStore.js`(Zustand)**: `currentRouteId`(URL 미러)·`IA`/`PHASES`·`dashboardFilter`·`isDarkMode`·`isCmdkOpen`·`viewConfig`·`decisionRecords`·`analyzedByGroup`. `requestAd(cb)`는 광고 제거 후 남은 no-op 래퍼(§12.26).
- **persist**: 설정만 localStorage(`viewConfig`·`customMetrics`·`customCharts`·`analystMode`, name `mkt_view_config`, `partialize=persistPartialize`). **원본 CSV·매핑·필터 Set은 절대 저장 X**(§2.2). 결정 요약과 업로드 원본(IndexedDB 워크스페이스·90일 만료·`/storage` 삭제)은 `decisionPersistenceEnabled`가 켜져 있고 Pro가 유효할 때만 새로 저장·수정되며 **기본값이 ON(opt-out)** 이다 — 동의 배너는 과거 거절 사용자에게만 뜨고, 신규 사용자에게는 저장 후 안내가 대신 나간다. 서버 전송은 어느 경우에도 없다. 서버/테스트엔 `noopStorage` 폴백.
- **CSV 그룹 스코프**: `csvGroups` 슬라이스 = `efficiency`·`creative`·`experiment`·`response`·`aha`·`incrementality`·`brand_incrementality`·`collinearity`·`asa_keyword`·`aso_store`·`subscription_survival`·`segment_composition`·`content_attr`·`content_aha`·`content_traffic`·`content_dashboard`. `csvData`=활성 그룹 **미러**(`setCurrentRouteId`가 스왑, `setCsvData`가 활성 그룹+미러 기록). **소비자는 `s.csvData`만 읽는다.**
  - `TOOL_GROUP`(`lib/toolGroups.js`)이 `라우트 id → 그룹`, **`DATA_GROUPS`(=그 값 집합)가 그룹 목록의 SSOT**. 세 맵(`csvGroups`·`analyzedByGroup`·`dashboardFilterGroups`)은 `buildGroupMap()`으로 **파생**하므로 라우트만 추가하면 자동으로 따라온다(PR #610). 손으로 나열하던 시절 누락된 키가 미러를 `undefined`로 만들어 도구가 렌더 throw로 죽었다(5-24, PR #608) — 다시 나열식으로 되돌리지 말 것. 구조 가드는 `useDataStore.test.js`.
  - CSV를 **쓰는** 라우트는 도구가 아니어도 `TOOL_GROUP`에 등록(`start-gate`→efficiency). 읽기·쓰기 그룹이 갈리면 업로드가 사라진다(PR #604).
- **데이터 파이프라인**: 업로드(`CsvUploader.jsx` — PapaParse/xlsx 워커 + **도구 스코프 자동매핑** `lib/data-import/mappingContract.js`) 또는 공개 시트(`GoogleSheetConnect.jsx`, 브라우저 직접 조회) → `csvData`+`canonicalData`(정규화 공통 레코드) → **`getMappedRows(csvData)`**(표준키 행, **cost↔spend 별칭 채움**) → 도구별 엔진 입력 → 순수엔진 → 렌더. 앱 서버 경유 없음, 원본 행·`canonicalData`는 영속화하지 않음.
- **계산 게이트**: `analyzedByGroup[group]` + `isGroupAnalyzed` 뒤에서만 무거운 compute. 매핑 변경=시그 변경=결과 자동 숨김.
- **WebR 게이트**: 기본 분석 완료 뒤 지원되는 고급 분석만 사용자가 별도 실행한다. `webr`는 동적 import하고 패키지는 runtime당 1회만 mount한다. 원본 헤더·CSV 문자열은 R 코드에 삽입하지 않고 검증된 숫자열을 안전한 내부 alias로 bind한다.

## 5. 글로벌 스타일 (CSS/테마)
- **`src/app/globals.css`** — 전 디자인 시스템, 단일 파일. **CSS Modules로 쪼개지 말 것**(토큰 스코핑 불가).
- **토큰**: `:root{--bg-1·--text-muted·--border·--primary…}`, 다크/라이트는 **`body.light-mode` 오버라이드**. `layout.js` 초기 스크립트가 첫 페인트 전 테마 반영, `refreshMountedChartThemes()`가 마운트된 canvas 갱신.
- **타입**: 자체 호스팅 — 본문 Wanted Sans·제목 Pretendard(`app/korean-fonts.css`), 코드만 JetBrains Mono. 계약은 `app/typographyFontContract.test.js`.
- **Paper & Ink 재설계**(2026-11-09): `globals.css` 맨 끝(레이어 밖) "2026-11 Paper & Ink" 블록이 종이/잉크 토큰·잉크 상단 띠·열린 구획(`.app #content :is(...)`)을 소유한다. 옛 흰 면 `!important` 규칙은 원 자리에서 열린 구획 값으로 바뀌었다.
- 공용 클래스 전역: `.chart-container`·`.callout`·`.block`·`.ab-pill`·`.cmdk-*`·`.toast-*` 등. **차트 색은 `CHART_THEME` getter**(하드코딩 hex·CSS `var()` 리터럴 금지).
- **셸 통일**: 전 페이지(도구·SOP·홈·블로그·가이드)가 `Sidebar`+`Header`+`GlobalModals`. 슬림 헤더 재도입 금지. 분석 페이지 `h1`은 `ToolPageShell` 또는 `ToolIntro` 중 하나만이고, 글자는 `toolIndex.toolDisplayTitle`(목록 이름, 검색어형 이름은 제목 밑 `.tool-instrument-header__alias`) — Dashboard(5-2)·PaidOrganicTrend도 같은 헬퍼(`e2e/tool-title-consistency.spec.js`).
- **마스코트 없음**: 도치 인사 오버레이·접수처·분석 도크·매핑 말풍선·스프라이트는 2026-11-06 제거됐다(AGENTS §12.29b). 결과 작업대 `/dochi-result`와 `dochi-workspace` 클래스는 기능이라 유지.
- **홈 데이터 접수**: 랜딩 히어로의 "파일로 시작"이 `CsvUploader entryVariant="dochi"`(이름만 남은 변형)를 쓴다. CSV/XLSX 또는 전체 공개 Google Sheets URL을 브라우저에서 읽고, 입력 준비 뒤 `/dochi-result` 결과 작업대로 보낸다.
- **응답 패널 다섯 분석**: `5-18-trend`·`-paid-organic`·`-cannibal`·`-mmm`·`-forecast`가 각각 도구(모두 `MarketingResponse`를 `isolated`로 렌더). CSV·매핑은 `response` 그룹 하나를 공유하고, 목록에 없는 `5-18`(publication="subtool")이 업로드·매핑 허브다. 필드 계약은 `csvConstants`의 `RESPONSE_PANEL_TOOL_IDS`가 5-18에서 파생.
- **유입 경로 서베이**: `assistant/SourceSurveyPopup`을 `GlobalModals`가 렌더하므로 어느 페이지로 처음 들어와도(홈·블로그·용어·가이드·도구) 같은 질문을 한 번 받는다. 주관식 한 칸이고 화면 가운데 뜨되 뒤를 덮는 백드롭이 없다(바깥은 계속 조작 가능). 판정·정규화 SSOT `lib/survey/sourceSurvey.js`(영구 차단 localStorage / 세션 반복 차단 sessionStorage), 다른 안내와의 겹침 방지 `lib/assistant/overlayPresence.js`. 저장은 `POST /api/survey/source` → `lib/survey/sourceSurveyServer.js` → `gop_source_survey`(답변·언어·분류된 진입면만, IP·계정·URL 없음). 스키마 `v2-migration/scripts/source-survey-schema.sql`은 앱 시작 마이그레이션에서 멱등 적용하며, 조회는 `v2-migration/scripts/source-survey-report.mjs`로 한다. 운영 DB 적용 여부는 배포 후 별도로 확인한다.
- **워크스페이스 목적지 SSOT**: `lib/workspaceNav.js`(홈·내 CSV 분석·원인 찾기·지난 결정의 이름/설명/아이콘) → `Sidebar` 두 변형 + `Header` 브레드크럼·검토함 + `Footer` + `GlobalModals` ⌘K.
- **도구 목록 SSOT**: `lib/toolIndex.js`(발행 도구 + 이름·질문·답·필요 컬럼을 routeMap·IA·`toolSearchContent`·`TOOL_REQUIRED_FIELDS`에서 파생) → 업로드 전 `/start`는 `lib/finder/analysisFinder`(카드: 결론 예시 `finderExamples.json` = 블로그 예시 엔진 결과 중 도구 데모로 계산한 것의 파생본·필요한 파일·같은 파일 분석), 업로드 뒤 작업대는 `ds/ToolIndex` grid. 갈래는 `lib/toolConnections.js`의 `TOOL_JOURNEY` 7개 상황(성과·예산·효과 검증·겹침·소재·스토어·유저·상품 — product-ssot §1.1c). 필요한 파일 이름·출처 묶음은 `lib/dataSources.js`(데이터 그룹별, 분석 찾기 "준비 방법"의 출처 안내 포함). 결과 화면의 "안 되는 분석" 줄은 `lib/toolDataNeeds.js`(도구별 필요한 값 한 문장, 발행 도구 파생 가드)를 쓴다.
- **예시 링크**: 도구 URL `?example=1` → `lib/exampleLink.js`(`exampleHref`, 발행 도구만) + `ds/useExampleLink`(예시 버튼과 같은 핸들러를 라우트 설정·기기 저장 부팅이 끝난 뒤 한 번). 예시 버튼을 그리는 CsvGuide·AbTestHoldout·PaidOrganicTrend가 쓰고 템플릿 카드가 링크한다. `e2e/example-link.spec.js`.
- **하단 마감**: 분석 아래는 `ToolPageOutro` 한 덩어리(`.tool-outro` 박스 + `.tool-outro__section` 구분선). 자식(`ToolConnections`·`ToolLongform`·`ToolEvidenceLinks`)은 자기 테두리·경계선을 그리지 않는다. 타이포 하한 9.5px는 `app/typographyFloor.test.js`가 강제(§12.30).
  - **5-21 파일럿**: `ToolNextStepPanel` → `ToolConnections compact`의 다음 분석 최대 2개만 펼친다. 방법·FAQ·관련 자료는 `ModalDialog` 안에서 기존 `ToolLongform`·`ToolEvidenceLinks`를 재사용하고 프로젝트 연결도 별도 명시적 버튼으로 연다. 공용 이동 계약과 기존 도구의 하단은 유지한다.
- 결과 위 맥락 줄 + 조건 바꾸기 창 `ds/ReportContext`(5-21·5-22·5-2, product-ssot §1.1c), 결론 문장 `lib/report/pvmHeadline`·`saturationHeadline`, 맨 위 "현재 입력" 줄을 그릴지(`setupBarShowsInput`) `lib/report/reportContextTools`. 5-23 결과 위 데이터·기간 한 줄은 `Incrementality` 안 `useSetupFocus`(포커스가 떠난 뒤·창이 닫힌 뒤 접기). `ReportContext`의 `onOpenChange`(창이 열린 동안 접힌 채 유지)·`actions`(줄 옆 산출물 버튼). 단독 MMM의 표시 기간·모델 선택은 `MarketingResponse` 안 `mmmPeriodControl`·`mmmModelControls`(허브는 막대, 단독은 창). 5-4 결론 `lib/report/abHeadline`. 선언 조건(실험 설계·비교 조건) 한 줄 + 확인 창 `ds/DeclaredConditions`(`CausalDesignCheck`·`ComparisonConditions`가 사용, 테스트 헬퍼 `src/test/declaredConditions`). 분석 카드 쉬운 말 `lib/finder/finderPlainCopy`(`toolIndex`가 읽음). 공용 필터 막대의 기간만 `DashboardFilterBar dateOnly`.
- 최종 결과는 `ds/ResultActionCard`(결론·근거·다음 행동) 공용 계약. 읽기 전용 기간은 `ds/ComparisonPeriods`로 표시한다. 5-21은 `ds/ResultPeriodPicker` 두 개로 분석·비교 기간을 각각 편집하고, 5-22는 같은 부품으로 분석 기간만 편집한다. UI 날짜 검증·직전 같은 길이·겹침/길이 차이 안내는 `lib/analysisPeriod.js`. `DashboardFilterBar compact`는 대상 필터를 필요할 때만 열며 기존 일반 모드는 보존한다. 핵심 그림은 `coreFigure` 슬롯으로 행동·저장보다 먼저 렌더한다. 예시 데이터면 그 뒤에 `ds/DecisionReviewPreview`(저장 안 함·조건만). 분석 후 매핑 수정은 `ds/MappingEditorDialog`(+`AnalyzedDataLine` 한 줄) — `CsvUploader`(`collapseWhenAnalyzed`)·5-20·5-24·5-29가 공유. `store.lastToolRouteId`(휘발)는 빈 프로젝트 화면의 '방금 본 분석 다시 열기'. 확인할 점 표시는 `ds/IssueMark`(`AnalysisBasisBar` tooltip·`AnalysisDetails`·`AnalysisScopeEvidence`·`EvidenceStatusBadge`가 모두 이것으로 그린다 — 문제 없으면 null). 세그먼트 컨트롤은 `ds/PillGroup`(radiogroup+Arrow/Home/End) — `.ab-pillgroup` 생마크업 신규 추가 금지. 접근성: 실제 `h1/h2`·`tablist/tab/tabpanel`·Cmd-K combobox·CSV live semantics·`:focus-visible`. 라우트별 error boundary + `global-error.js`.

## 5.1 콘텐츠 SEO·전환 경로
- **사이트 전체 여정**: `ds/JourneyProgress`(준비→근거→결정→리뷰, 가는 막대 네 칸 · 완료는 호출부가 아는 단계만 `completed`)를 홈·StartGate·도치 결과·ToolPageShell·주간 리뷰에서 공유. 홈은 `LandingPage` children 슬롯으로 실제 DochiAssistant를 도구 목록 앞에 렌더한다. `lib/siteJourney`는 범주형 최초 유입면을 탭 세션에 보관해 `analytics` 이벤트에 연결한다. 도치의 실제 실행·결과 노출은 `AssistantWorkspace`(도치 결과 화면은 `summaryHead`/`summaryFoot` 슬롯으로 결과 요약 면 하나를 만든다. 결론 밑 "어디서 · 다음"은 결론의 `nextToolId` 분석이 계산됐을 때 그 판정·행동을 올린 것이고, 5-21 채널 기여 계산은 `lib/assistant/pvmChannelDriver.js`를 홈 샘플 카드와 공유) — 요약→성과 변동 상세의 실제 기간·지표는 adapter manifest의 `comparison` → `handoffCsvToRoute` → 휘발성 `analysisHandoff`로 전달하며 새 CSV에서는 폐기한다. 결과→도구 이동은 결과가 계산한 범위(필터·비교 창, `lib/assistant/resultScope.js`)를 `handoffCsvToRoute({ scope })`로 넘겨 도구의 남은 필터를 덮고, 결론이 채널을 지목하면(`verdict.drillDown`) 그 채널만 걸러 주간 점검 일별 차트로 연다. 분석별 핵심 그림은 `assistant/ResultCharts.jsx`(어댑터 `options.variant`로 선택, 사양은 `lib/assistant/coreFigures.js` 한 곳 — 도구 화면 5-21·5-3·5-25·9-6도 `ToolCoreFigure`로 같은 그림(5-23·5-24는 `effect-interval`, 5-29는 비율 단위 `mix-rate`), 모든 차트의 PNG 받기는 `ds/FigurePngButton`(캔버스·HTML 공용, HTML은 `utils/figureImage`)), 5-3 모드 B는 `currentSpends`를 받으면 그리디와 `improveAllocationFromCurrent`(지금 배분 출발 이동 탐색) 중 예상 성과가 많은 쪽, 수동 결정은 공용 `DecisionReview`(자동 대조 범위 없음)에서 처리한다.
- **공개 범위 SSOT**: `routeMap.isRoutePublished()` + `getAllPosts/getAllTerms`. preview·내부 route와 `draft:true`는 `noindex`, sitemap/RSS/허브에서 제외.
- **메타 SSOT**: `lib/routeSeo.js`가 route별 title/description/keywords/canonical/hreflang(`ko`·`en`·`x-default`) 생성. EN SOP도 `lib/sopData.js`로 서버 HTML에 실제 본문 포함. SOP 출처·검수일=`lib/sopEditorial.js`(화면+`TechArticle` citation), 공개 도구/가이드 sitemap 갱신일=`lib/publicationDates.js`, KR/EN RSS 본문=`lib/rssFeed.js`.
- **도구 검색 진입면**: `lib/toolSearchContent.js`(공개 도구 KO/EN 롱폼·FAQ SSOT → `ToolLongform` + FAQPage JSON-LD), 역링크는 `lib/toolContentLinks.js`(forward 레지스트리에서 파생) → `ToolEvidenceLinks`. 각 도구의 `question`/`answer`는 접기 **바깥**에 렌더하고 `getToolFaq()`가 FAQ JSON-LD 첫 항목으로 올린다.
- **가이드(SOP) 검색 진입면**: `lib/guideSearchContent.js`(15개 KO/EN `question`·`answer`·FAQ + `tool`·`posts`·`terms`) → `components/GuideAnswer.jsx`(본문 위·접기 바깥) + `page.js`의 FAQPage·BreadcrumbList + `buildGuideEvidenceLinks` → `ToolEvidenceLinks`의 `tool` 그룹. 가이드는 본문이 이미 롱폼이라 `sections`를 두지 않는다. 블로그 역방향은 같은 파일의 `guidesForPost()`(posts에서 파생) → `components/seo/RelatedGuideList.jsx`. **도구 전용 게이트(`isTool`)에 가이드를 빠뜨리면 15개가 통째로 배선 밖으로 나간다(AGENTS.md §7).**
- **브랜드 사실 SSOT**: `lib/brandFacts.js`(가격·데이터 처리·결정론 등 `BRAND_FACTS` + 한계 `BRAND_LIMITS`). `llms.txt`가 여기서 파생한다. 도구 이름·설명은 여기 적지 않고 `routeSeo`에서 조회한다.
- **방법 비교**: `lib/compareContent.js`(KO/EN `question`·`answer`·비교표·`guidance`·FAQ) → `components/ComparePage.jsx` + `/compare[/slug]` KO/EN. sitemap·llms.txt는 `COMPARE_SLUGS`에서 파생. 인바운드는 `getComparesForTool()` 역인덱스 → `buildEvidenceLinks` → `ToolEvidenceLinks`(도구 9개) + 푸터 + ⌘K 개별 항목 + 사이드바 LIBRARY.
- **전환 SSOT**: `lib/contentToolRegistry.js`(발행 글/용어 → 정확한 도구). ASA 키워드 글은 5-26, 다중공선성 용어는 5-25, ASO 글·용어는 5-27로 연결한다. `contentRegistry.test.js`가 누락·죽은 route·잘못된 EN 연결을 막는다. 글 발행·필라 통합 절차는 AGENTS.md §12.24.
- **블로그 본문 내 전환 경로**: 블로그는 첫 설명 섹션 직후에 체험을 배치한다(`blogInsightRegistry`, 비-CSV 글은 `blogArticleSplit({early:true})`). 원문은 보존한다. `BlogConversionEntry`는 제목 직후 진입점이며 `lib/blogConversion`의 글별 문구를 본문·읽기 바와 공유한다. 세 버튼은 같은 native form을 제출하고 `BlogJourneyProvider`로 로딩 상태를 공유한다. 검증된 샘플 선택만 도구의 기존 예시 실행과 같은 게이트를 통과하고, 실제 업로드·데이터 교체 확인·통계 조건은 그대로 유지한다. 중간 자리는 CSV로 확인할 수 있는 글(`BLOG_INSIGHT_PLACEMENTS`)이면 **A 예시 결과 카드**(`BlogCsvAnalysis` + `lib/blogExamples/data.json` — 실제 엔진을 데모/예제 파일에 돌린 사본, `blogExamples.test.js`가 엔진과의 일치를 강제·갱신은 `UPDATE_BLOG_EXAMPLES=1`), 아니면 **D 30초 점검**(`lib/blogSelfCheck.js`, 본문 문장만 사용; 응답 뒤 `blogSelfCheckNext`의 가이드 링크). 글 끝은 모든 글에 **B 상황 확인**(`lib/blogSituationCheck.js`, 도구별 세트 + 비-CSV 글 전용 세트). 커버리지는 `lib/blogChecks.test.js`가 발행 글에서 파생해 강제한다.
- **블로그 계측·중간 개입**: `BlogReadTracker.jsx`(읽기 25/50/75/100%·세션 글 수 — 이벤트만) → `BlogReadingBar.jsx`(C: 35% 이후 하단 한 줄, 대상이 보이거나 글 끝이면 숨김, 닫으면 세션 동안 끔). 예시에서 도구로 넘어가면 `store.blogArrival`(휘발)이 남고 `BlogArrivalStrip`(E)이 데모 모달·유입 설문 대신 출처 한 줄을 그린다. 이벤트 정의는 `docs/ga4-product-events.md`.
- **사이트 디자인 계약**: `globals.css` `@layer app` 끝의 "사이트 디자인 계약" 블록(상자 한 겹·스티키 바 가장자리·굵기 3단·왼쪽 색 막대 금지·목차 폭 예약). 렌더 결과는 `e2e/design-rules.spec.js`(+`e2e/support/designRules.js`)가, 굵기 선언은 `app/fontWeightScale.test.js`가 지킨다. 그림자·그라디언트·알약·글자 팔레트도 같은 스캐너가, hover 들림은 `app/hoverLift.test.js`가 막는다.
- **흐름**: 검색 랜딩 → 용어/증거 → `seo/ContentActionPanel` → `/start?tool=<id>` 또는 직접 도구 → CSV 분석 → 결론 카드 → 다음 분석. Footer/Cmd-K/`/templates`가 공통 탈출구.

## 6. 테스트 & 린트 (배포 게이트)
- vitest **2 프로젝트**: `npm test`=golden(node — 통계·데이터·SEO registry), `npm run test:smoke`=jsdom 마운트, `npm run test:all`=둘 다. **골든 tolerance 완화 금지.** 스모크 목킹은 `vitest.smoke.setup.js`(chart.js·next-navigation·ResizeObserver·matchMedia·canvas).
- 통계 진실성 회귀 게이트: A/B 저전환·백만 표본 beta posterior, Holm 정확값·판정 반전, 회귀 역행렬 항등식, HC3 SE, BH export 의미.
- 구조 가드: `TOOL_GROUP`↔`csvGroups` 정합, 콘텐츠 레지스트리 3종 정합.
- **스모크 셋업이 버그를 가리지 않게** — `beforeEach`가 store 슬라이스를 직접 주입하면 실제 진입 경로를 우회한다. 진입 경로(`setCurrentRouteId`) 자체를 밟는 케이스를 따로 둘 것(5-24 사고).
- `npm run lint`=eslint(0 errors) · `npm run build`(컴파일 게이트).

## 7. 내비게이션 팁
- **사이드바 접기 → `src/lib/sidebarCollapse.js`**. **기본값은 항상 펼침**이고 접는 시점은 사용자가 정한다(헤더 ◧ 토글, 선택은 localStorage에 저장). 상태는 `body.is-sidebar-collapsed` 한 곳에 두어 셸을 렌더하는 10여 개 레이아웃을 각각 고치지 않는다. 접은 사용자에게만 `RootDocument`의 부팅 인라인 스크립트가 첫 페인트 전에 적용한다. **접힌 상태에서는 `.app`을 1열로 선언해야 한다** — 사이드바가 흐름에서 빠지면 남은 자식이 첫 트랙에 배치돼 본문 폭이 0이 된다.
- **효율 비교 단위 → `src/lib/efficiencyUnits.js`** (채널 → 캠페인 → 국가 중 파일에 있는 것. 결과 작업대 어댑터 5-21·5-22·5-3과 5-3 화면(`useAllocationRecipe`)이 같은 순서로 고른다 — 채널 열 없는 단일 매체 내보내기는 캠페인끼리 비교).
- **결론 금액 환산 → `src/utils/efficiencyImpactMath.js`** (효율 변화 × 관측 전환량 → 창/일/N일 환산. 예측이 아니라 산술 환산이며 호출부가 그 사실을 문구로 말한다. 소비처: `utils/dashboardVerdict.js` 5-2 결론).
- **주간 리뷰 엔진 → `src/lib/weekly-review/`** (순수 함수, 골든): `period.js` 기간 판정(요일 맞춤) ·
  `significance.js` 유의미성(크기+변동성+표본) · `snapshot.js` 주×캠페인 집계 · `router.js` 분석 라우터 ·
  `varianceBridge.js` PVM 분해 번역 · `decisionScore.js` 결정 판정 5단계 · `reportDraft.js` 보고서 조립 ·
  `snapshotStore.js` 주간 집계·프로젝트/기간 설정 보관(워크스페이스 IDB `meta`, 90일 만료·전체 삭제 연동) · `reviewPipeline.js` 전체 조립(실제 `campaign_name` 매핑, 업로드/저장 집계 비교, 기간·통화·기준 검증).
  `TOOL_GROUP[weekly-review]`는 efficiency이며 공유 업로더와 분석 게이트를 사용한다. 보고서는 KO/EN 복사·인쇄, 결정 저장 후 기존 ICS 생성기를 사용한다.
  화면은 `components/weekly-review/`. 안내 노출 판정은 `lib/weeklyReviewHandover.js`(모듈 스냅샷).
  `snapshotStore.historySeriesFor`는 기간 중복을 제외한 이력을 만들고 같은 결과를 판정 배열과 `WeeklyHistoryEvidence`의 실제 기간·값 표에 연결한다. 예측 입력은 `tools/ForecastBudgetControls`에서 원본 CSV 통화로 받아 고정 환율이 제약에 들어가지 않게 한다. `scripts/check-public-readiness.mjs`는 공개 계정·결제 설정만 GET으로 재확인하며 실거래·메일 성공을 뜻하지 않는다.
  프로젝트 기준은 `WeeklyProjectSetup`, 목표 차이·캠페인 전후 비교는 `WeeklyEvidencePanel`, 인쇄 문서는 `WeeklyReportDocument`가 렌더한다. `workspaceEvidence.js`는 기존 스냅샷 집계를 화면·CSV·보고서로 연결하며, 없는 기간이나 KPI를 0으로 보충하지 않는다. 도치 결과에서 필수 매핑을 확인한 뒤 efficiency 슬라이스를 주간 리뷰에 넘긴다.
  홈은 `#dochi-upload`와 `/weekly-review`를 주요 진입점으로 둔다. `WeeklyReviewScreen`의 `ReviewLoop`가 비교·결정·다음 검토를 연결하며, 도구의 결정 기록 링크는 `#wr-history`를 열어 저장한 결정으로 바로 이동한다. 리뷰 업로더는 `showToolGuide={false}`로 대시보드 전용 안내를 숨긴다.
- **도구 사이 결론 모순 검출 → `src/lib/assist/detectFindingConflicts.js`** (같은 `dataGroup`의 finding 방향 대조. 어느 쪽이 옳은지 정하지 않고 확인 순서만 말한다). 저장소 `store.findingsByGroup` + 정렬 `lib/assist/rankFindings.js`의 소비처는 `components/WeeklyReview.jsx`의 "이번 주 분석이 말한 것" 브리핑 하나이고, 그 화면은 이제 `/weekly-review`의 접기 섹션 안에서 렌더된다.
- **수학/통계 → `src/utils/*Math.js`** (수학 변경 시 대응 `*.test.js` 골든 확인 — 원칙적으로 변경 금지).
- **파일 없는 계산기 → `lib/calculators.js`**에서 한·영 카피·입력·공개 경로를 파생한다. `utils/upliftCalculator.js`는 배정 인원·고유 전환 인원의 관측 차이만 계산하며 기존 증분 추론 엔진과 분리한다. `CalculatorWorkbench`의 `calculator_used`는 유효한 사용자 입력 뒤에만 발생하고 숫자는 전송하지 않는다.
- **도구 UI → `src/components/tools/<도구>.jsx`** (§2 표에서 route→파일).
- **대시보드(5-2) 탭 → `src/components/dashboard/<Tab>.jsx`** (viz·scorecard·pacing·anomaly·ltv·cohort·funnel·segment·seasonality).
- **전역 상태·IA → `src/store/useDataStore.js`** / **라우트 → `src/lib/routeMap.js`**.
- **색/테마/레이아웃 → `src/app/globals.css`**.
- **차트 전역 룩·인터랙션 → `src/utils/chartGlobals.js`** (defaults·기준선 플러그인·외부 HTML 툴팁). 도구는 `import Chart from "@/utils/chartGlobals"`로만 받는다 — `chart.js/auto` 직접 import 금지(셋업 누락). 차트별 옵션은 `chartUtils.js:chartCommonOpts()`.
- **랜딩 진입 모션 → `src/utils/motion.js`(anime.js 지연로더·모션축소 가드) + `src/utils/landingMotion.js`(오케스트레이션)**. 초기 숨김은 JS가 붙이는 `.is-motion-armed`로만.
- **CSV 매핑/필드 스키마 → `src/utils/csvConstants.js` + `src/lib/data-import/*` + `src/components/CsvUploader.jsx`**.
- **CSV 그룹/슬라이스 → `src/lib/toolGroups.js` + store `csvGroups`**.
- **퍼널 이벤트 → `src/lib/analytics.js`**: 허용된 구조 메타데이터만 GA4로. 파일명·원본 행·실제 지표값 금지.
- **분석 품질 게이트**: `lib/analysis-router/executionPreflight.js`는 추천 핸드오프·도치 실행 직전의 기존 자격 검증을 공유한다. `utils/experimentQuality.js`(SRM·선택 동등성), `utils/asaRecommendationQuality.js`(성숙도·표본), `utils/ahaObservationWindow.js`(행동/결과 시간창), `lib/analysis-results/mmmDecisionQuality.js`(기존 건강도 통합)는 원래 수학 엔진 출력과 분리된 판단 보류 계층이다.
- **5-22 결과 화면**: `MarketingEfficiency`는 비고정 `ToolPageShell(stickyHeader=false)` 안에서 한 곳의 `CsvUploader`를 유지한다(매핑 편집 중 분석 게이트가 닫혀도 대화상자 마운트 유지). 결론 → `MarginalEfficiencyGapChart` → 상세 순위/곡선 → 관측 `ScaleDecisionMap` → `PeriodSensitivityPanel(variant="saturation")` 순서다. 곡선의 예산/관측 범위/R²는 선택된 기존 엔진 행에서 읽고 수학은 바꾸지 않는다. 5-21·5-22 하단은 `ToolNextStepPanel`로 다음 분석 두 개와 선택적 참고 자료 창을 제공한다. 나머지 도구의 기본 셸/하단/기간 검증 표현은 유지한다.
- **기간 민감도**: `lib/analysis-results/periodSensitivity.js`와 `ds/PeriodSensitivityPanel`은 명시 실행으로 날짜 전·후반을 나누고 기존 포화도/예산 계산을 재사용한다. 같은 예산·설정으로 비교하며 불충분한 관측·범위·제약은 보류한다. 별도 CSV는 화면 결과에서 직접 생성한다.
- **실제 분석 범위**: `lib/analysis-results/scopeEvidence.js` + `ds/AnalysisScopeEvidence`가 대시보드/PVM/구성 변화의 실제 기간·분모·필터·입력 품질을 결론과 워크북에 전달한다. 집계에서 복원되지 않는 결측률은 미집계다.
- **설계 선언**: `lib/analysis-results/causalDesignEvidence.js`와 `ds/CausalDesignCheck`는 증분/브랜드의 단위·배정·중단·동시 변경을 기록한다. 데이터/범위 변경 시 선언을 초기화하며 미확인 조건은 행동 초안을 보류한다. 원본 CSV로 설계를 입증한 것으로 표시하지 않는다.
- **공개 재현 사례**: `public/examples/`의 합성 CSV를 `lib/editorialExamples.test.js`에서 실제 자동 매핑·분석 경로로 검산한다. 고객 데이터는 포함하지 않는다.
- **소재 검증 근거**: `utils/creativeFatigueQuality.js`는 기존 피로 곡선을 바꾸지 않고 노출/기간 부족을 보류한다. 콘텐츠의 반복 단위 선언은 `ContentElementAnalyzer`에서 행 무작위 RF 패널을 내리며, 단위별 교차검증을 수행한 것으로 표시하지 않는다.
- **데이터가 엔진에 안 들어감 → `getMappedRows`(dashboardAggregator.js) + 표준키/별칭 확인**.

## 보드 동기화·후속 도구 보기 레시피 (2026-10-01)

- `lib/dashboard/boardContract.js`: 허용된 배치/차트 표현만 저장·검증. `api/account/boards/route.js`는 인증 소유자·Pro·동일 출처·용량/개수 제한을 적용한다. DB DDL은 `scripts/account-boards.sql`; 배포 전 마이그레이션 필요. `DashboardBoardLibrary`는 계정 보관·구성 파일 내보내기/가져오기 → 편집 미리보기 흐름이다.
- `lib/dashboard/boardReport.js`: 현재 표시 탭 DOM의 그림·표·근거·범위를 로컬 reportDraft에 담는다. `ReportBlockEvidence` 화면과 `collectedReviewExport`/`reportWorkbook` 출력이 같은 블록을 사용한다. 보고서 이동은 Next Link를 사용해야 메모리 초안이 보존된다.
- `lib/recipe/followupSpecs.js`: 16개 도구 보기/출력 계약. KO/EN PageClient의 `ToolRecipeWorkspace`가 저장된 recipeSteps·계정 레시피·출력 Context를 공급한다. `RecipeBlock`은 선언된 보조 블록만 감춘다. 실제 분석 입력은 도구의 useSavedToolInput 경로를 유지한다.
- `ResultActionCard`는 일치하는 toolId의 출력 설정을 소비하고 실제 figureContext를 외부 PNG 경로에 등록한다. 새 데이터 객체는 이전 출력 범위를 무효화한다. 결과 상태/기간/표본을 임의로 만들지 않는다.
- 분석 도구의 `ToolPageOutro`는 공용 다음 단계 패널을 사용하고 참고 자료는 명시적인 버튼에서 연다. 안내 문서는 기존 하단을 유지한다.

## Project-scoped local workspace (2026-09-09)

홈·진입 화면의 대표 샘플은 `lib/sampleJourney.js`에서 미리보기와 같은 채널·14일을 선택한다. `components/useSampleAnalysis.js`가 기존 store handoff와 검증 게이트를 재사용한다. 모듈이 만든 원본·매핑 참조와 demo 출처를 확인하는 WeakMap으로 실파일의 매핑 건너뛰기를 막고, 주간 리뷰는 해당 객체의 비교 기간을 이어받는다. 표시 설정만 바꾼 사본도 같은 기간을 유지하며, 실제 업로드는 새 원본 참조·출처로 구분한다. 샘플은 실제 프로젝트 설정·집계와 분리된다. 콘텐츠의 사례 연결은 `lib/growthUseCases.js`의 편집 목록과 기존 도구·템플릿 계약에서 파생한다.
`lib/project/repository.js` owns `meta[project:<id>]` (settings, snapshots, decisions, saved report, branding). `project/storeActions.js` keeps only the active project's decisions and CSV slices in Zustand. Default project retains legacy dataset keys; other projects use `<id>::<group>`. Legacy settings/snapshots migrate atomically without a DB version change. 저장 레코드는 `WORKSPACE_DATASET_SCHEMA_VERSION`(`workspace-storage/datasets.js`) 세대를 갖는다 — 원본 blob은 복원 시 재파싱하지만 `mapping`은 저장 시점 표준키로 굳으므로, 구세대(표식 없음 포함)는 `restoreWorkspaceSlice`가 파일을 살린 채 매핑만 `buildMappingContract`로 다시 인식하고 `workspaceRemappedGroups`에 남겨 `/storage`가 고지한다(재인식 0건이면 저장본 유지). 읽지 못한 레코드는 `workspaceUnreadableGroups`로 격리되어 나머지 복원을 막지 않는다. `backup.js` exports/validates/restores complete local projects; `projectLimits.js` owns byte limits. `dataSeries.js` describes upload period/schema within the selected project; it does not infer client identity or append rows. Subscription interest and optional key validation live in `lib/subscription/entitlement.js`; key hashes never enter project backups. 첫 무료 저장(계정당 1회)은 `lib/subscription/starterSave.js`(저장 하나에만 쓰기 권한 → 기기 저장 뒤 `POST /api/account/starter`로 소진, 실패 시 기기 표시로 재시도)와 서버 `accountServer.consumeAccountStarter`·`gop_accounts.starter_used_at`. 그 다음 행동(저장된 프로젝트에 새 CSV)은 `lib/project/continuation.js` 판정 + `storeActions.admitProjectImport`/`resolveContinuationGate`. Preview routes `/projects` and `/subscription` have KO/EN shared-shell equivalents.


5-3 설정 레시피: `lib/recipe/allocationRecipe.js`(옵션·블록·구 입력 이관) → `vocabulary/tools/allocationWords.js` → `recipe/toolVocabulary.js` 등록. `recipe/useAllocationRecipe.js`가 단계에서 직접 조작값을 파생하고 값 참조를 보존한다. `BudgetAllocation`은 공용 `RecipeCommandInput`·계정 저장·내보내기 context를 연결한다. 이름/날짜/금액 단계는 `carriesUserValues` + `params.values`로 클라이언트 동기화 제외·서버 거절. 검증 승인 상태는 저장하지 않는다.

5-2 설정·기간: `recipe/dashboardRecipe.js`는 공유 Zustand 탭/관측일/코호트를 저장·적용 경계에서만 스냅샷으로 만든다. `useDashboardRecipe`의 값 필터는 기존 `dashboardFilter`에 쓰며 별도 필터 상태를 만들지 않는다. 프로젝트 직렬화는 현재 컨트롤을 포함하고 다른 도구의 저장 설정 적용은 과거 대시보드 컨트롤을 재생하지 않는다. `analysis-results/dashboardPeriods.js`가 명시한 두 날짜 또는 기존 최근 N개 관측일을 선택하며 주간 결론·PVM 요약·스코어카드가 함께 사용한다. 수학 엔진은 그대로다. 탭 밖 그림 내보내기는 실제 표시 날짜를 쓰고, 결론 내보내기는 실제 두 비교 기간을 쓴다.


### Dots UX 감사 연결 (2026-10-08)

- `lib/assistant/allocationPreview.js`: 원본·매핑 참조에 한정한 세션 메모리(WeakMap). 결과 허브→예산 상세에서 이전 실제 요약과 계산 조건을 비교하며, 계산식·기본 제약·영속 저장은 바꾸지 않는다.
- `lib/blogPractice.js`의 선택적 `comparison` → `BlogCsvAnalysis` → store `analysisHandoff` → `CampaignPvm`; 편집 예시 그림도 같은 기간을 사용한다. 사용자 업로드와 다른 원본 참조에는 적용하지 않는다.
- `lib/templateCatalog.js`는 필수 역할과 대체 열을 `csvTemplate`·`TOOL_REQUIRED_FIELDS`에서 파생한다. KR/EN 템플릿 상세 layout은 공용 셸과 `main-content`를 제공한다.
- `lib/sopHighlight.js`는 원본 코드를 한 번 토큰화한 뒤 escape한다. 생성된 span을 다시 치환하지 않아 코드 복사 내용이 유지된다.

- `lib/marketingAnalysisHub.js` owns the `/compare` search-entry questions, data requirements and KO/EN copy; `MarketingAnalysisHub` preserves method guides and links to matching tools. `EditorialLayout` supplies the shared shell for comparison and calculator routes. `contentToolRegistry.inlineCalculatorForBlog` selects in-article calculators; ROAS uses the existing metric-registry formula and never sends inputs to analytics.
