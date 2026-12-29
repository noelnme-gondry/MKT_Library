"use client";
import { useGuided, money, number } from "./context";
import s from "./Learning.module.css";
export function Flow({ left: l, right: r, first: start, last: end, unit = "KRW", labels, reverse = false }) {
  const { t } = useGuided();
  const [left, right, first, last] = reverse ? [[...l].reverse(), [...r].reverse(), end, start] : [l, r, start, end];
  const heights = [left, right].map(([a, b]) => (a / (a + b)) * 136);
  const a = heights[0] + 3,
    b = heights[1] + 3;
  const edge = (u, v) => "M14 " + u + " C168 " + u + " 172 " + v + " 326 " + v;
  const desc = (arr) => first + " " + money(arr[0], unit) + " / " + last + " " + money(arr[1], unit);
  const periods = labels || [t("지난주", "Previous"), t("이번 주", "Current")];
  return (
    <div className={s.flow}>
      <div className={s.key}>
        <span>
          <i />
          {first}
        </span>
        <span>
          <i />
          {last}
        </span>
      </div>
      <div className={s.flowTime}>
        {periods.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
      <svg
        viewBox="0 0 340 144"
        role="img"
        aria-label={periods[0] + " " + desc(left) + ", " + periods[1] + " " + desc(right)}
      >
        <path d={edge(a, b) + " V3 H14 Z"} fill="#a6c0fb" />
        <path d={edge(a + 2, b + 2) + " V141 H14 Z"} fill="#82cbb5" />
        {[0, 1].map((i) => (
          <g key={i}>
            <rect x={i ? 326 : 2} y="3" width="12" height={heights[i]} rx="2" fill="#315cb3" />
            <rect x={i ? 326 : 2} y={heights[i] + 5} width="12" height={136 - heights[i]} rx="2" fill="#09674e" />
            {[1, 2, 3, 4].map((j) => (
              <path
                key={j}
                d={edge(3 + (heights[0] * j) / 5, 3 + (heights[1] * j) / 5)}
                fill="none"
                stroke="#ffffff25"
              />
            ))}
          </g>
        ))}
        {[left, right].map((pair, i) =>
          pair.map((v, j) => {
            const height = j ? 136 - heights[i] : heights[i];
            if (height < 17) return null;
            return (
              <text
                key={i + ":" + j}
                x={i ? 316 : 24}
                textAnchor={i ? "end" : "start"}
                y={(j ? heights[i] + 5 : 3) + height / 2 + 5}
                fontSize="14"
                fontWeight="600"
                fill={j ? "#0b493b" : "#1b3d81"}
              >
                {unit === "KRW" && v % 10000 === 0 ? t(number(v / 10000) + "만 원", money(v, unit)) : money(v, unit)}
              </text>
            );
          }),
        )}
      </svg>
    </div>
  );
}
