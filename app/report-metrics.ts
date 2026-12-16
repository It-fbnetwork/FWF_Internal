import { commissionHeader, dateKey, normalize, periods, type ReportPeriod } from "./report-classification";


export type Metrics = {
  absent?: number;
  pending?: number;
  attended?: number;
  fresh?: number;
  returning?: number;
  revenue?: number;
  booked?: number;
  canceled?: number;
  attendanceRate?: number;
  cancellationRate?: number;
};

export const sourceNames = ["Sale Online", "Cửa hàng", "App"] as const;
type Fact = { branch: string; day: string; source?: string; group?: string; status?: string; orders?: string[]; id?: string; revenue?: number };
export type ReportMetrics = { onlineOrders?: ReadonlySet<string>; facts?: Fact[]; start?: string; end?: string; removed?: number; totals: Metrics; sources: Record<string, Metrics> };

const fields: Record<keyof Metrics, string[]> = {
  absent: ["khong den"],
  pending: ["chua cap nhat"],
  attended: ["luot khach thuc den", "luot thuc den", "thuc den"],
  fresh: ["luot khach moi thuc den", "khach moi thuc den"],
  returning: ["luot khach cu thuc den", "khach cu thuc den"],
  booked: ["lich dat", "tong lich dat", "so lich dat", "tong so lich"],
  canceled: ["huy", "lich huy", "so lich huy", "so lich bi huy"],
  revenue: ["doanh thu thuc thu", "thuc thu", "doanh thu thuc thu (tm+ck+qt)", "tm+ck+qt"],
  attendanceRate: ["ty le lich thuc den", "ty le den", "ty le thuc den"],
  cancellationRate: ["ty le lich bi huy", "ty le huy"],
};
const metricKeys = Object.keys(fields) as (keyof Metrics)[];
const totalLabels = new Set(["tong", "tong cong", "tong so", "toan chuoi", "tat ca kenh", "tat ca nguon", "grand total", "total"]);

function numeric(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return;
  const text = value.trim().replace(/[\s₫đ]/gi, "");
  if (/^-?\d+(?:[.,]\d+)?$/.test(text)) {
    const literal = /^-?\d{1,3}\.\d{3}$/.test(text) ? text.replace(".", "") : text.replace(",", ".");
    return Number(literal);
  }
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(text)) return Number(text.replace(/\./g, "").replace(",", "."));
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)) return Number(text.replace(/,/g, ""));
}

function percentage(value: unknown) {
  // XLSX percent-formatted cells arrive as fractions.
  if (typeof value === "number") return value >= 0 && value <= 1 ? value * 100 : value <= 100 && value >= 0 ? value : undefined;
  const parsed = numeric(typeof value === "string" ? value.replace(/%$/, "") : value);
  return parsed !== undefined && parsed >= 0 && parsed <= 100 ? parsed : undefined;
}

function readSheet(rows: unknown[][], sales: boolean): ReportMetrics | undefined {
  const keys = sales ? ["revenue"] as const : metricKeys.filter((key) => key !== "revenue");
  const headerIndex = rows.findIndex((row) => {
    const headings = row.map(normalize);
    return keys.some((key) => fields[key].some((name) => headings.includes(name))) ||
      (sales && ["tm", "ck", "qt"].every((name) => headings.includes(name)));
  });
  if (headerIndex < 0) return;
  const headers = rows[headerIndex].map(normalize);
  const sourceIndex = headers.findIndex((name) => ["nguon", "nguon khach", "nguon tao lich", "kenh"].includes(name));
  const indices = new Map(keys.map((key) => [key, headers.findIndex((name) => fields[key].includes(name))]));
  const payments = ["tm", "ck", "qt"].map((name) => headers.indexOf(name));
  const mapped = rows.slice(headerIndex + 1).flatMap((row) => {
    const metrics: Metrics = {};
    for (const [key, index] of indices) {
      const value = key.endsWith("Rate") ? percentage(row[index]) : numeric(row[index]);
      if (value !== undefined && (key === "revenue" || value >= 0)) metrics[key] = value;
    }
    if (sales && metrics.revenue === undefined && payments.every((index) => index >= 0)) {
      const values = payments.map((index) => numeric(row[index]));
      if (values.every((value) => value !== undefined)) metrics.revenue = values.reduce((total, value) => total + value, 0);
    }
    if (!Object.keys(metrics).length) return [];
    return [{ metrics, source: normalize(row[sourceIndex]), total: row.some((cell) => totalLabels.has(normalize(cell))) }];
  });
  const totalsRows = mapped.filter(({ total }) => total);
  const detailRows = mapped.filter(({ total }) => !total);
  const sources: Record<string, Metrics> = {};
  for (const name of sourceNames) {
    const matches = detailRows.filter(({ source }) => source === normalize(name));
    if (matches.length === 1) sources[name] = matches[0].metrics;
  }
  const totals = totalsRows.length === 1 ? totalsRows[0].metrics : mapped.length === 1 && sourceIndex < 0 ? mapped[0].metrics : {};
  // A sales export with TM, CK and QT on every line is additive in the absence of totals.
  if (sales && !totalsRows.length && sourceIndex < 0 && payments.every((index) => index >= 0) &&
      detailRows.length && detailRows.every(({ metrics }) => metrics.revenue !== undefined)) {
    totals.revenue = detailRows.reduce((sum, { metrics }) => sum + (metrics.revenue ?? 0), 0);
  }
  return { totals, sources };
}

