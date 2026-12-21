export type Locale = 'en' | 'fa';

const FA_MESSAGES: Record<string, string> = {
  'A record with this code already exists': 'رکوردی با این کد از قبل وجود دارد',
  'A standard with this code and version already exists': 'استانداردی با این کد و نسخه از قبل وجود دارد',
  'A requirement with this code already exists on the standard': 'الزامی با این کد روی این استاندارد از قبل وجود دارد',
  'A control with this code already exists on the standard': 'کنترلی با این کد روی این استاندارد از قبل وجود دارد',
  'Session expired': 'نشست منقضی شده است',
  'Unexpected server error': 'خطای غیرمنتظره سرور',
  'Request failed': 'درخواست ناموفق بود',
  'Authentication required': 'ورود لازم است',
  'Invalid token': 'توکن نامعتبر است',
  'Token subject missing': 'موضوع توکن موجود نیست',
  'User is not provisioned': 'کاربر در سامانه ثبت نشده است',
  'You do not have permission to perform this action': 'برای این کار مجوز ندارید',
  'Audit not found': 'ممیزی پیدا نشد',
  'Audit request not found': 'درخواست ممیزی پیدا نشد',
  'Finding not found': 'یافته پیدا نشد',
  'Remediation not found': 'اقدام اصلاحی پیدا نشد',
  'Document not found': 'سند پیدا نشد',
  'Version not found': 'نسخه پیدا نشد',
  'Evidence not found': 'شواهد پیدا نشد',
  'Control not found': 'کنترل پیدا نشد',
  'Standard not found': 'استاندارد پیدا نشد',
  'User not found': 'کاربر پیدا نشد',
  'File failed malware scanning': 'فایل در بررسی بدافزار رد شد',
  'Only draft or rejected evidence can be edited': 'فقط شواهد پیش‌نویس یا ردشده قابل ویرایش است',
  'Evidence is not under review': 'این شواهد در حال بررسی نیست',
  'A rejection comment is required': 'توضیح رد الزامی است',
  'File name is not allowed': 'نام فایل مجاز نیست',
  'Role not found': 'نقش پیدا نشد',
  'Expected an array of UUIDs': 'فهرست شناسه‌ها معتبر نیست',
  'Duplicate references': 'شناسه‌های تکراری مجاز نیستند',
  'Referenced record not found': 'رکورد مرتبط پیدا نشد',
  'File is required': 'انتخاب فایل الزامی است',
  'File too large': 'حجم فایل بیش از حد مجاز است',
  'Invalid version number': 'شماره نسخه معتبر نیست',
  'Expected YYYY-MM-DD': 'تاریخ را به شکل YYYY-MM-DD وارد کنید',
  'Invalid calendar date': 'تاریخ معتبر نیست',
  'Invalid evidence date': 'تاریخ شواهد معتبر نیست',
  'Invalid evidence validity range': 'بازه اعتبار شواهد معتبر نیست',
  'Invalid activity date range': 'بازه زمانی فعالیت معتبر نیست',
  'Document changed. Reload and retry.': 'سند تغییر کرده است. صفحه را تازه کنید و دوباره تلاش کنید.',
  'Evidence status changed. Reload and retry.': 'وضعیت شواهد تغییر کرده است. صفحه را تازه کنید و دوباره تلاش کنید.',
  'File is empty': 'فایل خالی است',
  'File type is not supported': 'نوع فایل پشتیبانی نمی‌شود',
  'File extension does not match the declared type': 'پسوند فایل با نوع اعلام‌شده هم‌خوان نیست',
  'Only draft evidence can be submitted': 'فقط شواهد پیش‌نویس قابل ارسال است',
  'Map the evidence to at least one control before submitting': 'پیش از ارسال، شواهد را حداقل به یک کنترل نگاشت کنید',
  'Attach at least one document before submitting': 'پیش از ارسال، حداقل یک سند پیوست کنید',
  'Document is not ready for review': 'سند برای بررسی آماده نیست',
  'Document version changed. Reload and retry.': 'نسخه سند تغییر کرده است. صفحه را تازه کنید و دوباره تلاش کنید.',
  'No submission revision is available for export': 'نسخه ارسالی برای خروجی موجود نیست',
  'Submission revision missing. Reconcile before review.': 'نسخه ارسال موجود نیست. پیش از بررسی آن را تطبیق دهید.',
  'Only an unverified submission can be reconciled': 'فقط ارسال تأییدنشده قابل تطبیق است',
  'A reconciliation note is required': 'یادداشت تطبیق الزامی است',
  'Audit evidence requested': 'شواهد ممیزی درخواست شد',
  'Evidence ready for review': 'شواهد آماده بررسی است',
  'Evidence approved': 'شواهد تأیید شد',
  'Evidence rejected': 'شواهد رد شد',
  'Reviewers cannot approve their own submissions': 'بازبین نمی‌تواند ارسال خودش را تأیید کند',
  'Idempotency key reused with a different body': 'کلید تکرار با بدنه متفاوت دوباره استفاده شد',
  'Unit not found': 'واحد سازمانی پیدا نشد',
  'Classification not found': 'طبقه‌بندی پیدا نشد',
  'Event not found': 'رویداد پیدا نشد',
  'Unit code and name are required': 'کد و نام واحد الزامی است',
  'A unit cannot be its own parent': 'واحد نمی‌تواند والد خودش باشد',
  'A unit cannot move under one of its descendants': 'واحد نمی‌تواند زیرمجموعه خودش قرار گیرد',
  'A delegation reason is required': 'دلیل تفویض الزامی است',
  'Delegation dates are invalid': 'تاریخ‌های تفویض معتبر نیست',
  'A substitute reason is required': 'دلیل جانشین الزامی است',
  'A substitute must be a different person': 'جانشین باید فرد دیگری باشد',
  'Substitute dates are invalid': 'تاریخ‌های جانشینی معتبر نیست',
  'A response note is required': 'یادداشت پاسخ الزامی است',
  'Create a response before submitting': 'پیش از ارسال یک پاسخ ایجاد کنید',
  'Attach at least one evidence item before submitting': 'پیش از ارسال حداقل یک شواهد پیوست کنید',
  'A return reason is required': 'دلیل بازگشت الزامی است',
  'An extension reason is required': 'دلیل تمدید الزامی است',
  'This request is closed': 'این درخواست بسته است',
  'No submitted response is waiting for review': 'پاسخ ارسال‌شده‌ای برای بررسی نیست',
  'Internal notes require audit update': 'یادداشت داخلی نیازمند مجوز به‌روزرسانی ممیزی است',
  'SLA policy not found': 'سیاست مهلت پیدا نشد',
  'Quality rubric not found': 'معیار کیفیت پیدا نشد',
  'An override reason is required': 'دلیل جایگزینی الزامی است',
  'Report snapshot not found': 'نسخه گزارش پیدا نشد',
  'Request response submitted': 'پاسخ درخواست ارسال شد',
  'Request overdue': 'درخواست از موعد گذشته است',
  'Request due soon': 'موعد درخواست نزدیک است',
  'Extension not found': 'تمدید پیدا نشد',
  'Policy name and hours are required': 'نام سیاست و ساعت الزامی است',
  'Common control not found': 'کنترل مشترک پیدا نشد',
  'Common control code and title are required': 'کد و عنوان کنترل مشترک الزامی است',
  'A common control with this code already exists': 'کنترل مشترکی با این کد از قبل وجود دارد',
  'A mapping rationale is required': 'دلیل نگاشت الزامی است',
  'Mapping strength is invalid': 'قدرت نگاشت معتبر نیست',
  'Source mapping not found': 'نگاشت مبدأ پیدا نشد',
  'Circular mapping inference is not allowed': 'استنتاج حلقوی نگاشت مجاز نیست',
  'Mapping not found': 'نگاشت پیدا نشد',
  'Only a draft mapping can be approved': 'فقط نگاشت پیش‌نویس قابل تأیید است',
  'An applicability rationale is required': 'دلیل قابلیت اعمال الزامی است',
  'A framework fixture or payload is required': 'چارچوب نمونه یا محتوا الزامی است',
  'Framework import not found': 'ورود چارچوب پیدا نشد',
  'Import is not ready for approval': 'ورود برای تأیید آماده نیست',
  'Import must be approved before activation': 'ورود باید پیش از فعال‌سازی تأیید شود',
  'Framework import requires code, version, name and provenance': 'ورود چارچوب به کد، نسخه، نام و منشأ نیاز دارد',
  'Framework import requires at least one requirement': 'ورود چارچوب حداقل به یک الزام نیاز دارد',
  'Framework provenance must identify authorized or synthetic source material': 'منشأ چارچوب باید منبع مجاز یا مصنوعی را مشخص کند',
  'Unknown adapter': 'مبدل ناشناخته است',
  'Connector name is required': 'نام اتصال‌دهنده الزامی است',
  'Connector not found': 'اتصال‌دهنده پیدا نشد',
  'Connector is disabled': 'اتصال‌دهنده غیرفعال است',
  'Connector is disconnected': 'اتصال‌دهنده قطع شده است',
  'A credential reference is required': 'مرجع اعتبارنامه الزامی است',
  'At least one permitted destination is required': 'حداقل یک مقصد مجاز الزامی است',
  'Only fixture or HTTPS destinations are allowed': 'فقط مقصد نمونه یا HTTPS مجاز است',
  'Interval hours must be a positive integer': 'فاصله ساعت باید عدد صحیح مثبت باشد',
  'Collector name and fingerprint are required': 'نام و اثرانگشت جمع‌آورنده الزامی است',
  'Collector not found': 'جمع‌آورنده پیدا نشد',
  'Collection run not found': 'اجرای جمع‌آوری پیدا نشد',
  'Evaluator is not allowlisted': 'ارزیاب در فهرست مجاز نیست',
  'Rule code and title are required': 'کد و عنوان قاعده الزامی است',
  'Control test rule not found': 'قاعده آزمون کنترل پیدا نشد',
  'An exception rationale is required': 'دلیل استثنا الزامی است',
  'Monitoring engagement required': 'ممیزی پایش مستمر لازم است',
  'Risk not found': 'ریسک پیدا نشد',
  'Risk code and title are required': 'کد و عنوان ریسک الزامی است',
  'Assessment justification is required': 'توجیه ارزیابی الزامی است',
  'Assessment kind is invalid': 'نوع ارزیابی معتبر نیست',
  'Likelihood and impact must be integers from 1 to 5': 'احتمال و اثر باید عدد صحیح از ۱ تا ۵ باشند',
  'Treatment strategy is invalid': 'راهبرد اقدام معتبر نیست',
  'Treatment plan is required': 'برنامه اقدام الزامی است',
  'Acceptance rationale is required': 'دلیل پذیرش الزامی است',
  'A residual assessment is required before acceptance': 'پیش از پذیرش ارزیابی باقی‌مانده لازم است',
  'Above-appetite acceptance requires compensating measures': 'پذیرش بالاتر از اشتها به اقدامات جبرانی نیاز دارد',
  'Acceptance must be time-limited': 'پذیرش باید زمان‌دار باشد',
  'Risk acceptance expired': 'پذیرش ریسک منقضی شد',
  'Workflow code and name are required': 'کد و نام گردش‌کار الزامی است',
  'Workflow definition not found': 'تعریف گردش‌کار پیدا نشد',
  'Workflow revision not found': 'بازنگری گردش‌کار پیدا نشد',
  'No published revision is available': 'بازنگری منتشرشده‌ای موجود نیست',
  'Workflow instance not found': 'نمونه گردش‌کار پیدا نشد',
  'Workflow task not found': 'وظیفه گردش‌کار پیدا نشد',
  'Parallel approval cannot complete twice': 'تأیید موازی نمی‌تواند دو بار کامل شود',
  'Universe code and name are required': 'کد و نام جهان ممیزی الزامی است',
  'Plan year and capacity are required': 'سال و ظرفیت برنامه الزامی است',
  'Annual plan not found': 'برنامه سالانه پیدا نشد',
  'Population and seed are required': 'جامعه و seed الزامی است',
  'Eligible reviewers are required': 'بازبینان واجد شرایط الزامی هستند',
  'Work interval not found': 'بازه کار پیدا نشد',
  'Closing a finding needs validation evidence': 'بستن یافته به شواهد اعتبارسنجی نیاز دارد',
  'Finding closure needs an independent reviewer': 'بستن یافته به بازبین مستقل نیاز دارد',
  'Validation evidence must be approved': 'شواهد اعتبارسنجی باید تأیید شده باشد',
};

