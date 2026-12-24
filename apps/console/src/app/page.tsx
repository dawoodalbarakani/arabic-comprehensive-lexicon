import Link from "next/link";
import {
  ArrowUpLeft,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileText,
  Plus,
  Sparkles,
} from "lucide-react";
import { AclDashboardShell } from "@acl/ui/components/acl-dashboard-shell";
import { Badge } from "@acl/ui/components/badge";
import { Button } from "@acl/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@acl/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@acl/ui/components/table";

const navItems = [
  { label: "نظرة عامة", href: "/", icon: "dashboard" as const, active: true },
  { label: "المداخل المعجمية", href: "/entries", icon: "entries" as const },
  { label: "قائمة المراجعة", href: "/review", icon: "review" as const },
  { label: "المصادر والشواهد", href: "/sources", icon: "sources" as const },
  { label: "فرق العمل", href: "/teams", icon: "teams" as const },
  { label: "تقارير الجودة", href: "/analytics", icon: "analytics" as const },
];
const recent = [
  {
    word: "استبانة",
    root: "ب ي ن",
    state: "قيد المراجعة",
    tone: "warning" as const,
    editor: "محرر لغوي",
  },
  {
    word: "استدامة",
    root: "د و م",
    state: "مسودة",
    tone: "secondary" as const,
    editor: "باحث",
  },
  {
    word: "بصيرة",
    root: "ب ص ر",
    state: "معتمد",
    tone: "success" as const,
    editor: "مراجع أول",
  },
  {
    word: "تأويل",
    root: "أ و ل",
    state: "يحتاج توثيقاً",
    tone: "destructive" as const,
    editor: "محرر لغوي",
  },
];
export default function ConsoleHome() {
  return (
    <AclDashboardShell
      appName="مساحة التحرير"
      appDescription="إدارة المحتوى العلمي"
      navItems={navItems}
      userRole="محرر معجمي"
      userName="فريق التحرير"
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            الأربعاء، ٢٤ ديسمبر ٢٠٢٦
          </p>
          <h1 className="mt-2 text-2xl font-bold">مرحباً بفريق التحرير</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            إليك ملخص سير العمل التحريري في مساحة العمل.
          </p>
        </div>
        <Button disabled title="سيُفعّل بعد ربط API والصلاحيات">
          <Plus className="h-4 w-4" /> مدخل جديد
        </Button>
      </div>
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-primary/15 bg-primary/5 p-4">
        <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div>
          <p className="text-sm font-semibold">مؤشرات توضيحية لواجهة التطوير</p>
          <p className="mt-1 text-xs leading-6 text-muted-foreground">
            هذه أرقام وعينات عرض وليست بيانات حية. ستظهر بيانات مساحة العمل بعد
            ربط موفر الهوية وواجهة FastAPI.
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            title: "إجمالي المداخل",
            value: "12,480",
            note: "ضمن مساحة العمل",
            icon: BookOpen,
          },
          {
            title: "بانتظار المراجعة",
            value: "36",
            note: "تحتاج قراراً تحريرياً",
            icon: Clock3,
          },
          {
            title: "معتمدة هذا الشهر",
            value: "214",
            note: "بعد التحكيم",
            icon: CheckCircle2,
          },
          {
            title: "مصادر موثقة",
            value: "1,092",
            note: "حقوقها قيد التتبع",
            icon: FileText,
          },
        ].map(({ title, value, note, icon: Icon }) => (
          <Card key={title}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-sm text-muted-foreground">{title}</p>
                <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{note}</p>
              </div>
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="mt-6 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>آخر المداخل نشاطاً</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                عينة توضيحية لسير التحرير
              </p>
            </div>
            <Button variant="ghost" size="sm">
              عرض الكل <ArrowUpLeft className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>المدخل</TableHead>
                  <TableHead>الجذر</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>المسؤول</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((item) => (
                  <TableRow key={item.word}>
                    <TableCell className="font-semibold">{item.word}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.root}
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.tone}>{item.state}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.editor}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>اختصارات العمل</CardTitle>
            <p className="text-xs text-muted-foreground">
              المهام الأكثر استخداماً
            </p>
          </CardHeader>
          <CardContent className="grid gap-2">
            {[
              {
                label: "إنشاء مدخل معجمي",
                desc: "إضافة لفظة وصيغها ومعانيها",
                icon: Plus,
              },
              {
                label: "مراجعة المدخلات",
                desc: "متابعة العناصر المنتظرة",
                icon: CheckCircle2,
              },
              {
                label: "إدارة المصادر",
                desc: "توثيق المراجع وحقوق الاستخدام",
                icon: FileText,
              },
            ].map(({ label, desc, icon: Icon }) => (
              <Link
                key={label}
                href={
                  label === "إنشاء مدخل معجمي"
                    ? "/entries"
                    : label === "مراجعة المدخلات"
                      ? "/review"
                      : "/sources"
                }
                className="flex items-center gap-3 rounded-lg border p-3 text-start transition-colors hover:bg-muted"
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-primary">
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {desc}
                  </span>
                </span>
                <ArrowUpLeft className="ms-auto h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </AclDashboardShell>
  );
}
