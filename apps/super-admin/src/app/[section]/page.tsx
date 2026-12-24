import { notFound } from "next/navigation";
import {
  Building2,
  Users,
  ShieldCheck,
  ClipboardList,
  Settings2,
  Construction,
} from "lucide-react";
import { AclDashboardShell } from "@acl/ui/components/acl-dashboard-shell";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@acl/ui/components/card";
import { Badge } from "@acl/ui/components/badge";

const sections = {
  tenants: {
    title: "المؤسسات ومساحات العمل",
    description: "إدارة المؤسسات وحدود العزل ومساحات العمل.",
    icon: Building2,
    tasks: [
      "إنشاء وإيقاف مساحة العمل",
      "حدود الموارد والحصص",
      "سياسات عزل المستأجرين",
    ],
  },
  users: {
    title: "المستخدمون والأدوار",
    description: "إدارة الحسابات والأدوار والعضويات.",
    icon: Users,
    tasks: [
      "دعوات المستخدمين",
      "تعيين الأدوار والصلاحيات",
      "مراجعة العضويات النشطة",
    ],
  },
  security: {
    title: "الأمان والوصول",
    description: "إعدادات الهوية والجلسات وسياسات الوصول.",
    icon: ShieldCheck,
    tasks: [
      "إعداد OIDC ومفاتيح JWKS",
      "سياسات الجلسات والمصادقة",
      "مراجعة RBAC وPostgreSQL RLS",
    ],
  },
  audit: {
    title: "سجل التدقيق",
    description: "تتبع القرارات والتغييرات الإدارية.",
    icon: ClipboardList,
    tasks: [
      "سجل أحداث غير قابل للتعديل",
      "مرشحات حسب الفاعل والكيان",
      "تصدير تقارير التدقيق",
    ],
  },
  settings: {
    title: "إعدادات المنصة",
    description: "إدارة إعدادات التشغيل والحوكمة العامة.",
    icon: Settings2,
    tasks: [
      "إعدادات المنصة العامة",
      "سياسات الإصدارات والنشر",
      "مراقبة الخدمات والتنبيهات",
    ],
  },
};
const navItems = [
  { label: "لوحة الإدارة", href: "/", icon: "dashboard" as const },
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
export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const item = sections[section as keyof typeof sections];
  if (!item) notFound();
  const Icon = item.icon;
  return (
    <AclDashboardShell
      appName="الإدارة العليا"
      appDescription="حوكمة المنصة والتحكم"
      navItems={navItems.map((nav) => ({
        ...nav,
        active: nav.href === "/" + section,
      }))}
      userRole="مدير المنصة"
      userName="إدارة ACL"
    >
      <div className="mb-7">
        <Badge variant="warning">وحدة قيد التنفيذ</Badge>
        <h1 className="mt-3 text-2xl font-bold">{item.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{item.description}</p>
      </div>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>نطاق الإدارة</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                خارطة الوظائف التالية لهذا القسم
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex items-start gap-3 rounded-lg bg-muted/60 p-4">
            <Construction className="mt-0.5 h-5 w-5 text-muted-foreground" />
            <p className="text-sm leading-7 text-muted-foreground">
              تم تجهيز هيكل الصفحة. ستظل العمليات الإدارية معطلة حتى ربط موفر
              الهوية والتحقق من صلاحيات مدير المنصة على الخادم.
            </p>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {item.tasks.map((task) => (
              <li key={task} className="rounded-lg border p-4 text-sm">
                {task}
                <Badge variant="outline" className="ms-2">
                  لاحقاً
                </Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </AclDashboardShell>
  );
}