export const FORMULA_EN =
  'covered controls / applicable active controls. A control is covered when it has at least one approved evidence item that is still in date.';
export const FORMULA_FA =
  'کنترل‌های پوشش‌داده‌شده تقسیم بر کنترل‌های فعال قابل‌اعمال. یک کنترل وقتی پوشش داده می‌شود که حداقل یک شواهد تأییدشده و هنوز معتبر داشته باشد.';

export function parseLocale(header?: string | string[]): Locale {
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) return 'en';
  const value = raw.toLowerCase();
  if (value.includes('fa') || value.includes('persian')) return 'fa';
  return 'en';
}

export function localeFromRequest(req: { headers?: Record<string, string | string[] | undefined>; locale?: Locale }): Locale {
  if (req.locale) return req.locale;
  const headers = req.headers ?? {};
  return parseLocale(headers['x-language'] ?? headers['accept-language']);
}

export function translateMessage(message: string | string[], locale: Locale): string | string[] {
  if (locale === 'en') return message;
  if (Array.isArray(message)) return message.map((item) => translateOne(item, locale));
  return translateOne(message, locale);
}

function translateOne(message: string, locale: Locale): string {
  if (locale === 'en') return message;
  if (FA_MESSAGES[message]) return FA_MESSAGES[message];
  const unique = message.match(/^A record with this (.+) already exists$/);
  if (unique) return `رکوردی با این ${unique[1]} از قبل وجود دارد`;
  const size = message.match(/^File exceeds the (\d+) byte limit$/);
  if (size) return `حجم فایل از سقف ${size[1]} بایت بیشتر است`;
  const move = message.match(/^Evidence cannot move from (.+) to (.+)$/);
  if (move) return `شواهد نمی‌تواند از ${move[1]} به ${move[2]} برود`;
  return message;
}

export function translateFormula(locale: Locale): string {
  return locale === 'fa' ? FORMULA_FA : FORMULA_EN;
}

export function translateNotificationTitle(title: string, locale: Locale): string {
  return locale === 'fa' ? (FA_MESSAGES[title] ?? title) : title;
}
