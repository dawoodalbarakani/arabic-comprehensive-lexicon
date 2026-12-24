import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  BookText,
  GitBranch,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@acl/ui/components/button";
import { Badge } from "@acl/ui/components/badge";
import { Card, CardContent } from "@acl/ui/components/card";
import { LexiconSearch } from "../components/lexicon-search";
const pillars = [
  {
    icon: BookOpen,
    title: "معرفة موثقة",
    text: "كل معنى مرتبط بمصادره وشواهده ودرجة التحقق منه.",
  },
  {
    icon: GitBranch,
    title: "بنية لغوية مترابطة",
    text: "جذور وصيغ واشتقاق وعلاقات دلالية في نموذج واحد.",
  },
  {
    icon: ShieldCheck,
    title: "تحرير محكّم",
    text: "مسار مراجعة واضح وسجل تغييرات يحفظ تاريخ القرار.",
  },
];
export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-3"
          aria-label="الصفحة الرئيسية"
        >
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-primary-foreground">
            <BookText className="h-6 w-6" />
          </span>
          <span>
            <strong className="block text-lg leading-tight">
              المعجم العربي الشامل
            </strong>
            <span className="text-[11px] tracking-widest text-muted-foreground">
              ARABIC COMPREHENSIVE LEXICON
            </span>
          </span>
        </Link>
        <nav
          className="hidden items-center gap-7 text-sm text-muted-foreground md:flex"
          aria-label="التنقل الرئيسي"
        >
          <a href="#search" className="hover:text-primary">
            ابحث في المعجم
          </a>
          <a href="#methodology" className="hover:text-primary">
            منهجية المعجم
          </a>
          <a href="#about" className="hover:text-primary">
            عن المشروع
          </a>
        </nav>
        <Button asChild variant="outline" size="sm">
          <Link href="https://acl.momken.com">
            مساحة التحرير <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
      </header>
      <section className="relative px-5 pb-16 pt-16 text-center lg:pb-24 lg:pt-24">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-[440px] max-w-5xl rounded-full bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/.08),transparent_68%)]" />
        <Badge variant="secondary" className="mb-6 gap-2 px-3 py-1">
          <Sparkles className="h-3.5 w-3.5" /> مشروع معجمي عربي مفتوح المنهج
        </Badge>
        <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-[1.45] tracking-tight sm:text-5xl lg:text-6xl">
          الكلمة العربية، <span className="text-primary">بكل أبعادها.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-muted-foreground sm:text-lg">
          منصة معرفية تجمع الألفاظ ومعانيها وجذورها واستعمالاتها في مورد موثّق،
          مترابط، ومتجدد.
        </p>
        <div className="mx-auto mt-10 max-w-4xl text-start">
          <LexiconSearch />
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
          <span>بحث بالجذر واللفظ</span>
          <span>·</span>
          <span>مصادر وشواهد</span>
          <span>·</span>
          <span>فصحى ولهجات بوسوم مستقلة</span>
        </div>
      </section>
      <section id="methodology" className="border-y bg-white/55 px-5 py-16">
        <div className="mx-auto max-w-7xl">
          <div className="mb-9 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-primary">منهجية ACL</p>
              <h2 className="mt-2 text-2xl font-bold">معجم يُبنى على الدليل</h2>
            </div>
            <p className="max-w-lg text-sm leading-7 text-muted-foreground">
              لا نكتفي بتعريف الكلمة؛ نوثّق مصدرها، ونوضح سياقها، ونحفظ الفروق
              بين الوصف اللغوي والتوصية المعيارية.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {pillars.map(({ icon: Icon, title, text }) => (
              <Card key={title} className="border-0 shadow-none bg-background">
                <CardContent className="p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 font-bold">{title}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">
                    {text}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
      <footer
        id="about"
        className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between lg:px-8"
      >
        <span>© {new Date().getFullYear()} المعجم العربي الشامل ACL</span>
        <span>
          التوثيق قبل الاعتماد · حفظ حقوق المصادر · مراجعة بشرية موثقة
        </span>
      </footer>
    </main>
  );
}
