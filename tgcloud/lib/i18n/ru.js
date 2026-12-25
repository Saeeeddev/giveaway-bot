// tgcloud/lib/i18n/ru.js — Russian message catalog (spec §13).
//
// Flat dot-namespaced key → string map in exact key/placeholder parity with
// en.js and fa.js (enforced by scripts/i18n-parity.mjs). Count strings use
// Intl.PluralRules categories (`one`/`few`/`many`/`other` for ru-RU).

const ru = {
  // --- common ---------------------------------------------------------------
  'common.yes': 'Да',
  'common.no': 'Нет',
  'common.back': '← Назад',
  'common.menu': 'Меню',
  'common.mainMenu': 'Главное меню',
  'common.cancel': 'Отмена',
  'common.confirm': 'Подтвердить',
  'common.openPost': 'Открыть пост',
  'common.next': 'Далее',
  'common.delete': 'Удалить',
  'common.save': 'Сохранить',

  // --- errors ---------------------------------------------------------------
  'errors.generic': 'Что-то пошло не так. Попробуйте ещё раз.',
  'errors.flood':
    'Слишком много запросов. Подождите немного и попробуйте снова.',
  'errors.notYourGiveaway': 'Этот розыгрыш вам не принадлежит.',
  'errors.slowDown':
    'Пожалуйста, не так быстро; попробуйте позже.',
  'errors.notFound': 'Розыгрыш не найден.',
  'errors.notAdmin':
    'Это действие доступно только администраторам.',
  'errors.alreadyJoined': 'Вы уже участвуете в этом розыгрыше.',
  'join.participantNotice': 'Вы один из участников розыгрыша #{id}.',
  'errors.finished': 'Этот розыгрыш завершён.',
  'errors.friendsOnly':
    'Этот розыгрыш только для приглашённых друзей.',
  'errors.notEligible':
    'Вы пока не выполнили условия участия.',
  'errors.captchaLocked': 'Слишком много попыток капчи. Повторите через 10 минут.',
  'errors.duplicateEntry': 'Это устройство или сеть уже участвует в этом розыгрыше.',
  'errors.unauthorized': 'Откройте мини-приложение снова из Telegram.',
  'errors.invalidInput':
    'Некорректный ввод. Попробуйте ещё раз.',
  'errors.botLostAdmin':
    'Бот потерял права админа в «{channel}» — добавьте снова, чтобы продолжить.',
  'errors.botLostAdminCancel':
    'Розыгрыш #{id} отменён: бота не вернули в «{channel}».',
  'post.cancelled': 'Этот розыгрыш отменён.',
  'trackers.empty': 'Пока никто не присоединился по реферальной ссылке.',
  'trackers.total': 'Участники по приглашению: {n}',
  'trackers.referrers': 'Уникальных пригласивших: {n}',
  'trackers.row': '{name} · {n} приглашённых участников',

  // --- main menu (§3) -------------------------------------------------------
  'menu.title': 'Главное меню',
  'menu.createGame': 'Создать игру',
  'menu.comingSoon': 'Скоро',
  'menu.giveaways': 'Розыгрыши',
  'menu.activeGiveaways': 'Активные розыгрыши',
  'menu.profile': 'Профиль',
  'menu.referrals': 'Рефералы',
  'menu.commands': 'Команды',
  'menu.news': 'Новости',
  'menu.support': 'Поддержка',
  'menu.language': 'Язык',

  // --- giveaways hub (§4.1; §8.1) -------------------------------------------
  'hub.title': 'Розыгрыши каналов',
  'hub.description': 'Вы задаёте приз и условия, остальное делает бот',
  'hub.blockquote':
    'публикует пост в вашем канале,\nпроверяет каждого, кто нажимает кнопку, и выдаёт токен,\nвыбирает победителей в назначенное время и публикует результаты.',
  'hub.createGiveaway': 'Создать розыгрыш',
  'hub.myGiveaways': 'Мои розыгрыши',

  // --- wizard step 1: channel or chat (§8.2) --------------------------------
  'wiz.stepLabel': '{n}/{total} - {title}',
  'wiz.step1.title': 'Канал или чат',
  'wiz.step1.prompt':
    'Отправьте пересланное сообщение из канала/чата, ссылку, @username или числовой ID. Бот должен быть там администратором.',
  'wiz.step1.prevChannels': 'Ваши подключённые каналы и чаты',
  'wiz.step1.addChannel': '+ Добавить бота в канал',
  'wiz.step1.addChat': '+ Добавить бота в чат',
  'wiz.step1.refresh': 'Обновить',
  'wiz.step1.cancel': 'Отмена',
  'wiz.step1.errRef':
    'Неверная ссылка на канал или чат. Отправьте пересланное сообщение, ссылку, @username или ID -100…',
  'wiz.step1.errNotAdmin':
    'Бот не является администратором в этом канале или чате. Добавьте бота администратором и попробуйте снова.',
  'wiz.step1.errCannotPost':
    'Бот администратор, но не может публиковать сообщения. Выдайте право публикации и попробуйте снова.',
  'wiz.step1.errCannotSend':
    'Бот администратор, но не может отправлять сообщения. Выдайте право отправки и попробуйте снова.',
  'wiz.step1.errUnverifiable':
    'Бот не смог проверить свои права администратора. Добавьте бота администратором и попробуйте снова.',
  'wiz.step1.errInviteLink':
    'Ссылки-приглашения нельзя разрешить через Bot API. Перешлите пост из канала, отправьте @username или ID -100…',

  // --- wizard step 2: subscriptions ------------------------------------------
  'wiz.step2.title': 'Подписки',
  'wiz.step2.prompt':
    'Добавьте до 10 обязательных каналов или чатов по одному. Чтобы добавить больше одного, пришлите следующий канал.',
  'wiz.step2.remove': 'Удалить «{name}»',
  'wiz.step2.add': 'Добавить «{name}»',
  'wiz.step2.noRequired': 'Без обязательных каналов',
  'wiz.step2.next': 'Далее',
  'wiz.step2.maxReached':
    'Можно добавить не более 10 обязательных каналов или чатов.',
  'wiz.step2.duplicate': 'Этот канал или чат уже в списке.',
  'wiz.step2.errRef': 'Неверная ссылка на канал или чат.',

  // --- wizard step 3: giveaway post -----------------------------------------
  'wiz.step3.title': 'Пост розыгрыша',
  'wiz.step3.prompt':
    'Отправьте готовый пост розыгрыша (текст и/или медиа). Форматирование сохранится.',
  'wiz.step3.errEmpty': 'Отправьте пост с текстом или медиа.',
  'wiz.step3.errMedia':
    'Неподдерживаемый тип медиа. Отправьте текст, фото или видео с подписью.',

  // --- wizard step 4: winners ------------------------------------------------
  'wiz.step4.title': 'Победители',
  'wiz.step4.prompt':
    'Сколько человек победит?\nНажмите кнопку или отправьте число от 1 до 1000.',
  'wiz.step4.errWinners': 'Отправьте целое число от 1 до 1000.',

  // --- wizard step 5: start --------------------------------------------------
  'wiz.step5.title': 'Старт',
  'wiz.step5.prompt': 'Когда пост уйдёт в канал: сразу после запуска или в заданное время?',
  'wiz.step5.rightAway': '🚀 Сразу',
  'wiz.step5.schedule': '🗓 По расписанию',
  'wiz.step5.timezoneNeeded':
    'Сначала укажите ваше текущее время.',
  'wiz.step5.scheduleTitle': '🗓 Время публикации',
  'wiz.step5.schedulePrompt': 'Выберите вариант или отправьте дату и время.',
  'wiz.step5.scheduleHint':
    'Бот понимает: 18:00 · 25.09 18:00 · завтра 18:00 · через 2 часа',
  'wiz.step5.in1Hour': 'Через 1 час',
  'wiz.step5.in3Hours': 'Через 3 часа',
  'wiz.step5.tomorrow12': 'Завтра в 12:00',
  'wiz.step5.tomorrow18': 'Завтра в 18:00',

  // --- wizard step 6: join button text & colour ------------------------------
  'wiz.step6.title': 'Кнопка участия',
  'wiz.step6a.title': 'Кнопка',
  'wiz.step6a.prompt':
    'Что написать на кнопке под постом?\nВыберите вариант или отправьте свой текст, до 40 символов.',
  'wiz.step6a.note': 'Бот добавляет число участников на кнопку и обновляет его.',
  'wiz.step6.presetJoin': 'Участвовать',
  'wiz.step6.presetClaim': 'Получить',
  'wiz.step6.presetGimme': 'Дай мне',
  'wiz.step6.presetGetIt': 'Забери',
  'wiz.step6.presetClaimGift': 'Получить подарок',
  'wiz.step6.presetTakePart': 'Принять участие',
  'wiz.step6.customText': '✏️ Свой текст',
  'wiz.step6.customPrompt': 'Пришлите текст кнопки, не длиннее 40 символов.',
  'wiz.step6.errJoinEmpty': 'Текст кнопки не может быть пустым.',
  'wiz.step6.errJoinTooLong':
    'Текст кнопки должен быть не длиннее 40 символов.',
  'wiz.step6b.title': '🎨 Цвет кнопки',
  'wiz.step6b.prompt': 'Telegram окрасит всю кнопку под постом.',
  'wiz.step6.colorGreen': 'Зелёный',
  'wiz.step6.colorBlue': 'Синий',
  'wiz.step6.colorRed': 'Красный',
  'wiz.step6.colorDefault': 'По умолчанию',

  // --- wizard step 7: results ending -----------------------------------------
  'wiz.step7.title': 'Результаты',
  'wiz.step7.prompt':
    'Когда объявить результаты:\nв заданное время или когда наберётся достаточно участников?',
  'wiz.step7.byTime': '⏱ По времени',
  'wiz.step7.byCount': '👥 По числу участников',
  'wiz.step7a.title': '👥 Сколько участников нужно',
  'wiz.step7a.prompt': 'Результаты придут, как только это число будет достигнуто.',
  'wiz.step7a.fallback':
    'Если число не набрано, результаты всё равно придут {when}.',
  'wiz.step7b.title': '🏁 Время результатов',
  'wiz.step7b.prompt': 'Выберите вариант или отправьте дату и время.',
  'wiz.step7b.hint':
    'Бот понимает: 30.09 18:00 · завтра 18:00 · через 3 дня',
  'wiz.step7.preset1': 'Через 1 день',
  'wiz.step7.preset3': 'Через 3 дня',
  'wiz.step7.preset7': 'Через 7 дней',
  'wiz.step7.errDateFormat':
    'Не удалось распознать дату. Попробуйте `30.09 18:00`, `завтра 18:00` или `через 3 дня`.',
  'wiz.step7.errTimeFormat':
    'Укажите время в формате `ЧЧ:ММ`, например `18:00`.',
  'wiz.step7.errPast': 'Выберите время в будущем.',
  'wiz.step7.errOverflow':
    'Эта дата вне допустимого диапазона. Выберите дату поближе.',
  'wiz.step7c.title': 'Результаты в канале',
  'wiz.step7c.prompt':
    'Выберите, как публиковать победителей в канале.',
  'wiz.step7c.separatePost': 'Отдельный пост',
  'wiz.step7c.replyToPost': 'Ответ на пост',
  'wiz.step7c.editOriginal': 'Изменить исходный пост',

  // --- timezone setup (§6.3) -------------------------------------------------
  'wiz.tz.title': 'Настройка часового пояса',
  'wiz.tz.prompt':
    'Который сейчас час у вас? Отправьте так: `14:30`',
  'wiz.tz.errFormat': 'Отправьте местное время в формате `14:30`.',

  // --- draft review & launch screen (§8.2) -----------------------------------
  'wiz.review.title': '📝 Розыгрыш #{id} · черновик',
  'wiz.review.allSettings': 'Все настройки',
  'wiz.review.off': 'Выкл. ({n})',
  'wiz.review.seePost': '👁 Посмотреть пост',
  'wiz.review.launch': '✅ Запустить розыгрыш',
  'wiz.review.postAndButton': '📝 Пост и кнопка',
  'wiz.review.entryFilters': '👥 Фильтры участия',
  'wiz.review.time': '🗓 Время',
  'wiz.review.results': '🏆 Результаты',
  'wiz.review.dailyToken': 'Ежедневный токен',
  'wiz.review.friendsOnly': 'Только друзья',
  'wiz.review.dailyTokenOn': '🎁 Ежедневный токен: вкл.',
  'wiz.review.dailyTokenOff': '🎁 Ежедневный токен: выкл.',
  'wiz.review.friendsOnlyOn': '👥 Только друзья: вкл.',
  'wiz.review.friendsOnlyOff': '👥 Только друзья: выкл.',
  'wiz.review.deleteDraft': '🗑 Удалить черновик',
  'wiz.review.menu': '🏠 Меню',
  'wiz.review.previewText': 'Предпросмотр поста',
  'wiz.postEdit.note': 'Измените пост или кнопку под ним.',
  'wiz.postEdit.editPost': '✏️ Изменить пост',
  'wiz.postEdit.postButton': '🔘 Кнопка поста',
  'wiz.cancelled': 'Создание розыгрыша отменено.',
  'wiz.deleted': 'Черновик удалён.',

  // --- review table labels (§4.1 A) ------------------------------------------
  'review.post': 'Пост',
  'review.postHeading': '📝 ПОСТ',
  'review.resultsHeading': '🏆 РЕЗУЛЬТАТЫ',
  'review.postOwn': 'свой, {summary}',
  'review.channel': 'Канал',
  'review.picture': 'Изображение',
  'review.media': 'Медиа',
  'review.button': 'Кнопка',
  'review.buttonColour': 'Цвет кнопки',
  'review.winners': 'Победители',
  'review.start': 'Старт',
  'review.resultsTrigger': 'Триггер результатов',
  'review.resultsInChannel': 'Результаты в канале',
  'review.entryFilters': 'Фильтры участия',
  'review.tokens': 'Токены',
  'review.status': 'Статус',
  'review.participants': 'Участники',
  'review.results': 'Результаты',
  'review.perFriend': 'За друга',
  'review.dailyToken': 'Ежедневный токен',
  'review.friendsOnly': 'Только друзья',
  'review.subscription': 'Подписка',
  'review.captcha': 'Капча',
  'wiz.filters.condition': 'Условие',
  'wiz.filters.now': 'Сейчас',
  'wiz.filters.subscription': '📌 Подписка',
  'wiz.filters.humanCheck': '🧩 Проверка',
  'wiz.filters.premiumOnly': '💎 Только Premium',
  'wiz.filters.level': '⭐ Уровень',
  'wiz.filters.boosts': '⚡ Бусты',
  'wiz.filters.on': 'вкл.',
  'wiz.filters.off': 'выкл.',
  'wiz.filters.any': 'любой',
  'wiz.filters.notNeeded': 'не нужно',
  'wiz.filters.none': 'нет',
  'wiz.filters.whatChecks': 'Что проверяет каждое условие',
  'wiz.filters.checkSubscription': 'Подписка: участник должен быть подписан на обязательные каналы.',
  'wiz.filters.checkHuman': 'Проверка: проверка на странице входа, которая отсеивает ботов.',
  'wiz.filters.checkPremium': 'Premium: только аккаунты с Telegram Premium.',
  'wiz.filters.checkLevel': 'Уровень: насколько полным выглядит аккаунт. Уровень 1 — имя пользователя или фото профиля. Уровень 2 — и то и другое. Ниже порога токен не выдаётся.',
  'wiz.filters.checkBoosts': 'Бусты: участник должен забустить канал.',
  'wiz.filters.requiredChannels': '📌 Обязательные каналы',
  'wiz.filters.captchaOn': '🧩 Капча: вкл.',
  'wiz.filters.captchaOff': '🧩 Капча: выкл.',
  'wiz.filters.premiumYes': '💎 Premium: да',
  'wiz.filters.premiumNo': '💎 Premium: нет',
  'wiz.filters.accountLevel': '⭐ Уровень аккаунта',
  'wiz.filters.boostsButton': '⚡ Бусты',
  'wiz.filters.back': '← К розыгрышу',
  'review.on': 'Вкл.',
  'review.offLabel': 'Выкл.',
  'review.settings': 'Параметр',
  'review.value': 'Значение',
  'review.withMedia': 'с медиа',
  'review.textOnly': 'только текст',
  'review.photo': 'Фото',
  'review.video': 'Видео',
  'review.gif': 'GIF',
  'review.document': 'Документ',
  'review.separatePost': 'Отдельный пост',
  'review.replyToPost': 'Ответ на пост',
  'review.editOriginal': 'Изменить исходный пост',
  'review.byTime': 'По времени',
  'review.byCount': 'По числу участников',
  'review.targetCount': 'Целевое число',
  'review.fallbackNote': 'Запасной розыгрыш через 6 месяцев',
  'review.tokenPerFriend': '+1 токен',
  'review.tokenFriend5': '5-й друг +2 ещё',
  'review.tokenFriend10': '10-й друг +5 ещё',
  'review.tokenDailyNote': 'ежедневный визит',
  'review.joinButton': 'Кнопка участия',
  'review.characters.one': '{n} символ',
  'review.characters.few': '{n} символа',
  'review.characters.many': '{n} символов',
  'review.characters.other': '{n} символа',

  // --- launch confirmation & posted notification -----------------------------
  'launch.confirm':
    'Запустить розыгрыш #{id} сейчас? Пост сразу опубликуется в «{channel}».',
  'launch.confirmScheduled':
    'Запустить розыгрыш #{id} сейчас? Пост опубликуется в «{channel}» в {time}.',
  'launch.yes': 'Да, запустить',
  'launch.no': 'Нет',
  'launch.posted': 'Розыгрыш #{id} опубликован в «{channel}».',
  'launch.cancelled': 'Запуск отменён.',

  // --- active giveaway management card (§4.1; §8.4) --------------------------
  'manage.title': 'РОЗЫГРЫШ #{id}',
  'manage.status': 'Статус',
  'manage.statusRunning': 'идёт',
  'manage.statusScheduled': 'запланирован',
  'manage.statusFinished': 'завершён',
  'manage.statusCancelled': 'отменён',
  'manage.statusDraft': 'черновик',
  'manage.statusVerifying': 'проверка',
  'manage.channel': 'Канал',
  'manage.participants': 'Участники',
  'manage.participantsSummary': '{n} · токены: {tokens}',
  'manage.winners': 'Победители',
  'manage.results': 'Результаты',
  'manage.allSettings': 'Все настройки',
  'manage.edit': 'Изменить',
  'manage.linkTrackers': 'Ссылки-трекеры',
  'manage.drawNow': 'Провести розыгрыш сейчас',
  'manage.cancelGiveaway': 'Отменить розыгрыш',
  'manage.openPost': 'Открыть пост',
  'manage.drawConfirm': 'Провести розыгрыш #{id} сейчас?',
  'manage.drawYes': 'Да, провести',
  'manage.cancelConfirm':
    'Отменить розыгрыш #{id}? Это действие необратимо.',
  'manage.cancelYes': 'Да, отменить',
  'manage.cancelDone': 'Розыгрыш #{id} отменён.',
  'manage.back': '← Назад',

  // --- edit running giveaway (§8.5) -------------------------------------------
  'edit.title': 'Что изменить в розыгрыше #{id}?',
  'edit.blockquote':
    'Текст, изображение и кнопка изменятся прямо в канале. Новые условия действуют для тех, кто вступит после правки, и при проверке победителей.',
  'edit.postAndButton': 'Пост и кнопка',
  'edit.entryFilters': 'Фильтры участия',
  'edit.time': 'Время',
  'edit.results': 'Результаты',
  'edit.dailyToken': 'Ежедневный токен',
  'edit.saved': 'Изменения сохранены.',
  'edit.conflict':
    'Розыгрыш уже изменили в другом месте. Показана актуальная версия.',
  'edit.onlyScheduled':
    'Время старта можно изменить только у запланированного розыгрыша.',
  'edit.notAllowed':
    'Розыгрыш #{id} нельзя изменить в текущем статусе.',

  // --- participant conditions screen (§4.1 C; §8.6) --------------------------
  'conditions.title': '🎟 Розыгрыш #{id} в «{channel}»',
  'conditions.blockquote':
    'Выполните условия ниже и нажмите «Участвовать». Бот всё проверит и начислит вам токен.',
  'conditions.subscription': 'Подписка на «{channel}»',
  'conditions.subscriptionUnverifiable': 'Подписка на «{channel}» (не удаётся проверить)',
  'conditions.captcha': 'Капча',
  'conditions.premium': 'Требуется Telegram Premium',
  'conditions.accountLevel':
    'Уровень аккаунта не ниже {level}: у вас {current}',
  'conditions.channelBoosts': 'Усильте «{channel}» {count} раз',
  'conditions.channelBoostsDetail': 'Усильте {required} раз (у вас: {have})',
  'conditions.countries': 'Страны',
  'conditions.countriesAllowed': 'Доступно только из: {countries}',
  'conditions.countriesUnknown':
    'Не удалось определить страну; доступно только из: {countries}',
  'conditions.oneDevice': 'Одно устройство — одна заявка',
  'conditions.oneDeviceNote':
    'Один аккаунт Telegram может участвовать один раз.',
  'conditions.subscribe': 'Подписаться на «{channel}»',
  'conditions.join': 'Участвовать',
  'conditions.checkAgain': 'Проверить снова',
  'conditions.openPost': 'Открыть пост',
  'conditions.met': 'Выполнено',
  'conditions.notMet': 'Не выполнено',
  'conditions.friendsOnly':
    'Этот розыгрыш только для приглашённых друзей.',
  'conditions.alreadyJoined': 'Вы уже участвуете в этом розыгрыше.',
  'conditions.giveawayEnded': 'Этот розыгрыш завершён.',
  'conditions.giveawayCancelled': 'Этот розыгрыш отменён.',

  // --- my giveaways list (§4.1 B; §8.3) --------------------------------------
  'mygiveaways.title': 'Мои розыгрыши',
  'mygiveaways.empty': 'У вас пока нет розыгрышей.',
  'mygiveaways.item':
    '{status} #{id} · {channel} · {participants}',
  'mygiveaways.statusRunning': '🟢',
  'mygiveaways.statusScheduled': '🕓',
  'mygiveaways.statusDraft': '📝',
  'mygiveaways.statusFinished': '🏁',
  'mygiveaways.statusCancelled': '⛔',
  'mygiveaways.page': 'Страница {page}',
  'mygiveaways.prevPage': 'Назад',
  'mygiveaways.nextPage': 'Вперёд',

  // --- profile & stars/stats (§4.3; §8.9) ------------------------------------
  'profile.title': 'ПРОФИЛЬ',
  'profile.breadcrumb': 'Главное меню › Профиль',
  'profile.summary': 'Звёзды: {balance}',
  'profile.starsLine': 'Звёзды',
  'profile.statsLine': 'Статистика',
  'profile.info':
    'Звёзды показывают баланс и варианты трат. Статистика показывает ваши розыгрыши и победы.',
  'profile.stars': 'Звёзды',
  'profile.stats': 'Статистика',
  'stars.title': 'Звёзды',
  'stars.balance': 'Баланс: {balance}',
  'stars.info':
    'Ваш баланс и история звёзд. Вывод средств в фазе 1 недоступен.',
  'stars.history': 'История',
  'stars.noHistory': 'Пока нет операций со звёздами.',
  'stars.withdraw': 'Вывести',
  'stars.withdrawUnavailable': 'Вывод станет доступен позже.',
  'stats.title': 'Статистика',
  'stats.giveaways': 'Розыгрыши: {n}',
  'stats.wins': 'Победы: {n}',
  'stats.participants': 'Участники: {n}',
  'stats.empty': 'Пока нет статистики.',

  // --- referrals (§4.4; §8.8) ------------------------------------------------
  'referrals.title': 'Рефералы',
  'referrals.description':
    'Приглашайте друзей по личной ссылке. В будущих обновлениях партнёры будут получать долю дохода бота или эквивалентные награды от приглашённых пользователей.',
  'referrals.yourLink': 'Ваша ссылка: {link}',
  'referrals.invited': 'Приглашено пользователей: {n}',
  'referrals.share': 'Поделиться ссылкой',
  'referrals.empty': 'Пока никого не пригласили.',
  'referrals.rewardNote':
    '+1 токен за каждого друга; +2 ещё за 5-го друга и +5 ещё за 10-го друга.',

  // --- commands (§4.5; §8.11) ------------------------------------------------
  'commands.title': 'Команды',
  'commands.start': '/start — открыть главное меню',
  'commands.menu': '/menu — показать главное меню',
  'commands.giveaways': '/giveaways — управление розыгрышами',
  'commands.profile': '/profile — звёзды и статистика',
  'commands.language': '/language — сменить язык',
  'commands.help': '/help — список команд и помощь',
  'commands.admin': '/admin — открыть консоль администратора',

  // --- news & support (§4.6; §8.11) ------------------------------------------
  'news.title': 'Новости',
  'news.open': 'Открыть канал новостей',
  'news.description': 'Следите за официальным каналом новостей бота.',
  'support.title': 'Поддержка',
  'support.open': 'Открыть чат поддержки',
  'support.description':
    'Нужна помощь? Напишите в официальную группу поддержки.',

  // --- language selector (§4.7; §8.12) ---------------------------------------
  'lang.title': 'Язык',
  'lang.header': 'Language · زبان · Язык',
  'lang.explanation':
    'Выберите язык ниже; все сообщения обновятся сразу.',
  'lang.en': '🇬🇧',
  'lang.ru': '🇷🇺',
  'lang.fa': '🇮🇷',
  'lang.item': '{label}',
  'lang.itemActive': '{label} ✅',
  'lang.mainMenu': 'Главное меню',
  'lang.switched': 'Язык изменён.',
  'lang.current': 'Текущий язык: {language}',

  // --- admin console (§11.2) -------------------------------------------------
  'adm.title': 'Консоль администратора',
  'adm.denied': 'Требуется доступ администратора.',
  'adm.menu.overview': 'Обзор',
  'adm.menu.broadcast': 'Рассылка',
  'adm.menu.giveaways': 'Розыгрыши',
  'adm.menu.users': 'Пользователи',
  'adm.menu.admins': 'Администраторы',
  'adm.menu.audit': 'Журнал аудита',
  'adm.overview.title': 'Обзор',
  'adm.overview.mau': 'Оценка MAU (30 дней): {n}',
  'adm.overview.activeGiveaways': 'Активные розыгрыши: {n}',
  'adm.overview.participantsToday': 'Участники сегодня: {n}',
  'adm.overview.queueDepth': 'Глубина очереди задач: {n}',
  'adm.broadcast.title': 'Рассылка',
  'adm.broadcast.compose': 'Отправьте текст рассылки.',
  'adm.broadcast.empty': 'Сначала введите текст рассылки.',
  'adm.broadcast.preview': 'Предпросмотр',
  'adm.broadcast.confirm':
    'Отправить рассылку всем активным пользователям?',
  'adm.broadcast.send': 'Отправить рассылку',
  'adm.broadcast.cancel': 'Отменить рассылку',
  'adm.broadcast.jobs': 'Активные рассылки',
  'adm.broadcast.sent': 'Отправлено: {sent}',
  'adm.broadcast.failed': 'Ошибок: {failed}',
  'adm.broadcast.none': 'Активных рассылок нет.',
  'adm.giveaways.title': 'Розыгрыши',
  'adm.giveaways.searchPrompt':
    'Отправьте ID розыгрыша, владельца или канал для поиска.',
  'adm.giveaways.forceCancel': 'Принудительно отменить',
  'adm.giveaways.forceDraw': 'Принудительно провести розыгрыш',
  'adm.giveaways.view': 'Открыть карточку',
  'adm.giveaways.notFound': 'Подходящих розыгрышей нет.',
  'adm.users.title': 'Пользователи',
  'adm.users.searchPrompt':
    'Отправьте ID пользователя Telegram для поиска.',
  'adm.users.block': 'Заблокировать пользователя',
  'adm.users.unblock': 'Разблокировать пользователя',
  'adm.users.tokens': 'Токены: {n}',
  'adm.users.wins': 'Победы: {n}',
  'adm.users.participations': 'Участий: {n}',
  'adm.users.notFound': 'Пользователь не найден.',
  'adm.users.blocked': 'Пользователь заблокирован.',
  'adm.users.unblocked': 'Пользователь разблокирован.',
  'adm.admins.title': 'Администраторы',
  'adm.admins.add': 'Добавить администратора',
  'adm.admins.remove': 'Удалить администратора',
  'adm.admins.role': 'Роль',
  'adm.admins.roleSuper': 'старший',
  'adm.admins.roleOperator': 'оператор',
  'adm.admins.roleSupport': 'поддержка',
  'adm.admins.prompt':
    'Отправьте ID пользователя Telegram и роль.',
  'adm.admins.superOnly':
    'Управлять администраторами могут только супер-администраторы.',
  'adm.admins.added': 'Администратор добавлен.',
  'adm.admins.removed': 'Администратор удалён.',
  'adm.audit.title': 'Журнал аудита',
  'adm.audit.empty': 'Записей аудита пока нет.',
  'adm.audit.entry': '{admin} · {action} · {time}',
  'adm.action.broadcast': 'Рассылка',
  'adm.action.cancelGiveaway': 'Отмена розыгрыша',
  'adm.action.draw': 'Принудительный розыгрыш',
  'adm.action.blockUser': 'Блокировка пользователя',
  'adm.action.unblockUser': 'Разблокировка пользователя',
  'adm.action.addAdmin': 'Добавление администратора',
  'adm.action.removeAdmin': 'Удаление администратора',

  // --- draw results & notes (§9.5, §9.7) -------------------------------------
  'draw.resultsTitle': '🎉 Результаты розыгрыша #{id}',
  'draw.resultsIntro':
    'Розыгрыш #{id} в «{channel}» завершён. Поздравляем победителей!',
  'draw.rank': 'Место',
  'draw.winner': 'Победитель',
  'draw.participants.one': '{n} участник принял участие',
  'draw.participants.few': '{n} участника приняли участие',
  'draw.participants.many': '{n} участников приняли участие',
  'draw.participants.other': '{n} участника приняли участие',
  'draw.fewerParticipants':
    'Участвовало только {n} участников — меньше, чем победителей, поэтому победили все участники.',
  'draw.redrawn': 'Пережеребьёвка из-за {n} исключённых победителей.',
  'draw.fingerprint': 'Проверяемая жеребьёвка',
  'draw.commitHash': 'Хеш коммита: {hash}',
  'draw.seed': 'Раскрытая затравка: {seed}',
  'draw.resultsChannelNote': 'Результаты опубликованы в «{channel}».',
  'draw.ownerDm': 'Результаты розыгрыша #{id}',
  'draw.winnerDm': 'Вы победили в розыгрыше #{id} в «{channel}». Победителей: {n}.',
  'draw.ownerUsers': 'Участники: {n}',
  'draw.ownerFake': 'Фальшивые входы: {n}',
  'draw.ownerWinners': 'Победители',
  'draw.cancelledNotice': 'Этот розыгрыш отменён владельцем.',

  // --- tokens (§4.1 TOKENS; §8.8) --------------------------------------------
  'tokens.title': 'Токены',
  'tokens.balance': 'Баланс токенов: {n}',
  'tokens.perFriend': 'За друга',
  'tokens.firstToken': 'Токен за первое участие',
  'tokens.friendBonus5': '5-й друг +2 ещё',
  'tokens.friendBonus10': '10-й друг +5 ещё',
  'tokens.dailyToken': 'Ежедневный токен',
  'tokens.dailyTokenNote': 'Ежедневный визит даёт токен.',
  'tokens.dailyClaimed': 'Ежедневный токен получен.',
  'tokens.dailyAlreadyClaimed': 'Вы уже получили сегодняшний токен.',
  'tokens.friendsOnly': 'Только друзья',
  'tokens.referralGrant': 'Токен за приглашение: +{n}',
  'tokens.entryGrant': 'Токен за участие: +{n}',
  'tokens.ledgerEmpty': 'Пока нет истории токенов.',
  'tokens.count.one': '{n} токен',
  'tokens.count.few': '{n} токена',
  'tokens.count.many': '{n} токенов',
  'tokens.count.other': '{n} токена',

  // --- results helpers (§7.1 R3; QA §3) --------------------------------------
  'validate.requiredChannels': 'Можно добавить не больше 10 обязательных каналов или чатов.',
  'validate.winnerCount': 'Число победителей должно быть целым от 1 до 1000.',
  'validate.joinBtnEmpty': 'Текст кнопки участия не может быть пустым.',
  'validate.joinBtnTooLong': 'Текст кнопки участия — не больше 40 символов.',
  'validate.joinBtnStyle': 'Выберите допустимый цвет кнопки участия.',
  'validate.resultsInChannel': 'Выберите, как публиковать результаты в канале.',
  'validate.endCondition': 'Выберите, подводить итоги по времени или по числу участников.',
  'validate.targetCount': 'Целевое число участников должно быть целым больше 0.',
  'validate.fallbackAt': 'Время запасного розыгрыша через 6 месяцев отсутствует или некорректно.',
  'validate.endAt': 'Время итогов должно быть позже старта розыгрыша.',
  'validate.input': 'Данные розыгрыша некорректны. Проверьте черновик.',
  'validate.version': 'Этот розыгрыш уже обновили в другом месте. Обновите экран и попробуйте снова.',
  'validate.notEditable': 'Этот розыгрыш больше нельзя редактировать.',
  'validate.friendsOnlyLocked': 'Режим «только друзья» нельзя менять, пока розыгрыш идёт.',
  'validate.scheduledAtLocked': 'Запланированное время старта можно менять только до начала розыгрыша.',

  'results.more': '+{n} ещё',
  'results.participants.one': '{n} участник',
  'results.participants.few': '{n} участника',
  'results.participants.many': '{n} участников',
  'results.participants.other': '{n} участника',

  // --- Mini App (spec §12; feature §4.2) ------------------------------------
  'ma.verify': 'Проверить',
  'ma.scheduled': 'запланировано',
  'ma.claim': 'Получить ежедневный токен',
  'ma.empty': 'Пока нет активных розыгрышей.',
  'ma.botNotAdmin': 'Бот не админ в этом канале. Попросите владельца исправить это.',
  'ma.winners': 'Победители: {n}',
  'ma.participants': 'Участники: {n}',
  'ma.live': 'Розыгрыш идёт',
  'ma.joinTitle': 'Участвовать',
  'ma.giveawayId': '#giveaway-{id}',
  'ma.endsIn': 'До конца',
  'ma.days': 'Дни',
  'ma.hrs': 'Часы',
  'ma.mins': 'Мин',
  'ma.secs': 'Сек',
  'ma.requiredChannels': 'Обязательные каналы',
  'ma.subscribe': 'Подписаться',
  'ma.language': 'Язык',
  'ma.langEn': 'English',
  'ma.langFa': 'فارسی',
  'ma.langRu': 'Русский',
  'ma.freeEntry': 'Участие бесплатное',
  'ma.entryConfirmed': 'Участие подтверждено',
  'ma.endsAtTarget': 'Завершится при {n} участниках',
};

export const catalog = ru;
export default ru;
