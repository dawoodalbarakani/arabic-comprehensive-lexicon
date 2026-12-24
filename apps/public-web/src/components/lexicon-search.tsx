"use client";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Search, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@acl/ui/components/badge";
import { Button } from "@acl/ui/components/button";
import { Input } from "@acl/ui/components/input";

const entries: SearchEntry[] = [
  {
    word: "بَصِيرَة",
    root: "ب ص ر",
    kind: "اسم",
    meaning: "قوة الإدراك والفطنة، ونفاذ الرأي إلى حقيقة الشيء.",
    source: "لسان العرب · مادة (بصر)",
  },
  {
    word: "سَنَد",
    root: "س ن د",
    kind: "اسم",
    meaning: "ما يُستند إليه ويُعتمد عليه؛ ويأتي في علوم الحديث لطريق الرواية.",
    source: "المعجم الوسيط · مادة (سند)",
  },
  {
    word: "أَثَر",
    root: "أ ث ر",
    kind: "اسم",
    meaning: "بقية الشيء وعلامته، وما يتركه الفعل من نتيجة.",
    source: "مقاييس اللغة · مادة (أثر)",
  },
  {
    word: "مَعْنًى",
    root: "ع ن ي",
    kind: "اسم",
    meaning: "ما يدل عليه اللفظ ويقصده المتكلم من الكلام.",
    source: "المعجم العربي الأساسي · مادة (عني)",
  },
];
type SearchEntry = {
  public_id?: string;
  word?: string;
  lemma?: string;
  root?: string;
  kind?: string;
  meaning?: string;
  source?: string;
  version?: number;
};
const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export function LexiconSearch() {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [apiResults, setApiResults] = useState<SearchEntry[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const suggestions = useMemo(() => {
    const q = query.trim().replace(/[ًٌٍَُِّْـ]/g, "");
    if (!q) return entries.slice(0, 3);
    return entries.filter((entry) =>
      [entry.word, entry.root, entry.meaning].some(
        (value) => value?.replace(/[ًٌٍَُِّْـ]/g, "").includes(q) ?? false,
      ),
    );
  }, [query]);
  const results = apiResults ?? suggestions;
  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    setSearched(true);
    setIsLoading(true);
    setApiError("");
    setApiResults(null);
    try {
      const response = await fetch(
        API_BASE + "/v1/search?q=" + encodeURIComponent(query.trim()),
        { headers: { Accept: "application/json" } },
      );
      if (!response.ok) throw new Error("تعذر تنفيذ البحث حالياً.");
      const data = (await response.json()) as { items: SearchEntry[] };
      setApiResults(data.items);
    } catch {
      setApiResults([]);
      setApiError(
        "تعذر الاتصال بخدمة المعجم. تحقق من تشغيل FastAPI وإعداد NEXT_PUBLIC_API_BASE_URL.",
      );
    } finally {
      setIsLoading(false);
    }
  }
  return (
    <section id="search" className="mx-auto w-full max-w-4xl">
      <form
        onSubmit={submitSearch}
        className="rounded-2xl border bg-card p-2 shadow-lg shadow-emerald-950/5"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="flex min-w-0 flex-1 items-center gap-3 px-3">
            <Search
              className="h-5 w-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <Input
              aria-label="ابحث في المعجم"
              value={query}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setQuery(event.target.value)
              }
              placeholder="ابحث عن لفظة، جذر، أو معنى..."
              className="border-0 bg-transparent text-base shadow-none focus-visible:ring-0"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearched(false);
                  setApiResults(null);
                  setApiError("");
                }}
                aria-label="مسح البحث"
              >
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className="gap-2"
            >
              <SlidersHorizontal className="h-4 w-4" /> خيارات
            </Button>
            <Button type="submit" className="min-w-28">
              ابحث الآن
            </Button>
          </div>
        </div>
        {showFilters && (
          <div className="mt-3 flex flex-wrap gap-2 border-t pt-3 text-xs">
            <Badge variant="secondary">الفصحى</Badge>
            <Badge variant="outline">الجذور</Badge>
            <Badge variant="outline">المعاني</Badge>
            <Badge variant="outline">الشواهد الموثقة</Badge>
            <p className="w-full text-muted-foreground">
              خيارات البحث المتقدمة — سيتم ربطها بمحرك ACL عند تفعيل API.
            </p>
          </div>
        )}
      </form>
      <div className="mt-5 flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {isLoading
            ? "جارٍ البحث..."
            : searched
              ? "نتائج البحث: " + results.length
              : "من مقترحات البحث"}
        </span>
        <span>بحث عربي محافظ · يحفظ الرسم الأصلي</span>
      </div>
      {apiError && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {apiError}
        </p>
      )}
      <div className="mt-3 grid gap-3">
        {isLoading ? (
          <div
            role="status"
            className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground"
          >
            جارٍ البحث في المداخل المنشورة...
          </div>
        ) : results.length ? (
          results.map((entry) => (
            <article
              key={entry.public_id ?? entry.word}
              className="group rounded-xl border bg-card p-5 transition-colors hover:border-primary/40"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl font-bold text-primary">
                      {entry.lemma ?? entry.word}
                    </h3>
                    <Badge variant="secondary">
                      {entry.kind ?? "مدخل منشور"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {entry.root
                      ? "الجذر: " + entry.root
                      : entry.public_id
                        ? "معرّف المدخل: " + entry.public_id
                        : ""}
                  </p>
                </div>
                {entry.public_id ? (
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="text-primary"
                  >
                    <Link
                      href={"/entries/" + encodeURIComponent(entry.public_id)}
                    >
                      تفاصيل المدخل <ArrowLeft className="h-4 w-4" />
                    </Link>
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-primary"
                    disabled
                  >
                    بيانات مقترحة
                  </Button>
                )}
              </div>
              <p className="mt-4 leading-8 text-foreground/85">
                {entry.meaning ??
                  "مدخل منشور في قاعدة المعجم. افتح التفاصيل للاطلاع على المعاني الموثقة."}
              </p>
              {entry.source && (
                <p className="mt-2 text-xs text-muted-foreground">
                  المصدر: {entry.source}
                </p>
              )}
            </article>
          ))
        ) : (
          <div className="rounded-xl border border-dashed bg-card p-8 text-center">
            <p className="font-semibold">لا توجد نتائج مطابقة</p>
            <p className="mt-1 text-sm text-muted-foreground">
              جرّب لفظاً آخر أو ابحث بالجذر.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
