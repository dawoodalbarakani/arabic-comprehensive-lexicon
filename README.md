# المعجم العربي الشامل (ACL)
**Arabic Comprehensive Lexicon**

مشروع معجمي رقمي علمي يهدف إلى بناء مورد عربي شامل، موثق، قابل للبحث والتحليل والتبادل، يخدم الجمهور العام والباحثين والمتخصصين.

- **الاسم المختصر:** ACL
- **المستودع:** `arabic-comprehensive-lexicon`
- **حالة المشروع:** تأسيس المواصفات — مسودات معيارية للمراجعة
- **لغة الوثائق:** العربية، مع المصطلحات التقنية بالإنجليزية عند الحاجة

## الرؤية
إنشاء بنية معجمية عربية موثوقة تصف المفردات ومعانيها وصيغها واستعمالاتها وتاريخها ومجالاتها ولهجاتها، مع الفصل بين البيانات الموثقة والتحليل التحريري والتوصيات المعيارية.

## وثائق المشروع
1. [الوثيقة التأسيسية](docs/01-FOUNDATION.md)
2. [دليل التحرير](docs/02-EDITORIAL.md)
3. [معيار بنية المدخل ACL-ENTRY v1.0](docs/03-ENTRY-v1.0.md)
4. [مخطط JSON Schema](schemas/acl-entry.schema.json)
5. [أمثلة بيانات](examples/)
6. [نموذج البيانات ACL-DATA v1.0](docs/04-DATA-MODEL-v1.0.md)
7. [دليل PostgreSQL](db/postgresql/README.md)
8. [المخطط الأولي لقاعدة البيانات](db/postgresql/001_initial_schema.sql)
9. [سياسة البحث العربي ACL-SEARCH](docs/06-SEARCH-v1.0.md)
10. [محرك البحث المرجعي](docs/08-SEARCH-ENGINE-v1.0.md)
11. [تكامل البحث مع PostgreSQL](docs/09-SEARCH-POSTGRESQL-v1.0.md)
12. [أمن البحث](docs/10-SEARCH-SECURITY-v1.0.md)
13. [نموذج الهوية والمستأجرين والأدوار](docs/11-IDENTITY-TENANCY-v1.0.md)
14. [عقد موفر الهوية وسياق الطلب](docs/12-IDENTITY-PROVIDER-v1.0.md)
15. [سياسات PostgreSQL RLS](docs/13-POSTGRESQL-RLS-v1.0.md)
16. [ترحيل الهوية والمستأجرين](db/postgresql/004_identity_tenancy.sql)
17. [ترحيل RLS](db/postgresql/005_rls.sql)
18. [محرك الصلاحيات](docs/14-AUTHORIZATION-v1.0.md)
14. [ترحيل الهوية والمستأجرين](db/postgresql/004_identity_tenancy.sql)

## مبادئ غير قابلة للتفاوض
- التوثيق قبل الاعتماد، وإظهار درجة اليقين ومصدر كل ادعاء قابل للتحقق.
- فصل المدخل المعجمي عن الصيغة الأساسية والصيغ المصرفة والمعاني.
- فصل الوصف اللغوي عن التوصية المعيارية.
- عدم دمج اللهجات في الفصحى؛ لكل وسمه ونطاقه ومصادره.
- لا يعتمد المحتوى الذي يولده الذكاء الاصطناعي دون مراجعة بشرية موثقة.
- حفظ تاريخ التعديلات وإصدارات البيانات.

## حالة الاعتماد
هذه الوثائق مواصفات داخلية تأسيسية للمشروع، وليست معياراً دولياً أو اعتماداً صادراً عن مجمع لغوي. تخضع للمراجعة العلمية قبل إعلان أي إصدار مستقر.

## المساهمة
راجع [دليل التحرير](docs/02-EDITORIAL.md)، ثم افتح Issue يوضح المقترح ومبرراته ومصادره. لا ترفع نصوصاً محمية بحقوق نشر دون إذن أو أساس قانوني واضح.

## الترخيص
لم يُحسم الترخيص بعد. لا يُفترض أن إتاحة المستودع للعامة تعني أن جميع البيانات أو الشواهد المستقبلية مرخصة لإعادة الاستخدام. سيصدر ملف ترخيص منفصل بعد تحديد حقوق النصوص والبيانات والبرمجيات.


## محرك البحث — مسودة تنفيذية
توجد حزمة بحث أولية في `packages/search`، تشمل التطبيع العربي المحافظ ومحركاً مرجعياً داخل الذاكرة وواجهة PostgreSQL. التنفيذ ما زال قيد المراجعة؛ لا يعد جاهزاً للإنتاج ولا يوفر بعد صلاحيات المستخدم أو عزل المستأجر.


## Search security (draft)
تضيف الحزمة سياسة ظهور للمداخل المنشورة: عام أو بمنحة بحث صريحة مرتبطة بهوية principal موثوقة من الخادم. راجع [ACL-SEARCH-SECURITY v1.0](docs/10-SEARCH-SECURITY-v1.0.md). لا تمثل هذه الدفعة نظام هوية أو RBAC أو عزل مستأجر كاملاً.


## الهوية والأمن والتحرير
- [نموذج الهوية والمستأجرين](docs/11-IDENTITY-TENANCY-v1.0.md)
- [عقد موفر الهوية](docs/12-IDENTITY-PROVIDER-v1.0.md)
- [سياسات PostgreSQL RLS](docs/13-POSTGRESQL-RLS-v1.0.md)
- [محرك الصلاحيات](docs/14-AUTHORIZATION-v1.0.md)
- [سير التحرير والتدقيق](docs/15-EDITORIAL-WORKFLOW-v1.0.md)
- [ترحيل الهوية](db/postgresql/004_identity_tenancy.sql)
- [ترحيل RLS](db/postgresql/005_rls.sql)
- [ترحيل سجل التدقيق](db/postgresql/006_editorial_workflow.sql)

- [المصادر والشواهد وحقوق الاستخدام](docs/16-SOURCE-PROVENANCE-v1.0.md)
- [ترحيل provenance](db/postgresql/007_source_provenance.sql)

- [تبادل البيانات ACL-ENTRY NDJSON](docs/17-IMPORT-EXPORT-v1.0.md)

- [واجهة HTTP API](docs/18-API-v1.0.md)
- [OpenAPI 3.1](docs/openapi-v1.yaml)

- [جودة المحتوى وتقييم البحث](docs/19-QUALITY-EVALUATION-v1.0.md)
- [مجموعة اختبار البحث الاصطناعية](tests/quality/gold-search.json)

- [واجهة التحرير](docs/20-EDITORIAL-UI-v1.0.md)

- [سياسة الإصدار العام والترخيص](docs/21-PUBLIC-RELEASE-LICENSING-v1.0.md)
- [قائمة جاهزية الإصدار](docs/RELEASE-READINESS-CHECKLIST.md)

- [PostgreSQL exchange adapter](docs/23-POSTGRESQL-EXCHANGE-v1.0.md)


## الكتابة التحريرية
- [ACL-EDITORIAL-WRITE v1.0](docs/24-EDITORIAL-WRITE-v1.0.md)
- تحديثات المحتوى التفاؤلية عبر API، مع مزامنة snapshot والتدقيق ضمن معاملة واحدة.

- [ACL-EDITORIAL-ENRICHMENT v1.0](docs/25-EDITORIAL-ENRICHMENT-v1.0.md)
