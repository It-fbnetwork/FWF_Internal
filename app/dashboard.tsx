"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { CalendarCheck, CalendarX, Footprints, UserPlus, Users, Wallet } from "lucide-react";
import { months, sources, colors, visits, revenueTotals, november, branchNewVisits, branchNovember, type Detail } from "./reference-data";

const metricIcons = [Footprints, UserPlus, Users, Wallet, CalendarCheck, CalendarX];
const all = "Tất cả";
const chain = "Toàn chuỗi";
const groups = [all, "Khách mới", "Khách cũ"] as const;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const format = (value: number | null | undefined, digits = 0) => value == null ? "—" :
  new Intl.NumberFormat("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
const ratio = (num: number, den: number) => den ? num / den * 100 : null;
const percent = (value: number | null) => value === null ? "—" : format(value, 1) + "%";

function summarize(rows: Detail[], source: number, group: Detail["group"]): Detail | undefined {
  if (!rows.length) return undefined;
  return {
    source, group,
    booked: sum(rows.map((row) => row.booked)),
    attended: sum(rows.map((row) => row.attended)),
    canceled: sum(rows.map((row) => row.canceled)),
    noShow: sum(rows.map((row) => row.noShow)),
    pending: sum(rows.map((row) => row.pending)),
    revenue: sum(rows.map((row) => row.revenue)),
  };
}

function Table({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  return (
    <div className="table-wrap"><table>
      <thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((row, index) => (
        <tr key={index}>{row.map((value, cell) => <td key={cell}>{value}</td>)}</tr>
      )) : <tr><td colSpan={columns.length}>Chưa có số liệu cho bộ lọc này.</td></tr>}</tbody>
    </table></div>
  );
}

function Trend({ values, selected, color = "#328ce8" }: {
  values: (number | null)[]; selected: number; color?: string;
}) {
  const known = values.filter((value): value is number => value !== null);
  const low = Math.min(...known);
  const range = Math.max(0.1, Math.max(...known) - low);
  const x = (index: number) => 8 + 264 * index / (months.length - 1);
  const y = (value: number) => 47 - (value - low) / range * 38;

  return <svg className="mini-trend" viewBox="0 0 280 55" role="img" aria-label="Xu hướng từ tháng 7 đến ngày 13/12">
    {values.map((value, index) => {
      const previous = values[index - 1];
      if (value === null || previous == null) return null;
      return <line key={months[index]} x1={x(index - 1)} y1={y(previous)} x2={x(index)} y2={y(value)}
        stroke={color} strokeWidth="2" strokeDasharray={index === 5 ? "4 4" : undefined} />;
    })}
    {values.map((value, index) => value === null ? null : (
      <circle key={months[index]} cx={x(index)} cy={y(value)} r={index === selected ? 5.5 : 2.8}
        fill={index === selected ? color : "var(--surface)"} stroke={color} strokeWidth="1.5">
        <title>{months[index]} · {format(value, Number.isInteger(value) ? 0 : 1)}</title>
      </circle>
    ))}
  </svg>;
}

function Filter({ label, value, options, onChange }: {
  label: string; value: string; options: readonly string[]; onChange: (value: string) => void;
}) {
  return <label>{label}<select value={value} onChange={(event) => onChange(event.target.value)}>
    {options.map((option) => <option key={option}>{option}</option>)}
  </select></label>;
}

function RateChart({ selected, attendance, allGroups, rows }: {
  selected: number; attendance: boolean; allGroups: boolean; rows: Detail[];
}) {
  const ticks = attendance ? allGroups ? [84, 86, 88, 90, 92] : [70, 75, 80, 85, 90, 95] : [0, 2, 4, 6, 8, 10];
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const x = (period: number) => 66 + 99 * period;
  const y = (value: number) => 228 - 205 * (value - low) / (high - low);
  const december = [88.6, 88.3, 86.5, 88.0];
  return <div className="chart-scroll">
    <svg className="rate-chart" viewBox="0 0 610 256" role="img" aria-label={attendance ? "Tỷ lệ lịch thực đến theo tháng" : "Tỷ lệ hủy theo tháng"}>
      <rect x={x(selected) - 40} y="18" width="80" height="211" fill="var(--highlight)" />
      {ticks.map((tick) => <g key={tick}>
        <line x1="52" x2="586" y1={y(tick)} y2={y(tick)} stroke="var(--line)" />
        <text x="44" y={y(tick) + 4} textAnchor="end">{tick}%</text>
      </g>)}
      {months.map((month, period) => <text key={month} x={x(period)} y="250" textAnchor="middle">{month}</text>)}
      {[0, 1, 2, -1].map((source, slot) => {
        const entry = summarize(rows.filter((row) => source === -1 || row.source === source), source, all);
        const novemberRate = entry ? ratio(attendance ? entry.attended : entry.canceled, entry.booked) : null;
        const values = [null, null, null, allGroups && source === -1 ? attendance ? 88.4 : 6.1 : null,
          novemberRate, allGroups && attendance ? december[slot] : null];
        const color = colors.slice(0, 3)[slot] ?? "#35302d";
        return <g key={slot}>{values.map((value, period) => {
          if (value === null) return null;
          const previous = values[period - 1];
          return <g key={period}>
            {previous != null && <line x1={x(period - 1)} y1={y(previous)} x2={x(period)} y2={y(value)}
              stroke={color} strokeWidth="2" strokeDasharray={source === -1 || period === 5 ? "5 4" : undefined} />}
            <circle cx={x(period)} cy={y(value)} r={period === selected ? 4 : 3} fill={color}>
              <title>{sources[source] ?? "Tất cả nguồn"} · {months[period]} · {percent(value)}</title>
            </circle>
          </g>;
        })}</g>;
      })}
    </svg>
  </div>;
}

export default function Dashboard() {
  const [month, selectMonth] = useState("T11");
  const [branch, selectBranch] = useState(chain);
  const [group, selectGroup] = useState<string>(all);
  const [rate, selectRate] = useState("Tỷ lệ thực đến");
  const [heatMetric, selectHeatMetric] = useState("Lượt khách mới");
  const [heatSource, selectHeatSource] = useState(all);
  const [heatLimit, selectHeatLimit] = useState("Top 15");
  const [branchSource, selectBranchSource] = useState(all);
  const [branchSort, selectBranchSort] = useState("Lượt thực đến");
  const index = months.indexOf(month);
  const isChain = branch === chain;
  const isNovember = index === 4;
  const allGroups = group === all;
  const monthly = visits[index];
  const branchVisits = branchNewVisits.find(([name]) => name === branch)?.[1][index];
  const branchRow = isNovember && !isChain ? branchNovember.find(([name]) => name === branch) : undefined;
  const first = isChain ? sum(monthly.map(([value]) => value)) : branchVisits;
  const returning = isChain ? sum(monthly.map(([, value]) => value)) :
    branchRow && first !== undefined ? branchRow[2] - first : undefined;
  const selectedRows = november.filter((row) => allGroups || row.group === group);
  const total = isChain && isNovember ? summarize(selectedRows, -1, group as Detail["group"]) : undefined;
  const newValue = group === "Khách cũ" ? null : first;
  const returningValue = group === "Khách mới" ? null : returning;
  const visitCount = allGroups
    ? isChain ? sum(monthly.flat()) : branchRow?.[2]
    : group === "Khách mới" ? first : returning;
  const revenue = isChain && allGroups ? revenueTotals[index] :
    total?.revenue ?? (allGroups ? branchRow?.[4] : undefined);
  const displayRevenue = isChain && isNovember && group === "Khách cũ" ? 4808.8 : revenue;
  const arrival = total ? ratio(total.attended, total.booked) :
    branchRow && allGroups ? ratio(branchRow[2], branchRow[1]) :
      isChain && index === 3 && allGroups ? 88.4 : null;
  const cancellation = total ? ratio(total.canceled, total.booked) :
    branchRow && allGroups ? ratio(branchRow[3], branchRow[1]) :
      isChain && index === 3 && allGroups ? 6.1 : null;
  const showComparison = isChain && allGroups && isNovember;
  const detailRows = sources.slice(0, 3).flatMap((_, source) => {
    const rows = selectedRows.filter((row) => row.source === source);
    const combined = allGroups ? summarize(rows, source, all) : undefined;
    return combined ? [...rows, combined] : rows;
  });
  if (allGroups) {
    detailRows.push(november[6]);
    for (const subgroup of groups.slice(1)) {
      const row = summarize(november.filter(({ group }) => group === subgroup), -1, subgroup);
      if (row) detailRows.push(row);
    }
  }
  if (total) detailRows.push(total);

  const metricTrends = [
    visits.map((channels) => sum(channels.flat())),
    visits.map((channels) => sum(channels.map(([fresh]) => fresh))),
    visits.map((channels) => sum(channels.map(([, old]) => old))),
    revenueTotals,
    [null, null, null, 88.4, 88.5, 88.0],
    [null, null, null, 6.1, 5.7, null],
  ];
  const metrics = [
    ["Lượt khách thực đến", format(visitCount), "−4,6% so với T10"],
    ["Lượt khách mới thực đến", format(newValue), "−15,2% so với T10"],
    ["Lượt khách cũ thực đến", format(returningValue), "−1,2% so với T10"],
    ["Doanh thu thực thu (TM+CK+QT)", displayRevenue === undefined ? "—" : format(displayRevenue, 1) + " tr", "+0,7% so với T10"],
    ["Tỷ lệ lịch thực đến", percent(arrival), "+0,1 điểm phần trăm"],
    ["Tỷ lệ lịch bị hủy", percent(cancellation), "−0,4 điểm phần trăm"],
  ];

  const statusRows = isChain && total ? [
    ...sources.slice(0, 3).flatMap((_, source) => summarize(selectedRows.filter((row) => row.source === source), source, group as Detail["group"]) ?? []),
    total,
  ] : [];

  const availableBranches = [...new Set([...branchNewVisits.map(([name]) => name), ...branchNovember.map(([name]) => name)])].sort((a, b) => a.localeCompare(b, "vi"));
  const sortKeys = ["Lượt thực đến", "Lịch đặt", "Tỷ lệ đến", "Số lịch hủy", "Tỷ lệ hủy", "Doanh thu", "Doanh thu / lượt đến"];
  const branchValues = isNovember && allGroups && branchSource === all ? branchNovember.map(([name, booked, attended, canceled, revenue]) => ({
    name, values: [attended, booked, attended / booked, canceled, canceled / booked, revenue, revenue / attended],
  })).sort((a, b) => b.values[sortKeys.indexOf(branchSort)] - a.values[sortKeys.indexOf(branchSort)]) : [];

  const heatData = heatSource === all ? availableBranches.flatMap<readonly [string, readonly (number | null)[]]>((name) => {
    const branchHistory = branchNewVisits.find(([branchName]) => branchName === name)?.[1];
    if (heatMetric === "Lượt khách mới") return branchHistory && group !== "Khách cũ" ? [[name, branchHistory] as const] : [];
    const row = branchNovember.find(([branchName]) => branchName === name);
    if (!row || !allGroups) return [];
    const [, booked, attended, canceled, revenue] = row;
    const values: Record<string, number | null> = {
      "Lượt thực đến": attended,
      "Tỷ lệ đến": booked >= 10 ? ratio(attended, booked) : null,
      "Tỷ lệ hủy": booked >= 10 ? ratio(canceled, booked) : null,
      "Doanh thu": revenue,
    };
    return [[name, [null, null, null, null, values[heatMetric], null]] as const];
  }).sort((a, b) => (b[1][index] ?? -1) - (a[1][index] ?? -1)) : [];
  const heatMax = Math.max(1, ...heatData.flatMap(([, values]) => values.map((value) => value ?? 0)));

  return (
    <section id="tong-quan" aria-labelledby="overview-title">
      <div className="report-intro">
        <div className="report-intro-copy">
        <p className="report-period">Báo cáo theo nguồn · T7–13/12/2026</p>
        <h1 id="overview-title">Khách hàng, doanh thu<br className="hero-break" /> &amp; tỷ lệ thực đến</h1>
        {showComparison ? <p className="report-summary">
          Tháng 11, toàn chuỗi có <strong>9.593</strong> lượt khách thực đến (<strong className="negative">−4,6%</strong> so với T10), trong đó khách mới <strong>2.108</strong> (<strong className="negative">−15,2%</strong>). Doanh thu thực thu đạt <strong>7.924,2 tr</strong> (<strong className="positive">+0,7%</strong>). Tỷ lệ lịch thực đến <strong>88,5%</strong>, tỷ lệ hủy <strong>5,7%</strong>.
        </p> : <p className="report-summary">{month}, {branch.toLocaleLowerCase("vi")} · {group}. Lượt thực đến <strong>{format(visitCount)}</strong>. Doanh thu thực thu <strong>{displayRevenue === undefined ? "—" : format(displayRevenue, 1) + " tr"}</strong>.</p>}
        </div>
        <div className="hero-brand" aria-hidden="true">
          <div className="hero-brand-disc">
            <Image src="/fwf-symbol.png" alt="" width={306} height={306} priority />
          </div>
        </div>
      </div>
      <div className="filters panel report-filters">
        <Filter label="Chi nhánh" value={branch} options={[chain, ...availableBranches]} onChange={selectBranch} />
        <Filter label="Tháng" value={month} options={months} onChange={selectMonth} />
        <Filter label="Nhóm khách" value={group} options={groups} onChange={selectGroup} />
      </div>
      <h2 className="metric-heading">Chỉ số chính</h2>
      <p>Theo chi nhánh và tháng đang chọn, so với tháng trước. Đường nhỏ thể hiện xu hướng T7–T12. Điểm đậm là tháng đang chọn. Đoạn nét đứt là tháng 12 mới có 13 ngày.</p>
      <div className="metrics" aria-live="polite">
        {metrics.map(([label, value, change], metric) => {
          const Icon = metricIcons[metric];
          return <article className="metric" key={label}>
            <div className="metric-icon"><Icon size={17} aria-hidden="true" /></div>
            <span>{label}</span><strong>{value}</strong>{showComparison && <small className={metric < 3 ? "delta negative" : "delta positive"}>{change}</small>}
            {isChain && allGroups && <Trend values={metricTrends[metric]} selected={index} color={metric === 5 ? "#c14e62" : "#ea5814"} />}
          </article>;
        })}
      </div>

      <section aria-labelledby="source-title">
        <h2 id="source-title">Ba nguồn khách</h2>
        <p>Lượt khách thực đến trong tháng đang chọn, chia khách mới và khách cũ. Đường nhỏ là số khách mới T7–T12.</p>
        <div className="report-grid three">
          {sources.slice(0, 3).map((source, sourceIndex) => {
            const [fresh, old] = monthly[sourceIndex];
            const count = allGroups ? fresh + old : group === "Khách mới" ? fresh : old;
            const previousPair = visits[index - 1]?.[sourceIndex];
            const previous = previousPair && (allGroups ? sum(previousPair) : previousPair[group === "Khách mới" ? 0 : 1]);
            const change = previous && index !== 5 ? ratio(count - previous, previous) : null;
            const sourceRows = selectedRows.filter((row) => row.source === sourceIndex);
            const entry = isNovember && isChain ? summarize(sourceRows, sourceIndex, group as Detail["group"]) : undefined;
            const perVisit = sourceRows.length === 1 ? sourceRows[0].perVisit : entry?.attended ? entry.revenue * 1000 / entry.attended : null;
            return <article className="panel" key={source}>
              <h3 className="source-title"><i style={{ background: colors[sourceIndex] }} />{source}</h3>
              <strong className="source-number">{isChain ? format(count) : "—"}</strong> <small>lượt đến</small>
              {isChain && change !== null && <p className="source-comparison"><span className={change < 0 ? "delta negative" : "delta positive"}>{percent(change)}</span> so với {months[index - 1]}: {format(previous)}</p>}
              {isChain && allGroups && <div className="mix">
                <div className="stacked-bar"><span style={{ width: fresh / (fresh + old) * 100 + "%", background: colors[sourceIndex] }} /><span style={{ flex: 1, background: colors[sourceIndex], opacity: 0.38 }} /></div>
                <div className="status-title"><small>Mới {format(fresh)} · {percent(ratio(fresh, fresh + old))}</small><small>Cũ {format(old)} · {percent(ratio(old, fresh + old))}</small></div>
              </div>}
              <dl className="stat-list">
                {(!isChain || !allGroups) && <><div><dt>Khách mới</dt><dd>{isChain && group !== "Khách cũ" ? format(fresh) + " · " + percent(ratio(fresh, fresh + old)) : "—"}</dd></div>
                <div><dt>Khách cũ</dt><dd>{isChain && group !== "Khách mới" ? format(old) + " · " + percent(ratio(old, fresh + old)) : "—"}</dd></div></>}
                <div><dt>Phần trong tổng lượt đến</dt><dd>{isChain && visitCount ? percent(ratio(count, visitCount)) : "—"}</dd></div>
                <div><dt>Phần trong tổng khách mới</dt><dd>{isChain && first && group !== "Khách cũ" ? percent(ratio(fresh, first)) : "—"}</dd></div>
                <div><dt>Doanh thu thực thu (triệu đồng)</dt><dd>{format(entry?.revenue, 1)}</dd></div>
                <div><dt>Doanh thu / lượt đến (nghìn đồng)</dt><dd>{format(perVisit)}</dd></div>
                <div><dt>Tỷ lệ lịch thực đến</dt><dd>{percent(entry ? ratio(entry.attended, entry.booked) : null)}</dd></div>
              </dl>
              {isChain && group !== "Khách cũ" && <div className="mt-4"><small>Khách mới T7–T12</small><Trend values={visits.map((channels) => channels[sourceIndex][0])} selected={index} color={colors[sourceIndex]} /></div>}
            </article>;
          })}
        </div>
      </section>

      <section className="panel">
        <h2>Lượt khách thực đến theo nguồn – khách mới và khách cũ</h2>
        <p>Mỗi tháng có ba cột theo nguồn. Nền xám đánh dấu tháng đang chọn.</p>
        <div className="legend">
          {sources.slice(0, 3).map((name, source) => <span key={name}><i style={{ background: colors[source] }} />{name}</span>)}
          <span><i style={{ background: "#eee" }} />Khách mới (phần dưới)</span>
          <span><i style={{ background: "#777" }} />Khách cũ (phần trên)</span>
        </div>
        {isChain ? <div className="chart-scroll"><div className="visit-chart">
          <div className="visit-axis" aria-hidden="true">{[5000, 4000, 3000, 2000, 1000, 0].map((tick) => <span key={tick}>{format(tick)}</span>)}</div>
          {visits.map((channels, period) => <div className={period === index ? "period selected" : "period"} key={months[period]}>
            <div className="period-bars">{channels.map(([fresh, old], source) => <div key={source} className="visit-stack" aria-label={sources[source] + " " + months[period]} >
              {group !== "Khách cũ" && <span title={sources[source] + " · Khách mới " + format(fresh)} style={{ height: fresh / 5100 * 100 + "%", background: colors[source] }}>{fresh >= 350 && format(fresh)}</span>}
              {group !== "Khách mới" && <span title={sources[source] + " · Khách cũ " + format(old)} style={{ height: old / 5100 * 100 + "%", background: colors[source], opacity: 0.72 }}>{format(old)}</span>}
            </div>)}</div><small>{months[period]}</small>
          </div>)}
        </div></div> : <p>Chưa có chi tiết theo nguồn của chi nhánh này.</p>}
      </section>

      <div className="report-grid two">
        <section className="panel">
          <h2>Ai mang khách mới về?</h2>
          <p>Tỷ trọng của từng nguồn trong tổng lượt khách mới thực đến.</p>
          <div className="legend">{sources.slice(0, 3).map((name, source) => <span key={name}><i style={{ background: colors[source] }} />{name}</span>)}</div>
          {isChain && group !== "Khách cũ" ? <div className="vertical-chart">
            {visits.map((channels, period) => {
              const newTotal = sum(channels.map(([value]) => value));
              return <div className={period === index ? "vertical-period selected" : "vertical-period"} key={months[period]}>
                <div className="vertical-bar">
                  {channels.map(([value], source) => <span key={source} style={{ height: value / newTotal * 100 + "%", background: colors[source] }} title={sources[source] + " · " + percent(ratio(value, newTotal))}>
                    {value / newTotal > 0.08 && format(value / newTotal * 100) + "%"}
                  </span>)}
                </div><small>{months[period]}</small>
              </div>;
            })}
          </div> : <p>Chưa có số liệu cho bộ lọc này.</p>}
        </section>
        <section className="panel">
          <h2>Doanh thu thực thu theo nguồn (triệu đồng)</h2>
          <p>Đơn vị triệu đồng. Wholesale và Ecom áp dụng cho nhóm Tất cả. Thanh xám hiển thị tổng tháng khi ảnh thiếu số chi tiết theo nguồn.</p>
          <div className="legend">{sources.map((source, idx) => <span key={source}><i style={{ background: colors[idx] }} />{source}</span>)}</div>
          {isChain ? <div className="vertical-chart">
            {months.map((period, position) => {
              const sourceRevenue = position === 4 ? sources.map((_, source) => summarize(selectedRows.filter((row) => row.source === source), source, all)?.revenue) : [];
              const value = allGroups ? revenueTotals[position] : position === 4 ? displayRevenue : undefined;
              return <div className={position === index ? "vertical-period selected" : "vertical-period"} key={period}>
                <div className="vertical-bar">
                  {value !== undefined && <small className="column-total" style={{ bottom: value / 10000 * 100 + "%" }}>{format(value)}</small>}
                  {sourceRevenue.length ? sourceRevenue.map((amount, source) => amount === undefined ? null : (
                    <span key={source} style={{ height: amount / 10000 * 100 + "%", background: colors[source] }} title={sources[source] + " · " + format(amount, 1)} />
                  )) : value !== undefined && <span style={{ height: value / 10000 * 100 + "%", background: "#62666b" }} title="Tổng doanh thu" />}
                </div><small>{period}</small>
              </div>;
            })}
          </div> : <p>Chưa có dữ liệu doanh thu theo nguồn của chi nhánh này.</p>}
        </section>
        <section className="panel">
          <h2>Lịch đặt đi về đâu?</h2>
          <p>Theo ngày hẹn, nguồn tạo lịch và nhóm khách đang chọn.</p>
          <div className="legend">{[["Thực đến", "#51c352"], ["Hủy", "#f38d91"], ["Không đến", "#e6a00d"], ["Chưa cập nhật", "#666"]].map(([label, color]) => <span key={label}><i style={{ background: color }} />{label}</span>)}</div>
          {statusRows.length ? statusRows.map((row) => {
            const states = [["Thực đến", row.attended, "#51c352"], ["Hủy", row.canceled, "#f38d91"], ["Không đến", row.noShow, "#e6a00d"], ["Chưa cập nhật", row.pending, "#666"]] as const;
            return <div className="status-block" key={row.source}>
              <div className="status-title"><strong>{sources[row.source] ?? "Tất cả nguồn"}</strong><small>{format(row.booked)} lịch</small></div>
              <div className="stacked-bar">{states.map(([label, value, color]) => <span key={label} style={{ width: (ratio(value, row.booked) ?? 0) + "%", background: color }} title={label + " · " + percent(ratio(value, row.booked))}>{value / row.booked >= 0.08 && percent(ratio(value, row.booked))}</span>)}</div>
              <small>{states.map(([label, value]) => label + " " + format(value) + " (" + percent(ratio(value, row.booked)) + ")").join(" · ")}</small>
            </div>;
          }) : <p>Chưa có số liệu trạng thái lịch cho bộ lọc này.</p>}
        </section>
        <section className="panel">
          <h2>Tỷ lệ lịch thực đến và bị hủy theo tháng</h2>
          <p>Số lịch theo trạng thái chia cho tổng lịch có ngày hẹn trong tháng.</p>
          <Filter label="Chỉ số" value={rate} options={["Tỷ lệ thực đến", "Tỷ lệ hủy"]} onChange={selectRate} />
          <div className="legend">
            {[...sources.slice(0, 3), "Tất cả nguồn"].map((name, source) => <span key={name}><i style={{ background: colors.slice(0, 3)[source] ?? "#35302d" }} />{name}</span>)}
          </div>
          {isChain ? <RateChart selected={index} attendance={rate === "Tỷ lệ thực đến"} allGroups={allGroups} rows={selectedRows} /> : <p>Chưa có chuỗi tỷ lệ cho chi nhánh này.</p>}
        </section>
      </div>

      <section className="panel">
        <h2>Bản đồ nhiệt chi nhánh</h2>
        <div className="filters mb-4">
          <Filter label="Chỉ số" value={heatMetric} options={["Lượt khách mới", "Lượt thực đến", "Tỷ lệ đến", "Tỷ lệ hủy", "Doanh thu"]} onChange={selectHeatMetric} />
          <Filter label="Nguồn" value={heatSource} options={[all, ...sources.slice(0, 3)]} onChange={selectHeatSource} />
          <Filter label="Hiển thị" value={heatLimit} options={["Top 15", "Toàn bộ đã có dữ liệu"]} onChange={selectHeatLimit} />
        </div>
        <Table columns={["Chi nhánh", ...months]} rows={heatData.slice(0, heatLimit === "Top 15" ? 15 : undefined).map(([name, values]) => [
          name, ...values.map((value, period) => <span className="heat-cell" key={months[period]} style={{ background: value === null ? undefined : "rgba(49,106,220," + (0.10 + 0.58 * value / heatMax) + ")" }}>
            {heatMetric.startsWith("Tỷ lệ") ? percent(value) : format(value, heatMetric === "Doanh thu" ? 1 : 0)}
          </span>),
        ])} />
      </section>

      <section id="bang-so-lieu">
        <h2>Bảng số liệu</h2>
        <details className="panel mb-4" open>
          <summary>Lượt khách thực đến theo nguồn và nhóm khách, T7–T12</summary>
          <Table columns={["Nguồn", "Chỉ tiêu", ...months, "T7–13/12"]} rows={isChain ? sources.slice(0, 3).flatMap((name, source) => {
            const entries = visits.map((channels) => channels[source]);
            const aggregate = [sum(entries.map(([fresh]) => fresh)), sum(entries.map(([, old]) => old))];
            const denominators = visits.map((channels) => [sum(channels.map(([fresh]) => fresh)), sum(channels.map(([, old]) => old))]);
            const allDenominator = [sum(denominators.map(([fresh]) => fresh)), sum(denominators.map(([, old]) => old))];
            const values = [...entries, aggregate];
            const totals = [...denominators, allDenominator];
            const items = [
              [name, "Khách mới", ...values.map(([fresh]) => format(fresh))],
              [name, "Khách cũ", ...values.map(([, old]) => format(old))],
              [name, "Tổng", ...values.map((pair) => format(sum(pair)))],
              [name, "% khách mới", ...values.map(([fresh, old]) => percent(ratio(fresh, fresh + old)))],
              [name, "% nguồn trong khách mới", ...values.map(([fresh], pos) => percent(ratio(fresh, totals[pos][0])))],
              [name, "% nguồn trong khách cũ", ...values.map(([, old], pos) => percent(ratio(old, totals[pos][1])))],
            ];
            if (group === "Khách mới") return [items[0], items[4]];
            if (group === "Khách cũ") return [items[1], items[5]];
            return items;
          }) : []} />
        </details>
        <details className="panel mb-4" open>
          <summary>Chi tiết theo nguồn và nhóm khách – tháng đang chọn</summary>
          <p>% doanh thu tính trên doanh thu toàn chuỗi. Doanh thu/lượt lấy doanh thu của dòng chia cho lượt thực đến.</p>
          <Table columns={["Nguồn", "Nhóm", "Lịch đặt", "Thực đến", "Tỷ lệ đến", "Hủy", "Tỷ lệ hủy", "Không đến", "Chưa cập nhật", "Doanh thu (tr)", "% DT", "DT / lượt (nghìn)"]} rows={isNovember && isChain ? detailRows.map((row) => {
            const rowRevenue = row.source === -1 ?
              row.group === all ? 7924.2 : row.group === "Khách cũ" ? 4808.8 : row.revenue : row.revenue;
            return [
              sources[row.source] ?? "Tất cả kênh", row.group, format(row.booked), format(row.attended),
              percent(ratio(row.attended, row.booked)), format(row.canceled), percent(ratio(row.canceled, row.booked)),
              format(row.noShow), format(row.pending), format(rowRevenue, 1), percent(ratio(rowRevenue, 7924.2)),
              format(row.perVisit ?? (row.attended ? rowRevenue * 1000 / row.attended : null)),
            ];
          }) : []} />
        </details>
        <details className="panel mb-4" open>
          <summary>So sánh chi nhánh – tháng đang chọn</summary>
          <div className="filters mb-4">
            <Filter label="Nguồn" value={branchSource} options={[all, ...sources.slice(0, 3)]} onChange={selectBranchSource} />
            <Filter label="Sắp xếp theo" value={branchSort} options={sortKeys} onChange={selectBranchSort} />
          </div>
          <Table columns={["Chi nhánh", "Nhóm", "Lịch đặt", "Thực đến", "Tỷ lệ đến", "Hủy", "Tỷ lệ hủy", "Doanh thu (tr)", "DT / lượt (nghìn)"]} rows={branchValues.map(({ name, values: [attended, booked, arrivalRate, canceled, cancelRate, branchRevenue, perVisit] }) => [
            name, all, format(booked), format(attended), percent(arrivalRate * 100), format(canceled),
            percent(cancelRate * 100), format(branchRevenue, 1), format(perVisit * 1000),
          ])} />
        </details>
      </section>
      <details className="panel">
        <summary>Cách tính số liệu</summary>
        <ul className="methodology">
          <li>Nguồn khách được gán theo người tạo lịch. Sale Online là nhóm tài khoản Sale Online, “Đặt lịch Online” là App, các tài khoản còn lại là Cửa hàng. Khách mới/cũ lấy từ trạng thái khách trên lịch.</li>
          <li>Lịch thực đến, hủy và không đến lấy từ trạng thái lịch. Lịch đã qua ngày hẹn còn ở trạng thái “Đã xác nhận” hoặc “Chưa xác nhận” được ghi là chưa cập nhật. Báo cáo mẫu đã gộp 133 lịch lễ tân trùng lịch Sale theo khách, ngày, chi nhánh và giờ hẹn lệch tối đa 30 phút.</li>
          <li>Lịch App bị Sale hủy rồi đặt lại vẫn được ghi nhận ở App với trạng thái hủy.</li>
          <li>Doanh thu thực thu là TM+CK+QT. Theo ảnh, nguồn doanh thu dùng bộ quy tắc 1–28 và chi nhánh doanh thu là nơi xuất đơn. Tổng doanh thu/lượt toàn chuỗi bao gồm Wholesale, kênh có doanh thu nhưng không có lượt đến tháng 11.</li>
          <li>Tháng 12 chỉ gồm ngày 01–13/12. Dấu — chỉ ô chưa có số liệu hoặc tỷ lệ không có mẫu số.</li>
        </ul>
      </details>
    </section>
  );
}
