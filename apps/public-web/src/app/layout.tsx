import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: {
    default: "المعجم العربي الشامل | ACL",
    template: "%s | المعجم العربي الشامل",
  },
  description:
    "منصة معجمية عربية موثقة للبحث في الألفاظ والمعاني والجذور والاستعمالات.",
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
