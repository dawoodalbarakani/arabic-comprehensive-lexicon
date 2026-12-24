# ACL-EDITORIAL-WRITE v1.0

**الحالة:** أول شريحة تنفيذية لكتابة المحتوى التحريري عبر API؛ التغييرات محصورة في tenant ومعاملة PostgreSQL واحدة.

## المسار

\`PATCH /v1/entries/{publicId}\` يتطلب Bearer identity وعضوية tenant وصلاحية \`entry.edit\`.

مثال:

\`\`\`http
PATCH /v1/entries/ACL-LEX-000001
Authorization: Bearer <token>
x-acl-tenant-id: <tenant-uuid>
Content-Type: application/json
\`\`\`

\`\`\`json
{
  "expectedVersion": 1,
  "patch": {
    "lemma": { "text": "كِتاب" },
    "forms": [
      { "id": "ACL-FRM-000001", "text": "كُتُب", "formType": "inflected", "features": { "number": "plural" } }
    ],
    "senses": [
      { "id": "ACL-SNS-000001", "definition": { "ar": "مجموعة أوراق مكتوبة", "en": "A written work" }, "partOfSpeech": "noun" }
    ]
  }
}
\`\`\`

## الضمانات

- \`expectedVersion\` إلزامي؛ التحديث بقفل صف \`FOR UPDATE\` وشرط compare-and-swap على \`version_no\`.
- لا يسمح بتعديل حالة التحرير عبر هذا المسار؛ استخدم workflow transitions بصلاحياتها المستقلة.
- اللفظة ومفتاح البحث الصارم والصيغ والمعاني والتعريفات ولقطة JSONB وبصمتها وسجل التحرير تُحدّث ضمن معاملة tenant نفسها.
- تحديث التعريفات يستبدل تعريفات المعنى المحدد باللغات المرسلة؛ لا يمس تعريفات المعاني الأخرى.
- \`forms\` و\`senses\` عمليات upsert إضافية؛ لا يوجد حذف صلب في هذه النسخة لتجنب كسر علاقات الشواهد والنطق والمراجع.
- لا يقبل المسار principal أو tenant من جسم الطلب. tenant وprincipal يأتيان من سياق الهوية الموثق.
- سجل التحرير append-only. لا يوجد اعتماد أو نشر آلي؛ الاعتماد والنشر يظلان في workflow وبيد أصحاب الصلاحية.

## الحدود الحالية

- تعديل lemma، وإضافة/تحديث forms، وإضافة/تحديث senses وتعريفاتها فقط.
- لا يغطي هذا الإصدار roots/morphology/pronunciations/etymologies/relations/tags/examples ولا حذف الكيانات؛ تضاف في شرائح لاحقة.
- إنشاء المدخل الأولي متاح عبر \`POST /v1/import\` بصيغة ACL-ENTRY NDJSON، ويُنشأ كـ \`candidate\` لا كمدخل منشور.
- يتطلب كل مدخل قابل للتحرير وجود \`entry_exchange_payload\` حتى تبقى الوثيقة العلائقية ولقطة التبادل متزامنتين.
- اختبارات الوحدة تستخدم PostgreSQL client mock؛ اختبارات PostgreSQL القائمة تغطي الترحيلات والتبادل. لا تدعي هذه المرحلة اختبار تشغيل الإنتاج.