function readAppointments(rows: unknown[][]): ReportMetrics | undefined {
  const headerIndex = rows.findIndex((row) => {
    const labels = row.map(normalize);
    return labels.includes("trang thai lich") && labels.some((label) => ["ma lich", "ma lich hen", "id lich"].includes(label));
  });
  if (headerIndex < 0) return;
  const headers = rows[headerIndex].map(normalize);
  const id = headers.findIndex((label) => ["ma lich", "ma lich hen", "id lich"].includes(label));
  const status = headers.indexOf("trang thai lich");
  const group = headers.findIndex((label) => ["trang thai khach", "trang thai khach hang", "nhom khach"].includes(label));
  const source = headers.findIndex((label) => ["nguon", "nguon khach", "nguon tao lich"].includes(label));
  const records = rows.slice(headerIndex + 1).filter((row) => row.some((cell) => cell != null && cell !== ""));
  const ids = records.map((row) => String(row[id] ?? "").trim());
  const statuses = ["khach co den", "khach huy lich", "khach khong den", "da xac nhan", "chua xac nhan"];
  if (!records.length || ids.includes("") || new Set(ids).size !== ids.length ||
      records.some((row) => !statuses.includes(normalize(row[status])))) return;

  function countAppointments(entries: unknown[][]): Metrics {
    const arrivals = entries.filter((row) => normalize(row[status]) === "khach co den");
    const counts: Metrics = {
      booked: entries.length,
      attended: arrivals.length,
      canceled: entries.filter((row) => normalize(row[status]) === "khach huy lich").length,
    };
    const customerGroups = arrivals.map((row) => normalize(row[group]));
    if (group >= 0 && customerGroups.every((label) => label === "khach moi" || label === "khach cu")) {
      counts.fresh = customerGroups.filter((label) => label === "khach moi").length;
      counts.returning = arrivals.length - counts.fresh;
    }
    return counts;
  }

  const sources: Record<string, Metrics> = {};
  for (const name of sourceNames) {
    const entries = records.filter((row) => normalize(row[source]) === normalize(name));
    if (entries.length) sources[name] = countAppointments(entries);
  }
  return { totals: countAppointments(records), sources };
}

// Match full names including suffixes. Nguyễn Võ Bảo Trân1 belongs to Cửa hàng.
const onlineTeam = new Set([
  "Đào Thị Ngọc Giàu", "Đoàn Trương Hà Phương", "Hồ Phương Anh",
  "Nguyễn Lý", "Nguyễn Võ Bảo Trân", "Võ Chí Tài",
].map(normalize));

