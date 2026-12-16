"use client";

import { useEffect, useState } from "react";
import DailyReports from "./daily-reports";
import Dashboard from "./dashboard";
import { loadReportMetrics, type ReportMetrics } from "./report-metrics";
import type { DailyReport } from "./report-storage";

const reportKey = ({ date, kind, name }: DailyReport) => JSON.stringify([date, kind, name]);
const dateLabel = (date: string) => date.split("-").reverse().join("/");

function exportInfo(report: DailyReport) {
  const match = /^(ban-hang-doanh-so-|bao-cao-dat-lich)(\d{2}_\d{2}_\d{4})-\d{2}_\d{2}_\d{4}-(.+)\.xlsx$/i.exec(report.name.normalize("NFC"));
  if (match) return { type: match[1], start: match[2], scope: match[3] };
}

function samePeriod(a: DailyReport, b: DailyReport) {
  const first = exportInfo(a);
  const second = exportInfo(b);
  if (first && second) return first.type !== second.type && first.start === second.start && first.scope === second.scope;
  if (a.kind === b.kind) return false;
  const left = a.classification;
  const right = b.classification;
  return !!left?.start && !!left.end && left.start === right?.start && left.end === right?.end;
}

function SelectedReport({ report, companion }: { report: DailyReport; companion?: DailyReport }) {
  const [result, setResult] = useState<{ metrics: ReportMetrics; issues: string[] }>();

  useEffect(() => {
    let active = true;
    const files = companion ? [report, companion] : [report];
    void Promise.allSettled(files.map(loadReportMetrics)).then((results) => {
      if (!active) return;
      const metrics: ReportMetrics = { totals: {}, sources: {} };
      const issues: string[] = [];
      results.forEach((item, index) => {
        if (item.status === "rejected") {
          issues.push(`Không đọc được ${files[index].name}. Vui lòng dùng CSV hoặc XLSX hợp lệ.`);
          return;
        }
        const { totals, sources, start, end, removed } = item.value;
        if (start && end) {
          const label = totals.revenue === undefined ? "Lịch hẹn" : "Doanh thu";
          issues.push(label + " " + dateLabel(start) + " – " + dateLabel(end));
        }
        if (removed) issues.push("Đã gộp " + removed + " lịch trùng với Sale");
        if (!Object.keys(totals).length && !Object.keys(sources).length) {
          issues.push(`${files[index].name} chưa có cột và dòng tổng hợp phù hợp để tính chỉ số.`);
        }
        Object.assign(metrics.totals, totals);
        for (const [source, values] of Object.entries(sources)) {
          metrics.sources[source] = { ...metrics.sources[source], ...values };
        }
      });
      setResult({ metrics, issues });
    });
    return () => { active = false; };
  }, [report, companion]);

  return <Dashboard
    metrics={result?.metrics}
    summary={result
      ? result.issues.join(" · ") || report.name
      : "Đang đọc dữ liệu báo cáo…"}
  />;
}

export default function ReportWorkspace() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [selected, selectReport] = useState("");
  const report = reports.find((entry) => reportKey(entry) === selected) ?? reports[0];
  const matching = report ? reports.filter((entry) => samePeriod(report, entry)) : [];
  const companion = matching.length === 1 ? matching[0] : undefined;

  return <>
    {report && <div className="filters panel mb-4">
      <label>
        Báo cáo đang xem
        <select value={reportKey(report)} onChange={(event) => selectReport(event.target.value)}>
          {reports.map((entry) => <option key={reportKey(entry)} value={reportKey(entry)}>
            {entry.classification?.period ?? "Chờ phân loại"} · {entry.kind} · {entry.name} · {dateLabel(entry.date)}
          </option>)}
        </select>
      </label>
    </div>}
    {report
      ? <SelectedReport key={JSON.stringify([reportKey(report), companion && reportKey(companion)])} report={report} companion={companion} />
      : <Dashboard />}
    <DailyReports reports={reports} setReports={setReports} onViewReport={(entry) => selectReport(reportKey(entry))} />
  </>;
}
