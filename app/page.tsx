import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import Dashboard from "./dashboard";
import DailyReports from "./daily-reports";

export default function Home() {
  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <a className="brand-link" href="#tong-quan">
            <Image src="/fwf-orange.png" alt="Face Wash Fox" width={110} height={110} />
          </a>
          <nav aria-label="Điều hướng chính">
            <a href="#tong-quan">Tổng quan</a>
            <a href="#bang-so-lieu">Bảng số liệu</a>
          </nav>
          <a className="primary-link" href="#bao-cao">Tải báo cáo <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
      </header>
      <main>
        <Dashboard />
        <DailyReports />
      </main>
    </>
  );
}
