import { useState, type ReactNode } from "react";
import Image from "next/image";
import { CalendarCheck, CalendarX, Footprints, UserPlus, Users, Wallet } from "lucide-react";

import { periods, type ReportPeriod } from "./report-classification";
import { breakdown, type Metrics, metricRate, noFilter, periodLabel, type filterOptions, type ReportFilter, type ReportMetrics } from "./report-metrics";

const branchLimit = 20;

function BranchToggle({ count, expanded, onToggle }: { count: number; expanded: boolean; onToggle: () => void }) {
  if (count <= branchLimit) return null;
  return (
    <div className="mt-4 flex justify-center">
      <button type="button" aria-expanded={expanded} onClick={onToggle}>
        {expanded ? "Thu gọn" : `Xem thêm ${count - branchLimit} cửa hàng`}
      </button>
    </div>
  );
}

const emptyMessage = "Chưa có dữ liệu";

const metrics = [
  { label: "Lượt khách thực đến", icon: Footprints },
  { label: "Lượt khách mới thực đến", icon: UserPlus },
  { label: "Lượt khách cũ thực đến", icon: Users },
  { label: "Doanh thu thực thu (TM+CK+QT)", icon: Wallet },
  { label: "Tỷ lệ lịch thực đến", icon: CalendarCheck },
  { label: "Tỷ lệ lịch bị hủy", icon: CalendarX },
];

const sources = [
  { label: "Sale Online", color: "#328ce8" },
  { label: "Cửa hàng", color: "#ec6824" },
  { label: "App", color: "#08a68e" },
];

function Panel({ title, children }: { title: string; children?: ReactNode }) {
  return <section className="panel">
    <h2>{title}</h2>
    {children ?? <p className="empty-report">{emptyMessage}</p>}
  </section>;
}

function Table({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  return <div className="table-wrap">
    <table>
      <thead><tr>{columns.map((column) => (
        <th scope="col" key={column}>{column}</th>
      ))}</tr></thead>
      <tbody>{rows.length ? rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>) : <tr><td className="empty-table-cell" colSpan={columns.length}>{emptyMessage}</td></tr>}</tbody>
    </table>
  </div>;
}

const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const display = (value: number | undefined, unit = "") => value === undefined ? emptyMessage : numberFormat.format(value) + unit;

