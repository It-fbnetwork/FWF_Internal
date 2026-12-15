"use client";

import { FileUp } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { openReportDatabase, readReports, saveReports, type DailyReport } from "./report-storage";

function downloadFile({ file, name }: DailyReport) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DailyReports() {
  const [database, setDatabase] = useState<IDBDatabase>();
  const [reports, setReports] = useState<DailyReport[]>([]);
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
  }, []);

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
      await saveReports(database, files.map((file) => ({ date, kind, name: file.name, file })));
      const input = form.elements.namedItem("files") as HTMLInputElement;
      input.value = "";
      setStatus("Đã lưu " + files.length + " file. File trùng ngày, loại và tên được cập nhật.");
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

  return (
    <section id="bao-cao" className="panel" aria-labelledby="upload-title">
      <h2 id="upload-title">Báo cáo hằng ngày</h2>
      <p>Chọn ngày báo cáo và đính kèm file lịch hẹn hoặc bán hàng. File lưu trong trình duyệt này và chờ xác nhận quy tắc phân tích.</p>
      <form onSubmit={upload}>
        <label>Ngày báo cáo<input ref={dateInput} name="date" type="date" required /></label>
        <label>Loại báo cáo<select name="kind"><option>Lịch hẹn</option><option>Bán hàng</option></select></label>
        <label>File báo cáo<input name="files" type="file" accept=".csv,.xls,.xlsx" multiple required /></label>
        <button type="submit" disabled={!database || saving} className="inline-flex items-center gap-2">
          <FileUp size={16} aria-hidden="true" />
          {saving ? "Đang lưu" : "Lưu báo cáo"}
        </button>
      </form>
      <p id="status" role="status">{status}</p>
      <ul id="history" aria-label="File đã lưu">
        {database && reports.length === 0 && <li>Chưa có báo cáo đã tải lên</li>}
        {reports.map((report) => (
          <li key={JSON.stringify([report.date, report.kind, report.name])}>
            <button className="report-download" type="button" onClick={() => downloadFile(report)}>{report.name}</button>
            <span>{report.date.split("-").reverse().join("/")} · {report.kind} · Chờ quy tắc phân tích</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
