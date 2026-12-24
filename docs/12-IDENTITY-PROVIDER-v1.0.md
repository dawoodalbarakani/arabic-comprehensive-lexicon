# ACL-IDENTITY-PROVIDER v1.0 — عقد موفر الهوية وسياق الطلب الموثوق

**الحالة:** تنفيذ مرجعي معتمد على verifier محقون؛ ليس تكاملاً جاهزاً مع موفر OIDC بعينه.

## 1. نطاق المسؤولية

تتولى طبقة HTTP استخراج Bearer token من قناة المصادقة، ويتولى موفر الهوية التحقق من التوقيع ومفاتيح JWKS والخوارزمية وسياسة التدوير. بعد ذلك تتحقق ACL من claims الأساسية ومن عضوية principal في المستأجر النشط.

لا تنفذ الحزمة تسجيل دخول أو تخزين كلمات مرور أو إصدار refresh tokens أو إدارة جلسات.

## 2. عقد التحقق

تستدعي `resolveTrustedRequestContext` دالة `verifyToken(token)` التي يجب أن:
- تتحقق تشفيرياً من توقيع JWT وفق allowlist خوارزميات موثوقة.
- تتحقق من المفتاح وJWKS issuer المناسب، لا من مفتاح يختاره token header.
- ترفض `alg=none` وأي downgrade أو خوارزمية غير معتمدة.
- تتحقق من بنية JWT وتعيد claims موثوقة فقط.

تتحقق ACL كذلك من `iss` و`aud` و`sub` و`exp` و`nbf`. لا يكفي decode دون verify.

## 3. هوية ACL

يُشتق المعرف الداخلي من زوج issuer/subject:
`oidc:<issuer>:<subject>`

هذا يمنع تصادم subject بين موفري هوية مختلفين. يجب provision principal بهذا المعرف عبر مسار إدارة موثوق قبل منحه عضوية. لا تنشأ هويات تلقائياً عند أول طلب، ولا تقبل `principalId` من body أو query أو header غير موثوق.

## 4. العضوية

يستعلم resolver من PostgreSQL عن tenant وmembership وprincipal، ويشترط أن تكون الحالات الثلاث نشطة. فشل العضوية يعيد `ACL_MEMBERSHIP_REQUIRED` دون كشف ما إذا كان tenant أو المستخدم موجوداً.

يُعاد سياق immutable يحتوي principalId وtenantId وtenantKey وissuer وsubject والنطاقات. يجب تمرير هذا السياق من middleware إلى service layer، وعدم إعادة بنائه من مدخلات العميل.

## 5. Tenant-scoped search

أصبح PostgreSQL search adapter يشترط `access.tenantId` بجانب `access.principalId`، ويضيف شرط tenant parameterized داخل CTE قبل احتساب العدد والترقيم. لا يسمح بتشغيل البحث بلا tenant context.

هذا شرط تطبيقي مهم لكنه لا يغني عن RLS؛ يجب تنفيذ RLS في المرحلة التالية كطبقة دفاع حتى إذا نسي مسار خدمة شرط tenant.

## 6. حدود الأمان

- verifier الفعلي غير مرفق بمكتبة JWT بعينها؛ يحقن من التطبيق.
- يجب أن يحدد deployment issuer وaudience ثابتين من إعدادات الخادم.
- tenantKey يحدد مساحة مطلوبة فقط؛ العضوية النشطة هي التي تجيز الدخول.
- يجب حماية إنشاء principal والعضوية والأدوار بعملية إدارية منفصلة.
- لا تعتبر scopes الصادرة من IdP صلاحيات ACL؛ صلاحيات ACL تُحل من RBAC الداخلي.
- يجب عدم تسجيل bearer tokens أو claims حساسة في logs.

## 7. الاختبارات

تغطي الاختبارات: غياب token/verifier، issuer/audience mismatch، exp/nbf، claims ناقصة، غياب العضوية، وعدم الثقة في principalId القادم خارج subject. تغطي اختبارات PostgreSQL عزل نتائج البحث حسب tenant قبل pagination.

تشغيل CI هو مصدر إثبات الاختبارات؛ لا يعلن نجاح محلي ما لم تنفذ قاعدة البيانات فعلياً.