export default function Dashboard({ metrics: report, summary, filter = noFilter, options, onFilter }: {
  metrics?: ReportMetrics;
  summary?: string;
  filter?: ReportFilter;
  options?: ReturnType<typeof filterOptions>;
  onFilter?: (value: ReportFilter) => void;
}) {
  const controls = [
    ["branch", "Chi nhánh", "Toàn chuỗi", options?.branches],
    ["period", "Kỳ báo cáo", "", periods],
    ["interval", filter.period, "Tất cả " + filter.period.toLowerCase(), options?.intervals?.[filter.period]],
    ["group", "Nhóm khách", "Tất cả", options?.groups],
  ] as const;
  const data = breakdown(report?.facts ?? [], filter);
  const channels = data.channels.size ? [...data.channels] : Object.entries(report?.sources ?? {});
  const visits = channels.filter(([, row]) => row.attended !== undefined);
  const timeline = [...data.timeline].sort(([a], [b]) => a.localeCompare(b));
  const totals = report?.totals;
  const revenue = filter.group && data.channels.size
    ? channels.reduce<number | undefined>((sum, [, row]) => row.revenue === undefined ? sum : (sum ?? 0) + row.revenue, undefined)
    : totals?.revenue;
  const fmt = (value?: number) => value === undefined ? "—" : numberFormat.format(value);
  const pct = (value?: number, total?: number) => total && value !== undefined ? fmt(value / total * 100) + "%" : "—";
  const money = (row: Metrics) => row.revenue === undefined ? "—" : fmt(row.revenue / 1e6);
  const perVisit = (row: Metrics) => row.attended && row.attended >= 20 && row.revenue !== undefined ? fmt(row.revenue / row.attended / 1000) : "—";
  const rates = (row: Metrics) => [fmt(row.booked), fmt(row.attended), pct(row.attended, row.booked), fmt(row.canceled), pct(row.canceled, row.booked)];
  const maxVisits = Math.max(1, ...visits.map(([, row]) => row.attended ?? 0));
  const [expanded, setExpanded] = useState(false);
  const [comparisonExpanded, setComparisonExpanded] = useState(false);
  const comparisonRows = [...data.branches].sort((a,b) => (b[1].attended ?? 0) - (a[1].attended ?? 0));
  const visibleComparison = comparisonExpanded ? comparisonRows : comparisonRows.slice(0, branchLimit);
  const heatRows = [...data.heat].sort((a,b) => (b[1].fresh ?? 0) - (a[1].fresh ?? 0));
  // A branch can have several periods. Keep every period for each visible branch.
  const heatBranches = [...new Set(heatRows.map(([key]) => key.split("|")[1]))];
  const firstBranches = new Set(heatBranches.slice(0, branchLimit));
  const visibleHeat = expanded ? heatRows : heatRows.filter(([key]) => firstBranches.has(key.split("|")[1]));
  const maxFresh = Math.max(1, ...Array.from(data.heat.values(), (row) => row.fresh ?? 0));
  const periodText = filter.interval ? periodLabel(filter.interval, filter.period) : "Tất cả";
  const sales = channels.filter(([, row]) => row.revenue !== undefined);
  const maxRevenue = Math.max(1, ...sales.map(([, row]) => Math.abs(row.revenue ?? 0)));
  const values = [
    display(totals?.attended),
    display(totals?.fresh),
    display(totals?.returning),
    display(revenue, " ₫"),
    display(metricRate(totals?.attendanceRate, totals?.attended, totals?.booked), "%"),
    display(metricRate(totals?.cancellationRate, totals?.canceled, totals?.booked), "%"),
  ];
  return (
    <section id="tong-quan" aria-labelledby="overview-title">
      <div className="report-intro">
        <div className="report-intro-copy">
          <p className="report-period">Báo cáo theo nguồn</p>
          <h1 id="overview-title">Khách hàng, doanh thu<br className="hero-break" /> &amp; tỷ lệ thực đến</h1>
          {summary !== "" && <p className="report-summary">{summary ?? <>{emptyMessage}. <a href="#bao-cao">Tải báo cáo</a> để chuẩn bị phân tích.</>}</p>}
        </div>
        <div className="hero-brand" aria-hidden="true">
          <div className="hero-brand-disc">
            <Image src="/fwf-symbol.png" alt="" width={306} height={306} priority />
          </div>
        </div>
      </div>

      <div className="filters panel report-filters" role="group" aria-label="Bộ lọc báo cáo">
        {controls.map(([key, label, placeholder, choices]) => (
          <label key={key}>{label}
            <select value={filter[key]} disabled={!onFilter || !choices?.length}
              onChange={(event) => {
                const value = event.target.value;
                if (key === "period") {
                  const period = value as ReportPeriod;
                  const interval = options?.intervals?.[period]?.[0] ?? "";
                  onFilter?.({ ...filter, period, interval });
                } else {
                  onFilter?.({ ...filter, [key]: value });
                }
              }}>
              {placeholder && <option value="">{placeholder}</option>}
              {choices?.map((choice) => <option key={choice} value={choice}>
                {key === "interval" ? periodLabel(choice, filter.period) : key === "period" ? "Theo " + choice.toLowerCase() : choice}
              </option>)}
            </select>
          </label>
        ))}
      </div>

      <h2 className="metric-heading">Chỉ số chính</h2>
      <div className="metrics">
        {metrics.map(({ label, icon: Icon }, index) => (
          <article className="metric" key={label}>
            <div className="metric-icon"><Icon size={17} aria-hidden="true" /></div>
            <span>{label}</span>
            <p className="empty-value">{values[index]}</p>
          </article>
        ))}
      </div>

      <section aria-labelledby="source-title">
        <h2 id="source-title">Ba nguồn khách</h2>
        <div className="report-grid three">
          {sources.map(({ label, color }) => (
            <article className="panel" key={label}>
              <h3 className="source-title"><i style={{ background: color }} />{label}</h3>
              {report?.sources[label]?.attended !== undefined && <p>Lượt thực đến · {display(report.sources[label].attended)}</p>}
              {report?.sources[label]?.fresh !== undefined && <p>Mới {display(report.sources[label].fresh)} · Cũ {display(report.sources[label].returning)}</p>}
              {data.channels.get(label)?.revenue !== undefined && <p>Doanh thu · {display(data.channels.get(label)?.revenue, " ₫")}</p>}
              {report?.sources[label]?.attended === undefined && report?.sources[label]?.revenue === undefined && data.channels.get(label)?.revenue === undefined &&
                <p className="empty-report">{emptyMessage}</p>}
            </article>
          ))}
        </div>
      </section>

      <Panel title="Lượt khách thực đến theo nguồn – khách mới và khách cũ">
        {visits.length ? visits.map(([name, row]) => <div key={name} className="fwf-bar">
          <strong>{name} · {fmt(row.attended)} lượt</strong>
          <div><span style={{ width: (row.fresh ?? 0) / maxVisits * 100 + "%" }} />
            <span style={{ width: (row.returning ?? 0) / maxVisits * 100 + "%" }} /></div>
          Mới {fmt(row.fresh)} · Cũ {fmt(row.returning)}
        </div>) : null}
      </Panel>
      <div className="report-grid two">
        <Panel title="Ai mang khách mới về?">
          {visits.length ? visits.map(([name, row]) => <div key={name} className="fwf-bar">
            {name} · {fmt(row.fresh)} lượt · {pct(row.fresh, totals?.fresh)}
            <div><span style={{ width: totals?.fresh ? (row.fresh ?? 0) / totals.fresh * 100 + "%" : 0 }} /></div>
          </div>) : null}
        </Panel>
        <Panel title="Doanh thu theo nguồn (triệu đồng)">
          {sales.length ? <>
            <p>Ưu tiên người nhận hoa hồng cao nhất trên từng đơn.</p>
            {sales.map(([name, row]) => <div key={name} className="fwf-bar">
              {name} · {money(row)}
              <div><span style={{ width: Math.abs(row.revenue ?? 0) / maxRevenue * 100 + "%" }} /></div>
            </div>)}
          </> : null}
        </Panel>
        <Panel title="Lịch đặt đi về đâu?">
          <Table columns={["Nguồn","Thực đến","Hủy","Không đến","Chờ cập nhật"]}
            rows={visits.map(([name, row]) => [name, fmt(row.attended), fmt(row.canceled), fmt(row.absent), fmt(row.pending)])} />
        </Panel>
        <Panel title="Tỷ lệ đến và hủy theo kỳ">
          <Table columns={[filter.period,"Lịch đặt","Thực đến","Tỷ lệ đến","Hủy","Tỷ lệ hủy"]}
            rows={timeline.filter(([, row]) => row.booked).map(([key,row]) => [periodLabel(key, filter.period), ...rates(row)])} />
        </Panel>
      </div>
      <Panel title="Bản đồ nhiệt chi nhánh">
        <Table columns={["Chi nhánh", filter.period, "Lượt khách mới", "Lượt thực đến", "Tỷ lệ đến", "Tỷ lệ hủy", "Doanh thu (tr)"]}
          rows={visibleHeat.map(([key,row]) => {
            const [period, branch] = key.split("|");
            return [branch, periodLabel(period,filter.period),
              <span key="fresh" className="heat-value" style={{backgroundColor: "rgba(238,103,48," + (row.fresh ?? 0) / maxFresh * 0.6 + ")"}}>{fmt(row.fresh)}</span>,
              fmt(row.attended), pct(row.attended,row.booked), pct(row.canceled,row.booked), money(row)];
          })} />
        <BranchToggle count={heatBranches.length} expanded={expanded} onToggle={() => setExpanded(value => !value)} />
      </Panel>
      <section id="bang-so-lieu">
        <h2>Bảng số liệu</h2>
        <details className="panel mb-4" open>
          <summary>Lượt khách thực đến theo nguồn và nhóm khách</summary>
          <Table columns={["Nguồn", "Kỳ báo cáo", "Khách mới", "Khách cũ", "Tổng lượt đến", "% khách mới", "% nguồn trong khách mới", "% nguồn trong khách cũ"]}
            rows={visits.map(([name,row]) => [name, periodText, fmt(row.fresh), fmt(row.returning), fmt(row.attended), pct(row.fresh,row.attended), pct(row.fresh,totals?.fresh), pct(row.returning,totals?.returning)])} />
        </details>
        <details className="panel mb-4" open>
          <summary>Chi tiết theo nguồn và nhóm khách</summary>
          <Table columns={["Nguồn", "Nhóm", "Lịch đặt", "Thực đến", "Tỷ lệ đến", "Hủy", "Tỷ lệ hủy", "Không đến", "Chưa cập nhật", "Doanh thu (tr)", "% DT", "DT / lượt (nghìn)"]}
            rows={[...data.groups].map(([key,row]) => [...key.split("|"), ...rates(row), fmt(row.absent), fmt(row.pending), money(row), pct(row.revenue,revenue), perVisit(row)])} />
        </details>
        {report?.facts?.some(f => f.id) && <SalesDetails report={report} />}
        <details className="panel" open>
          <summary>So sánh chi nhánh</summary>
          <Table columns={["Chi nhánh", "Nhóm", "Lịch đặt", "Thực đến", "Tỷ lệ đến", "Hủy", "Tỷ lệ hủy", "Doanh thu (tr)", "DT / lượt (nghìn)"]}
            rows={visibleComparison.map(([name,row]) =>
              [name, filter.group || "Tất cả", ...rates(row), money(row), perVisit(row)])} />
          <BranchToggle count={comparisonRows.length} expanded={comparisonExpanded} onToggle={() => setComparisonExpanded(value => !value)} />
        </details>
      </section>
    </section>
  );
}

