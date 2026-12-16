"use client";

import { useEffect, useState, useMemo, type ReactNode } from "react";
import { mergeExports } from "./report-merge";
import DailyReports from "./daily-reports";
import Dashboard from "./dashboard";
import { attribute } from "./report-rules";
import { filteredReport, commissionIndex, extractReportMetrics, filterOptions, noFilter, normalizeFilter, type ReportMetrics } from "./report-metrics";
import { commissionHeader, classifyRows, readReportSheets } from "./report-classification";
import type { DailyReport } from "./report-storage";

const isCommission = (report: DailyReport) => report.classification?.commission ||
  report.kind === "Hoa hồng nhân viên" || /^danh-sach-hoa-hong-nhan-vien-/i.test(report.name);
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

function SelectedReport({ files, cumulative, children }: {
  files: DailyReport[];
  cumulative: boolean;
  children: ReactNode;
}) {
  const [loaded, setLoaded] = useState<{ commissions: ReturnType<typeof commissionIndex>; workbooks: unknown[][][][]; issues: string[] }>();
  const [selection, setFilter] = useState(noFilter);
  const filter = useMemo(() => normalizeFilter(selection), [selection]);
  const options = useMemo(() => filterOptions(loaded?.workbooks.flat() ?? []), [loaded]);

  useEffect(() => {
    let active = true;
    async function load() {
      const workbooks: unknown[][][][] = [];
      const issues: string[] = [];
      const commissionSheets: unknown[][][] = [];
      for (const report of files) {
        if (!active) return;
        try {
          const sheets = await readReportSheets(report.file);
          const detail = sheets.filter(sheet => commissionHeader(sheet) >= 0);
          commissionSheets.push(...detail);
          if (!detail.length && isCommission(report)) issues.push("Không nhận diện được cột hoa hồng trong " + report.name);
          workbooks.push(sheets.filter(sheet => !detail.includes(sheet)));
        } catch {
          issues.push("Không đọc được " + report.name);
          workbooks.push([]);
        }
      }
      if (!active) return;
      const commissions = commissionIndex(commissionSheets);
      if (!cumulative) {
        setLoaded({ commissions, workbooks, issues });
        return;
      }
      const { merged, skipped } = mergeExports(workbooks);
      if (skipped) issues.push("Bỏ qua " + skipped + " dòng hoặc trang tính không đủ thông tin. Chọn từng file để kiểm tra.");
      setLoaded({ commissions, workbooks: merged.map((sheet) => [sheet]), issues });
    }
    void load();
    return () => { active = false; };
  }, [files, cumulative]);

  const prepared = useMemo(() => {
      if (!loaded) return;
      const metrics: ReportMetrics = { totals: {}, sources: {} };
      const issues = [...loaded.issues];
      loaded.workbooks.forEach((sheets, index) => {
        if (!sheets.length) return;
        const file = files[index] ?? files[0];
        const { totals, sources, facts } = extractReportMetrics(sheets, file.kind === "Bán hàng");
        if (facts) metrics.facts = [...(metrics.facts ?? []), ...facts];
        if (!facts && !Object.keys(totals).length && !Object.keys(sources).length) {

          issues.push(`${cumulative ? "Báo cáo" : file.name} chưa có cột và dòng tổng hợp phù hợp để tính chỉ số.`);
        }
        Object.assign(metrics.totals, totals);
        for (const [source, values] of Object.entries(sources)) {
          metrics.sources[source] = { ...metrics.sources[source], ...values };
        }
      });
      if (metrics.facts) metrics.facts = attribute(metrics.facts, loaded.commissions.recipients);
      return { metrics, issues };
  }, [loaded, files, cumulative]);
  const result = useMemo(() => {
    if (!prepared?.metrics.facts) return prepared;
    return { ...prepared, metrics: filteredReport(prepared.metrics.facts, filter) };
  }, [prepared, filter]);

  const range = useMemo(() => {
    if (!loaded) return "Đang đọc báo cáo…";
    const days = cumulative ? options.intervals.Ngày : filterOptions(loaded.workbooks[0]).intervals.Ngày;
    const source = cumulative ? undefined : classifyRows(loaded.workbooks[0]);
    const start = source?.start ?? days.at(-1) ?? loaded.commissions.days[0];
    const end = source?.end ?? days[0] ?? loaded.commissions.days.at(-1);
    if (!start || !end) return "Chưa có dữ liệu ngày";
    if (start === end) return dateLabel(start);
    return "Từ " + dateLabel(start) + " đến " + dateLabel(end);
  }, [loaded, options, cumulative]);

  return <>
    <div className="filters panel mb-4">
      {children}
      <div className="grid gap-1" aria-live="polite">
        <span className="text-[var(--muted)]">Thời gian báo cáo</span>
        <strong className="py-2 tabular-nums">{range}</strong>
      </div>
    </div>
    <Dashboard
      options={options} filter={filter} onFilter={setFilter}
      metrics={result?.metrics}
      summary={result
        ? result.issues.join(" · ")
        : "Đang đọc dữ liệu báo cáo…"}
    />
  </>;
}

export default function ReportWorkspace() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [selected, selectReport] = useState("");
  const files = useMemo(() => {
    if (!selected) return [...reports].reverse().sort((a,b) => (a.uploadedAt ?? 0) - (b.uploadedAt ?? 0));
    const report = reports.find((entry) => reportKey(entry) === selected);
    if (!report) return [];
    if (isCommission(report)) return [report];
    const matches = reports.filter((entry) => !isCommission(entry) && samePeriod(report, entry));
    return [report, ...(matches.length === 1 ? matches : []), ...reports.filter(isCommission).sort((a,b) => (a.uploadedAt ?? 0) - (b.uploadedAt ?? 0))];
  }, [reports, selected]);

  return <>
    {files.length ? <SelectedReport key={selected} files={files} cumulative={!selected}>
      <label className="min-w-0 max-w-full">
        Báo cáo đang xem
        <select value={selected} onChange={(event) => selectReport(event.target.value)}>
          <option value="">Cộng dồn tất cả báo cáo FWF</option>
          {reports.map((entry) => <option key={reportKey(entry)} value={reportKey(entry)}>
            {entry.classification?.period ?? "Chờ phân loại"} · {entry.kind} · {entry.name} · {dateLabel(entry.date)}
          </option>)}
        </select>
      </label>
    </SelectedReport> : <Dashboard />}
    <DailyReports setReports={setReports} onUpload={() => selectReport("")} />
  </>;
}
