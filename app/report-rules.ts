import { dateKey, normalize } from "./report-classification";

export type Fact = {
  branch: string; day: string; source?: string; group?: string; status?: string;
  orders?: string[]; id?: string; revenue?: number; employee?: string;
  phone?: string; customer?: string; registered?: string; time?: number; created?: number;
  commission?: number; detail?: string; category?: string; rule?: string;
};
export type Recipient = { employee: string; amount: number };
const sale = "Sale Online", store = "Cửa hàng", app = "App";
const team = new Set([
  "Đào Thị Ngọc Giàu", "Đoàn Trương Hà Phương", "Hồ Phương Anh",
  "Nguyên Lý", "Nguyễn Võ Bảo Trân", "Võ Chí Tài",
].map(normalize));

export function channel(employee: string) {
  const name = normalize(employee);
  return team.has(name) ? sale : name === "dat lich online" ? app : store;
}

export function timestamp(value: unknown) {
  const day = dateKey(value);
  if (!day) return;
  if (value instanceof Date) return value.getTime() / 60000;
  const match = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(value));
  if (match) return Date.parse(day) / 60000 + Number(match[1])*60 + Number(match[2]) + Number(match[3] ?? 0)/60;
}

const arrived = (f: Fact) => f.status === "khach co den";
const location = (f: Fact) => normalize(f.branch);
const identity = (f: Fact) => [f.phone && "p"+f.phone, f.customer && "c"+f.customer].filter((x): x is string => !!x);
function index(rows: Fact[]) {
  const map = new Map<string, Fact[]>();
  for (const row of rows) for (const key of identity(row)) {
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  return (f: Fact) => [...new Set(identity(f).flatMap(key => map.get(key) ?? []))];
}

function reconcile(rows: Fact[]) {
  const sales = index(rows.filter(f => f.source === sale));
  const merged = new Set<Fact>();
  for (const f of rows) {
    if (!f.phone || f.time == null || f.created == null) continue;
    const candidates = sales(f).filter(s => s.phone === f.phone && s.day === f.day &&
      location(s) === location(f) && s.time != null && Math.abs(s.time-f.time!) <= 30 && s.created != null)
      .sort((a,b) => Math.abs(a.time!-f.time!) - Math.abs(b.time!-f.time!));
    if (f.source === store && arrived(f)) {
      const match = candidates.find(s => arrived(s) && s.created! < f.created! && !merged.has(s));
      if (match) {
        match.orders = [...new Set([...(match.orders ?? []), ...(f.orders ?? [])])];
        match.rule = "20";
        merged.add(match);
        merged.add(f);
      }
    }
    // Keep the original App cancellation in the denominator. The new Sale booking
    // already counts as a separate booking, even when it carries no order ID.
    if (f.source === app && f.status === "khach huy lich") {
      const replacement = candidates.find(s => s.created! > f.created! && s.created!-f.created! <= 30*1440);
      if (replacement) {
        replacement.orders = [...new Set([...(replacement.orders ?? []), ...(f.orders ?? [])])];
        replacement.rule = "19";
        f.orders = [];
      }
    }
  }
  return rows.filter(f => f.source !== store || !merged.has(f));
}

function categories(detail: string) {
  return [...new Set(normalize(detail).split(";").filter(Boolean).map(text => {
    const item = text.trim();
    if (/\bb2b\b|hop dong doanh nghiep/.test(item)) return "Gói B2B";
    if (/^the lieu trinh|^goi lieu trinh/.test(item)) return "Thẻ liệu trình";
    if (/^(the )?foxie (membership |member )?card|^the (foxie|tien)/.test(item)) return "Thẻ Foxie";
    if (/my pham|kem |serum|mat na|toner|sua rua mat|dau tay trang|nuoc tay trang|tinh chat|\d+\s*(ml|mg|g)\b/.test(item)) return "Mỹ phẩm";
    if (/voucher|combo|dich vu|buoi le|^ct |cham soc|facial|massage|cleanse|detox/.test(item)) return "Voucher/dịch vụ";
    return "Chưa xác định";
  }))];
}

function infer(order: Fact, history: Fact[], linked: Fact | undefined, items: string[]) {
  const branch = location(order);
  const same = history.filter(f => f.day === order.day && arrived(f))
    .sort((a,b) => Number(location(b) === branch)-Number(location(a) === branch));
  const next = history.find(f => arrived(f) && f.day > order.day);
  const previous = history.some(f => arrived(f) && f.day < order.day);
  const card = items.some(i => i.startsWith("Thẻ"));
  const hub = /saigon office|kho hub|hub kho/.test(branch);
  const from = (f: Fact, rule: string) => ({ source: f.source!, employee: f.employee, group: f.group, rule });
  const shop = (rule: string, group?: string) => ({ source: store, group, rule, employee: undefined });
  if (linked) return from(linked, linked.rule ?? "9–11");
  if (items.includes("Gói B2B") || branch.includes("hub kho si"))
    return { ...shop(items.includes("Gói B2B") ? "4" : "15"), source: "Wholesale" };
  if (/kho e\s*com/.test(branch)) return { ...shop("22"), source: "Ecom" };
  if (same.length && (card || !hub)) {
    const chosen = same[0];
    const sales = same.filter(f => f.source === sale);
    if ((card && sales.length) || chosen.source === sale) {
      const match = sales.find(f => location(f) === branch && f.created != null && f.time != null &&
        order.time != null && f.created < order.time && order.time >= f.time-60 && order.time <= f.time+180 &&
        !history.some(a => a.source === app && location(a) === branch && a.day === order.day));
      return match ? from(match, "23") : shop("23", chosen.group);
    }
    return from(chosen, card ? "13" : "26");
  }
  if (hub) return { ...shop("16"), source: "Wholesale" };
  if (previous) return shop("24", "Khách cũ");
  if (next) return next.source === sale && next.created != null && order.time != null && next.created < order.time
    ? from(next, "25") : shop("25", next.group);
  return shop("17");
}

export function attribute(input: Fact[], recipients: ReadonlyMap<string, Recipient>) {
  const bookings = reconcile(input.filter(f => !f.id).map(f => ({...f})));
  const historyFor = index(bookings);
  const links = new Map<string,Fact>();
  for (const f of bookings) for (const id of f.orders ?? []) {
    if (!links.has(id) || arrived(f)) links.set(id, f);
  }
  const customers = new Set<string>();
  const orders = input.filter(f => f.id).sort((a,b) => a.day.localeCompare(b.day) || (a.time ?? 0)-(b.time ?? 0));
  const sales = orders.map(order => {
    const id = order.id!;
    const history = historyFor(order).sort((a,b) => a.day.localeCompare(b.day) || (a.time ?? 0)-(b.time ?? 0));
    const items = categories(order.detail ?? "");
    const result = infer(order, history, links.get(id), items);
    if (["373122","393209","393218"].includes(id))
      Object.assign(result, { source: store, employee: undefined, rule: "28" });
    const recipient = recipients.get(id);
    if (recipient) Object.assign(result, { commission: recipient.amount, employee: recipient.employee, source: channel(recipient.employee), rule: "30" });
    if (!result.group) {
      const prior = history.some(f => f.day < order.day);
      result.group = prior ? "Khách cũ" : history.find(f => f.day >= order.day && f.group)?.group;
      if (!result.group && order.customer && customers.has(order.customer)) result.group = "Khách cũ";
      if (!result.group && order.registered && order.registered <= order.day)
        result.group = Date.parse(order.day)-Date.parse(order.registered) >= 172800000 ? "Khách cũ" : "Khách mới";
    }
    if (order.customer) customers.add(order.customer);
    const groups = new Set(items.map(i => i === "Thẻ liệu trình" && result.source !== sale ? "Voucher/dịch vụ" : i));
    const category = groups.size > 1 ? "Nhiều nhóm · chưa phân bổ" : [...groups][0] ?? "Chưa xác định";
    return { ...order, ...result, category };
  });
  return [...bookings, ...sales];
}
