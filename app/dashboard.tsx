import type { ReactNode } from "react";
import Image from "next/image";
import { CalendarCheck, CalendarX, Footprints, UserPlus, Users, Wallet } from "lucide-react";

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

const chartTitles = [
  "Ai mang khách mới về?",
  "Doanh thu thực thu theo nguồn (triệu đồng)",
  "Lịch đặt đi về đâu?",
  "Tỷ lệ lịch thực đến và bị hủy theo tháng",
];

function EmptyPanel({ title, children }: { title: string; children?: ReactNode }) {
  return <section className="panel">
    <h2>{title}</h2>
    {children ?? <p className="empty-report">{emptyMessage}</p>}
  </section>;
}

function EmptyTable({ columns }: { columns: string[] }) {
  return <div className="table-wrap">
    <table>
      <thead><tr>{columns.map((column) => (
        <th scope="col" key={column}>{column}</th>
      ))}</tr></thead>
      <tbody><tr><td className="empty-table-cell" colSpan={columns.length}>{emptyMessage}</td></tr></tbody>
    </table>
  </div>;
}

export default function Dashboard() {
  return (
    <section id="tong-quan" aria-labelledby="overview-title">
      <div className="report-intro">
        <div className="report-intro-copy">
          <p className="report-period">Báo cáo theo nguồn</p>
          <h1 id="overview-title">Khách hàng, doanh thu<br className="hero-break" /> &amp; tỷ lệ thực đến</h1>
          <p className="report-summary">{emptyMessage}. <a href="#bao-cao">Tải báo cáo hằng ngày</a> để chuẩn bị phân tích.</p>
        </div>
        <div className="hero-brand" aria-hidden="true">
          <div className="hero-brand-disc">
            <Image src="/fwf-symbol.png" alt="" width={306} height={306} priority />
          </div>
        </div>
      </div>

      <fieldset className="filters panel report-filters" aria-label="Bộ lọc báo cáo" disabled>
        {["Chi nhánh", "Tháng", "Nhóm khách"].map((label) => (
          <label key={label}>{label}<select><option>{emptyMessage}</option></select></label>
        ))}
      </fieldset>

      <h2 className="metric-heading">Chỉ số chính</h2>
      <div className="metrics">
        {metrics.map(({ label, icon: Icon }) => (
          <article className="metric" key={label}>
            <div className="metric-icon"><Icon size={17} aria-hidden="true" /></div>
            <span>{label}</span>
            <p className="empty-value">{emptyMessage}</p>
          </article>
        ))}
      </div>

      <section aria-labelledby="source-title">
        <h2 id="source-title">Ba nguồn khách</h2>
        <div className="report-grid three">
          {sources.map(({ label, color }) => (
            <article className="panel" key={label}>
              <h3 className="source-title"><i style={{ background: color }} />{label}</h3>
              <p className="empty-report">{emptyMessage}</p>
            </article>
          ))}
        </div>
      </section>

      <EmptyPanel title="Lượt khách thực đến theo nguồn – khách mới và khách cũ" />

      <div className="report-grid two">
        {chartTitles.map((title) => <EmptyPanel key={title} title={title} />)}
      </div>

      <EmptyPanel title="Bản đồ nhiệt chi nhánh">
        <EmptyTable columns={["Chi nhánh", "Tháng", "Lượt khách mới", "Lượt thực đến", "Tỷ lệ đến", "Tỷ lệ hủy", "Doanh thu"]} />
      </EmptyPanel>

      <section id="bang-so-lieu">
        <h2>Bảng số liệu</h2>
        <details className="panel mb-4" open>
          <summary>Lượt khách thực đến theo nguồn và nhóm khách</summary>
          <EmptyTable columns={["Nguồn", "Kỳ báo cáo", "Khách mới", "Khách cũ", "Tổng lượt đến", "% khách mới", "% nguồn trong khách mới", "% nguồn trong khách cũ"]} />
        </details>
        <details className="panel mb-4" open>
          <summary>Chi tiết theo nguồn và nhóm khách</summary>
          <EmptyTable columns={["Nguồn", "Nhóm", "Lịch đặt", "Thực đến", "Tỷ lệ đến", "Hủy", "Tỷ lệ hủy", "Không đến", "Chưa cập nhật", "Doanh thu (tr)", "% DT", "DT / lượt (nghìn)"]} />
        </details>
        <details className="panel" open>
          <summary>So sánh chi nhánh</summary>
          <EmptyTable columns={["Chi nhánh", "Nhóm", "Lịch đặt", "Thực đến", "Tỷ lệ đến", "Hủy", "Tỷ lệ hủy", "Doanh thu (tr)", "DT / lượt (nghìn)"]} />
        </details>
      </section>
    </section>
  );
}
