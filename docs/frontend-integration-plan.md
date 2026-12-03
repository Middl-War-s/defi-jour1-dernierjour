# خطة ربط الواجهة المرجعية بالـ backend الحالي (الخطوة الأولى: دراسة وتخطيط)

> الحالة: **بانتظار موافقتك**. لم يُكتب أي كود، ولم يُعدَّل الـ schema، ولم يُشغَّل أي أمر على قاعدة البيانات.

## 0. ما وجدته

| العنصر | الواقع |
|---|---|
| الـ backend | Next.js 15 (App Router) + React 19 + Supabase (Auth, Postgres, RLS) + Nodemailer. migration واحدة: `supabase/migrations/20261203000000_init.sql` |
| الواجهة المرجعية | ليست داخل الـ repo في `./frontend-reference/`. وجدتها في `C:\Users\pc\Downloads\frontend-reference\app\` |
| الاختبارات | لا يوجد test framework |
| بيئة محلية | `node_modules` غير مثبتة، لا يوجد `.env.local`، و Docker غير موجود في PATH |

## 1. التناقض الأساسي: الـ workflow

الـ backend والواجهة المرجعية يصفان **عمليتين مختلفتين**، وليس مجرد أسماء مختلفة.

| الموضوع | الـ backend الحالي | الواجهة المرجعية |
|---|---|---|
| Onboarding | 5 حالات + `en_pause`، تنتقل يدويًا عبر `transition_onboarding` | 6 مراحل زمنية، الحالة **محسوبة** من المهام والطلبات |
| المهام | قوالب حسب القسم (6 تقريبًا لكل موظف) | 22 مهمة ثابتة، أولوية، موافقة مدير، مهام تلقائية |
| المعدات | طلب استثمار: `en_attente` → `recu` / `annulee` | فحص → حجز → تعيين، أو غير متوفر → شراء → موافقة → استلام → تعيين |
| Offboarding | `depart_declare` → `suivi_mail` → `fermeture_en_attente` → `ferme` → `archive` | 6 خطوات: مراجعة الصلاحيات، متابعة البريد، تذكيرات، موافقة المدير، إرجاع المعدات، إغلاق |
| التذكيرات | J-7 و J-1 قبل **المغادرة** | قبل **إغلاق صندوق البريد** بعدد أيام قابل للضبط |

**توصيتي:** توسيع الـ backend ليطابق الـ workflow المرجعي بـ migrations **جديدة وإضافية** (أعمدة وجداول و RPC). لا حذف لأعمدة أو بيانات، ولا تعديل على ملف init. بدون ذلك لا يمكن أن تكون الواجهة مطابقة في السلوك.

يجب مع ذلك **استبدال سلوك** هذه العناصر القديمة (تغيير triggers و policies، لا بيانات):

- `employees_after_insert`: ينشئ حاليًا dossier ومهامًا لأي موظف يُدرج، وهذا يتعارض مع `create_onboarding`.
- triggers الخاصة بـ `equipment_requests`: توقف الملف تلقائيًا وتفرض `en_attente`.
- triggers الخاصة بـ `offboardings`: تولّد مهامًا من القوالب القديمة.
- `transition_onboarding` / `transition_offboarding` / `process_clock` / `advance_clock`: يُسحب `execute` من المستخدمين بعد استبدالها.
- العروض `dashboard_stats` و `workflow_board` و `my_tasks`: لن تستعملها الواجهة الجديدة.

## 2. مشاكل أمنية وأخطاء في الـ backend الحالي

| # | الخطورة | المشكلة | أصغر إصلاح |
|---|---|---|---|
| S1 | **حرجة** | `handle_new_user` يأخذ الدور من `raw_user_meta_data`، وهي قيمة يتحكم فيها المستخدم. إذا كان التسجيل مفتوحًا (`config.jsonc` فيه `enable_signup: true`، وإعداد المشروع البعيد لم أتحقق منه) يستطيع أي شخص يملك anon key أن يسجّل نفسه **admin** | قراءة الدور من `raw_app_meta_data` فقط، وبدونه لا دور ولا صلاحيات (`profiles.role` يصبح nullable). وإغلاق signup |
| S2 | عالية | `advance_clock` متاح لأي مستخدم مسجّل، ويقدّم «تاريخ التطبيق» فيتجاوز مدة متابعة البريد | سحب `execute` من `authenticated` |
| S3 | عالية | `tasks_update` فيها `with check (true)` مع منح `status, assignee_id`: أي عضو في الفريق ينهي مهمة أو يعيد تعيينها مباشرة، وهذا يتجاوز أي موافقة مدير | سحب `update` والكتابة عبر RPC فقط |
| S4 | متوسطة | الـ README المرفوع في git يحتوي كلمة مرور حسابات التجربة | حذفها من الملف، وتغييرها في المشروع إن كانت مستعملة (تبقى في تاريخ git) |
| B1 | خطأ | `app/api/emails/route.ts` يطلب العمود `message` بينما الجدول فيه `body`، فيفشل الإرسال. ولا يملأ `email_sent_at` | تصحيح اسم العمود وملء التاريخ |
| B2 | خطأ | `work_email` يُولَّد من الاسم وهو `unique`: موظفان بنفس الاسم يُفشلان الإدراج | إضافة لاحقة رقمية عند التكرار |

## 3. جدول الربط: `types.ts` ← قاعدة البيانات

الرمز: ✅ موجود · 🔄 تحويل في طبقة البيانات بدون migration · ➕ يحتاج migration

### Employee ← `employees`

| الحقل | المصدر | الحالة |
|---|---|---|
| id | `id` | ✅ |
| firstName, lastName | `first_name`, `last_name` | ✅ |
| email | `work_email`، وإلا `personal_email`. حقل النموذج «Personal email» يُحفظ في `personal_email` مع فهرس فريد على `lower()` | ➕ فهرس |
| phone, location | `phone`, `location` | ➕ |
| title | `job_title` | ✅ |
| department | `department` (نص حر بالفرنسية حاليًا). الجديد يُحفظ بالمفاتيح الإنجليزية العشرة، والقديم يُحوَّل في الطبقة | 🔄 |
| managerId | `manager_id` ← `profiles.id` (المدير = حساب مستخدم) | 🔄 |
| startDate | `start_date` | ✅ |
| employmentType | `employment_type` | ➕ |
| status | محسوب من وجود ملف onboarding / offboarding وحالته | 🔄 |
| photo | `photo_path` + bucket خاص `employee-photos` بسياسات Storage | ➕ |
| hue | محسوب من `id` | 🔄 |

### AppUser ← `profiles`

| الحقل | المصدر | الحالة |
|---|---|---|
| id, role | `id`, `role` (`rh` ↔ `hr`) من الخادم فقط | 🔄 |
| employeeId | لا يوجد ربط. الأشخاص في «المسؤول / المنفّذ / الفاعل» يُبنَون من `profiles.full_name`، ولا يظهرون في دليل الموظفين | 🔄 |

### Task / TaskComment / TaskEvent ← `tasks`

| الحقل | المصدر | الحالة |
|---|---|---|
| id, title, description, employeeId, createdAt | نفس الأعمدة | ✅ (➕ `template_key` للترجمة) |
| caseId, caseType | `onboarding_id` / `offboarding_id`, `workflow` | ✅ |
| stage, priority | `stage`, `priority` | ➕ |
| team | `assigned_role` | 🔄 |
| assigneeId, dueDate | `assignee_id`, `due_date` | ✅ |
| status | `task_status` + قيمتان `pending_approval`, `rejected` | ➕ |
| requiresApproval, approverId, system | `requires_approval`, `approver_id`, `system_kind` | ➕ |
| comments[] | جدول `task_comments` | ➕ |
| history[] | جدول `task_events` | ➕ |

### OnboardingCase + ITRequirements ← `onboardings`

| الحقل | المصدر | الحالة |
|---|---|---|
| id, employeeId, createdAt, completedAt | موجودة | ✅ |
| managerId | `employees.manager_id` | 🔄 |
| hrId, itId | `hr_id`, `it_id` | ➕ |
| it.* (7 حقول) | `it_requirements jsonb` | ➕ |
| accountStatus | `account_status` | ➕ |

### Equipment ← `equipment`

| الحقل | المصدر | الحالة |
|---|---|---|
| id, name | `id`, `label` | ✅ |
| assetId | `asset_tag` فريد من sequence (`serial_number` هو رقم المصنّع) | ➕ |
| category | `category` (القديم يُستنتج من `type`) | ➕ |
| status | `en_stock`=available، `attribue`=assigned، `hors_service`=unavailable، + `reserved`, `maintenance`. أما `en_commande` القديمة فتُعرض unavailable | ➕ |
| assignedTo | `employee_id` | ✅ |
| reservedFor, condition, location, purchasedAt | أعمدة جديدة | ➕ |

### EquipmentRequest / PurchaseRequest ← `equipment_requests`

| الحقل | المصدر | الحالة |
|---|---|---|
| id, caseId, employeeId, createdAt | موجودة | ✅ |
| spec | `item` | ✅ |
| category, equipmentId, neededBy | أعمدة جديدة | ➕ |
| status (7 قيم) | عمود جديد `flow_status` (العمود القديم يبقى) | ➕ |
| purchase.* (11 حقلًا) | جدول `purchase_requests` | ➕ |
| history[] | جدول `equipment_request_events` | ➕ |

### OffboardingCase / AccessItem ← `offboardings`

| الحقل | المصدر | الحالة |
|---|---|---|
| id, employeeId, departureDate, createdAt | موجودة | ✅ |
| closureDate | `mail_closure_date` | ✅ |
| reason | `reason` (مفاتيح `DepartureReason`، والنص الفرنسي القديم يُعرض كما هو) | 🔄 |
| hrId, itId, managerId, step | أعمدة جديدة | ➕ |
| forwardingTo, autoReply, retentionDays | أعمدة جديدة | ➕ |
| remindersSentAt, managerApprovedAt, accountClosedAt, equipmentReturned, completedAt, notes | أعمدة جديدة | ➕ |
| access[] | جدول `offboarding_access_items` + القائمة الافتراضية (6 أنظمة) كبيانات مرجعية | ➕ |

### AppNotification, Activity, Settings, AppState

| الحقل | المصدر | الحالة |
|---|---|---|
| Notification.id, title, body, at, link | `id`, `title`, `body`, `created_at`, `link` (تُصحَّح الروابط القديمة `/onboardings/` → `/onboarding/`) | 🔄 |
| category, tone | `type` + عمود `data jsonb` (مفتاح ومتغيرات للترجمة FR/EN) | ➕ |
| readBy, roles | صف لكل مستلم: `recipient_id`, `read_at` | ✅ |
| Activity.id, at, actorId | `id`, `created_at`, `actor_id` (null = system) | ✅ |
| action, target, kind, link | `action` + `details jsonb` | 🔄 |
| رؤية السجل | الصفوف بلا `employee_id` (معدات، إعدادات) يراها admin فقط حاليًا، فيلزم تعديل `logs_read` | ➕ |
| theme, sidebarCollapsed, اللغة | تفضيلات جهاز، تبقى في المتصفح (ليست بيانات) | 🔄 |
| emailRetentionDays | `app_settings.mail_follow_days` | ✅ |
| reminderLeadDays, requireManagerApprovalForClosure | أعمدة جديدة في `app_settings` | ➕ |
| notificationPrefs | `profiles.notification_prefs jsonb` | ➕ |
| purchaseApprovalThreshold | معرّف في الأنواع وغير مستعمل في أي شاشة: لا أنشئه | — |
| AppState (version, currentUserId, ...) | snapshot تُبنى من الاستعلامات حسب RLS | 🔄 |

## 4. جدول الربط: أفعال الـ store ← الخادم

كل RPC جديدة: `security definer`، تتحقق من الدور داخلها، ذرّية، وتكتب السجل والإشعارات.

| الفعل | التنفيذ | من يُسمح له |
|---|---|---|
| تسجيل الدخول / الخروج | `supabase.auth` | حسابات موجودة فقط |
| signInAs, switchRole, resetDemo | تُحذف | — |
| updateSettings | المظهر: محليًا. التفضيلات: update على `profiles`. السياسة: RPC `update_policy` | الكل لنفسه · السياسة admin |
| setUserRole | RPC `set_user_role` (تمنع إزالة آخر admin) | admin |
| markRead, markUnread, markAllRead | update مباشر على `notifications.read_at` (RLS الحالية تكفي) | صاحب الإشعار |
| createOnboarding | RPC `create_onboarding`: موظف، ملف، 22 مهمة، طلبات المعدات، سجل، إشعارات، رفض البريد المكرر | hr, admin |
| updateEmployee | RPC `update_employee` | hr, admin |
| createAccounts | RPC `create_accounts` | it, admin |
| setTaskStatus | RPC `set_task_status` (مهام النظام مرفوضة) | فريق المهمة، المنفّذ، admin |
| decideTask | RPC `decide_task` (الرفض يحتاج سببًا) | مدير الملف، admin |
| reassignTask, addComment | RPC `reassign_task`, `add_task_comment` | فريق المهمة، المنفّذ، admin (التعليق: من يرى المهمة) |
| reserveEquipment, assignEquipment, markUnavailable, retryRequest | RPC بنفس الأسماء مع قفل الصف (لا حجز مزدوج) | it, admin |
| createPurchaseRequest, receivePurchase | RPC | it, admin |
| decidePurchase | RPC `decide_purchase` | مدير الملف، admin |
| addEquipment, setEquipmentStatus | RPC | it, admin |
| createDeparture | RPC `create_departure` | hr, admin |
| setAccessDecision, completeAccessReview | RPC | it, admin |
| saveEmailFollowup | RPC | it, مدير الملف، admin |
| sendRemindersNow | RPC | it, admin |
| approveClosure | RPC | مدير الملف، admin |
| confirmEquipmentReturned | RPC | it, admin |
| closeAccount | RPC `close_account`: الخادم يعيد فحص كل الموانع | it, admin |
| التذكيرات والمهام المتأخرة | دالة `run_automations()` بـ `pg_cron` (بدل `process_clock`)، ثم `/api/emails` للإرسال | النظام |

القراءة: استعلامات `supabase-js` تحت RLS، تُحوَّل إلى شكل `AppState` المرجعي. بذلك تبقى المكونات شبه منسوخة كما هي، ويصبح كل فعل `async` مع إعادة جلب بعده. حدّ هذا الاختيار: يُحمّل كل ما يحق للمستخدم رؤيته، وهو مناسب لعشرات أو مئات الموظفين، وليس لآلاف.

## 5. التغييرات المقترحة على قاعدة البيانات (لا تُنفَّذ قبل موافقتك)

| Migration | المحتوى |
|---|---|
| M1 أمان | S1, S2, S3, B2 |
| M2 قيم enum | حالات جديدة للمهام والمعدات (ملف منفصل لأن Postgres يتطلب ذلك) |
| M3 أعمدة وجداول | كل ما عليه ➕ أعلاه، مع RLS لكل جدول جديد، و bucket الصور |
| M4 onboarding والمعدات | RPCs، قوالب الـ 22 مهمة، استبدال triggers القديمة |
| M5 offboarding والأتمتة | RPCs، بنود الصلاحيات، `run_automations()`، `pg_cron` |
| M6 إعدادات وسجل | `set_user_role`, `update_policy`، سياسة `logs_read`، تجميع توفر المعدات للمدير |

البيانات القديمة لا تُعدَّل: الأعمدة الجديدة تقبل null، والملفات القديمة تُعرض كملفات «legacy» بلا مراحل. أي backfill يحتاج موافقة منفصلة. بعد كل migration تُولَّد `types/database.ts`.

## 6. مكان الواجهة

داخل هذا الـ repo، بـ Next.js (حسب §2 من PROMPT.md).

```
app/(auth)/signin/            شاشة الدخول
app/(app)/layout.tsx          فحص الجلسة على الخادم + AppShell
app/(app)/page.tsx            overview (يستبدل صفحة الاختبار الحالية)
app/(app)/onboarding/ ...     بقية المسارات بنفس العناوين
components/  features/        منسوخة من المرجع
lib/data/                     store (استعلامات + RPC) + mappers
lib/domain/                   types, workflow, selectors, utils
lib/i18n/                     قواميس بمفاتيح (بدون dom.ts)
app/globals.css  public/      من المرجع
```

- `react-router-dom` يُستبدل بـ `next/link` و `next/navigation`.
- Tailwind 4 عبر `@tailwindcss/postcss` (بدل إضافة Vite).
- إضافات: `tailwindcss`, `framer-motion`, `lucide-react`, `recharts` بإصدارات المرجع، و `vitest` للاختبارات.
- التقارير: تُحذف مصفوفة `HISTORY` التوضيحية وتُحسب من البيانات الحقيقية مع حالات فارغة.

## 7. المراحل

| # | المرحلة | تنتهي عندما |
|---|---|---|
| 0 | بيئة اختبار + M1 | S1–S3 مرفوضة باختبارات |
| 1 | الأساس والهيكل (design system, shell, i18n, theme) | يطابق الصور على 1440×900 و 375×812 |
| 2 | تسجيل الدخول والجلسات | الأدوار الأربعة تدخل، والجلسة المنتهية تُعالج |
| 3 | شاشات القراءة (M2, M3) | كل المسارات تعرض بيانات حقيقية مع skeleton وخطأ وحالة فارغة |
| 4 | Onboarding والمهام (M4) | المسار كامل E2E |
| 5 | المعدات والشراء (M4) | الحالتان A و B |
| 6 | Offboarding والأتمتة (M5) | من الإعلان إلى الإغلاق |
| 7 | الإشعارات، السجل، التقارير، الإعدادات (M6) | + typecheck, lint, tests, build |

بعد كل مرحلة: تشغيل التطبيق، لقطات ومقارنة، وتقرير «يعمل / يختلف / لم يُتحقق منه». لا commit إلا بطلبك.

## 8. قرارات تحتاج منك

| # | السؤال | توصيتي |
|---|---|---|
| Q1 | أي workflow نعتمد؟ | المرجعي، بـ migrations إضافية (القسم 1) |
| Q2 | هل يوجد مشروع Supabase بعيد فيه بيانات حقيقية؟ | أتعامل معه كأنه حقيقي: لا لمس للبيانات |
| Q3 | بيئة الاختبار؟ | Docker Desktop + Supabase محلي. البديل: مشروع Supabase منفصل للاختبار |
| Q4 | الموافقة على الإصلاحات الأمنية M1؟ | نعم، أولًا |
| Q5 | المدير يعلن مغادرة (مسموح في RLS، ممنوع في المرجع)، و RH ينشئ طلب معدات | تطبيق مصفوفة المرجع (تضييق الصلاحيات) |
| Q6 | المرجع يُظهر كل الموظفين للمدير، و RLS تحصره في فريقه | إبقاء RLS (الأكثر أمانًا). دليل المدير يعرض فريقه فقط، وتوفر المعدات يظهر كأرقام مجمّعة |
| Q7 | أقسام البيانات القديمة (`Tech`, `Ventes`) | `Tech`→Engineering، `Ventes`→Sales، تحويل في العرض فقط |
| Q8 | «Users & roles»: المرجع يختار شخصًا لكل دور، وهو منطق demo | قائمة المستخدمين الحقيقيين مع اختيار الدور لكل منهم (بنفس التصميم) |
| Q9 | زر «ساعة العرض» ⏩ في الـ backend | حذفه من الواجهة (غير موجود في المرجع) |
