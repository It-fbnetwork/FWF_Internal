import { dateKey, normalize } from "./report-classification";

type Sheet = unknown[][];
type Bucket = { header: string[]; rows: Map<string, unknown[]> };

// Keep repeated headers distinct, especially the two TRẠNG THÁI columns.
function columnKeys(row: unknown[]) {
  const counts = new Map<string, number>();
  return row.map((cell) => {
    const name = normalize(cell);
    const occurrence = counts.get(name) ?? 0;
    counts.set(name, occurrence + 1);
    return name + "#" + occurrence;
  });
}

// Process older exports first so a corrected status or payment replaces its previous value.
export function mergeExports(files: Sheet[][]) {
  const buckets = new Map<string, Bucket>();
  let repeats = 0;
  let skipped = 0;
  for (const sheets of files) {
    for (const sheet of sheets) {
      const headerIndex = sheet.findIndex((row) => {
        const names = row.map(normalize);
        return names.includes("stt") && names.includes("co so") &&
          (names.includes("ngay dat lich") || names.includes("ma don hang"));
      });
      if (headerIndex < 0) {
        skipped++;
        continue;
      }
      const header = sheet[headerIndex].map(normalize);
      const appointments = header.includes("ngay dat lich");
      const type = appointments ? "Lịch hẹn" : "Bán hàng";
      const bucket = buckets.get(type) ?? { header, rows: new Map<string, unknown[]>() };
      const keys = columnKeys(header);
      const mapping = columnKeys(bucket.header).map((key) => keys.indexOf(key));
      const index = (label: string) => header.indexOf(label);
      const occurrences = new Map<string, number>();
      const required = appointments
        ? ["nhan vien tao", "trang thai", "ngay dat lich"]
        : ["ma don hang", "tm+ck+qt", "ngay"];
      if (required.some((name) => index(name) < 0) ||
          (appointments && header.lastIndexOf("trang thai") === index("trang thai"))) {
        skipped++;
        continue;
      }
      buckets.set(type, bucket);
      for (const row of sheet.slice(headerIndex + 1)) {
        if (!/^\d+$/.test(String(row[index("stt")] ?? "").trim())) continue;
        const get = (label: string) => String(row[index(label)] ?? "").trim();
        const date = row[index(appointments ? "ngay dat lich" : "ngay")];
        const day = dateKey(date);
        let key = get("ma don hang").replace(/^#/, "");
        if (appointments) {
          const customer = get("so dien thoai").replace(/\D/g, "") || normalize(get("khach hang"));
          const time = date instanceof Date ? date.toISOString().slice(11, 16) : get("ngay dat lich").match(/\d{1,2}:\d{2}/)?.[0];
          key = get("ma lich hen") || get("ma lich");
          if (!key && customer && time) {
            const signature = JSON.stringify([day, time, normalize(get("co so")), customer,
              normalize(get("nhan vien tao")), get("ngay tao")]);
            // Preserve multiple appointments with identical attributes within one export.
            const occurrence = occurrences.get(signature) ?? 0;
            occurrences.set(signature, occurrence + 1);
            key = signature + occurrence;
          }
        }
        if (!day || !key || (!appointments && !get("tm+ck+qt"))) {
          skipped++;
          continue;
        }
        if (bucket.rows.has(key)) repeats++;
        bucket.rows.set(key, mapping.map((position) => row[position]));
      }
    }
  }
  const merged = [...buckets.values()].map(({ header, rows }) => [header, ...rows.values()]);
  return { merged, repeats, skipped };
}
