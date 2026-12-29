import { number, percent } from "./context";
import { rate } from "./labState";

export function advice(ctx) {
  const { t, plan, g, view, proof, fmt, names } = ctx;
  const { kind, driver, split, offset, saving, landing } = plan;
  const { google, level, label } = view.source;
  const target = g.name || t("파일 전체", "Report");
  const ad = google ? level === "ad" : view.source.groupBy === "creative";
  const segment = split?.items[0];
  const byDevice = google ? t("기기", "device") : t("게재 위치", "placement");
  const signal = split?.metric === "perClick" ? t("클릭 대비 성과", "outcomes per click") : t("클릭률", "CTR");
  const where = segment && !split.shifted && segment.within < 0 ? "‘" + segment.name + "’" : "";
  const ctr = driver === "CTR",
    price = driver === "CPM" || driver === "CPC";
  const search = google && (!g.rows[0]?.campaignType || /검색|search/i.test(g.rows[0]?.campaignType));
  const landingStep = google
    ? t(
        "검색어와 랜딩 페이지의 상품·조건이 일치하는지 대조하세요. 기기별 전환 차이도 확인하세요.",
        "Check intent against the landing page and compare conversions by device.",
      )
    : t(
        "랜딩 페이지 조회 열로 클릭 후 이탈과 도착 후 이탈을 나눠보세요.",
        "Add landing page views to distinguish page arrivals from outcomes after arrival.",
      );
  const detail = google
    ? t(
        "광고 보고서에서 광고 ID와 일, 기기 분류를 넣고 같은 기간을 받으세요.",
        "Export ads with Ad ID, Day and Device for the same period.",
      )
    : t(
        "광고 탭에서 광고 ID와 일별 분류를 넣고, 같은 광고의 두 주를 비교하세요.",
        "Include Ad ID and daily rows to compare this ad with its prior week.",
      );
  const output = (title, why, test, question) => ({ title, why, test, question });
  const common = t("어떤 지표에서 차이가 났을까?", "Which metric explains the gap?");
  switch (kind) {
    case "shared":
      return output(
        t("이 광고만 교체할 근거는 약해요", "Check shared conditions first"),
        t(
          "같은 그룹의 다른 광고도 클릭률이 " +
            rate(plan.siblings.peers.a) +
            "에서 " +
            rate(plan.siblings.peers.b) +
            "로 내려갔어요. 선택한 광고의 하락 폭이 더 크지는 않아요.",
          "Other ads in the group fell from " +
            rate(plan.siblings.peers.a) +
            " to " +
            rate(plan.siblings.peers.b) +
            " in CTR, by at least as much as this ad.",
        ),
        t(
          "소재를 유지하고 같은 시점에 바뀐 " +
            (search ? "검색어 구성과 입찰" : "게재 위치와 타깃") +
            "부터 대조하세요.",
          "Hold creative fixed and inspect changes in targeting, placement and bids across the group.",
        ),
        t("다른 광고와 하락 폭 비교하기", "Compare declines across ads"),
      );
    case "missing":
      return output(
        t("자료가 빠진 구간부터 확인하세요", "Check missing periods first"),
        t(
          "집행이 없거나 두 기간에 빠진 행이 있어요. 빈 날짜를 0건으로 보지 않았어요.",
          "Missing or unspent periods cannot be treated as zero results.",
        ),
        detail,
        t("어떤 열이 필요할까?", "Which fields do I need?"),
      );
    case "stopped":
      return output(
        t("비활성 상태라 변경을 보류하세요", "Inactive in the report"),
        t(
          "이미 멈춘 대상이에요. 게재 중인 대상의 예산 판단과 분리하세요.",
          "Separate historical delivery from active budget decisions.",
        ),
        detail,
        common,
      );
    case "query":
      return output(
        t("‘" + target + "’의 검색 의도부터 확인하세요", "Review intent for " + target),
        t(
          "표시된 검색어 지출 " +
            fmt(g.b.cost) +
            " · " +
            label +
            " " +
            number(g.b.result, 2) +
            ". 검색어가 상품과 맞는지 보고서만으로 알 수 없어요.",
          "Visible spend " +
            fmt(g.b.cost) +
            " · " +
            number(g.b.result, 2) +
            " " +
            label +
            ". Check whether the query fits your offer.",
        ),
        t(
          "검색어와 연결된 키워드, 광고 문구, 도착 페이지를 나란히 확인하세요. 전환 지연과 숨겨진 검색어도 고려하세요.",
          "Compare matched keywords, copy and landing pages. Allow for lag and hidden queries.",
        ),
        t("제외 키워드 후보로 볼까?", "Should I consider excluding this query?"),
      );
    case "zero":
      return output(
        t("감액 전에 집계 상태를 확인하세요", "Verify tracking before cutting spend"),
        t(
          fmt(g.b.cost) + " 지출에 " + label + " 0건이 기록됐어요. 단가는 계산할 수 없어요.",
          fmt(g.b.cost) + " spent with no results. Cost per result is undefined.",
        ),
        t(
          "다른 광고도 같은 날 성과가 끊겼는지 보고 전환 이벤트와 기여 기간을 확인하세요.",
          "Check simultaneous drops across ads and verify the event and attribution window.",
        ),
        t("다른 광고도 함께 멈췄을까?", "Did other ads stop recording too?"),
      );
    case "fragile":
      return output(
        t("지금은 변경을 보류하세요", "Hold changes for now"),
        proof.one
          ? t("성과 1건이 더 잡히면 단가 차이의 방향이 달라질 수 있어요.", "One more result could reverse this gap.")
          : t(
              proof.flips[0].date + "와 직전 주 같은 요일을 빼면 단가 차이의 방향이 바뀌어요.",
              "Dropping " + proof.flips[0].date + " and its prior weekday reverses the gap.",
            ),
        t(
          "집계가 끝난 뒤 다시 비교하고, 해당 날짜에만 바뀐 예산이나 이벤트가 있었는지 확인하세요.",
          "Recheck after attribution settles and inspect changes on that day.",
        ),
        t("결론이 얼마나 흔들릴까?", "How sensitive is this finding?"),
      );
    case "offset":
      return output(
        t("‘" + target + "’은 유지하고 비교 조건부터 맞춰보세요", "Keep " + target + " and check comparability"),
        t(
          names[offset.id] +
            " 차이는 단가를 높이는 쪽이었지만 " +
            names[saving.id] +
            " 차이가 이를 상쇄했어요. 같은 기간의 다른 대상과 비교한 결과예요.",
          names[saving.id] + " more than offsets the cost pressure from " + names[offset.id] + " versus peers.",
        ),
        t(
          "현재 광고는 대조군으로 유지하세요. 같은 광고의 직전 7일과 최근 7일을 비교해 이 장점이 약해졌는지 보세요.",
          "Keep the current ad as a control. Compare two weeks for the same item to see if the advantage is fading.",
        ),
        t("비싼 지표를 무엇이 상쇄했을까?", "What offset the higher cost?"),
      );
    case "peers":
    case "alone":
      return output(
        t("같은 대상의 지난주 수치부터 확인하세요", "Compare this item against its own past"),
        kind === "alone"
          ? t(
              "비교할 두 기간이나 유효한 다른 단가가 없어요. 지금 값만으로 효율 하락을 판단할 수 없어요.",
              "One price cannot establish a decline.",
            )
          : t(
              "타깃과 노출 조건이 다를 수 있어요. 이 차이를 최근 하락으로 읽을 수 없어요.",
              "Audiences may differ. A peer gap is not a trend.",
            ),
        detail,
        common,
      );
    case "allocation":
      return output(
        t("소재보다 예산이 옮겨간 곳을 보세요", "Inspect the budget shift"),
        t(
          "기존 지출 비중으로 다시 계산하면 전체 단가 상승분 중 " + fmt(ctx.mix.shift) + "이 비중 차이에 해당해요.",
          "The shift in spend shares accounts for " + fmt(ctx.mix.shift) + " of the overall increase.",
        ),
        t(
          "기존 비중으로 되돌린 가정을 비교하고, 단가가 높은 곳으로 지출이 옮겨갔는지 확인하세요.",
          "Simulate the old shares and check which items gained spend.",
        ),
        t("비중을 되돌리면 어떻게 될까?", "What if I restore the old mix?"),
      );
    case "volume":
    case "keep":
      return output(
        t("지금은 기존 설정을 유지하세요", "Keep the current settings"),
        t(
          "건당 비용은 " +
            percent(g.delta) +
            ". " +
            (kind === "volume" ? "건수가 줄면서 지출도 줄었어요." : "단가가 악화됐다는 근거가 없어요."),
          "Unit cost " +
            percent(g.delta) +
            ". " +
            (kind === "volume" ? "Spend fell along with volume." : "No evidence of higher unit cost."),
        ),
        t(
          "같은 예산 조건으로 비교하고 전체 성과 중 이 대상의 비중이 달라졌는지 보세요.",
          "Check volume and budget shares under comparable spend.",
        ),
        common,
      );
    case "mix":
      return output(
        t("소재 교체 전에 " + byDevice + " 비중을 확인하세요", "Check the " + byDevice + " mix first"),
        t(
          signal + " 하락은 같은 " + byDevice + " 안의 반응 차이보다 비중 변화가 더 많이 설명해요.",
          "A shift in " + byDevice + " mix accounts for more of the decline in " + signal + ".",
        ),
        t(
          "‘" +
            segment.name +
            "’ 비중이 " +
            rate(segment.w0) +
            "에서 " +
            rate(segment.w1) +
            "로 달라졌어요. 소재는 그대로 두고 해당 구간의 타기팅과 예산 변경을 확인하세요.",
          "Hold creative constant. Review targeting and budget changes for " +
            segment.name +
            " (" +
            rate(segment.w0) +
            " → " +
            rate(segment.w1) +
            ").",
        ),
        t("비중과 반응을 나눠보면?", "Separate mix and response"),
      );
    case "arrival":
      return output(
        t("광고를 바꾸기 전에 링크를 직접 열어보세요", "Open the destination before editing the ad"),
        t(
          "클릭 대비 도착 비율이 " +
            rate(landing.terms[0].first) +
            "에서 " +
            rate(landing.terms[0].second) +
            "로 낮아졌어요.",
          "Arrivals per click fell from " + rate(landing.terms[0].first) + " to " + rate(landing.terms[0].second) + ".",
        ),
        t(
          "휴대폰에서 실제 광고 링크의 리디렉션·로딩과 조회 이벤트를 확인하세요. 문제가 재현되면 링크만 고치고 도착 비율을 다시 보세요.",
          "Test redirects, load time and view tracking on mobile. If reproduced, fix the link alone and recheck arrivals.",
        ),
        t("클릭 뒤 어느 단계에서 줄었을까?", "Where did post-click results fall?"),
      );
    default: {
      const f = ctx.lead;
      const measure = (v) => (price ? fmt(v) : rate(v));
      const reason = f
        ? t(
            names[f.id] +
              " 차이가 단가 상승을 가장 많이 설명해요. 이 광고 전체는 " +
              measure(f.first) +
              " → " +
              measure(f.second) +
              "." +
              (where && (ctr || driver === "CVR")
                ? " " + where + "에서는 " + rate(segment.v0) + " → " + rate(segment.v1) + "예요."
                : ""),
            names[f.id] +
              " explains the largest part of this increase (" +
              measure(f.first) +
              " → " +
              measure(f.second) +
              ").",
          )
        : t("현재 열만으로 한 지표를 특정하기 어려워요.", "This file does not isolate one factor.");
      if (ctr) {
        if (!ad)
          return output(
            t("광고별 클릭률을 먼저 좁혀보세요", "Narrow the drop to individual ads"),
            reason,
            detail,
            common,
          );
        const test = search
          ? t(
              "같은 기간의 검색어 보고서에서 노출이 줄어든 검색어와 반응이 떨어진 검색어를 나눠 보세요.",
              "Match search terms for these dates. Check exposure and response separately.",
            )
          : t(
              "첫 장면에서 반응이 줄었는지, 상품을 본 뒤 클릭이 줄었는지 확인하세요.",
              "Check the opening, continued viewing and clicks separately.",
            );
        return output(
          search
            ? t("어떤 검색어에서 클릭이 줄었을까?", "Which searches lost clicks?")
            : t("어느 장면부터 확인해야 할까?", "Which part should you check?"),
          reason,
          (split
            ? where
              ? where + t(" 반응부터 보세요. ", " first. ")
              : ""
            : t(
                "같은 " + byDevice + "에서도 하락하는지 먼저 확인하세요. ",
                "Confirm a decline within the same " + byDevice + " first. ",
              )) + test,
          t("클릭률 하락이 소재 때문일까?", "Is creative the likely issue?"),
        );
      }
      if (driver === "CVR")
        return output(
          t("클릭 이후 경로를 먼저 점검하세요", "Check what happens after the click"),
          reason,
          landing
            ? t(
                "랜딩 첫 화면의 상품·가격이 광고 문구와 일치하는지 보세요. 차이가 있다면 문구 하나만 맞춰 비교하세요.",
                "Check the offer on first load. Test a single copy change to match the ad.",
              )
            : landingStep,
          t("클릭한 뒤 어디서 달라졌을까?", "What changed after the click?"),
        );
      if (price)
        return output(
          t("소재는 두고 지출이 옮겨간 곳을 보세요", "Check traffic cost before changing creative"),
          reason,
          search
            ? t(
                "검색어 보고서에서 고비용 검색어와 검색 의도를 확인하세요. 입찰과 소재를 동시에 바꾸지 마세요.",
                "Check high-cost search terms for intent before changing bids.",
              )
            : t(
                "같은 기간의 " +
                  byDevice +
                  "별 노출 비용을 비교하세요. 고비용 구간 비중과 입찰 변경을 먼저 대조하세요.",
                "Compare unit costs by " + byDevice + " and inspect changes to bid settings.",
              ),
          common,
        );
      return output(t("다음 자료로 판단을 좁혀보세요", "Narrow the question"), reason, detail, common);
    }
  }
}
