import { notFound } from "next/navigation";
import {
  BookOpen,
  ClipboardCheck,
  FileText,
  Users,
  ChartNoAxesCombined,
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
  entries: {
    title: "المداخل المعجمية",
    description: "إدارة بنية المداخل والصيغ والمعاني والجذور.",
    icon: BookOpen,
    tasks: [
      "قائمة المداخل والبحث المتقدم",
      "محرر ACL-ENTRY متعدد الأقسام",
      "الإصدارات والتغييرات التفاؤلية",
    ],
  },
  review: {
    title: "قائمة المراجعة",
    description: "التحكيم العلمي ومسارات الاعتماد التحريري.",
    icon: ClipboardCheck,
    tasks: [
      "قوائم انتظار المراجعين",
      "قرارات القبول والإرجاع",
      "ملاحظات التحكيم وسجل القرارات",
    ],
  },
  sources: {
    title: "المصادر والشواهد",
    description: "إدارة المراجع والشواهد وحقوق الاستخدام.",
    icon: FileText,
    tasks: [
      "تسجيل بيانات المصدر",
      "مراجعة حقوق النشر والتصدير",
      "توثيق الشواهد وربطها بالمعاني",
    ],
  },
  teams: {
    title: "فرق العمل",
    description: "تنظيم الباحثين والمحررين والمراجعين ضمن مساحة العمل.",
    icon: Users,
    tasks: ["عضويات مساحة العمل", "توزيع المهام", "أدوار التحرير والمراجعة"],
  },
  analytics: {
    title: "تقارير الجودة",
    description: "متابعة جودة المداخل وتغطية المصادر ونتائج البحث.",
    icon: ChartNoAxesCombined,
    tasks: [
      "مؤشرات اكتمال المدخل",
      "تغطية الشواهد والمراجع",
      "تقييم جودة البحث",
    ],
  },
};
const navItems = [
  { label: "نظرة عامة", href: "/", icon: "dashboard" as const },
  { label: "المداخل المعجمية", href: "/entries", icon: "entries" as const },
  { label: "قائمة المراجعة", href: "/review", icon: "review" as const },
  { label: "المصادر والشواهد", href: "/sources", icon: "sources" as const },
  { label: "فرق العمل", href: "/teams", icon: "teams" as const },
  { label: "تقارير الجودة", href: "/analytics", icon: "analytics" as const },
];
export default async function ConsoleSectionPage({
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
      appName="مساحة التحرير"
      appDescription="إدارة المحتوى العلمي"
      navItems={navItems.map((nav) => ({
        ...nav,
        active: nav.href === "/" + section,
      }))}
      userRole="محرر معجمي"
      userName="فريق التحرير"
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
              <CardTitle>نطاق الوحدة</CardTitle>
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
              تم تجهيز مسار التطبيق والتصميم المشترك. لا توجد عمليات كتابة أو
              تغييرات بيانات مفعلة في هذه الوحدة حتى ربط المصادقة والصلاحيات
              وواجهات FastAPI.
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
