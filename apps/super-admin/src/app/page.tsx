import {
  Activity,
  ArrowUpLeft,
  Building2,
  KeyRound,
  ShieldCheck,
  Users,
  UserPlus,
  LockKeyhole,
  Server,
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
  {
    label: "لوحة الإدارة",
    href: "/",
    icon: "dashboard" as const,
    active: true,
  },
  {
    label: "المؤسسات ومساحات العمل",
    href: "/tenants",
    icon: "tenants" as const,
  },
  { label: "المستخدمون والأدوار", href: "/users", icon: "teams" as const },
  { label: "الأمان والوصول", href: "/security", icon: "security" as const },
  { label: "سجل التدقيق", href: "/audit", icon: "review" as const },
  { label: "إعدادات المنصة", href: "/settings", icon: "settings" as const },
];
const users = [
  {
    name: "مدير المنصة",
    email: "admin@example.test",
    role: "Super Admin",
    status: "نشط",
    tone: "success" as const,
  },
  {
    name: "مسؤول المؤسسة",
    email: "owner@example.test",
    role: "Tenant Owner",
    status: "نشط",
    tone: "success" as const,
  },
  {
    name: "مراجع لغوي",
    email: "reviewer@example.test",
    role: "Reviewer",
    status: "بانتظار التفعيل",
    tone: "warning" as const,
  },
  {
    name: "باحث معجمي",
    email: "researcher@example.test",
    role: "Researcher",
    status: "موقوف مؤقتاً",
    tone: "destructive" as const,
  },
];
export default function SuperAdminHome() {
  return (
    <AclDashboardShell
      appName="الإدارة العليا"
      appDescription="حوكمة المنصة والتحكم"
      navItems={navItems}
      userRole="مدير المنصة"
      userName="إدارة ACL"
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">مركز التحكم المركزي</p>
          <h1 className="mt-2 text-2xl font-bold">إدارة المنصة</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            نظرة شاملة على المؤسسات والمستخدمين وحالة الخدمات.
          </p>
        </div>
        <Button disabled title="سيُفعّل بعد ربط الهوية والصلاحيات">
          <UserPlus className="h-4 w-4" /> دعوة مسؤول
        </Button>
      </div>
      <div className="mb-6 flex gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-amber-950">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-semibold">
            وضع العرض — لا توجد اتصالات إدارية حية
          </p>
          <p className="mt-1 text-xs leading-6 text-amber-900/80">
            البيانات المعروضة اصطناعية لتطوير الواجهة. لن تُنفّذ أي تغييرات في
            المستخدمين أو الصلاحيات قبل ربط موفر الهوية وخدمات الإدارة والتحقق
            من صلاحية Super Admin في الخادم.
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            title: "المؤسسات",
            value: "18",
            note: "مساحات عمل مسجلة",
            icon: Building2,
          },
          {
            title: "المستخدمون",
            value: "2,406",
            note: "عبر جميع المؤسسات",
            icon: Users,
          },
          {
            title: "سياسات الوصول",
            value: "42",
            note: "قواعد وأدوار معرفة",
            icon: KeyRound,
          },
          {
            title: "حالة الخدمات",
            value: "مستقرة",
            note: "مؤشرات تجريبية",
            icon: Activity,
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
      <div className="mt-6 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>إدارة المستخدمين</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                سجلات توضيحية — لا تمثل حسابات حقيقية
              </p>
            </div>
            <Button variant="outline" size="sm">
              إدارة الكل <ArrowUpLeft className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>المستخدم</TableHead>
                  <TableHead>الدور</TableHead>
                  <TableHead>الحالة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.email}>
                    <TableCell>
                      <p className="font-semibold">{user.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {user.email}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span dir="ltr" className="text-xs">
                        {user.role}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.tone}>{user.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>ضوابط الأمان</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                {
                  icon: LockKeyhole,
                  label: "المصادقة متعددة العوامل",
                  status: "تتطلب إعداداً",
                },
                {
                  icon: KeyRound,
                  label: "مفاتيح OIDC / JWKS",
                  status: "ربط مطلوب",
                },
                {
                  icon: Server,
                  label: "عزل المؤسسات (RLS)",
                  status: "مخطط قاعدة البيانات",
                },
              ].map(({ icon: Icon, label, status }) => (
                <div key={label} className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{label}</p>
                    <p className="text-xs text-muted-foreground">{status}</p>
                  </div>
                  <Badge variant="outline">مراجعة</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>آخر أحداث التدقيق</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span>تسجيل دخول إداري</span>
                  <span className="text-xs text-muted-foreground">
                    قبل ٨ دقائق
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>تحديث سياسة دور</span>
                  <span className="text-xs text-muted-foreground">
                    قبل ساعة
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>إنشاء مساحة عمل</span>
                  <span className="text-xs text-muted-foreground">أمس</span>
                </div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                أمثلة واجهة فقط وليست أحداثاً مسجلة فعلياً.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </AclDashboardShell>
  );
}
