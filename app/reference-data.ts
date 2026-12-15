export const months = ["T7", "T8", "T9", "T10", "T11", "T12 (01–13)"];
export const sources = ["Sale Online", "Cửa hàng", "App", "Wholesale", "Ecom"];
export const colors = ["#328ce8", "#ec6824", "#08a68e", "#dc9d0b", "#dc4789"];

// Each pair holds the new and returning visits visible in the reference.
export const visits = [
  [[1386,2327],[1090,3890],[15,1986]],
  [[1284,2206],[1079,3909],[8,1942]],
  [[988,1981],[865,3672],[19,1702]],
  [[1254,2038],[1226,3785],[7,1750]],
  [[918,2299],[1182,3557],[8,1629]],
  [[371,1014],[438,1485],[2,740]],
];
export const revenueTotals = [9057, 7976, 6838, 7865.7, 7924.2, 2674];

export type Detail = {
  source: number;
  group: "Khách mới" | "Khách cũ" | "Tất cả";
  booked: number;
  attended: number;
  canceled: number;
  noShow: number;
  pending: number;
  revenue: number;
  perVisit?: number;
};

export const november: Detail[] = [
  { source: 0, group: "Khách mới", booked: 1067, attended: 918, canceled: 32, noShow: 8, pending: 109, revenue: 1136.9, perVisit: 1238 },
  { source: 0, group: "Khách cũ", booked: 2584, attended: 2299, canceled: 62, noShow: 15, pending: 208, revenue: 1372.1, perVisit: 597 },
  { source: 1, group: "Khách mới", booked: 1292, attended: 1182, canceled: 62, noShow: 15, pending: 33, revenue: 1729.3, perVisit: 1463 },
  { source: 1, group: "Khách cũ", booked: 4011, attended: 3557, canceled: 305, noShow: 36, pending: 113, revenue: 2573.3, perVisit: 723 },
  { source: 2, group: "Khách mới", booked: 11, attended: 8, canceled: 1, noShow: 0, pending: 2, revenue: 9.3, perVisit: 1167 },
  { source: 2, group: "Khách cũ", booked: 1879, attended: 1629, canceled: 161, noShow: 14, pending: 75, revenue: 863.4, perVisit: 530 },
  { source: 3, group: "Tất cả", booked: 0, attended: 0, canceled: 0, noShow: 0, pending: 0, revenue: 240 },
];

export const branchNewVisits: [string, number[]][] = [
  ["Vincom Đồng Khởi", [0, 0, 24, 126, 158, 69]],
  ["Vincom Landmark 81", [129, 133, 91, 157, 114, 2]],
  ["Hanoi Centre", [111, 118, 92, 101, 99, 40]],
  ["Gold Coast Nha Trang", [103, 75, 56, 69, 91, 14]],
  ["Crescent Mall Q7", [99, 119, 70, 96, 80, 49]],
  ["Aeon Mall Tân Phú Celadon", [94, 108, 86, 104, 71, 44]],
  ["Vincom Thảo Điền", [79, 51, 64, 77, 70, 20]],
  ["Hanoi Tower", [39, 32, 23, 74, 68, 22]],
  ["Trần Phú Đà Nẵng", [73, 62, 48, 66, 66, 37]],
  ["Trương Định Q3", [60, 71, 48, 48, 64, 30]],
  ["Vincom Grand Park", [108, 77, 47, 83, 63, 22]],
  ["Aeon Mall Bình Tân Premium", [23, 6, 0, 0, 62, 30]],
  ["Võ Thị Sáu Q1", [64, 68, 52, 63, 60, 22]],
  ["Aeon Mall Bình Tân", [81, 87, 70, 81, 53, 23]],
  ["Aeon Mall Hà Đông", [89, 78, 72, 79, 46, 17]],
];

export const branchNovember: [string, number, number, number, number][] = [
  ["Crescent Mall Q7", 636, 578, 26, 522.1],
  ["Vincom Landmark 81", 475, 417, 21, 240.8],
  ["Aeon Mall Tân Phú Celadon", 447, 399, 29, 450.9],
  ["Vincom Thảo Điền", 429, 385, 23, 321.7],
  ["Times City", 394, 349, 20, 271.3],
  ["Vincom Đồng Khởi", 360, 320, 20, 280.1],
  ["Vincom Grand Park", 354, 310, 31, 321.7],
  ["Aeon Mall Bình Tân", 333, 296, 17, 221.8],
  ["Kosmo Tây Hồ", 321, 277, 23, 183.2],
  ["Vista Verde", 322, 271, 24, 285.7],
  ["TTTM Estella Place", 296, 270, 13, 237.9],
  ["SC VivoCity", 298, 247, 26, 173.3],
  ["Võ Thị Sáu Q1", 270, 246, 12, 212.5],
  ["Parc Mall Q8", 250, 224, 4, 160.0],
  ["Hanoi Centre", 238, 219, 11, 228.3],
];
