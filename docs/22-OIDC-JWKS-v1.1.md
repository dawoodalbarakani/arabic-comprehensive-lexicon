# ACL-IDENTITY-PROVIDER v1.1 — OIDC/JWKS verifier

**الحالة:** verifier عام لـ OIDC access-token JWT؛ يجب ربطه بموفر الهوية الفعلي وإعداد issuer/audience قبل التشغيل.

## 1. التحقق

تستخدم `createOidcVerifier` مكتبة jose للتحقق من التوقيع مقابل Remote JWKS:
- HTTPS إلزامي لرابط JWKS في التشغيل الحقيقي.
- يسمح HTTP فقط على localhost عند تفعيل `allowInsecureLocalhost` للاختبارات المحلية.
- قائمة الخوارزميات افتراضية إلى RS256، ويمكن تخصيصها من allowlist محددة.
- يتحقق jose من issuer وaudience وexp وnbf مع clock tolerance.
- يدعم تدوير المفاتيح وتخزين JWKS مؤقتاً وفق خيارات jose.
- إذا تعددت قيم aud يجب أن يطابق azp قيمة audience؛ وإذا وُجد azp منفرداً يجب أن يطابق أيضاً.

لا يتم decode غير موثق أو قبول token دون توقيع صالح.

## 2. تكامل API

يمكن إنشاء الخادم بأحد الخيارين:
- `verifyToken`: verifier محقون من موفر هوية أو runtime خارجي.
- `oidc`: إعداد `jwksUri` وallowlist algorithms وخيارات cache/timeout؛ issuer وaudience يمران إلى الخادم.

يظل التحقق من عضوية tenant مستقلاً عن OIDC. نجاح JWT لا يمنح صلاحية ACL تلقائياً.

## 3. متطلبات الإنتاج

- استخدم issuer وaudience الدقيقين الصادرين من IdP.
- استخدم JWKS endpoint الرسمي عبر HTTPS.
- راجع سياسة الخوارزميات ومفاتيح التوقيع وتدويرها.
- حدد مدة token قصيرة وسياسة revocation/introspection حسب مخاطر النظام.
- لا تسجل bearer tokens أو claims الحساسة في logs.
- اختبر مفاتيح التدوير وانقطاع JWKS وtimeouts.
