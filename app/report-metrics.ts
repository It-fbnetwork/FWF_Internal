import { channel, timestamp, type Fact, type Recipient } from "./report-rules";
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
export type ReportMetrics = { coverage?: Map<string, number>; facts?: Fact[]; start?: string; end?: string; removed?: number; totals: Metrics; sources: Record<string, Metrics> };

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

export function commissionIndex(sheets: unknown[][][]) {
  const recipients = new Map<string, Recipient>();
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
      const value = numeric(row[amount]);
      const name = String(row[employee] ?? "").trim();
      if (!id || /^0+$/.test(id) || !name || value === undefined) continue;
      const winner = recipients.get(id);
      if (!winner || value > winner.amount) recipients.set(id, { employee: name, amount: value });
    }

  }
  return { recipients, days: [...days].sort() };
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
    if (labels.includes("ma don hang")) {
      groups.add("Khách mới");
      groups.add("Khách cũ");
    }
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

function readFoxExport(sheet: unknown[][]): ReportMetrics | undefined {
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
  const rows = sheet.slice(headerIndex + 1).filter(row => numeric(row[column("stt")]) !== undefined);
  if (!rows.length || rows.some(row => !dateKey(row[dateIndex]))) return;
  const facts: Fact[] = [];
  for (const row of rows) {
    const get = (key: string) => String(row[column(key)] ?? "").trim();
    const common = {
      branch: get("co so"), day: dateKey(row[dateIndex])!, time: timestamp(row[dateIndex]),
      phone: get("so dien thoai").replace(/\D/g, "").replace(/^(84|0)(?=\d{9}$)/, ""),
      customer: get("ma khach hang").replace(/^#/, "").replace(/^0+$/, ""),
    };
    if (appointments) {
      const employee = get("nhan vien tao");
      facts.push({ ...common, employee, source: channel(employee), created: timestamp(row[column("ngay tao")]),
        status: normalize(get("trang thai")), group: String(row[headers.lastIndexOf("trang thai")] ?? "").trim(),
        orders: get("don hang").split(",").map(id => id.trim().replace(/^#/, "")).filter(id => id && id !== "0") });
    } else {
      const revenue = numeric(row[column("tm+ck+qt")]);
      const id = get("ma don hang").replace(/^#/, "");
      if (!id || revenue === undefined) return;
      facts.push({ ...common, id, revenue, detail: get("chi tiet"),
        registered: dateKey(row[column("ngay tao khach hang")] ?? row[column("ngay tao ma khach hang")]) });
    }
  }
  return { facts, totals: {}, sources: {} };
}

export function extractReportMetrics(sheets: unknown[][][], sales: boolean): ReportMetrics {
  const results = sheets.flatMap(sheet => readFoxExport(sheet) ?? readSheet(sheet, sales) ??
    (!sales ? readAppointments(sheet) : undefined) ?? []);
  const facts = results.flatMap(result => result.facts ?? []);
  if (facts.length) return { facts, totals: {}, sources: {} };
  const populated = results.filter(({ totals, sources }) => Object.keys(totals).length || Object.keys(sources).length);
  return populated.length === 1 ? populated[0] : { totals: {}, sources: {} };
}

export function filteredReport(all: Fact[], filter: ReportFilter): ReportMetrics {
  const windows = new Map<string, [number,number]>();
  for (const f of all) {
    if (!f.id || (filter.interval && periodKey(f.day, filter.period) !== filter.interval)) continue;
    const month = f.day.slice(0,7);
    const day = Number(f.day.slice(-2));
    const [first,last] = windows.get(month) ?? [day,day];
    windows.set(month, [Math.min(first,day), Math.max(last,day)]);
  }
  const coverage = new Map([...windows].map(([month,[first,last]]) => [month,last-first+1]));
  const facts = all.filter(f => (!filter.branch || f.branch === filter.branch) &&
    (!filter.group || normalize(f.group) === normalize(filter.group)) &&
    (!filter.interval || periodKey(f.day, filter.period) === filter.interval));
  const { channels, totals } = breakdown(facts, filter);
  return { facts, coverage, sources: Object.fromEntries(channels), totals };
}

export function metricRate(direct?: number, count?: number, booked?: number) {
  return direct ?? (booked && count !== undefined && count <= booked ? count / booked * 100 : undefined);
}

export function breakdown(facts: NonNullable<ReportMetrics["facts"]>, filter: ReportFilter) {
  const branches = new Map<string, Metrics>();
  const timeline = new Map<string, Metrics>();
  const heat = new Map<string, Metrics>();
  const channels = new Map<string, Metrics>();
  const groups = new Map<string, Metrics>();
  const aggregate = new Map<string, Metrics>();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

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
    row.pending = (row.pending ?? 0) + Number(fact.day < today &&
      (fact.status === "da xac nhan" || fact.status === "chua xac nhan"));
  }

  for (const fact of facts) {
    const source = fact.source ?? "Cửa hàng";
    add(aggregate, "all", fact);
    const period = periodKey(fact.day, filter.period);
    add(branches, fact.branch, fact);
    add(timeline, period, fact);
    add(heat, period + "|" + fact.branch, fact);
    add(channels, source, fact);
    add(groups, source + "|" + (fact.group || "Chưa xác định"), fact);
  }
  return { totals: aggregate.get("all") ?? {}, branches, timeline, heat, channels, groups };
}
