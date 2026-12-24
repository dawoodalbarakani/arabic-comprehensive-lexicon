# سجل التغييرات

## Unreleased
- Add bilingual editorial review queue and human decision panel backed by the governance API.
- Route review and arbitration decisions through the maker-checker endpoint; remove privileged decisions from generic status transitions.

## [1.0.0-draft] — 2026-12-24
- إنشاء المستودع العام للمشروع.
- إضافة الوثيقة التأسيسية ACL-FOUNDATION-001.
- إضافة دليل التحرير ACL-EDITORIAL-001.
- إضافة معيار بنية المدخل ACL-ENTRY-001 v1.0.
- إضافة JSON Schema وأمثلة للاسم والفعل وتعدد المعاني واللهجات.
- إضافة مبادئ حوكمة البيانات والمصادر والمساهمة.

هذا إصدار مسودة تأسيسية، وليس إصدار بيانات معجمية معتمداً.

## [1.0.0-data-draft] — 2026-12-24
- إضافة نموذج البيانات المنطقي ACL-DATA-001.
- إضافة مخطط PostgreSQL أولي يشمل المداخل والصيغ والمعاني والجذور والشواهد والمصادر والعلاقات وسجل التحرير.
- إضافة قيود أولية تمنع نشر مدخل بلا معنى.
- توثيق سياسة البحث العربي والفصل بين النص الأصلي ومفاتيح البحث.

هذا التصميم مسودة للمراجعة؛ لم يُشغّل على PostgreSQL ولم تُنفذ اختبارات تكامل أو أداء بعد.

## [1.0.0-data-test-draft] — 2026-12-24
- إضافة PostgreSQL smoke tests وبيئة اختبار محلية باستخدام Docker Compose.
- إضافة GitHub Actions workflow لتطبيق المخطط وتشغيل الاختبارات.
- توثيق نطاق الاختبارات الحالية والاختبارات المؤجلة.

لم يتم حتى الآن تسجيل تشغيل ناجح لـ GitHub Actions؛ الملفات أضيفت ويجب انتظار نتيجة التنفيذ قبل إعلان اجتياز الاختبارات.

## [1.0.0-search-draft] — 2026-12-24
- إضافة سياسة البحث العربي ACL-SEARCH-001 بمستويي STRICT وEXPANDED.
- تحديد أنواع المطابقة وترتيب النتائج وتفسيرها ونطاقات البحث والمرشحات.
- إضافة متجهات مرجعية لتطبيع النصوص وخطة اختبارات الانحدار وجودة البحث.

هذه مواصفة وخطة اختبار؛ لم يُنفذ محرك بحث برمجي ولم تُشغّل الاختبارات بعد.

## [0.1.0-search-engine-draft] — 2026-12-24
- إضافة تنفيذ مرجعي أولي لمحرك البحث العربي باستخدام JavaScript ESM دون اعتماديات خارجية.
- إضافة التطبيع الصارم والمفاتيح الموسعة الاختيارية والمطابقة القابلة للتفسير والترتيب والمرشحات وترقيم الصفحات.
- إضافة اختبارات Node.js وGitHub Actions workflow.

التنفيذ أولي داخل الذاكرة ولم يُربط بقاعدة البيانات. لم تُشاهد نتيجة تشغيل CI بعد، ولا يُعد جاهزاً للإنتاج.

## [0.2.0-search-postgresql-draft] — 2026-12-24
- إضافة PostgreSQL adapter باستعلامات parameterized ومجموعة مرشحات محددة.
- فرض ظهور المداخل المنشورة فقط في نتائج البحث والعد.
- إضافة فهارس بحث migration مستقلة واختبارات compiler وتكامل PostgreSQL 16.
- إضافة توثيق حدود الأمان والتوسعة والترقيم.

هذه دفعة مراجعة؛ لا تعتبر اختبارات PostgreSQL ناجحة قبل ظهور نتيجة CI فعلية.


## [0.3.0-search-security-draft] — 2026-12-24
- إضافة visibility للمداخل ومنح search/read على مستوى المدخل.
- اشتراط principalId موثوق في استدعاءات PostgreSQL search.
- تطبيق صلاحيات الظهور قبل العد وترقيم الصفحات.
- إضافة اختبارات تكامل لفصل النتائج حسب principal ومنع تسرب المسودات.

هذه دفعة مراجعة، وليست نظام هوية أو RBAC مؤسسياً كاملاً.


## ACL-EDITORIAL-ENRICHMENT v1.0
- Extend tenant-scoped editorial PATCH to roots, morphology, pronunciations, etymology hypotheses, lexical relations and controlled vocabulary tags.
- Add backward-compatible optional `formId` to ACL-ENTRY pronunciation records and persist form-specific pronunciation links during import/edit.
- Preserve ACL-ENTRY schema compatibility by placing non-core root-link metadata under namespaced extensions.
- Validate tenant ownership of relation targets, source references and form references; preserve optimistic versioning and atomic snapshot/audit updates.

 
## ACL-EDITORIAL-GOVERNANCE v2.0
- Add tenant-isolated review cycles and append-only human review decisions with maker-checker enforcement.
- Require a distinct arbitrator from both the submitter and first reviewer.
- Synchronize review decisions, editorial state, ACL-ENTRY JSONB payload, SHA-256 digest and audit event atomically.
- Add immutable publication snapshot storage with tenant RLS and database mutation protection.