export function commissionIndex(sheets: unknown[][][]) {
  const orders = new Set<string>();
  const online = new Set<string>();
  const days = new Set<string>();
  for (const rows of sheets) {
    const header = commissionHeader(rows);
    if (header < 0) continue;
    const names = rows[header].map(normalize);
    const employee = names.indexOf("nhan vien");
    const order = names.indexOf("don hang");
    // The first HOA HỒNG column is an employee subtotal.
    const amount = names.lastIndexOf("hoa hong");
    const date = names.indexOf("ngay");
    for (const row of rows.slice(header + 1)) {
      const day = dateKey(row[date]);
      if (day) days.add(day);
      const id = String(row[order] ?? "").trim().replace(/^#/, "");
      if (!id || /^0+$/.test(id) || !normalize(row[employee]) || !(numeric(row[amount]) ?? 0)) continue;
      orders.add(id);
      if (onlineTeam.has(normalize(row[employee]))) online.add(id);
    }
  }
  return { orders, online, days: [...days].sort() };
}

export type ReportFilter = { branch: string; period: ReportPeriod; interval: string; group: string };
export const noFilter: ReportFilter = { branch: "", period: "Tháng", interval: "", group: "" };

// Fast Refresh can retain the previous month-only selection.
export function normalizeFilter(state: Partial<ReportFilter> & { month?: string }): ReportFilter {
  const validPeriod = state.period && periods.includes(state.period);
  return {
    branch: state.branch ?? "",
    group: state.group ?? "",
    period: validPeriod && state.period ? state.period : noFilter.period,
    interval: validPeriod ? state.interval ?? "" : state.month ?? "",
  };
}

export function periodKey(day: string, period: ReportPeriod) {
  if (period === "Ngày") return day;
  if (period === "Tháng") return day.slice(0, 7);
  const monday = new Date(day);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return monday.toISOString().slice(0, 10);
}

const localDate = (day: string) => day.split("-").reverse().join("/");

export function periodLabel(key: string, period: ReportPeriod) {
  if (period === "Tháng") return "Tháng " + Number(key.slice(5)) + "/" + key.slice(0, 4);
  if (period === "Ngày") return localDate(key);
  const sunday = new Date(key);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return localDate(key) + " – " + localDate(sunday.toISOString().slice(0, 10));
}

export function filterOptions(sheets: unknown[][][]) {
  const branches = new Set<string>();
  const days = new Set<string>();
  const groups = new Set<string>();
  for (const sheet of sheets) {
    const header = sheet.findIndex((row) => row.map(normalize).includes("stt") && row.map(normalize).includes("co so"));
    if (header < 0) continue;
    const labels = sheet[header].map(normalize);
    const date = labels.indexOf(labels.includes("ngay dat lich") ? "ngay dat lich" : "ngay");
    const branch = labels.indexOf("co so");
    const group = labels.lastIndexOf("trang thai");
    for (const row of sheet.slice(header + 1)) {
      const key = dateKey(row[date]);
      if (!key || numeric(row[labels.indexOf("stt")]) === undefined) continue;
      days.add(key);
      const name = String(row[branch] ?? "").trim();
      if (name) branches.add(name);
      for (const label of ["Khách mới", "Khách cũ"]) {
        if (normalize(row[group]) === normalize(label)) groups.add(label);
      }
    }
  }
  const dates = [...days].sort().reverse();
  return {
    branches: [...branches].sort((a, b) => a.localeCompare(b, "vi")),
    groups: [...groups].sort().reverse(),
    intervals: {
      Ngày: dates,
      Tuần: [...new Set(dates.map((date) => periodKey(date, "Tuần")))],
      Tháng: [...new Set(dates.map((date) => periodKey(date, "Tháng")))],
    },
  };
}

function readFoxExport(sheet: unknown[][], filter: ReportFilter): ReportMetrics | undefined {
  const headerIndex = sheet.findIndex((row) => {
    const labels = row.map(normalize);
    return labels.includes("stt") && labels.includes("co so") &&
      (labels.includes("ngay dat lich") || labels.includes("ma don hang"));
  });
  if (headerIndex < 0) return;
  const headers = sheet[headerIndex].map(normalize);
  const column = (label: string) => headers.indexOf(label);
  const appointments = column("ngay dat lich") >= 0;
  const dateIndex = column(appointments ? "ngay dat lich" : "ngay");
  const rows = sheet.slice(headerIndex + 1).filter((row) => {
    if (numeric(row[column("stt")]) === undefined) return false;
    if (filter.branch && String(row[column("co so")] ?? "").trim() !== filter.branch) return false;
    if (!filter.interval) return true;
    const day = dateKey(row[dateIndex]);
    return day && periodKey(day, filter.period) === filter.interval;
  });
  const dates = rows.map((row) => dateKey(row[dateIndex]));
  if (!rows.length || dates.some((date) => !date)) return;
  const sorted = [...dates].sort();
  const range = { start: sorted[0], end: sorted.at(-1) };
  if (!appointments) {

    const payments = rows.map((row) => numeric(row[column("tm+ck+qt")]));
    const ids = rows.map((row) => row[column("ma don hang")]);
    if (ids.some((id) => !id) || new Set(ids).size !== rows.length ||
        !payments.every((value) => value !== undefined)) return;
    const facts = rows.map((row, i) => ({
      branch: String(row[column("co so")]).trim(), day: dates[i]!, revenue: payments[i],
      id: String(ids[i]).trim().replace(/^#/, ""),
    }));
    return { ...range, facts, totals: filter.group ? {} : { revenue: payments.reduce((sum, value) => sum + value, 0) }, sources: {} };
  }
  const statusIndex = column("trang thai");
  const groupIndex = headers.lastIndexOf("trang thai");
  if (statusIndex === groupIndex || column("nhan vien tao") < 0) return;
  const entries = rows.map((row, index) => {
    const creator = normalize(row[column("nhan vien tao")]);
    const source = onlineTeam.has(creator) ? "Sale Online" : creator === "dat lich online" ? "App" : "Cửa hàng";
    const phone = String(row[column("so dien thoai")] ?? "").replace(/\D/g, "");
    const time = /^(\d{1,2}):(\d{2})/.exec(String(row[dateIndex]));
    const key = JSON.stringify([phone, normalize(row[column("khach hang")]), row[column("co so")], dates[index]]);
    const minute = time ? Number(time[1]) * 60 + Number(time[2]) : undefined;
    const orders = String(row[column("don hang")] ?? "").split(",").map((id) => id.trim().replace(/^#/, "")).filter(Boolean);
    return { branch: String(row[column("co so")]).trim(), day: dates[index]!, orders, source, key, minute, phone, status: row[statusIndex], group: row[groupIndex] };
  });
  const saleTimes = new Map<string, number[]>();
  for (const entry of entries) {
    if (entry.source !== "Sale Online" || !entry.phone || entry.minute === undefined) continue;
    const times = saleTimes.get(entry.key) ?? [];
    times.push(entry.minute);
    saleTimes.set(entry.key, times);
  }
  const unique = entries.filter(({ source, minute, key }) =>
    source !== "Cửa hàng" || minute === undefined ||
    !saleTimes.get(key)?.some((time) => Math.abs(time - minute) <= 30),
  );
  const selected = filter.group ? unique.filter((entry) => normalize(entry.group) === normalize(filter.group)) : unique;
  const result = readAppointments([
    ["Mã lịch", "Trạng thái lịch", "Nhóm khách", "Nguồn"],
    ...selected.map((entry, index) => [index, entry.status, entry.group, entry.source]),
  ]);
  const facts = selected.map(({ branch, day, orders, source, status, group }) => ({
    branch, day, orders, source, status: normalize(status), group: String(group).trim(),
  }));
  if (result) return { ...result, facts, ...range, removed: filter.group ? undefined : entries.length - unique.length };
}

export function extractReportMetrics(sheets: unknown[][][], sales: boolean, filter = noFilter): ReportMetrics {
  const results = sheets.flatMap((sheet) =>
    readFoxExport(sheet, filter) ?? (filter.branch || filter.interval || filter.group
      ? [] : readSheet(sheet, sales) ?? (!sales ? readAppointments(sheet) : undefined) ?? []),
  );
  const populated = results.filter(({ totals, sources }) => Object.keys(totals).length || Object.keys(sources).length);
  if (populated.length !== 1) return { totals: {}, sources: {} };
  return populated[0];
}

export function metricRate(direct?: number, count?: number, booked?: number) {
  return direct ?? (booked && count !== undefined && count <= booked ? count / booked * 100 : undefined);
}

export function breakdown(facts: NonNullable<ReportMetrics["facts"]>, filter: ReportFilter, onlineOrders?: ReadonlySet<string>) {
  const branches = new Map<string, Metrics>();
  const timeline = new Map<string, Metrics>();
  const heat = new Map<string, Metrics>();
  const channels = new Map<string, Metrics>();
  const groups = new Map<string, Metrics>();
  const links = new Map<string, Fact | null>();
  for (const fact of facts) {
    if (fact.status !== "khach co den") continue;
    for (const id of fact.orders ?? []) links.set(id, links.has(id) ? null : fact);
  }

  function add(map: Map<string, Metrics>, key: string, fact: Fact) {
    const row = map.get(key) ?? {};
    map.set(key, row);
    if (fact.revenue !== undefined) {
      row.revenue = (row.revenue ?? 0) + fact.revenue;
      return;
    }
    row.booked = (row.booked ?? 0) + 1;
    const arrived = fact.status === "khach co den";
    row.attended = (row.attended ?? 0) + Number(arrived);
    row.fresh = (row.fresh ?? 0) + Number(arrived && normalize(fact.group) === "khach moi");
    row.returning = (row.returning ?? 0) + Number(arrived && normalize(fact.group) === "khach cu");
    row.canceled = (row.canceled ?? 0) + Number(fact.status === "khach huy lich");
    row.absent = (row.absent ?? 0) + Number(fact.status === "khach khong den");
    row.pending = row.booked - row.attended - row.canceled - row.absent;
  }

  for (const fact of facts) {
    const appointment = fact.id ? links.get(fact.id) : fact;
    if (filter.group && !appointment) continue;
    const source = fact.id ? (onlineOrders?.has(fact.id) ? "Sale Online" : "Cửa hàng") : fact.source ?? "Cửa hàng";
    const period = periodKey(fact.day, filter.period);
    add(branches, fact.branch, fact);
    add(timeline, period, fact);
    add(heat, period + "|" + fact.branch, fact);
    add(channels, source, fact);
    add(groups, source + "|" + (appointment?.group ?? "—"), fact);
  }
  return { branches, timeline, heat, channels, groups };
}
