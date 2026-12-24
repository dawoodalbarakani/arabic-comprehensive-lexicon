import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "الإدارة العليا | ACL",
  description: "إدارة المنصة والحوكمة والأمان للمعجم العربي الشامل.",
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
