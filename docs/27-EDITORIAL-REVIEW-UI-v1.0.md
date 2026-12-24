# ACL-EDITORIAL-REVIEW-UI v1.0 — واجهة المراجعة والتحكيم المؤسسي

## الهدف
إضافة واجهة عمل للمراجعين والمحكّمين فوق واجهات الحوكمة البشرية ACL-EDITORIAL-GOVERNANCE v2.0، دون نقل صلاحيات القرار إلى العميل أو الذكاء الاصطناعي.

## الوظائف
- قائمة مراجعة قابلة للتصفية حسب `under_review` و`under_arbitration`.
- عرض المدخل وإصداره وحالته قبل اتخاذ القرار.
- دعم العربية RTL والإنجليزية LTR مع مكونات IBM Carbon.
- إرسال قرارات `approve` و`request_changes` و`arbitrate` و`reject` إلى API.
- استخدام رقم الإصدار المعروض كـ optimistic concurrency token.
- إظهار أخطاء الصلاحيات وتعارض الإصدارات للمستخدم بدلاً من تجاوزها.
- إزالة قرارات الاعتماد والرفض والتحكيم من قائمة انتقال الحالة العامة؛ القرارات البشرية تمر حصراً عبر `POST /v1/entries/{publicId}/reviews`.

## حدود الصلاحية
- لا تخزّن الواجهة access token أو tenant identity في localStorage؛ يحقن المضيف AuthAdapter.
- لا يمكن للواجهة منح صلاحية `entry.review` أو تغيير هوية المستخدم.
- يظل منع المراجع من مراجعة مدخله واستقلال المحكّم مفروضاً على الخادم وقاعدة البيانات.
- لا تُعد الواجهة بديلاً عن موافقة بشرية موثقة، ولا تنفذ نشر البيانات إلى خدمة عامة.

## API
- `GET /v1/editorial/queue?status=under_review`
- `GET /v1/editorial/queue?status=under_arbitration`
- `POST /v1/entries/{publicId}/reviews`

## التحقق
يجب أن ينجح بناء تطبيق editorial-web واختبارات PostgreSQL/API على رأس الفرع قبل اعتماد هذه المرحلة. لا يوجد نشر إنتاجي ضمن هذه المرحلة.