function SalesDetails({ report }: { report: ReportMetrics }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const orders = (report.facts ?? []).filter(f => f.id);
  const monthly = new Map<string, { amount: number; customers: Set<string> }>();
  const categories = new Map<string, number>();
  for (const order of orders) {
    const key = order.day.slice(0,7) + "|" + order.source;
    const total = monthly.get(key) ?? { amount: 0, customers: new Set<string>() };
    const amount = order.revenue ?? 0;
    total.amount += amount;
    if (amount > 0 && order.customer) total.customers.add(order.customer);
    monthly.set(key, total);
    const category = order.source + "|" + order.category;
    categories.set(category, (categories.get(category) ?? 0) + amount);
  }
  const matches = orders.filter(f => f.id?.includes(query.trim().replace(/^#/, "")));
  return <>
    <details className="panel mb-4">
      <summary>Khách chi trả và doanh thu bình quân theo tháng</summary>
      <p>Mỗi mã khách có đơn thực thu dương được tính một lần mỗi tháng trong từng kênh. Số ngày tính từ ngày bán đầu đến ngày bán cuối của tháng trong kỳ đã chọn.</p>
      <Table columns={["Tháng", "Kênh", "Khách chi trả", "Thực thu (₫)", "Số ngày", "Bình quân/ngày (₫)"]}
        rows={[...monthly].map(([key, total]) => {
          const [month, source] = key.split("|");
          const days = report.coverage?.get(month);
          return [periodLabel(month, "Tháng"), source, total.customers.size, display(total.amount), days,
            days ? display(Math.round(total.amount/days)) : "—"];
        })} />
    </details>
    <details className="panel mb-4">
      <summary>Doanh thu theo danh mục và kênh</summary>
      <p>Danh mục được nhận diện theo tên món trong cột Chi tiết. Đơn có nhiều nhóm được giữ riêng khi thiếu giá từng món.</p>
      <Table columns={["Kênh", "Danh mục", "Thực thu (₫)"]}
        rows={[...categories].map(([key, amount]) => [...key.split("|"), display(amount)])} />
    </details>
    <details className="panel mb-4">
      <summary>Đối soát phân kênh theo mã đơn</summary>
      <label className="my-3 flex items-center gap-3">Mã đơn
        <input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(20); }} />
      </label>
      <Table columns={["Đơn", "Ngày", "Chi nhánh", "Kênh", "Nhân viên", "Nhóm khách", "Thực thu (₫)", "Hoa hồng (₫)", "Quy tắc"]}
        rows={matches.slice(0,limit).map(f => ["#"+f.id, periodLabel(f.day,"Ngày"), f.branch, f.source,
          f.employee || "—", f.group || "Chưa xác định", display(f.revenue), f.commission == null ? "—" : display(f.commission), f.rule])} />
      {matches.length > limit && <button type="button" onClick={() => setLimit(limit+50)}>Xem thêm đơn</button>}
    </details>
  </>;
}
