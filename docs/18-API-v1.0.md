# ACL-API v1.0 — واجهة HTTP

**الحالة:** API أولية قابلة للتشغيل والاختبار؛ يلزم hardening وتشغيل خلف reverse proxy قبل أي نشر.

## 1. التشغيل

يوفر `createAclHttpServer({ pool, verifyToken, issuer, audience })` خادم Node HTTP. لا يستمع تلقائياً؛ التطبيق المستضيف مسؤول عن `listen` وTLS وshutdown وتكوين pool وrate limiting.

يجب حقن verifier يتحقق من توقيع JWT وJWKS وتدوير المفاتيح وقائمة الخوارزميات. لا يكفي decode.

## 2. المصادقة وعزل tenant

- Bearer token في Authorization.
- `x-acl-tenant-id` يحدد مساحة العمل المطلوبة فقط.
- يتم التحقق من principal وعضويته النشطة داخل `withTenantTransaction`.
- يضبط `acl.tenant_id` و`acl.principal_id` على نفس اتصال PostgreSQL.
- لا يقبل أي route principal ID من body أو query.

## 3. المسارات

| Method | Path | الصلاحية |
|---|---|---|
| GET | `/healthz` | عام |
| GET | `/v1/search?q=...` | عضوية نشطة؛ نتائج مقيدة وفق grants/RBAC |
| GET | `/v1/entries/{publicId}` | مدخل عام منشور أو read grant / `entry.read` |
| PATCH | `/v1/entries/{publicId}` | `entry.edit` مع expectedVersion |
| POST | `/v1/entries/{publicId}/transitions` | حسب انتقال التحرير |
| POST | `/v1/sources` | `source.manage` |
| PATCH | `/v1/sources/{id}/rights` | `source.manage` |
| POST | `/v1/sources/{id}/verify` | `source.manage` |
| POST | `/v1/attestations` | `source.manage` |
| POST | `/v1/attestations/{id}/review` | `source.manage` |
| POST | `/v1/attestations/{id}/senses/{senseId}` | `entry.edit` |

تفاصيل العقد في `docs/openapi-v1.yaml`.

## 4. حدود الإنتاج

- حد body الحالي 64 KiB، ولا توجد بعد rate limiting أو quotas.
- لا توجد CORS policy أو CSRF cookies؛ المصادقة Bearer فقط.
- لا توجد observability/metrics أو audit request ID موحد.
- لا توجد REST routes لإدارة المستخدمين والأدوار والعضويات.
- API entry detail يعيد التعريفات المنشورة فقط.
- يلزم مراجعة SQL projections وتغطية كل حقول ACL-ENTRY قبل إعلان API كاملة.
- لا تشغل الخادم بصلاحيات migration owner؛ runtime DB role يجب أن يكون محدوداً وغير BYPASSRLS.


- POST `/v1/import`: NDJSON import through an injected persistence adapter; requires `entry.create`, resets editorial status to candidate and supports dry-run.
- GET `/v1/export`: NDJSON export through an injected rights-aware adapter; requires `entry.read`, returns SHA-256 and record-count headers.

The API wires the PostgreSQL exchange adapter by default. Pass `exchangeAdapter: null` to disable it explicitly. The adapter stores a tenant-scoped ACL-ENTRY payload snapshot, projects supported fields into relational tables, resets imported entries to `candidate` and senses to `draft`, and uses a rollback savepoint for full dry-run validation. Export is blocked unless all referenced sources have rights-reviewed export-eligible rights and all referenced attestations are verified. Import is limited to 50 MiB total and 1 MiB per record. Export is buffered with a 50 MiB response limit; larger exports require a future job-based streaming service.

## تحرير المحتوى

يوفر `PATCH /v1/entries/{publicId}` تحديثاً تفاؤلياً للفظة والصيغ والمعاني والتعريفات. يجب إرسال `expectedVersion` مع `patch`، وتُحدّث الإسقاطات العلائقية ولقطة `entry_exchange_payload` وبصمتها وسجل التحرير ضمن معاملة واحدة. راجع [ACL-EDITORIAL-WRITE v1.0](24-EDITORIAL-WRITE-v1.0.md). لا يقبل المسار تغيير حالات التحرير أو النشر.

## توسيع التحرير اللغوي

يدعم PATCH أيضاً `roots`, `morphology`, `pronunciations`, `etymologies`, `relations`, `tags`، ووسوم المعاني `domains/registers/periods/regions`. راجع [ACL-EDITORIAL-ENRICHMENT v1.0](25-EDITORIAL-ENRICHMENT-v1.0.md) لعقد الاستبدال والتحقق من المراجع.

Import is limited to 50 MiB total and 1 MiB per record. Export is buffered with a 50 MiB response limit; use a job-based export service for larger corpora.
