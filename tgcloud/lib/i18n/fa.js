// tgcloud/lib/i18n/fa.js — Persian (Farsi) message catalog (spec §13).
//
// Flat dot-namespaced key → string map in exact key/placeholder parity with
// en.js and ru.js (enforced by scripts/i18n-parity.mjs). Native Persian copy;
// RTL layout is applied by the surfaces via dir('fa') === 'rtl'.

const fa = {
  // --- common ---------------------------------------------------------------
  'common.yes': 'بله',
  'common.no': 'خیر',
  'common.back': '→ بازگشت',
  'common.menu': 'منو',
  'common.mainMenu': 'منوی اصلی',
  'common.cancel': 'لغو',
  'common.confirm': 'تأیید',
  'common.openPost': 'مشاهده پست',
  'common.next': 'بعدی',
  'common.delete': 'حذف',
  'common.save': 'ذخیره',

  // --- errors ---------------------------------------------------------------
  'errors.generic': 'خطایی رخ داد. لطفاً دوباره تلاش کنید.',
  'errors.flood':
    'درخواست‌های بیش از حد. لطفاً کمی صبر کنید و دوباره تلاش کنید.',
  'errors.notYourGiveaway': 'این قرعه‌کشی متعلق به شما نیست.',
  'errors.slowDown':
    'لطفاً کمی آهسته‌تر و بعداً دوباره تلاش کنید.',
  'errors.notFound': 'قرعه‌کشی پیدا نشد.',
  'errors.notAdmin':
    'این عملیات فقط برای مدیران در دسترس است.',
  'errors.alreadyJoined': 'شما قبلاً در این قرعه‌کشی شرکت کرده‌اید.',
  'join.participantNotice': 'شما یکی از شرکت‌کنندگان قرعه‌کشی #{id} هستید.',
  'errors.finished': 'این قرعه‌کشی به پایان رسیده است.',
  'errors.friendsOnly':
    'این قرعه‌کشی فقط برای دوستان دعوت‌شده است.',
  'errors.notEligible':
    'هنوز شرایط شرکت را برآورده نکرده‌اید.',
  'errors.captchaLocked': 'تلاش‌های کپچا تمام شد. ۱۰ دقیقه دیگر دوباره تلاش کنید.',
  'errors.duplicateEntry': 'این دستگاه یا شبکه قبلاً در این قرعه‌کشی شرکت کرده است.',
  'errors.unauthorized': 'لطفاً این مینی‌اپ را دوباره از تلگرام باز کنید.',
  'errors.invalidInput':
    'ورودی معتبر نیست. لطفاً دوباره تلاش کنید.',
  'errors.botLostAdmin':
    'ربات در «{channel}» ادمین نیست — دوباره اضافه کنید تا ادامه یابد.',
  'errors.botLostAdminCancel':
    'قرعه‌کشی #{id} لغو شد چون ربات دوباره به «{channel}» اضافه نشد.',
  'post.cancelled': 'این قرعه‌کشی لغو شد.',
  'trackers.empty': 'هنوز کسی از طریق دعوت وارد نشده است.',
  'trackers.total': 'شرکت‌کنندگان معرفی‌شده: {n}',
  'trackers.referrers': 'معرف‌های یکتا: {n}',
  'trackers.row': '{name} · {n} شرکت‌کننده دعوت‌شده',

  // --- main menu (§3) -------------------------------------------------------
  'menu.title': 'منوی اصلی',
  'menu.createGame': 'ساخت بازی',
  'menu.comingSoon': 'به‌زودی',
  'menu.giveaways': 'قرعه‌کشی‌ها',
  'menu.activeGiveaways': 'قرعه‌کشی‌های فعال',
  'menu.profile': 'پروفایل',
  'menu.referrals': 'معرفی دوستان',
  'menu.commands': 'دستورها',
  'menu.news': 'اخبار',
  'menu.support': 'پشتیبانی',
  'menu.language': 'زبان',

  // --- giveaways hub (§4.1; §8.1) -------------------------------------------
  'hub.title': 'قرعه‌کشی‌های کانال',
  'hub.description': 'شما جایزه و شرایط را تعیین می‌کنید، بقیه کار با ربات است',
  'hub.blockquote':
    'در کانال شما پست می‌کند،\nهمه کسانی را که دکمه را می‌زنند بررسی می‌کند و به آن‌ها توکن می‌دهد،\nدر زمان تعیین‌شده برنده‌ها را انتخاب می‌کند و نتایج را منتشر می‌کند.',
  'hub.createGiveaway': 'ساخت قرعه‌کشی',
  'hub.myGiveaways': 'قرعه‌کشی‌های من',

  // --- wizard step 1: channel or chat (§8.2) --------------------------------
  'wiz.stepLabel': '{n}/{total} - {title}',
  'wiz.step1.title': 'کانال یا گروه',
  'wiz.step1.prompt':
    'یک پست فورواردشده از کانال/گروه، لینک، @username یا شناسه عددی ارسال کنید. ربات باید در آنجا مدیر باشد.',
  'wiz.step1.prevChannels': 'کانال‌ها و گروه‌های متصل شما',
  'wiz.step1.addChannel': '+ افزودن ربات به کانال',
  'wiz.step1.addChat': '+ افزودن ربات به گروه',
  'wiz.step1.refresh': 'تازه‌سازی',
  'wiz.step1.cancel': 'لغو',
  'wiz.step1.errRef':
    'شناسه کانال یا گروه معتبر نیست. یک پست فورواردشده، لینک، @username یا شناسه -100… ارسال کنید.',
  'wiz.step1.errNotAdmin':
    'ربات در آن کانال یا گروه مدیر نیست. ربات را مدیر کنید و دوباره تلاش کنید.',
  'wiz.step1.errCannotPost':
    'ربات آنجا مدیر است اما اجازه ارسال پست ندارد. اجازه پست بدهید و دوباره تلاش کنید.',
  'wiz.step1.errCannotSend':
    'ربات آنجا مدیر است اما اجازه ارسال پیام ندارد. اجازه ارسال بدهید و دوباره تلاش کنید.',
  'wiz.step1.errUnverifiable':
    'ربات نتوانست دسترسی مدیر بودن خود را آنجا بررسی کند. ربات را مدیر کنید و دوباره تلاش کنید.',
  'wiz.step1.errInviteLink':
    'لینک‌های دعوت توسط Bot API قابل بررسی نیستند. یک پست از کانال فوروارد کنید یا @username یا شناسه -100… بفرستید.',

  // --- wizard step 2: subscriptions ------------------------------------------
  'wiz.step2.title': 'اشتراک‌ها',
  'wiz.step2.prompt':
    'تا ۱۰ کانال یا گروه الزامی را یکی‌یکی اضافه کنید. برای افزودن بیشتر از یکی، کانال بعدی را بفرستید.',
  'wiz.step2.remove': 'حذف «{name}»',
  'wiz.step2.add': 'افزودن «{name}»',
  'wiz.step2.noRequired': 'بدون کانال الزامی',
  'wiz.step2.next': 'بعدی',
  'wiz.step2.maxReached':
    'حداکثر می‌توانید ۱۰ کانال یا گروه الزامی اضافه کنید.',
  'wiz.step2.duplicate':
    'این کانال یا گروه از قبل در فهرست است.',
  'wiz.step2.errRef': 'شناسه کانال یا گروه معتبر نیست.',

  // --- wizard step 3: giveaway post -----------------------------------------
  'wiz.step3.title': 'پست قرعه‌کشی',
  'wiz.step3.prompt':
    'پست آماده قرعه‌کشی را (متن و/یا رسانه) ارسال کنید. قالب‌بندی حفظ می‌شود.',
  'wiz.step3.errEmpty': 'پستی با متن یا رسانه ارسال کنید.',
  'wiz.step3.errMedia':
    'نوع رسانه پشتیبانی نمی‌شود. متن، عکس یا ویدیو با کپشن ارسال کنید.',

  // --- wizard step 4: winners ------------------------------------------------
  'wiz.step4.title': 'برندگان',
  'wiz.step4.prompt':
    'چند نفر برنده می‌شوند؟\nیک دکمه را بزنید یا عددی از ۱ تا ۱۰۰۰ بفرستید.',
  'wiz.step4.errWinners': 'یک عدد صحیح از ۱ تا ۱۰۰۰ ارسال کنید.',

  // --- wizard step 5: start --------------------------------------------------
  'wiz.step5.title': 'شروع',
  'wiz.step5.prompt': 'پست چه زمانی به کانال برود: بلافاصله بعد از اجرا یا در زمان مشخص؟',
  'wiz.step5.rightAway': '🚀 همین حالا',
  'wiz.step5.schedule': '🗓 زمان‌بندی',
  'wiz.step5.timezoneNeeded':
    'ابتدا بگویید ساعت شما چند است.',
  'wiz.step5.scheduleTitle': '🗓 زمان انتشار',
  'wiz.step5.schedulePrompt': 'یک گزینه را انتخاب کنید یا تاریخ و ساعت را بفرستید.',
  'wiz.step5.scheduleHint':
    'ربات این‌ها را می‌فهمد: 18:00 · 25.09 18:00 · فردا 18:00 · 2 ساعت دیگر',
  'wiz.step5.in1Hour': 'تا ۱ ساعت',
  'wiz.step5.in3Hours': 'تا ۳ ساعت',
  'wiz.step5.tomorrow12': 'فردا ساعت ۱۲:۰۰',
  'wiz.step5.tomorrow18': 'فردا ساعت ۱۸:۰۰',

  // --- wizard step 6: join button text & colour ------------------------------
  'wiz.step6.title': 'دکمه عضویت',
  'wiz.step6a.title': 'دکمه',
  'wiz.step6a.prompt':
    'دکمه زیر پست چه متنی داشته باشد؟\nیک گزینه را انتخاب کنید یا متن خود را بفرستید، حداکثر ۴۰ نویسه.',
  'wiz.step6a.note': 'ربات تعداد شرکت‌کنندگان را به دکمه اضافه می‌کند و آن را به‌روز نگه می‌دارد.',
  'wiz.step6.presetJoin': 'عضویت',
  'wiz.step6.presetClaim': 'دریافت',
  'wiz.step6.presetGimme': 'به من بده',
  'wiz.step6.presetGetIt': 'بگیرش',
  'wiz.step6.presetClaimGift': 'دریافت هدیه',
  'wiz.step6.presetTakePart': 'شرکت کن',
  'wiz.step6.customText': '✏️ متن دلخواه',
  'wiz.step6.customPrompt': 'متن دکمه را بفرستید، حداکثر ۴۰ نویسه.',
  'wiz.step6.errJoinEmpty': 'متن دکمه نمی‌تواند خالی باشد.',
  'wiz.step6.errJoinTooLong':
    'متن دکمه باید ۴۰ نویسه یا کمتر باشد.',
  'wiz.step6b.title': '🎨 رنگ دکمه',
  'wiz.step6b.prompt': 'تلگرام کل دکمه زیر پست را رنگ می‌کند.',
  'wiz.step6.colorGreen': 'سبز',
  'wiz.step6.colorBlue': 'آبی',
  'wiz.step6.colorRed': 'قرمز',
  'wiz.step6.colorDefault': 'پیش‌فرض',

  // --- wizard step 7: results ending -----------------------------------------
  'wiz.step7.title': 'نتایج',
  'wiz.step7.prompt':
    'نتایج چه زمانی اعلام شود:\nدر زمان مشخص یا وقتی افراد کافی شرکت کرده باشند؟',
  'wiz.step7.byTime': '⏱ بر اساس زمان',
  'wiz.step7.byCount': '👥 بر اساس تعداد شرکت‌کنندگان',
  'wiz.step7a.title': '👥 چند شرکت‌کننده لازم است',
  'wiz.step7a.prompt': 'نتایج به‌محض رسیدن به این عدد اعلام می‌شود.',
  'wiz.step7a.fallback':
    'اگر به این عدد نرسد، نتایج همچنان در {when} اعلام می‌شود.',
  'wiz.step7b.title': '🏁 زمان نتایج',
  'wiz.step7b.prompt': 'یک گزینه را انتخاب کنید یا تاریخ و ساعت را بفرستید.',
  'wiz.step7b.hint':
    'ربات این‌ها را می‌فهمد: 30.09 18:00 · فردا 18:00 · 3 روز دیگر',
  'wiz.step7.preset1': 'تا ۱ روز',
  'wiz.step7.preset3': 'تا ۳ روز',
  'wiz.step7.preset7': 'تا ۷ روز',
  'wiz.step7.errDateFormat':
    'تاریخ را نتوانستم بخوانم. `30.09 18:00`، `فردا 18:00` یا `در 3 روز` را امتحان کنید.',
  'wiz.step7.errTimeFormat':
    'ساعت را به شکل `HH:MM` مثلاً `18:00` ارسال کنید.',
  'wiz.step7.errPast': 'زمانی در آینده انتخاب کنید.',
  'wiz.step7.errOverflow':
    'این تاریخ خارج از محدوده است. تاریخی نزدیک‌تر انتخاب کنید.',
  'wiz.step7c.title': 'نتایج در کانال',
  'wiz.step7c.prompt':
    'انتخاب کنید نتایج در کانال چگونه منتشر شود.',
  'wiz.step7c.separatePost': 'پست جداگانه',
  'wiz.step7c.replyToPost': 'پاسخ به پست',
  'wiz.step7c.editOriginal': 'ویرایش پست اصلی',

  // --- timezone setup (§6.3) -------------------------------------------------
  'wiz.tz.title': 'تنظیم منطقه زمانی',
  'wiz.tz.prompt':
    'الان ساعت شما چند است؟ این‌طور بفرستید: `14:30`',
  'wiz.tz.errFormat': 'ساعت محلی خود را به شکل `14:30` ارسال کنید.',

  // --- draft review & launch screen (§8.2) -----------------------------------
  'wiz.review.title': '📝 قرعه‌کشی #{id} · پیش‌نویس',
  'wiz.review.allSettings': 'همه تنظیمات',
  'wiz.review.off': 'خاموش ({n})',
  'wiz.review.seePost': '👁 مشاهده پست',
  'wiz.review.launch': '✅ اجرای قرعه‌کشی',
  'wiz.review.postAndButton': '📝 پست و دکمه',
  'wiz.review.entryFilters': '👥 فیلترهای ورود',
  'wiz.review.time': '🗓 زمان',
  'wiz.review.results': '🏆 نتایج',
  'wiz.review.dailyToken': 'توکن روزانه',
  'wiz.review.friendsOnly': 'فقط دوستان',
  'wiz.review.dailyTokenOn': '🎁 توکن روزانه: روشن',
  'wiz.review.dailyTokenOff': '🎁 توکن روزانه: خاموش',
  'wiz.review.friendsOnlyOn': '👥 فقط دوستان: روشن',
  'wiz.review.friendsOnlyOff': '👥 فقط دوستان: خاموش',
  'wiz.review.deleteDraft': '🗑 حذف پیش‌نویس',
  'wiz.review.menu': '🏠 منو',
  'wiz.review.previewText': 'پیش‌نمایش پست',
  'wiz.postEdit.note': 'پست یا دکمه زیر آن را ویرایش کنید.',
  'wiz.postEdit.editPost': '✏️ ویرایش پست',
  'wiz.postEdit.postButton': '🔘 دکمه پست',
  'wiz.cancelled': 'ساخت قرعه‌کشی لغو شد.',
  'wiz.deleted': 'پیش‌نویس حذف شد.',

  // --- review table labels (§4.1 A) ------------------------------------------
  'review.post': 'پست',
  'review.postHeading': '📝 پست',
  'review.resultsHeading': '🏆 نتایج',
  'review.postOwn': 'مال خودتان، {summary}',
  'review.channel': 'کانال',
  'review.picture': 'تصویر',
  'review.media': 'رسانه',
  'review.button': 'دکمه',
  'review.buttonColour': 'رنگ دکمه',
  'review.winners': 'برندگان',
  'review.start': 'شروع',
  'review.resultsTrigger': 'محرک نتایج',
  'review.resultsInChannel': 'نتایج در کانال',
  'review.entryFilters': 'فیلترهای ورود',
  'review.tokens': 'توکن‌ها',
  'review.status': 'وضعیت',
  'review.participants': 'شرکت‌کنندگان',
  'review.results': 'نتایج',
  'review.perFriend': 'برای هر دوست',
  'review.dailyToken': 'توکن روزانه',
  'review.friendsOnly': 'فقط دوستان',
  'review.subscription': 'اشتراک',
  'review.captcha': 'کپچا',
  'wiz.filters.condition': 'شرط',
  'wiz.filters.now': 'الان',
  'wiz.filters.subscription': '📌 اشتراک',
  'wiz.filters.humanCheck': '🧩 بررسی انسان',
  'wiz.filters.premiumOnly': '💎 فقط پرمیوم',
  'wiz.filters.level': '⭐ سطح',
  'wiz.filters.boosts': '⚡ تقویت',
  'wiz.filters.on': 'روشن',
  'wiz.filters.off': 'خاموش',
  'wiz.filters.any': 'هر سطحی',
  'wiz.filters.notNeeded': 'لازم نیست',
  'wiz.filters.none': 'هیچ',
  'wiz.filters.whatChecks': 'هر شرط چه چیزی را بررسی می‌کند',
  'wiz.filters.checkSubscription': 'اشتراک: شرکت‌کننده باید عضو کانال‌های الزامی باشد.',
  'wiz.filters.checkHuman': 'بررسی انسان: یک بررسی در صفحه ورود که ربات‌ها را جدا می‌کند.',
  'wiz.filters.checkPremium': 'پرمیوم: فقط حساب‌هایی که تلگرام پرمیوم دارند.',
  'wiz.filters.checkLevel': 'سطح: سطح تلگرام نشان می‌دهد حساب چقدر زنده است. پایین‌تر از حد، توکن داده نمی‌شود.',
  'wiz.filters.customAmount': '✏️ مقدار دلخواه',
  'wiz.filters.errAmount': 'یک عدد صحیح از ۱ تا ۱۰۰ بفرستید.',
  'wiz.boosts.title': '⚡ تقویت کانال',
  'wiz.boosts.prompt': 'شرکت‌کننده باید چند بار کانال «{channel}» را تقویت کند.',
  'wiz.boosts.notRequired': 'لازم نیست',
  'wiz.boosts.customPrompt': 'بفرستید شرکت‌کننده باید چند تقویت داشته باشد.',
  'wiz.level.title': '⭐ سطح حساب',
  'wiz.level.prompt': 'حساب‌های خالی و خریداری‌شده را کنار می‌گذارد. سطح تلگرام نشان می‌دهد حساب چقدر زنده است.',
  'wiz.level.note': 'پایین‌تر از حد؟ توکن نیست. حد بالاتر، ربات کمتر. آدم واقعی هم کمتر.',
  'wiz.level.dontCheck': 'بررسی نشود',
  'wiz.level.customPrompt': 'حداقل سطح حساب تلگرام را بفرستید.',
  'wiz.filters.checkBoosts': 'تقویت: شرکت‌کننده باید کانال را تقویت کند.',
  'wiz.filters.requiredChannels': '📌 کانال‌های الزامی',
  'wiz.filters.captchaOn': '🧩 کپچا: روشن',
  'wiz.filters.captchaOff': '🧩 کپچا: خاموش',
  'wiz.filters.premiumYes': '💎 پرمیوم: بله',
  'wiz.filters.premiumNo': '💎 پرمیوم: خیر',
  'wiz.filters.accountLevel': '⭐ سطح حساب',
  'wiz.filters.boostsButton': '⚡ تقویت',
  'wiz.filters.back': '← به قرعه‌کشی',
  'review.on': 'روشن',
  'review.offLabel': 'خاموش',
  'review.settings': 'تنظیم',
  'review.value': 'مقدار',
  'review.withMedia': 'با رسانه',
  'review.textOnly': 'فقط متن',
  'review.photo': 'عکس',
  'review.video': 'ویدیو',
  'review.gif': 'گیف',
  'review.document': 'فایل',
  'review.separatePost': 'پست جداگانه',
  'review.replyToPost': 'پاسخ به پست',
  'review.editOriginal': 'ویرایش پست اصلی',
  'review.byTime': 'بر اساس زمان',
  'review.byCount': 'بر اساس تعداد شرکت‌کنندگان',
  'review.targetCount': 'تعداد هدف',
  'review.fallbackNote': 'قرعه‌کشی جایگزین پس از ۶ ماه',
  'review.tokenPerFriend': '+۱ توکن',
  'review.tokenFriend5': 'دوست پنجم +۲ بیشتر',
  'review.tokenFriend10': 'دوست دهم +۵ بیشتر',
  'review.tokenDailyNote': 'بازدید روزانه',
  'review.joinButton': 'دکمه عضویت',
  'review.characters.one': '{n} نویسه',
  'review.characters.few': '{n} نویسه',
  'review.characters.many': '{n} نویسه',
  'review.characters.other': '{n} نویسه',

  // --- launch confirmation & posted notification -----------------------------
  'launch.confirm':
    'قرعه‌کشی #{id} همین حالا اجرا شود؟ پست بلافاصله در «{channel}» منتشر می‌شود.',
  'launch.confirmScheduled':
    'قرعه‌کشی #{id} همین حالا اجرا شود؟ پست در «{channel}» در {time} منتشر می‌شود.',
  'launch.yes': 'بله، اجرا کن',
  'launch.no': 'خیر',
  'launch.posted': 'قرعه‌کشی #{id} در «{channel}» منتشر شد.',
  'launch.cancelled': 'اجرا لغو شد.',

  // --- active giveaway management card (§4.1; §8.4) --------------------------
  'manage.title': 'قرعه‌کشی #{id}',
  'manage.status': 'وضعیت',
  'manage.statusRunning': 'در حال اجرا',
  'manage.statusScheduled': 'زمان‌بندی‌شده',
  'manage.statusFinished': 'پایان‌یافته',
  'manage.statusCancelled': 'لغوشده',
  'manage.statusDraft': 'پیش‌نویس',
  'manage.statusVerifying': 'در حال بررسی',
  'manage.channel': 'کانال',
  'manage.participants': 'شرکت‌کنندگان',
  'manage.participantsSummary': '{n} · توکن‌ها: {tokens}',
  'manage.winners': 'برندگان',
  'manage.results': 'نتایج',
  'manage.allSettings': 'همه تنظیمات',
  'manage.edit': 'ویرایش',
  'manage.linkTrackers': 'پیوندهای رهگیری',
  'manage.drawNow': 'قرعه‌کشی همین حالا',
  'manage.cancelGiveaway': 'لغو قرعه‌کشی',
  'manage.openPost': 'مشاهده پست',
  'manage.drawConfirm': 'قرعه‌کشی #{id} همین حالا انجام شود؟',
  'manage.drawYes': 'بله، قرعه‌کشی کن',
  'manage.cancelConfirm':
    'قرعه‌کشی #{id} لغو شود؟ این کار قابل بازگشت نیست.',
  'manage.cancelYes': 'بله، لغو کن',
  'manage.cancelDone': 'قرعه‌کشی #{id} لغو شد.',
  'manage.back': '→ بازگشت',

  // --- edit running giveaway (§8.5) -------------------------------------------
  'edit.title': 'چه چیزی در قرعه‌کشی #{id} تغییر کند؟',
  'edit.blockquote':
    'متن، تصویر و دکمه مستقیماً در کانال تغییر می‌کنند. شرایط جدید برای افرادی که بعد از ویرایش شرکت می‌کنند و هنگام بررسی برندگان اعمال می‌شود.',
  'edit.postAndButton': 'پست و دکمه',
  'edit.entryFilters': 'فیلترهای ورود',
  'edit.time': 'زمان',
  'edit.results': 'نتایج',
  'edit.dailyToken': 'توکن روزانه',
  'edit.saved': 'تغییرات ذخیره شد.',
  'edit.conflict':
    'قرعه‌کشی جای دیگری تغییر کرده بود. نسخه تازه نمایش داده شد.',
  'edit.onlyScheduled':
    'زمان شروع فقط در حالت زمان‌بندی‌شده قابل تغییر است.',
  'edit.notAllowed':
    'قرعه‌کشی #{id} در وضعیت فعلی قابل ویرایش نیست.',

  // --- participant conditions screen (§4.1 C; §8.6) --------------------------
  'conditions.title': '🎟 قرعه‌کشی #{id} در «{channel}»',
  'conditions.blockquote':
    'شرایط زیر را برآورده کنید و «عضویت» را بزنید. ربات همه موارد را بررسی می‌کند و به شما توکن می‌دهد.',
  'conditions.subscription': 'اشتراک در «{channel}»',
  'conditions.subscriptionUnverifiable': 'اشتراک در «{channel}» (قابل تأیید نیست)',
  'conditions.captcha': 'کپچا',
  'conditions.premium': 'نیاز به تلگرام پرمیوم',
  'conditions.accountLevel':
    'سطح حساب حداقل {level}: سطح شما {current} است',
  'conditions.channelBoosts':
    'کانال «{channel}» را {count} بار تقویت کنید',
  'conditions.channelBoostsDetail': 'تقویت {required} بار (تقویت‌های شما: {have})',
  'conditions.countries': 'کشورها',
  'conditions.countriesAllowed': 'فقط از این کشورها: {countries}',
  'conditions.countriesUnknown':
    'کشور قابل تشخیص نبود؛ فقط از این کشورها: {countries}',
  'conditions.oneDevice': 'یک دستگاه، یک ورود',
  'conditions.oneDeviceNote':
    'هر حساب تلگرام فقط یک بار می‌تواند شرکت کند.',
  'conditions.subscribe': 'عضویت در «{channel}»',
  'conditions.join': 'عضویت',
  'conditions.checkAgain': 'بررسی دوباره',
  'conditions.openPost': 'مشاهده پست',
  'conditions.met': 'انجام‌شده',
  'conditions.notMet': 'انجام‌نشده',
  'conditions.friendsOnly':
    'این قرعه‌کشی فقط برای دوستان دعوت‌شده است.',
  'conditions.alreadyJoined': 'شما قبلاً در این قرعه‌کشی شرکت کرده‌اید.',
  'conditions.giveawayEnded': 'این قرعه‌کشی به پایان رسیده است.',
  'conditions.giveawayCancelled': 'این قرعه‌کشی لغو شده است.',

  // --- my giveaways list (§4.1 B; §8.3) --------------------------------------
  'mygiveaways.title': 'قرعه‌کشی‌های من',
  'mygiveaways.empty': 'هنوز قرعه‌کشی ندارید.',
  'mygiveaways.item':
    '{status} #{id} · {channel} · {participants}',
  'mygiveaways.statusRunning': '🟢',
  'mygiveaways.statusScheduled': '🕓',
  'mygiveaways.statusDraft': '📝',
  'mygiveaways.statusFinished': '🏁',
  'mygiveaways.statusCancelled': '⛔',
  'mygiveaways.page': 'صفحه {page}',
  'mygiveaways.prevPage': 'قبلی',
  'mygiveaways.nextPage': 'بعدی',

  // --- profile & stars/stats (§4.3; §8.9) ------------------------------------
  'profile.title': 'پروفایل',
  'profile.breadcrumb': 'منوی اصلی › پروفایل',
  'profile.summary': 'ستاره‌ها: {balance}',
  'profile.starsLine': 'ستاره‌ها',
  'profile.statsLine': 'آمار',
  'profile.info':
    'ستاره‌ها موجودی و راه‌های خرج کردن را نشان می‌دهد. آمار، قرعه‌کشی‌ها و بردهای شما را نشان می‌دهد.',
  'profile.stars': 'ستاره‌ها',
  'profile.stats': 'آمار',
  'stars.title': 'ستاره‌ها',
  'stars.balance': 'موجودی: {balance}',
  'stars.info':
    'موجودی و تاریخچه ستاره‌های شما. برداشت در فاز ۱ در دسترس نیست.',
  'stars.history': 'تاریخچه',
  'stars.noHistory': 'هنوز فعالیتی برای ستاره‌ها نیست.',
  'stars.withdraw': 'برداشت',
  'stars.withdrawUnavailable':
    'برداشت بعداً در دسترس خواهد بود.',
  'stats.title': 'آمار',
  'stats.giveaways': 'قرعه‌کشی‌ها: {n}',
  'stats.wins': 'بردها: {n}',
  'stats.participants': 'شرکت‌کنندگان: {n}',
  'stats.empty': 'هنوز آماری نیست.',

  // --- referrals (§4.4; §8.8) ------------------------------------------------
  'referrals.title': 'معرفی دوستان',
  'referrals.description':
    'دوستان خود را با پیوند شخصی خود دعوت کنید. در به‌روزرسانی‌های آینده، به‌عنوان همکار از سهم درآمد ربات یا پاداش معادل کاربران دعوت‌شده بهره‌مند می‌شوید.',
  'referrals.yourLink': 'پیوند شما: {link}',
  'referrals.invited': 'کاربران دعوت‌شده: {n}',
  'referrals.share': 'اشتراک پیوند',
  'referrals.empty': 'هنوز کاربری دعوت نکرده‌اید.',
  'referrals.rewardNote':
    'برای هر دوست +۱ توکن؛ برای دوست پنجم +۲ بیشتر و برای دوست دهم +۵ بیشتر.',

  // --- commands (§4.5; §8.11) ------------------------------------------------
  'commands.title': 'دستورها',
  'commands.start': '/start — باز کردن منوی اصلی',
  'commands.menu': '/menu — نمایش منوی اصلی',
  'commands.giveaways': '/giveaways — مدیریت قرعه‌کشی‌های شما',
  'commands.profile': '/profile — مشاهده ستاره‌ها و آمار',
  'commands.language': '/language — تغییر زبان',
  'commands.help': '/help — نمایش دستورها و راهنما',
  'commands.admin': '/admin — باز کردن کنسول مدیریت',

  // --- news & support (§4.6; §8.11) ------------------------------------------
  'news.title': 'اخبار',
  'news.open': 'باز کردن کانال اخبار',
  'news.description': 'کانال رسمی اخبار ربات را دنبال کنید.',
  'support.title': 'پشتیبانی',
  'support.open': 'باز کردن گفتگوی پشتیبانی',
  'support.description':
    'به کمک نیاز دارید؟ با گروه رسمی پشتیبانی تماس بگیرید.',

  // --- language selector (§4.7; §8.12) ---------------------------------------
  'lang.title': 'زبان',
  'lang.header': 'Language · زبان · Язык',
  'lang.explanation':
    'زبان خود را از زیر انتخاب کنید؛ همه پیام‌ها فوراً به‌روز می‌شوند.',
  'lang.en': '🇬🇧',
  'lang.ru': '🇷🇺',
  'lang.fa': '🇮🇷',
  'lang.item': '{label}',
  'lang.itemActive': '{label} ✅',
  'lang.mainMenu': 'منوی اصلی',
  'lang.switched': 'زبان تغییر کرد.',
  'lang.current': 'زبان فعلی: {language}',

  // --- admin console (§11.2) -------------------------------------------------
  'adm.title': 'کنسول مدیریت',
  'adm.denied': 'دسترسی مدیر لازم است.',
  'adm.menu.overview': 'نمای کلی',
  'adm.menu.broadcast': 'پیام همگانی',
  'adm.menu.giveaways': 'قرعه‌کشی‌ها',
  'adm.menu.users': 'کاربران',
  'adm.menu.admins': 'مدیران',
  'adm.menu.audit': 'گزارش ممیزی',
  'adm.overview.title': 'نمای کلی',
  'adm.overview.mau': 'تخمین کاربران فعال ماهانه (۳۰ روز): {n}',
  'adm.overview.activeGiveaways': 'قرعه‌کشی‌های فعال: {n}',
  'adm.overview.participantsToday': 'شرکت‌کنندگان امروز: {n}',
  'adm.overview.queueDepth': 'عمق صف وظایف: {n}',
  'adm.broadcast.title': 'پیام همگانی',
  'adm.broadcast.compose': 'متن پیام همگانی را ارسال کنید.',
  'adm.broadcast.empty': 'ابتدا متن پیام همگانی را بنویسید.',
  'adm.broadcast.preview': 'پیش‌نمایش',
  'adm.broadcast.confirm':
    'پیام همگانی برای همه کاربران فعال ارسال شود؟',
  'adm.broadcast.send': 'ارسال پیام همگانی',
  'adm.broadcast.cancel': 'لغو پیام همگانی',
  'adm.broadcast.jobs': 'پیام‌های همگانی در حال اجرا',
  'adm.broadcast.sent': 'ارسال‌شده: {sent}',
  'adm.broadcast.failed': 'ناموفق: {failed}',
  'adm.broadcast.none': 'پیام همگانی فعالی نیست.',
  'adm.giveaways.title': 'قرعه‌کشی‌ها',
  'adm.giveaways.searchPrompt':
    'شناسه قرعه‌کشی، مالک یا کانال را برای جستجو ارسال کنید.',
  'adm.giveaways.forceCancel': 'لغو اجباری',
  'adm.giveaways.forceDraw': 'قرعه‌کشی اجباری',
  'adm.giveaways.view': 'مشاهده کارت',
  'adm.giveaways.notFound': 'قرعه‌کشی مطابقی پیدا نشد.',
  'adm.users.title': 'کاربران',
  'adm.users.searchPrompt':
    'شناسه کاربر تلگرام را برای جستجو ارسال کنید.',
  'adm.users.block': 'مسدود کردن کاربر',
  'adm.users.unblock': 'رفع مسدودیت کاربر',
  'adm.users.tokens': 'توکن‌ها: {n}',
  'adm.users.wins': 'بردها: {n}',
  'adm.users.participations': 'مشارکت‌ها: {n}',
  'adm.users.notFound': 'کاربر پیدا نشد.',
  'adm.users.blocked': 'کاربر مسدود شد.',
  'adm.users.unblocked': 'مسدودیت کاربر برداشته شد.',
  'adm.admins.title': 'مدیران',
  'adm.admins.add': 'افزودن مدیر',
  'adm.admins.remove': 'حذف مدیر',
  'adm.admins.role': 'نقش',
  'adm.admins.roleSuper': 'ارشد',
  'adm.admins.roleOperator': 'اپراتور',
  'adm.admins.roleSupport': 'پشتیبانی',
  'adm.admins.prompt':
    'شناسه کاربر تلگرام و نقش را ارسال کنید.',
  'adm.admins.superOnly':
    'فقط مدیران ارشد می‌توانند مدیران را مدیریت کنند.',
  'adm.admins.added': 'مدیر اضافه شد.',
  'adm.admins.removed': 'مدیر حذف شد.',
  'adm.audit.title': 'گزارش ممیزی',
  'adm.audit.empty': 'هنوز رکوردی در گزارش ممیزی نیست.',
  'adm.audit.entry': '{admin} · {action} · {time}',
  'adm.action.broadcast': 'پیام همگانی',
  'adm.action.cancelGiveaway': 'لغو قرعه‌کشی',
  'adm.action.draw': 'قرعه‌کشی اجباری',
  'adm.action.blockUser': 'مسدود کردن کاربر',
  'adm.action.unblockUser': 'رفع مسدودیت کاربر',
  'adm.action.addAdmin': 'افزودن مدیر',
  'adm.action.removeAdmin': 'حذف مدیر',

  // --- draw results & notes (§9.5, §9.7) -------------------------------------
  'draw.resultsTitle': '🎉 نتایج قرعه‌کشی #{id}',
  'draw.resultsIntro':
    'قرعه‌کشی #{id} در «{channel}» به پایان رسید. به برندگان تبریک می‌گوییم!',
  'draw.rank': 'رتبه',
  'draw.winner': 'برنده',
  'draw.participants.one': '{n} شرکت‌کننده وارد شدند',
  'draw.participants.few': '{n} شرکت‌کننده وارد شدند',
  'draw.participants.many': '{n} شرکت‌کننده وارد شدند',
  'draw.participants.other': '{n} شرکت‌کننده وارد شدند',
  'draw.fewerParticipants':
    'فقط {n} شرکت‌کننده وارد شدند — تعداد شرکت‌کنندگان کمتر از برندگان است، بنابراین همه شرکت‌کنندگان برنده شدند.',
  'draw.redrawn': 'قرعه‌کشی برای {n} برنده حذف‌شده دوباره انجام شد.',
  'draw.fingerprint': 'قرعه‌کشی قابل بازبینی',
  'draw.commitHash': 'هش تعهد: {hash}',
  'draw.seed': 'بذر افشاشده: {seed}',
  'draw.resultsChannelNote': 'نتایج در «{channel}» منتشر شد.',
  'draw.ownerDm': 'نتایج قرعه‌کشی #{id}',
  'draw.winnerDm': 'شما در قرعه‌کشی #{id} در «{channel}» برنده شدید. برنده‌ها: {n}.',
  'draw.ownerUsers': 'شرکت‌کنندگان: {n}',
  'draw.ownerFake': 'ورودهای جعلی: {n}',
  'draw.ownerWinners': 'برندگان',
  'draw.cancelledNotice':
    'این قرعه‌کشی توسط صاحب آن لغو شد.',

  // --- tokens (§4.1 TOKENS; §8.8) --------------------------------------------
  'tokens.title': 'توکن‌ها',
  'tokens.balance': 'موجودی توکن: {n}',
  'tokens.perFriend': 'برای هر دوست',
  'tokens.firstToken': 'توکن اولین ورود',
  'tokens.friendBonus5': 'دوست پنجم +۲ بیشتر',
  'tokens.friendBonus10': 'دوست دهم +۵ بیشتر',
  'tokens.dailyToken': 'توکن روزانه',
  'tokens.dailyTokenNote': 'بازدید روزانه یک توکن می‌دهد.',
  'tokens.dailyClaimed': 'توکن روزانه دریافت شد.',
  'tokens.dailyAlreadyClaimed': 'توکن امروز را قبلاً دریافت کرده‌اید.',
  'tokens.friendsOnly': 'فقط دوستان',
  'tokens.referralGrant': 'توکن دعوت: +{n}',
  'tokens.entryGrant': 'توکن شرکت: +{n}',
  'tokens.ledgerEmpty': 'هنوز تاریخچه توکنی نیست.',
  'tokens.count.one': '{n} توکن',
  'tokens.count.few': '{n} توکن',
  'tokens.count.many': '{n} توکن',
  'tokens.count.other': '{n} توکن',

  // --- results helpers (§7.1 R3; QA §3) --------------------------------------
  'validate.requiredChannels': 'حداکثر ۱۰ کانال یا گروه الزامی می‌توانید اضافه کنید.',
  'validate.winnerCount': 'تعداد برندگان باید عددی صحیح از ۱ تا ۱۰۰۰ باشد.',
  'validate.joinBtnEmpty': 'متن دکمه عضویت نمی‌تواند خالی باشد.',
  'validate.joinBtnTooLong': 'متن دکمه عضویت حداکثر ۴۰ نویسه است.',
  'validate.joinBtnStyle': 'یک رنگ معتبر برای دکمه عضویت انتخاب کنید.',
  'validate.resultsInChannel': 'نحوه انتشار نتایج در کانال را انتخاب کنید.',
  'validate.endCondition': 'انتخاب کنید نتایج بر اساس زمان یا تعداد شرکت‌کننده اعلام شود.',
  'validate.targetCount': 'هدف تعداد شرکت‌کننده باید عددی صحیح بزرگ‌تر از ۰ باشد.',
  'validate.fallbackAt': 'زمان قرعه‌کشی جایگزین ۶ ماهه موجود نیست یا معتبر نیست.',
  'validate.endAt': 'زمان اعلام نتایج باید بعد از شروع قرعه‌کشی باشد.',
  'validate.input': 'اطلاعات این قرعه‌کشی معتبر نیست. لطفاً پیش‌نویس را بررسی کنید.',
  'validate.version': 'این قرعه‌کشی جای دیگری به‌روز شده است. صفحه را تازه کنید و دوباره تلاش کنید.',
  'validate.notEditable': 'این قرعه‌کشی دیگر قابل ویرایش نیست.',
  'validate.friendsOnlyLocked': 'گزینه فقط دوستان هنگام اجرای قرعه‌کشی قابل تغییر نیست.',
  'validate.scheduledAtLocked': 'زمان شروع زمان‌بندی‌شده فقط قبل از شروع قرعه‌کشی قابل تغییر است.',

  'results.more': '+{n} بیشتر',
  'results.participants.one': '{n} شرکت‌کننده',
  'results.participants.few': '{n} شرکت‌کننده',
  'results.participants.many': '{n} شرکت‌کننده',
  'results.participants.other': '{n} شرکت‌کننده',

  // --- Mini App (spec §12; feature §4.2) ------------------------------------
  'ma.verify': 'تأیید',
  'ma.scheduled': 'زمان‌بندی‌شده',
  'ma.claim': 'دریافت توکن روزانه',
  'ma.empty': 'هنوز قرعه‌کشی فعالی نیست.',
  'ma.botNotAdmin': 'ربات در این کانال ادمین نیست. از صاحب بخواهید آن را درست کند.',
  'ma.winners': 'برندگان: {n}',
  'ma.participants': 'شرکت‌کنندگان: {n}',
  'ma.live': 'قرعه‌کشی زنده',
  'ma.joinTitle': 'شرکت در قرعه‌کشی',
  'ma.giveawayId': '#giveaway-{id}',
  'ma.endsIn': 'پایان تا',
  'ma.days': 'روز',
  'ma.hrs': 'ساعت',
  'ma.mins': 'دقیقه',
  'ma.secs': 'ثانیه',
  'ma.requiredChannels': 'کانال‌های لازم',
  'ma.subscribe': 'عضویت',
  'ma.language': 'زبان',
  'ma.langEn': 'English',
  'ma.langFa': 'فارسی',
  'ma.langRu': 'Русский',
  'ma.freeEntry': 'شرکت رایگان است',
  'ma.entryConfirmed': 'شرکت شما ثبت شد',
  'ma.endsAtTarget': 'پایان با {n} شرکت‌کننده',
};

export const catalog = fa;
export default fa;
