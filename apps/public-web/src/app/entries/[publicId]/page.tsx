import Link from "next/link";
import { ArrowRight, BookOpen, Info } from "lucide-react";
import { Badge } from "@acl/ui/components/badge";
import { Button } from "@acl/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@acl/ui/components/card";

type Entry = {
  public_id: string;
  lemma: string;
  status: string;
  version: number;
  senses: {
    id: string;
    position: number;
    definition: string;
    domain?: string | null;
  }[];
};
const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
export default async function EntryPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = await params;
  let entry: Entry | null = null;
  let unavailable = false;
  try {
    const response = await fetch(
      API_BASE + "/v1/entries/" + encodeURIComponent(publicId),
      { next: { revalidate: 60 } },
    );
    if (response.ok) entry = (await response.json()) as Entry;
  } catch {
    unavailable = true;
  }
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-10">
      <Button asChild variant="ghost" className="mb-8">
        <Link href="/">
          <ArrowRight className="h-4 w-4" /> العودة إلى البحث
        </Link>
      </Button>
      {entry ? (
        <>
          <div className="mb-8">
            <Badge variant="success">مدخل منشور</Badge>
            <h1 className="mt-4 text-4xl font-bold text-primary">
              {entry.lemma}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              معرّف المدخل: <span dir="ltr">{entry.public_id}</span> · الإصدار{" "}
              {entry.version}
            </p>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>المعاني والتعريفات</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {entry.senses.map((sense) => (
                <section
                  key={sense.id}
                  className="border-b pb-5 last:border-0 last:pb-0"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <Badge variant="secondary">المعنى {sense.position}</Badge>
                    {sense.domain && (
                      <Badge variant="outline">{sense.domain}</Badge>
                    )}
                  </div>
                  <p className="leading-8">{sense.definition}</p>
                </section>
              ))}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground">
              <BookOpen className="h-6 w-6" />
            </span>
            <h1 className="mt-4 text-xl font-bold">
              {unavailable ? "خدمة المعجم غير متاحة" : "المدخل غير موجود"}
            </h1>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">
              {unavailable
                ? "تعذر الاتصال بواجهة FastAPI. تحقق من تشغيل الخدمة ثم أعد المحاولة."
                : "قد يكون المدخل غير منشور أو غير متاح للعامة."}
            </p>
            {unavailable && (
              <p className="mt-3 flex items-center justify-center gap-2 text-xs text-amber-800">
                <Info className="h-4 w-4" /> لم يتم عرض أي محتوى غير منشور.
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </main>
  );
}
