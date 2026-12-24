# ACL-AUTHZ v1.0 — محرك الصلاحيات

**الحالة:** طبقة RBAC أولية؛ يجب دمجها مع RLS ومراجعة مسارات التحرير قبل الاعتماد.

## 1. مصادر الصلاحيات

يحسب المحرك الصلاحيات الفعالة من:
`tenant_membership → membership_role → role_definition → role_permission`

يشترط أن تكون مساحة العمل والعضوية والهوية نشطة. لا يقرأ المحرك دوراً أو صلاحية من بيانات يرسلها العميل، ولا يمنح أي صلاحية افتراضية.

## 2. عقد API

- `resolveEffectivePermissions(client, trustedContext)` يعيد قائمة فريدة ثابتة من أكواد الصلاحيات.
- `hasPermission(client, trustedContext, code)` يعيد boolean.
- `requirePermission(client, trustedContext, code)` يرمي `ACL_PERMISSION_DENIED` مع HTTP 403 عند الرفض.
- أكواد الصلاحيات تتحقق من صيغة محددة ولا تُستخدم كمعرفات SQL.

لا يقبل المحرك إلا سياقاً أنشأه `resolveTrustedRequestContext`؛ ويُوسم السياق بعلامة Symbol خاصة بالوحدة لمنع تمرير كائن عادي مصطنع من طبقة API.

## 3. صلاحيات البحث

يظل المدخل العام قابلاً للبحث. المدخل المقيد يمكن الوصول إليه إذا:
- توجد منحة مباشرة `search` أو `read` على المدخل؛ أو
- يملك principal في tenant دوراً يحمل `entry.search` أو `entry.read`.

تُطبق الشروط داخل SQL قبل count وpagination، مع tenant filter parameterized. الصلاحيات الأعلى مثل `entry.publish` لا تمنح البحث أو القراءة تلقائياً.

## 4. قواعد الرفض

- deny by default.
- لا توجد عضوية نشطة: لا صلاحيات.
- principal أو tenant موقوف: لا صلاحيات.
- دور من tenant آخر: تمنعه المفاتيح المركبة.
- صلاحية غير معروفة: لا يمكن إسنادها إلى role_permission بسبب FK.
- صلاحيات IdP scopes ليست صلاحيات ACL؛ scopes ليست بديلاً عن RBAC.

## 5. حدود النسخة

- لا توجد بعد واجهة إدارة للأدوار والأعضاء.
- لا توجد صلاحيات على مستوى الحقول أو المعاني أو المصادر.
- منح `entry_access_grant` المباشرة تبقى مساراً انتقالياً متوافقاً مع PR السابق.
- يلزم إضافة audit لكل تعديل عضوية أو دور أو صلاحية.
- يجب أن تستدعي كل عمليات التحرير `requirePermission` ضمن معاملة RLS.
- صلاحية البحث ليست دليلاً على صلاحية قراءة كامل المحتوى؛ API القراءة يجب أن تطلب `entry.read` صراحة.
