# ACL-SEARCH-ENGINE v1.0 — التنفيذ المرجعي الأولي

**الحالة:** تنفيذ أولي للمراجعة، غير جاهز للإنتاج.

## اختيار بيئة التنفيذ

لعدم وجود لغة تنفيذ معتمدة سابقاً في المشروع، يستخدم هذا التنفيذ JavaScript ESM دون اعتماديات خارجية، على Node.js 20 أو أحدث. هذا اختيار مرجعي قابل للمراجعة، وليس قيداً دائماً على بنية المشروع.

## المكونات

- `packages/search/src/normalize.mjs`: تطبيع STRICT ومفاتيح EXPANDED الاختيارية.
- `packages/search/src/search.mjs`: مطابقة وترتيب وتصفية وترقيم صفحات مع تفسير النتيجة.
- `packages/search/src/index.mjs`: واجهة التصدير.
- `packages/search/test/`: اختبارات Node.js المدمجة.
- `.github/workflows/search-tests.yml`: تشغيل الاختبارات على GitHub Actions.

## نموذج الوثيقة

كل وثيقة بحث تتكون من معرف ثابت، وحقول قابلة للبحث، وبيانات وصفية للمرشحات:

```js
{
  id: "entry-123",
  fields: [
    { name: "lemma", text: "كِتاب", weight: 20 },
    { name: "definition", text: "مجموع أوراق...", weight: 5 }
  ],
  metadata: { dialect: "msa", status: "published" }
}
```

هذا نموذج adapter داخلي مؤقت؛ لم يُربط بعد بجداول PostgreSQL أو مخطط ACL-DATA.

## API

- `normalizeStrict(text)`
- `normalizeExpanded(text, options)`
- `searchLexicon(documents, query, options)`

خيارات البحث: `prefix`, `token`, `expanded`, `fuzzy`, `maxDistance`, `filters`, `page`, `pageSize`.

كل نتيجة تعرض `matchType`, `matchedField`, `normalizationProfile`, `transformation`, وشرح عناصر الدرجة.

## حدود معروفة

1. البحث في الذاكرة، وليس PostgreSQL؛ لا يناسب أحجام البيانات الإنتاجية.
2. المطابقة التقريبية تستخدم مسافة تحرير بسيطة على النص الكامل، وهي baseline فقط وليست نموذجاً صرفياً أو لغوياً.
3. لا يوجد محلل صرفي أو تجذير أو بحث اشتقاقي.
4. لا يوجد تمييز صلاحيات فعلي؛ يجب تمرير الوثائق المسموح بها فقط من طبقة موثوقة، ثم بناء تكامل صلاحيات قبل الإنتاج.
5. لا يوجد highlight أو cursor pagination أو فهرس دائم.
6. `toLowerCase()` ليس تطبيقاً كاملاً لكل قواعد Unicode case folding؛ أثره محدود في العربية، ويحتاج توثيقاً واختبارات إضافية للنصوص متعددة اللغات.
7. لا توجد مجموعة تقييم معجمية حقيقية أو قياسات precision/recall أو أداء.

## التشغيل

```sh
node --test packages/search/test/*.test.mjs
```

لا يُعلن نجاح الاختبارات إلا بعد ظهور نتيجة تشغيل فعلية ناجحة في بيئة CI أو بيئة محلية موثقة.
