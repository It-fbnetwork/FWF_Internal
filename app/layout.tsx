import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

const poppins = localFont({
  src: [
    { path: "./fonts/SVN-Poppins-Regular.ttf", weight: "400" },
    { path: "./fonts/SVN-Poppins-SemiBold.ttf", weight: "600" },
    { path: "./fonts/SVN-Poppins-Bold.ttf", weight: "700" },
  ],
  variable: "--fwf-font",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FWF · Phân tích vận hành",
  description: "Theo dõi lượt khách, doanh thu và báo cáo hằng ngày của Face Wash Fox.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="vi"><body className={poppins.variable}>{children}</body></html>;
}
