import { test } from "node:test";
import assert from "node:assert/strict";
import { attribute, channel, timestamp, type Fact } from "../app/report-rules";
import { commissionIndex, filteredReport, noFilter } from "../app/report-metrics";

const base = { branch: "A", day: "2026-11-30", phone: "123", time: timestamp("10:00 30/11/2026")! };
const sale = { ...base, source: "Sale Online", status: "khach co den", group: "Khách mới", created: base.time-120 };
const order = { ...base, id: "1", revenue: 100, detail: "Foxie Card 2" };
const run = (rows: Fact[]) => attribute(rows, new Map());

test("30: maximum per-order commission overrides manual orders without changing group", () => {
  const sheet = [["Nhân viên","Hoa hồng","Đơn hàng","Hoa hồng"],
    ["Nguyễn Võ Bảo Trân",999,"#1",10], ["Nguyễn Võ Bảo Trân1",50,"#1",50],
    ["Võ Chí Tài",100,"#393209",100], ["Võ Chí Tài",500,"#0",500]];
  const { recipients } = commissionIndex([sheet,sheet]);
  assert.equal(recipients.size,2);
  assert.equal(channel("Nguyễn Võ Bảo Trân1"),"Cửa hàng");
  const rows = attribute([{...sale,orders:["1","393209"]},order,{...order,id:"393209"}], recipients);
  assert.equal(rows[1].source,"Cửa hàng");
  assert.equal(rows[1].group,"Khách mới");
  assert.equal(rows[2].source,"Sale Online");
  assert.equal(filteredReport(rows,noFilter).totals.revenue,200);
});

test("20: transfer orders only from later, attended store bookings within 30 minutes", () => {
  const store = {...sale, source:"Cửa hàng", created:base.time-5, time:base.time+30,orders:["1"]};
  const result = run([sale,store,order]);
  assert.equal(result.length,2);
  assert.equal(result[1].rule,"20");
  for (const change of [{created:sale.created-1},{time:base.time+31},{status:"khach huy lich"},{branch:"B"}])
    assert.equal(run([sale,{...store,...change}]).length,2);
});

test("19: retain App cancellation and credit replacement booking", () => {
  const canceled = {...sale, source:"App", status:"khach huy lich",created:sale.created-10,orders:["1"]};
  const report = filteredReport(run([sale,canceled,order]),noFilter);
  assert.equal(report.sources.App.canceled,1);
  assert.equal(report.sources["Sale Online"].revenue,100);
});

test("23: require branch, creation time, window and absence of App", () => {
  for (const offset of [-60,180]) assert.equal(run([sale,{...order,time:base.time+offset}])[1].source,"Sale Online");
  for (const change of [{branch:"B"},{time:base.time+181},{time:base.time-61}])
    assert.equal(run([sale,{...order,...change}])[1].source,"Cửa hàng");
  assert.equal(run([{...sale,created:order.time},order])[1].source,"Cửa hàng");
  assert.equal(run([sale,{...sale,source:"App"},order])[2].source,"Cửa hàng");
});

test("22, 24, 25, 27, 28, 29: attribute before filtering and retain unclassified orders", () => {
  const later = {...order,day:"2026-12-01"};
  const report = filteredReport(run([sale,later]),{...noFilter,interval:"2026-12",group:"Khách cũ"});
  assert.equal(report.sources["Cửa hàng"].revenue,100);
  assert.equal(run([{...sale,day:later.day},order])[1].source,"Sale Online");
  assert.equal(run([{...order,branch:"Kho eCom"}])[0].source,"Ecom");
  assert.equal(run([{...sale,orders:["1"]},{...order,branch:"Kho eCom"}])[1].source,"Sale Online");
  assert.equal(run([sale,{...order,id:"393209"}])[1].source,"Cửa hàng");
  assert.equal(run([order])[0].group,undefined);
  assert.equal(run([{...order,registered:"2026-11-28"}])[0].group,"Khách cũ");
  assert.equal(run([{...order,customer:"abc"},{...later,customer:"abc",id:"2"}])[1].group,"Khách cũ");
});
