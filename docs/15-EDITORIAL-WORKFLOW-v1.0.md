# ACL-EDITORIAL-WORKFLOW v1.0 — سير التحرير والتدقيق

**الحالة:** آلة حالات أولية قابلة للاختبار؛ تتطلب مراجعة تحريرية بشرية قبل اعتماد السياسة العلمية النهائية.

## 1. دورة الحالات

`discovered → candidate → under_research → draft → under_review`

ثم:
- `under_review → under_arbitration | approved | rejected | draft`
- `under_arbitration → approved | rejected | under_review`
- `approved → published | draft`
- `published → revised | deprecated`
- `revised → under_review`
- `deprecated → revised`
- `rejected → candidate`

كل انتقال غير مدرج مرفوض افتراضياً.

## 2. الصلاحيات

- الأعمال التحضيرية وتقديم المسودة: `entry.edit`.
- نقل المسودة إلى المراجعة: `entry.edit`.
- التحكيم والاعتماد والرفض: `entry.review`.
- النشر أو الإهمال: `entry.publish`.
- العودة من approved إلى draft أو بدء مراجعة نسخة منشورة: `entry.edit`.

لا تعني صلاحية البحث أو القراءة امتلاك صلاحية التحرير أو النشر.

## 3. المعاملة والتزامن

تُنفذ `transitionEditorialStatus` داخل `withTenantTransaction`:
1. التحقق من سياق الهوية الموثوق.
2. قفل المدخل `FOR UPDATE` ضمن tenant الحالي.
3. التحقق من الانتقال والصلاحية.
4. مقارنة `expectedVersion` عند توفيره.
5. تحديث الحالة وزيادة `version_no`.
6. إضافة `editorial_event` في المعاملة نفسها.

أي فشل في تحديث الحالة أو إضافة الحدث يجب أن يؤدي إلى rollback من المعاملة المستدعية. لا تستدعِ الوظيفة خارج معاملة ذرية.

## 4. سجل التدقيق

تضيف migration 006 trigger يمنع UPDATE وDELETE على `editorial_event`. الأحداث append-only، وتحتفظ بالفاعل والحالة السابقة واللاحقة والملاحظة وإصدار المدخل.

لا يثبت السجل وحده صحة قرار المحرر أو كفاية مصادره؛ إنه سجل تشغيلي قابل للمراجعة.

## 5. القيود

- لا توجد بعد واجهة تحرير أو موافقات متعددة المراحل قابلة للتهيئة.
- لا توجد سياسة فصل واجبات (maker-checker) تمنع الكاتب من مراجعة عمله؛ يجب إضافتها قبل المؤسسات ذات الحوكمة الصارمة.
- لا يوجد توقيع رقمي أو ختم زمني خارجي للأحداث.
- لا يوجد إصدار immutable snapshot كامل للمدخل عند كل نشر.
- يجب أن تتحقق طبقة API من صلاحيات القراءة قبل إرجاع تفاصيل المدخل.
