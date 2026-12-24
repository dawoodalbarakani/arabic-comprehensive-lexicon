import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "لوحة التحرير | ACL",
  description: "مساحة عمل التحرير والمراجعة للمعجم العربي الشامل.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
