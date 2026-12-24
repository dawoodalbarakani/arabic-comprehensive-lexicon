# ACL-IMPORT-EXPORT v1.0 — تبادل بيانات المعجم

**الحالة:** codec streaming أولي لـ NDJSON مع تحقق JSON Schema؛ لا يتضمن بعد adapter تحويل كامل بين كل جداول PostgreSQL وكائن ACL-ENTRY.

## 1. التنسيق

- كل سطر غير فارغ يمثل مدخلاً واحداً مطابقاً لـ ACL-ENTRY v1.0.
- الترميز UTF-8، وكل سجل ينتهي بـ LF.
- يتم التحقق بواسطة JSON Schema 2020-12 الموجود في `schemas/acl-entry.schema.json`.
- يحسب التصدير SHA-256 على البايتات الدقيقة للسجلات بما فيها LF، ويصدر manifest عبر callback.
- الحد الافتراضي لحجم السجل مليون بايت.

## 2. التصدير

`exportAclEntries` async generator. يجب تمرير `canExport(entry)` إلزامياً؛ لا يسمح بالتصدير من دون قرار حقوق صريح من adapter يراجع كل مصدر وشاهد ومرفق. يرفض المكرر في الملف، والسجل غير المطابق، والسجل الأكبر من الحد.

يجب على adapter اختيار المداخل المنشورة المسموح بها داخل tenant الحالي، وتطبيق حقوق المصدر قبل تمريرها إلى codec.

## 3. الاستيراد

`importAclEntries`:
- يقبل async iterable من أسطر NDJSON.
- يتحقق من JSON وJSON Schema والحجم والتكرار.
- يشترط سياق ACL موثوقاً.
- يمرر كل مدخل إلى `persistEntry` المحقون.
- يحول حالة التحرير الفعالة إلى `candidate` دائماً، مع تمرير الحالة الأصلية كبيانات provenance.
- لا ينشر أو يعتمد مدخلاً مستورداً تلقائياً.
- يدعم `dryRun` عبر adapter.

يجب أن ينفذ adapter كامل العملية ضمن `withTenantTransaction` وأن يوفر idempotency وحفظ نتائج كل سجل. فشل أي سجل يجب أن يؤدي إلى rollback للدفعة إذا كانت سياسة الاستيراد all-or-nothing.

## 4. حدود النسخة

- لا يوجد بعد PostgreSQL mapper كامل للمعاني والصيغ والصرف والعلاقات والشواهد والمصادر.
- لا توجد واجهة رفع ملفات أو job queue أو استئناف دفعات.
- لا يوجد merge resolver لتعارض المعرفات أو تحديث الإصدارات.
- لا يثبت codec حقوق إعادة استخدام النصوص؛ الحقوق يجب فحصها في adapter.
- لا يجوز الاعتماد على `metadata.sourceIds` وحدها لتقرير حقوق كل attestation؛ يلزم ربط provenance كامل قبل export.
