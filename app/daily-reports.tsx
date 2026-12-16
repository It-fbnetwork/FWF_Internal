"use client";

import { FileUp } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { classifyFile } from "./report-classification";
import { openReportDatabase, readReports, saveReports, type DailyReport } from "./report-storage";

export default function DailyReports({ setReports, onUpload }: {
  setReports: (reports: DailyReport[]) => void;
  onUpload: () => void;
}) {
  const [database, setDatabase] = useState<IDBDatabase>();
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
        const classification = await classifyFile(file);
        const detected = classification.commission ? "Hoa hồng nhân viên"
          : /^ban-hang-doanh-so-/i.test(file.name) ? "Bán hàng"
          : /^bao-cao-dat-lich/i.test(file.name) ? "Lịch hẹn" : kind;
        entries.push({ uploadedAt: Date.now() * 1000 + entries.length, date, kind: detected, name: file.name, file, classification });
      }
      await saveReports(database, entries);
      const input = form.elements.namedItem("files") as HTMLInputElement;
      input.value = "";
      onUpload();
      setStatus(`Đã lưu ${files.length} file.`);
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
      <h2 id="upload-title">Báo cáo ngày, tuần và tháng</h2>
      <p>Tải báo cáo lịch hẹn, bán hàng hoặc hoa hồng nhân viên. Các file CSV và XLSX theo mẫu FWF được cộng dồn trong trình duyệt này. Khi trùng mã đơn hoặc lịch, hệ thống ưu tiên bản tải lên sau.</p>
      <form onSubmit={upload}>
        <label>Ngày ghi nhận<input ref={dateInput} name="date" type="date" required /></label>
        <label>Loại báo cáo<select name="kind"><option>Lịch hẹn</option><option>Bán hàng</option><option>Hoa hồng nhân viên</option></select></label>
        <label>File báo cáo<input name="files" type="file" accept=".csv,.xls,.xlsx" multiple required /></label>
        <button type="submit" disabled={!database || saving} className="inline-flex items-center gap-2">
          <FileUp size={16} aria-hidden="true" />
          {saving ? "Đang xử lý" : "Tải lên và phân loại"}
        </button>
      </form>
      <p id="status" role="status">{status}</p>
    </section>
  );
}
