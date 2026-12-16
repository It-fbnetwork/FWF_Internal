export const periods = ["Ngày", "Tuần", "Tháng"] as const;
export type ReportPeriod = (typeof periods)[number];

export type Classification = {
  commission?: boolean;
  period?: ReportPeriod;
  start?: string;
  end?: string;
  note?: string;
};

const dateHeaders = new Set([
  "ngay", "ngay bao cao", "ngay hen", "ngay dat lich", "ngay giao dich", "ngay ban hang",
  "ngay hoa don", "ngay xuat don", "ngay lap don", "date", "report date",
  "appointment date", "transaction date", "invoice date",
]);
const startHeaders = new Set(["tu ngay", "ngay bat dau", "start date", "from date"]);
const endHeaders = new Set(["den ngay", "ngay ket thuc", "end date", "to date"]);
const periodHeaders = new Set(["ky bao cao", "loai ky", "report period", "period"]);
const periodNames: Record<string, ReportPeriod> = {
  ngay: "Ngày", daily: "Ngày", "bao cao ngay": "Ngày",
  tuan: "Tuần", weekly: "Tuần", "bao cao tuan": "Tuần",
  thang: "Tháng", monthly: "Tháng", "bao cao thang": "Tháng",
};

export function normalize(value: unknown) {
  return typeof value === "string" ? value.normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/đ/g, "d").trim().replace(/\s+/g, " ") : "";
}

export function dateKey(value: unknown): string | undefined {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value !== "string") return;
  const text = value.trim().replace(/^\d{1,2}:\d{2}(?::\d{2})?\s+/, "");
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?=$|[T\s])/.exec(text);
  const vietnamese = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?=$|\s)/.exec(text);
  const parts = iso ? iso.slice(1) : vietnamese?.slice(1).reverse();
  if (!parts) return;
  const [year, month, day] = parts.map(Number);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() === month - 1 && date.getUTCDate() === day) return date.toISOString().slice(0, 10);
}

export function classifyRows(sheets: readonly (readonly (readonly unknown[])[])[]): Classification {
  let start: string | undefined;
  let end: string | undefined;
  const declared = new Set<ReportPeriod>();
  let ambiguousDate = false;
  let invalidDate = false;
  for (const rows of sheets) {
    const headerIndex = rows.findIndex((row) => row.some((cell) => {
      const name = normalize(cell);
      return dateHeaders.has(name) || periodHeaders.has(name) || (startHeaders.has(name) && row.some((cell) => endHeaders.has(normalize(cell))));
    }));
    if (headerIndex === -1) continue;
    const headers = rows[headerIndex].map(normalize);
    const periodIndex = headers.findIndex((name) => periodHeaders.has(name));
    const dateColumns = headers.flatMap((name, index) => dateHeaders.has(name) ? [index] : []);
    const fromIndex = headers.findIndex((name) => startHeaders.has(name));
    const toIndex = headers.findIndex((name) => endHeaders.has(name));
    const hasDateRange = fromIndex >= 0 && toIndex >= 0;
    if (!hasDateRange && dateColumns.length > 1) ambiguousDate = true;
    for (const row of rows.slice(headerIndex + 1)) {
      const periodName = normalize(row[periodIndex]);
      if (Object.hasOwn(periodNames, periodName)) declared.add(periodNames[periodName]);
      if (!hasDateRange && dateColumns.length !== 1) continue;
      const rawStart = row[hasDateRange ? fromIndex : dateColumns[0]];
      const rawEnd = hasDateRange ? row[toIndex] : rawStart;
      if ((rawStart == null || rawStart === "") && (rawEnd == null || rawEnd === "")) continue;
      const firstDay = dateKey(rawStart);
      const lastDay = dateKey(rawEnd);
      if (!firstDay || !lastDay || firstDay > lastDay) {
        invalidDate = true;
        continue;
      }
      if (!start || firstDay < start) start = firstDay;
      if (!end || lastDay > end) end = lastDay;
    }
  }
  if (declared.size > 1) return { note: "File ghi nhiều kỳ báo cáo khác nhau." };
  if (ambiguousDate) {
    return { period: [...declared][0], note: "File có nhiều cột ngày. Cần xác nhận phạm vi ngày." };
  }
  const explicit = [...declared][0];
  if (invalidDate) return { period: explicit, note: "Một số dòng có ngày không hợp lệ. Cần xác nhận phạm vi ngày." };
  if (explicit) return { period: explicit, start, end };
  if (!start || !end) return { note: "Chưa tìm thấy kỳ báo cáo hoặc cột ngày hợp lệ." };
  const first = new Date(start);
  const last = new Date(end);
  const days = (last.getTime() - first.getTime()) / 86400000;
  if (days === 0) return { period: "Ngày", start, end };
  if (days === 6 && first.getUTCDay() === 1) return { period: "Tuần", start, end };
  const lastOfMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  if (first.getUTCDate() === 1 && end === lastOfMonth.toISOString().slice(0, 10)) {
    return { period: "Tháng", start, end };
  }
  return { start, end, note: "Khoảng ngày chưa đủ để xác định kỳ báo cáo." };
}

export async function readReportSheets(file: File): Promise<unknown[][][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readWorkbook } = await import("read-excel-file/browser");
    return (await readWorkbook(file)).map(({ data }) => data);
  }
  if (/\.csv$/i.test(file.name)) {
    const { default: csv } = await import("papaparse");
    const { data, errors } = csv.parse<string[]>(await file.text(), { skipEmptyLines: "greedy" });
    if (errors.some(({ type }) => type === "Quotes")) throw new Error("CSV có lỗi định dạng.");
    return [data];
  }
  throw new Error("Chọn CSV hoặc XLSX để đọc dữ liệu.");
}

export function commissionHeader(rows: unknown[][]) {
  return rows.findIndex(row => {
    const names = row.map(normalize);
    return names.includes("nhan vien") && names.includes("don hang") &&
      names.lastIndexOf("hoa hong") > names.indexOf("don hang");
  });
}

export async function classifyFile(file: File): Promise<Classification> {
  if (/\.xls$/i.test(file.name)) return { note: "XLS cần chọn kỳ thủ công hoặc chuyển sang XLSX." };
  try {
    const sheets = await readReportSheets(file);
    return { ...classifyRows(sheets), commission: sheets.some(sheet => commissionHeader(sheet) >= 0) };
  } catch {
    return { note: "Không đọc được file. Kiểm tra định dạng hoặc chọn kỳ thủ công." };
  }
}
