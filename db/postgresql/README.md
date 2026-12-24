# ACL PostgreSQL — مسودات قاعدة البيانات

هذا المجلد يحتوي على مخطط أولي لـ PostgreSQL خاص بـ ACL-DATA v1.0.

## المتطلبات
- PostgreSQL 16 (نسخة CI المستخدمة لاختبارات التكامل).
- صلاحية إنشاء schema.
- لا يتطلب الترحيل الأساسي امتداداً خارجياً.

## التشغيل في بيئة اختبار فقط
راجع الملف 001_initial_schema.sql. نفّذه على قاعدة بيانات اختبار فارغة بعد مراجعة محتواه، وليس على قاعدة إنتاجية.

```sh
psql "$ACL_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/postgresql/001_initial_schema.sql
```

## سياسة migrations
- لا تعدّل migration بعد تطبيقها على بيئة مشتركة.
- سجل كل migration مطبقة في acl.schema_migration.
- أضف migration جديدة لكل تغيير.
- اختبر الترحيل على نسخة بيانات ممثلة، واختبر الاستعادة من النسخة الاحتياطية.
- لا تشغّل على الإنتاج قبل مراجعة بشرية وموافقة صريحة.

## ملاحظات
- search_key قيمة مشتقة محفوظة؛ يجب أن تنتجها طبقة التطبيق وفق سياسة التطبيع المعتمدة، أو تستبدل لاحقاً بدالة موحدة بعد اختبارها.
- لا يخزن SQL هذا محتوى معجمياً حقيقياً أو شواهد من مصادر خارجية.
- المخطط لا يفرض اعتماداً علمياً للمداخل؛ حالات التحرير منفصلة عن صحة البيانات.
- هذه migration أولية للمراجعة وليست إصداراً إنتاجياً معتمداً.

- طبّق `008_exchange_payload.sql` بعد migrations 001–007 لتفعيل تبادل ACL-ENTRY مع RLS.
- اختبارات التبادل في `packages/search/test/postgres.integration.test.mjs` تستخدم قاعدة مؤقتة فقط.

- Apply `009_editorial_governance.sql` after 008 to enable tenant-isolated maker-checker review cycles, independent arbitration and immutable publication snapshots. Validate on a disposable PostgreSQL database before any shared environment.
