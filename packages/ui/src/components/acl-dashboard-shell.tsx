import type { ReactNode } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChartNoAxesCombined,
  ClipboardCheck,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { cn } from "../lib/utils";

const icons = {
  dashboard: LayoutDashboard,
  entries: BookOpen,
  review: ClipboardCheck,
  sources: FileText,
  teams: Users,
  analytics: ChartNoAxesCombined,
  tenants: FolderKanban,
  security: ShieldCheck,
  settings: Settings2,
};
export type DashboardNavItem = {
  label: string;
  href: string;
  icon: keyof typeof icons;
  active?: boolean;
};
export function AclDashboardShell({
  children,
  appName,
  appDescription,
  navItems,
  userRole,
  userName,
}: {
  children: ReactNode;
  appName: string;
  appDescription: string;
  navItems: DashboardNavItem[];
  userRole: string;
  userName: string;
}) {
  const navigation = (mobile = false) => (
    <nav
      className={cn("space-y-1", mobile && "p-2")}
      aria-label="القائمة الرئيسية"
    >
      {navItems.map((item) => {
        const Icon = icons[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              item.active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="h-[18px] w-[18px]" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 flex-col border-l bg-card lg:flex">
        <div className="flex h-[76px] items-center gap-3 border-b px-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground">
            <BookOpen className="h-5 w-5" />
          </span>
          <div>
            <p className="font-bold">
              ACL <span className="text-primary">/</span> {appName}
            </p>
            <p className="text-[11px] text-muted-foreground">
              المعجم العربي الشامل
            </p>
          </div>
        </div>
        <div className="px-4 py-5">
          <p className="px-3 text-[11px] font-semibold text-muted-foreground">
            {appDescription}
          </p>
          <div className="mt-3">{navigation()}</div>
        </div>
        <div className="mt-auto border-t p-4">
          <div className="flex items-center gap-3 rounded-xl bg-muted/60 p-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {userName.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{userName}</p>
              <p className="text-xs text-muted-foreground">{userRole}</p>
            </div>
          </div>
        </div>
      </aside>
      <div className="lg:pe-64">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b bg-background/90 px-5 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <details className="relative lg:hidden">
              <summary
                className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-lg border bg-card text-muted-foreground"
                aria-label="فتح القائمة"
              >
                <Menu className="h-5 w-5" />
              </summary>
              <div className="absolute right-0 top-12 z-50 w-64 rounded-xl border bg-card p-3 shadow-xl">
                <p className="mb-3 px-3 text-xs font-semibold text-muted-foreground">
                  {appDescription}
                </p>
                {navigation(true)}
              </div>
            </details>
            <div>
              <p className="font-semibold">{appName}</p>
              <p className="text-xs text-muted-foreground">
                مساحة العمل · وضع التطوير
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-900">
            واجهة أولية
          </span>
        </header>
        <main className="mx-auto max-w-[1440px] p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
