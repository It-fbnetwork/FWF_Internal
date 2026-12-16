"use client";

import { FileUp } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { classifyFile, periods, type Classification, type ReportPeriod } from "./report-classification";
import { openReportDatabase, readReports, saveReports, type DailyReport } from "./report-storage";

const reportViews = ["Tất cả", ...periods, "Chờ phân loại"] as const;
const displayDate = (date: string) => date.split("-").reverse().join("/");

function downloadFile({ file, name }: DailyReport) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DailyReports({ reports, setReports, onViewReport }: {
  reports: DailyReport[];
  setReports: (reports: DailyReport[]) => void;
  onViewReport: (report: DailyReport) => void;
}) {
  const [database, setDatabase] = useState<IDBDatabase>();
  const [view, setView] = useState<(typeof reportViews)[number]>("Tất cả");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (dateInput.current) {
      dateInput.current.value = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date());
    }
    let active = true;
    let db: IDBDatabase | undefined;

    openReportDatabase().then(async (connection) => {
      if (!active) {
        connection.close();
        return;
      }
      db = connection;
      const existing = await readReports(connection);
      if (active) {
        setReports(existing);
        setDatabase(connection);
      }
    }).catch(() => {
      if (active) setStatus("Trình duyệt không mở được kho báo cáo.");
    });

    return () => {
      active = false;
      db?.close();
    };
  }, [setReports]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!database || saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const files = fields.getAll("files").filter((value): value is File => value instanceof File);
    if (!files.length || files.some((file) => !/\.(csv|xls|xlsx)$/i.test(file.name) || file.size === 0)) {
      setStatus("Chọn file CSV, XLS hoặc XLSX có nội dung.");
      return;
    }
    const date = String(fields.get("date"));
    const kind = String(fields.get("kind"));
    setSaving(true);
    try {
      const entries: DailyReport[] = [];
      for (const file of files) {
        entries.push({ date, kind, name: file.name, file, classification: await classifyFile(file) });
      }
      await saveReports(database, entries);
      const input = form.elements.namedItem("files") as HTMLInputElement;
      input.value = "";
      const classified = entries.filter(({ classification }) => classification?.period).length;
      setView("Tất cả");
      onViewReport(entries[0]);
      setStatus(`Đã lưu ${files.length} file. Tự phân loại ${classified} file. Chờ phân loại ${files.length - classified} file.`);
      try {
        setReports(await readReports(database));
      } catch {
        setStatus("File đã lưu. Tải lại trang để cập nhật danh sách.");
      }
    } catch {
      setStatus("Không thể lưu file. Hãy kiểm tra dung lượng trình duyệt.");
    } finally {
      setSaving(false);
    }
  }

  async function updateClassification(report: DailyReport, classify: () => Promise<Classification>) {
    if (!database || saving) return;
    setSaving(true);
    try {
      const classification = await classify();
      await saveReports(database, [{ ...report, classification }]);
      setReports(await readReports(database));
      setStatus(classification.period ? `Đã chuyển file vào báo cáo ${classification.period.toLowerCase()}.` : "File vẫn cần xác nhận kỳ báo cáo.");
    } catch {
      setStatus("Không thể cập nhật kỳ báo cáo.");
    } finally {
      setSaving(false);
    }
  }

  const visibleReports = reports.filter(({ classification }) =>
    view === "Tất cả" || view === (classification?.period ?? "Chờ phân loại"),
  );

  return (
    <section id="bao-cao" className="panel" aria-labelledby="upload-title">
      <h2 id="upload-title">Báo cáo ngày, tuần và tháng</h2>
      <p>Tải báo cáo lịch hẹn hoặc bán hàng. CSV và XLSX được đọc trong trình duyệt để nhận diện kỳ báo cáo hoặc khoảng ngày. File chưa xác định được kỳ sẽ nằm trong mục Chờ phân loại.</p>
      <form onSubmit={upload}>
        <label>Ngày ghi nhận<input ref={dateInput} name="date" type="date" required /></label>
        <label>Loại báo cáo<select name="kind"><option>Lịch hẹn</option><option>Bán hàng</option></select></label>
        <label>File báo cáo<input name="files" type="file" accept=".csv,.xls,.xlsx" multiple required /></label>
        <button type="submit" disabled={!database || saving} className="inline-flex items-center gap-2">
          <FileUp size={16} aria-hidden="true" />
          {saving ? "Đang xử lý" : "Tải lên và phân loại"}
        </button>
      </form>
      <p id="status" role="status">{status}</p>
      <div className="report-views" role="group" aria-label="Lọc báo cáo theo kỳ">
        {reportViews.map((period) => (
          <button key={period} type="button" aria-pressed={view === period} onClick={() => setView(period)}>
            {period === "Tất cả" || period === "Chờ phân loại" ? period : "Báo cáo " + period.toLowerCase()}
          </button>
        ))}
      </div>
      <ul id="history" aria-label="File đã lưu">
        {database && visibleReports.length === 0 && <li>Chưa có dữ liệu</li>}
        {visibleReports.map((report) => {
          const { period, start, end, note } = report.classification ?? {};
          const dateRange = start ? displayDate(start) + (end && end !== start ? " – " + displayDate(end) : "") : undefined;
          return <li key={JSON.stringify([report.date, report.kind, report.name])}>
            <div>
              <button className="report-download" type="button" onClick={() => downloadFile(report)}>{report.name}</button>
              <p className="report-file-details">{report.kind} · {period ? "Báo cáo " + period.toLowerCase() : "Chờ phân loại"}{dateRange ? " · " + dateRange : ""}</p>
              <small>{note ?? (report.classification ? "" : "File này chưa được đọc để phân loại.")}</small>
            </div>
            <div className="report-file-actions">
              <a href="#tong-quan" onClick={() => onViewReport(report)}>Xem chỉ số</a>
              {!report.classification && <button type="button" disabled={saving} onClick={() => updateClassification(report, () => classifyFile(report.file))}>Tự phân loại</button>}
              <label>
                Kỳ báo cáo
                <select value={period ?? ""} disabled={saving} onChange={({ target }) => {
                  const selected = target.value as ReportPeriod;
                  void updateClassification(report, async () => ({
                    ...report.classification,
                    period: selected,
                    note: undefined,
                  }));
                }}>
                  <option disabled value="">Chọn kỳ</option>
                  {periods.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
            </div>
          </li>;
        })}
      </ul>
    </section>
  );
}
