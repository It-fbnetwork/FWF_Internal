"use client";

import { useEffect, useState, useMemo } from "react";
import { mergeExports } from "./report-merge";
import DailyReports from "./daily-reports";
import Dashboard from "./dashboard";
import { extractReportMetrics, filterOptions, noFilter, normalizeFilter, type ReportMetrics } from "./report-metrics";
import { readReportSheets } from "./report-classification";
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

function SelectedReport({ files, cumulative }: { files: DailyReport[]; cumulative: boolean }) {
  const [loaded, setLoaded] = useState<{ workbooks: unknown[][][][]; issues: string[] }>();
  const [selection, setFilter] = useState(noFilter);
  const filter = useMemo(() => normalizeFilter(selection), [selection]);
  const options = useMemo(() => filterOptions(loaded?.workbooks.flat() ?? []), [loaded]);

  useEffect(() => {
    let active = true;
    async function load() {
      const workbooks: unknown[][][][] = [];
      const issues: string[] = [];
      for (const report of files) {
        if (!active) return;
        try {
          workbooks.push(await readReportSheets(report.file));
        } catch {
          issues.push("Không đọc được " + report.name);
          workbooks.push([]);
        }
      }
      if (!active) return;
      if (!cumulative) {
        setLoaded({ workbooks, issues });
        return;
      }
      const { merged, repeats, skipped } = mergeExports(workbooks);
      if (repeats) issues.push("Đã loại " + repeats + " dòng trùng giữa các báo cáo");
      if (skipped) issues.push("Bỏ qua " + skipped + " dòng hoặc trang tính không đủ thông tin. Chọn từng file để kiểm tra.");
      setLoaded({ workbooks: merged.map((sheet) => [sheet]), issues });
    }
    void load();
    return () => { active = false; };
  }, [files, cumulative]);

  const result = useMemo(() => {
      if (!loaded) return;
      const metrics: ReportMetrics = { totals: {}, sources: {} };
      const issues = [...loaded.issues];
      loaded.workbooks.forEach((sheets, index) => {
        const file = files[index] ?? files[0];
        const { totals, sources, start, end, removed, facts } = extractReportMetrics(sheets, file.kind === "Bán hàng", filter);
        if (facts) metrics.facts = [...(metrics.facts ?? []), ...facts];
        if (start && end) {
          const label = totals.revenue === undefined ? "Lịch hẹn" : "Doanh thu";
          issues.push(label + " " + dateLabel(start) + " – " + dateLabel(end));
        }
        if (removed) issues.push("Đã gộp " + removed + " lịch trùng với Sale");
        if (!facts && !Object.keys(totals).length && !Object.keys(sources).length) {
          if (filter.branch || filter.interval || filter.group) return;
          issues.push(`${cumulative ? "Báo cáo" : file.name} chưa có cột và dòng tổng hợp phù hợp để tính chỉ số.`);
        }
        Object.assign(metrics.totals, totals);
        for (const [source, values] of Object.entries(sources)) {
          metrics.sources[source] = { ...metrics.sources[source], ...values };
        }
      });
      if (filter.group) issues.push("Doanh thu nhóm chỉ gồm đơn ghép được với lịch thực đến.");
      return { metrics, issues };
  }, [loaded, files, cumulative, filter]);

  return <Dashboard
    options={options} filter={filter} onFilter={setFilter}
    metrics={result?.metrics}
    summary={result
      ? result.issues.join(" · ") || (cumulative ? "Tổng hợp báo cáo" : files[0].name)
      : "Đang đọc dữ liệu báo cáo…"}
  />;
}

export default function ReportWorkspace() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [selected, selectReport] = useState("");
  const files = useMemo(() => {
    if (!selected) return [...reports].reverse().sort((a,b) => (a.uploadedAt ?? 0) - (b.uploadedAt ?? 0));
    const report = reports.find((entry) => reportKey(entry) === selected);
    if (!report) return [];
    const matches = reports.filter((entry) => samePeriod(report, entry));
    return matches.length === 1 ? [report, matches[0]] : [report];
  }, [reports, selected]);

  return <>
    {reports.length > 0 && <div className="filters panel mb-4">
      <label>
        Báo cáo đang xem
        <select value={selected} onChange={(event) => selectReport(event.target.value)}>
          <option value="">Cộng dồn tất cả báo cáo FWF</option>
          {reports.map((entry) => <option key={reportKey(entry)} value={reportKey(entry)}>
            {entry.classification?.period ?? "Chờ phân loại"} · {entry.kind} · {entry.name} · {dateLabel(entry.date)}
          </option>)}
        </select>
      </label>
    </div>}
    {files.length
      ? <SelectedReport key={selected} files={files} cumulative={!selected} />
      : <Dashboard />}
    <DailyReports setReports={setReports} onUpload={() => selectReport("")} />
  </>;
}
