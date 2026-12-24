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
9. [استراتيجية اختبار البيانات](docs/05-DATA-TESTING-v1.0.md)
10. [اختبارات PostgreSQL](tests/postgresql/001_smoke_test.sql)
11. [سياسة البحث ACL-SEARCH v1.0](docs/06-SEARCH-v1.0.md)
12. [خطة اختبارات البحث](docs/07-SEARCH-TESTING-v1.0.md)
13. [متجهات تطبيع البحث](tests/search/normalization-v1.json)
14. [محرك البحث المرجعي](docs/08-SEARCH-ENGINE-v1.0.md)
15. [تكامل البحث مع PostgreSQL](docs/09-SEARCH-POSTGRESQL-v1.0.md)
16. [أمن البحث](docs/10-SEARCH-SECURITY-v1.0.md)
17. [نموذج الهوية والمستأجرين والأدوار](docs/11-IDENTITY-TENANCY-v1.0.md)
18. [عقد موفر الهوية وسياق الطلب](docs/12-IDENTITY-PROVIDER-v1.0.md)
19. [سياسات PostgreSQL RLS](docs/13-POSTGRESQL-RLS-v1.0.md)
20. [ترحيل الهوية والمستأجرين](db/postgresql/004_identity_tenancy.sql)
21. [ترحيل RLS](db/postgresql/005_rls.sql)
22. [محرك الصلاحيات](docs/14-AUTHORIZATION-v1.0.md)
23. [سير العمل التحريري](docs/15-EDITORIAL-WORKFLOW-v1.0.md)
24. [توثيق المصادر والحقوق](docs/16-SOURCE-PROVENANCE-v1.0.md)
25. [الاستيراد والتصدير](docs/17-IMPORT-EXPORT-v1.0.md)
26. [واجهة API](docs/18-API-v1.0.md)
27. [تقييم الجودة](docs/19-QUALITY-EVALUATION-v1.0.md)
28. [واجهة التحرير](docs/20-EDITORIAL-UI-v1.0.md)
29. [حوكمة ترخيص الإصدار العام](docs/21-PUBLIC-RELEASE-LICENSING-v1.0.md)
30. [تبادل PostgreSQL](docs/23-POSTGRESQL-EXCHANGE-v1.0.md)
31. [الكتابة التحريرية](docs/24-EDITORIAL-WRITE-v1.0.md)
32. [الإثراء التحريري](docs/25-EDITORIAL-ENRICHMENT-v1.0.md)
33. [الحوكمة التحريرية](docs/26-EDITORIAL-GOVERNANCE-v2.0.md)
34. [واجهة المراجعة والتحكيم](docs/27-EDITORIAL-REVIEW-UI-v1.0.md)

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

- [موفر الهوية OIDC/JWKS](docs/22-OIDC-JWKS-v1.1.md)


## منصة ACL — Monorepo

بدأ الانتقال التدريجي إلى بنية تطبيقات موحدة. التطبيقات الجديدة مبنية على Next.js App Router وTailwind CSS ومكونات shadcn/ui المشتركة، مع العربية واتجاه RTL افتراضياً. تبقى واجهة Vite القديمة وحزم Node الحالية محفوظة أثناء نقل الوظائف والتحقق من التكافؤ.

### بنية المستودع

- apps/public-web — الموقع العام للمعجم (المنفذ 3000).
- apps/console — مساحة عمل التحرير والبحث والمراجعة (المنفذ 3001).
- apps/super-admin — إدارة المنصة والحوكمة والصلاحيات (المنفذ 3002).
- apps/api — FastAPI + SQLAlchemy 2 + Alembic (المنفذ 8000).
- packages/ui — مكونات shadcn/ui المشتركة ورموز التصميم.
- packages/search — محرك التطبيع والبحث العربي الحالي.
- packages/api — تكامل API وOIDC القديم، محفوظ أثناء الانتقال.
- apps/editorial-web — واجهة Vite القديمة، محفوظة أثناء الانتقال.

### المتطلبات

- Node.js 22+
- pnpm 10+
- Python 3.11+
- PostgreSQL 16+ (للتطوير المشترك والنشر؛ SQLite مدعوم للاختبار المحلي)

### تشغيل الواجهات

من جذر المستودع:

~~~bash
pnpm install
pnpm dev:public
pnpm dev:console
pnpm dev:admin
~~~

### تشغيل FastAPI

~~~bash
cd apps/api
python -m venv .venv
source .venv/bin/activate
pip install -e '.[dev]'
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
~~~

للتطوير باستخدام PostgreSQL محلياً، شغّل docker compose up -d postgres من جذر المستودع، ثم اضبط DATABASE_URL في apps/api/.env إلى قاعدة التطوير المحلية. SQLite هو الإعداد الافتراضي للاختبارات المحلية.

### التحقق

~~~bash
pnpm --filter @acl/public-web typecheck
pnpm --filter @acl/console typecheck
pnpm --filter @acl/super-admin typecheck
pnpm --filter @acl/public-web build
cd apps/api && .venv/bin/pytest -q && .venv/bin/ruff check app tests migrations
~~~

تُنفّذ ترحيلات Alembic على قواعد محلية/اختبارية فقط. لا تشغّلها على قاعدة مشتركة أو إنتاجية دون مراجعة وخطة ترحيل معتمدة.

### حالة التنفيذ

الواجهات الثلاث لها هياكل Next.js RTL وشاشات أولية ومكونات مشتركة. API يوفّر حالياً فحص الصحة والبحث العام وقراءة المدخل المنشور فقط. المصادقة، RBAC، عزل المستأجرين على مستوى RLS، التحرير والاعتماد الإداري ما زالت مراحل تالية؛ لذلك لا تُفعّل عمليات الكتابة أو الإدارة في الواجهات قبل ربط الهوية والتحقق من الصلاحيات في الخادم. راجع docs/PLATFORM-ARCHITECTURE.md وdocs/agent/ لحالة التنفيذ التفصيلية.
