// tgcloud/lib/i18n/en.js — English message catalog (spec §13).
//
// Flat dot-namespaced key → string map with `{placeholder}` interpolation.
// Keys are kept in exact parity with fa.js and ru.js by scripts/i18n-parity.mjs.
// Count strings use plural families (base key + `.one`/`.few`/`.many`/`.other`)
// selected via Intl.PluralRules in t.js — never inline plural hacks.

const en = {
  // --- common ---------------------------------------------------------------
  'common.yes': 'Yes',
  'common.no': 'No',
  'common.back': '← Back',
  'common.menu': 'Menu',
  'common.mainMenu': 'Main menu',
  'common.cancel': 'Cancel',
  'common.confirm': 'Confirm',
  'common.openPost': 'Open post',
  'common.next': 'Next',
  'common.delete': 'Delete',
  'common.save': 'Save',

  // --- errors ---------------------------------------------------------------
  'errors.generic': 'Something went wrong. Please try again.',
  'errors.flood': 'Too many requests. Please wait a moment and try again.',
  'errors.notYourGiveaway': "This giveaway doesn't belong to you.",
  'errors.slowDown': 'Please slow down and try again later.',
  'errors.notFound': 'Giveaway not found.',
  'errors.notAdmin': 'This action is only available to admins.',
  'errors.alreadyJoined': 'You have already joined this giveaway.',
  'join.participantNotice': 'You are one of the participants in giveaway #{id}.',
  'errors.finished': 'This giveaway has ended.',
  'errors.friendsOnly': 'This giveaway is only for invited friends.',
  'errors.notEligible': "You don't meet the entry conditions yet.",
  'errors.captchaLocked': 'Too many captcha tries. Try again in 10 minutes.',
  'errors.duplicateEntry': 'This device or network already entered this giveaway.',
  'errors.unauthorized': 'Please reopen this Mini App from Telegram.',
  'errors.invalidInput': 'That input is not valid. Please try again.',
  'errors.botLostAdmin': 'The bot lost admin in «{channel}» — re-add to continue.',
  'errors.botLostAdminCancel':
    'Giveaway #{id} was cancelled because the bot was not re-added to «{channel}».',
  'post.cancelled': 'This giveaway was cancelled.',
  'trackers.empty': 'Nobody has joined via a referral yet.',
  'trackers.total': 'Referred participants: {n}',
  'trackers.referrers': 'Distinct referrers: {n}',
  'trackers.row': '{name} · {n} invited participants',

  // --- main menu (§3) -------------------------------------------------------
  'menu.title': 'Main Menu',
  'menu.createGame': 'Create a game',
  'menu.comingSoon': 'Coming soon',
  'menu.giveaways': 'Giveaways',
  'menu.activeGiveaways': 'Active giveaways',
  'menu.profile': 'Profile',
  'menu.referrals': 'Referrals',
  'menu.commands': 'Commands',
  'menu.news': 'News',
  'menu.support': 'Support',
  'menu.language': 'Language',

  // --- giveaways hub (§4.1; §8.1) -------------------------------------------
  'hub.title': 'Channel giveaways',
  'hub.description': 'You set the prize and the conditions, the bot does the rest',
  'hub.blockquote':
    'posts in your channel,\nchecks everyone who taps the button and gives them a token,\npicks the winners at the set time and posts the results.',
  'hub.createGiveaway': 'Create giveaway',
  'hub.myGiveaways': 'My giveaways',

  // --- wizard step 1: channel or chat (§8.2) --------------------------------
  'wiz.stepLabel': '{n}/{total} - {title}',
  'wiz.step1.title': 'Channel or chat',
  'wiz.step1.prompt':
    'Send a forwarded post from the channel/chat, a link, @username, or numeric ID. The bot must be an admin there.',
  'wiz.step1.prevChannels': 'Your connected channels and chats',
  'wiz.step1.addChannel': '+ Add the bot to a channel',
  'wiz.step1.addChat': '+ Add the bot to a chat',
  'wiz.step1.refresh': 'Refresh',
  'wiz.step1.cancel': 'Cancel',
  'wiz.step1.errRef':
    'Invalid channel or chat reference. Send a forwarded post, link, @username or -100… ID.',
  'wiz.step1.errNotAdmin':
    'The bot is not an admin in that channel or chat. Add the bot as admin, then try again.',
  'wiz.step1.errCannotPost':
    'The bot is an admin there but cannot post messages. Grant post permission, then try again.',
  'wiz.step1.errCannotSend':
    'The bot is an admin there but cannot send messages. Grant send permission, then try again.',
  'wiz.step1.errUnverifiable':
    'The bot could not verify its admin rights there. Add the bot as admin, then try again.',
  'wiz.step1.errInviteLink':
    'Invite links cannot be resolved by the Bot API. Forward a post from the channel, send @username, or its -100… ID.',

  // --- wizard step 2: subscriptions ------------------------------------------
  'wiz.step2.title': 'Subscriptions',
  'wiz.step2.prompt':
    'Add up to 10 required channels or chats, one by one. Send another channel to add more than one.',
  'wiz.step2.remove': 'Remove «{name}»',
  'wiz.step2.add': 'Add «{name}»',
  'wiz.step2.noRequired': 'No required channels',
  'wiz.step2.next': 'Next',
  'wiz.step2.maxReached':
    'You can add up to 10 required channels or chats.',
  'wiz.step2.duplicate':
    'This channel or chat is already in the list.',
  'wiz.step2.errRef': 'Invalid channel or chat reference.',

  // --- wizard step 3: giveaway post -----------------------------------------
  'wiz.step3.title': 'Giveaway post',
  'wiz.step3.prompt':
    'Send the ready giveaway post (text and/or media). Formatting is preserved.',
  'wiz.step3.errEmpty': 'Send a post with text or media.',
  'wiz.step3.errMedia':
    'Unsupported media type. Send text, photo or video with caption.',

  // --- wizard step 4: winners ------------------------------------------------
  'wiz.step4.title': 'Winners',
  'wiz.step4.prompt':
    'How many people will win?\nTap a button or send a number from 1 to 1000.',
  'wiz.step4.errWinners': 'Send a whole number from 1 to 1000.',

  // --- wizard step 5: start --------------------------------------------------
  'wiz.step5.title': 'Start',
  'wiz.step5.prompt': 'When should the post go to the channel: right after launch or at a set time?',
  'wiz.step5.rightAway': '🚀 Right away',
  'wiz.step5.schedule': '🗓 Schedule',
  'wiz.step5.timezoneNeeded':
    'First, tell the bot what time it is for you.',
  'wiz.step5.scheduleTitle': '🗓 Posting time',
  'wiz.step5.schedulePrompt': 'Pick an option or send a date and time.',
  'wiz.step5.scheduleHint':
    'The bot understands: 18:00 · 25.09 18:00 · tomorrow 18:00 · in 2 hours',
  'wiz.step5.in1Hour': 'In 1 hour',
  'wiz.step5.in3Hours': 'In 3 hours',
  'wiz.step5.tomorrow12': 'Tomorrow at 12:00',
  'wiz.step5.tomorrow18': 'Tomorrow at 18:00',

  // --- wizard step 6: join button text & colour ------------------------------
  'wiz.step6.title': 'Join button',
  'wiz.step6a.title': 'Button',
  'wiz.step6a.prompt':
    'What should the button under the post say?\nPick an option or send your own, up to 40 characters.',
  'wiz.step6a.note': 'The bot adds the number of participants to the button and keeps it updated.',
  'wiz.step6.presetJoin': 'Join',
  'wiz.step6.presetClaim': 'Claim',
  'wiz.step6.presetGimme': 'Gimme',
  'wiz.step6.presetGetIt': 'Get it',
  'wiz.step6.presetClaimGift': 'Claim the gift',
  'wiz.step6.presetTakePart': 'Take part',
  'wiz.step6.customText': '✏️ Custom text',
  'wiz.step6.customPrompt': 'Send the button text, up to 40 characters.',
  'wiz.step6.errJoinEmpty': "The button text can't be empty.",
  'wiz.step6.errJoinTooLong':
    'The button text must be 40 characters or fewer.',
  'wiz.step6b.title': '🎨 Button colour',
  'wiz.step6b.prompt': 'Telegram will colour the whole button under the post.',
  'wiz.step6.colorGreen': 'Green',
  'wiz.step6.colorBlue': 'Blue',
  'wiz.step6.colorRed': 'Red',
  'wiz.step6.colorDefault': 'Default',

  // --- wizard step 7: results ending -----------------------------------------
  'wiz.step7.title': 'Results',
  'wiz.step7.prompt':
    'When to announce the results:\nat a set time or when enough people have joined?',
  'wiz.step7.byTime': '⏱ By time',
  'wiz.step7.byCount': '👥 By participant count',
  'wiz.step7a.title': '👥 How many participants are needed',
  'wiz.step7a.prompt': 'The results come as soon as this number is reached.',
  'wiz.step7a.fallback':
    'If it is not reached, the results will still come on {when}.',
  'wiz.step7b.title': '🏁 Results time',
  'wiz.step7b.prompt': 'Pick an option or send a date and time.',
  'wiz.step7b.hint':
    'The bot understands: 30.09 18:00 · tomorrow 18:00 · in 3 days',
  'wiz.step7.preset1': 'In 1 day',
  'wiz.step7.preset3': 'In 3 days',
  'wiz.step7.preset7': 'In 7 days',
  'wiz.step7.errDateFormat':
    "I couldn't read that date. Try `30.09 18:00`, `tomorrow 18:00` or `in 3 days`.",
  'wiz.step7.errTimeFormat':
    'Send the time as `HH:MM`, for example `18:00`.',
  'wiz.step7.errPast': 'Choose a time in the future.',
  'wiz.step7.errOverflow':
    'That date is out of range. Choose a nearer date.',
  'wiz.step7c.title': 'Results in channel',
  'wiz.step7c.prompt':
    'Choose how winners are published in the run channel.',
  'wiz.step7c.separatePost': 'Separate post',
  'wiz.step7c.replyToPost': 'Reply to post',
  'wiz.step7c.editOriginal': 'Edit original post',

  // --- timezone setup (§6.3) -------------------------------------------------
  'wiz.tz.title': 'Timezone setup',
  'wiz.tz.prompt':
    'What time is it for you right now? Send it like this: `14:30`',
  'wiz.tz.errFormat': 'Send your local time like `14:30`.',

  // --- draft review & launch screen (§8.2) -----------------------------------
  'wiz.review.title': '📝 Giveaway #{id} · draft',
  'wiz.review.allSettings': 'All settings',
  'wiz.review.off': 'Off ({n})',
  'wiz.review.seePost': '👁 See the post',
  'wiz.review.launch': '✅ Launch giveaway',
  'wiz.review.postAndButton': '📝 Post and button',
  'wiz.review.entryFilters': '👥 Entry filters',
  'wiz.review.time': '🗓 Time',
  'wiz.review.results': '🏆 Results',
  'wiz.review.dailyToken': 'Daily token',
  'wiz.review.friendsOnly': 'Friends only',
  'wiz.review.dailyTokenOn': '🎁 Daily token: on',
  'wiz.review.dailyTokenOff': '🎁 Daily token: off',
  'wiz.review.friendsOnlyOn': '👥 Friends only: on',
  'wiz.review.friendsOnlyOff': '👥 Friends only: off',
  'wiz.review.deleteDraft': '🗑 Delete draft',
  'wiz.review.menu': '🏠 Menu',
  'wiz.review.previewText': 'Post preview',
  'wiz.postEdit.note': 'Edit the post or the button under it.',
  'wiz.postEdit.editPost': '✏️ Edit post',
  'wiz.postEdit.postButton': '🔘 Post button',
  'wiz.cancelled': 'Giveaway creation cancelled.',
  'wiz.deleted': 'Draft deleted.',

  // --- review table labels (§4.1 A) ------------------------------------------
  'review.post': 'Post',
  'review.postHeading': '📝 POST',
  'review.resultsHeading': '🏆 RESULTS',
  'review.postOwn': 'your own, {summary}',
  'review.channel': 'Channel',
  'review.picture': 'Picture',
  'review.media': 'Media',
  'review.button': 'Button',
  'review.buttonColour': 'Button colour',
  'review.winners': 'Winners',
  'review.start': 'Start',
  'review.resultsTrigger': 'Results trigger',
  'review.resultsInChannel': 'Results in channel',
  'review.entryFilters': 'Entry filters',
  'review.tokens': 'Tokens',
  'review.status': 'Status',
  'review.participants': 'Participants',
  'review.results': 'Results',
  'review.perFriend': 'Per friend',
  'review.dailyToken': 'Daily token',
  'review.friendsOnly': 'Friends only',
  'review.subscription': 'Subscription',
  'review.captcha': 'Captcha',
  'wiz.filters.condition': 'Condition',
  'wiz.filters.now': 'Now',
  'wiz.filters.subscription': '📌 Subscription',
  'wiz.filters.humanCheck': '🧩 Human check',
  'wiz.filters.premiumOnly': '💎 Premium only',
  'wiz.filters.level': '⭐ Level',
  'wiz.filters.boosts': '⚡ Boosts',
  'wiz.filters.on': 'on',
  'wiz.filters.off': 'off',
  'wiz.filters.any': 'any',
  'wiz.filters.notNeeded': 'not needed',
  'wiz.filters.none': 'none',
  'wiz.filters.whatChecks': 'What each condition checks',
  'wiz.filters.checkSubscription': 'Subscription: the participant must be subscribed to the required channels.',
  'wiz.filters.checkHuman': 'Human check: a check on the entry page that filters out bots.',
  'wiz.filters.checkPremium': 'Premium: only accounts with Telegram Premium.',
  'wiz.filters.checkLevel': 'Level: how complete the account looks. Level 1 needs a username or a profile photo. Level 2 needs both. Below the threshold, no token.',
  'wiz.filters.checkBoosts': 'Boosts: the participant must boost the channel.',
  'wiz.filters.requiredChannels': '📌 Required channels',
  'wiz.filters.captchaOn': '🧩 Captcha: on',
  'wiz.filters.captchaOff': '🧩 Captcha: off',
  'wiz.filters.premiumYes': '💎 Premium: yes',
  'wiz.filters.premiumNo': '💎 Premium: no',
  'wiz.filters.accountLevel': '⭐ Account level',
  'wiz.filters.boostsButton': '⚡ Boosts',
  'wiz.filters.back': '← To the giveaway',
  'review.on': 'On',
  'review.offLabel': 'Off',
  'review.settings': 'Setting',
  'review.value': 'Value',
  'review.withMedia': 'with media',
  'review.textOnly': 'text only',
  'review.photo': 'Photo',
  'review.video': 'Video',
  'review.gif': 'GIF',
  'review.document': 'Document',
  'review.separatePost': 'Separate post',
  'review.replyToPost': 'Reply to post',
  'review.editOriginal': 'Edit original post',
  'review.byTime': 'By time',
  'review.byCount': 'By participant count',
  'review.targetCount': 'Target count',
  'review.fallbackNote': 'Fallback draw after 6 months',
  'review.tokenPerFriend': '+1 token',
  'review.tokenFriend5': '5th friend +2 more',
  'review.tokenFriend10': '10th friend +5 more',
  'review.tokenDailyNote': 'daily return visit',
  'review.joinButton': 'Join button',
  'review.characters.one': '{n} character',
  'review.characters.few': '{n} characters',
  'review.characters.many': '{n} characters',
  'review.characters.other': '{n} characters',

  // --- launch confirmation & posted notification -----------------------------
  'launch.confirm':
    'Launch giveaway #{id} now? The post goes out in «{channel}» right away.',
  'launch.confirmScheduled':
    'Launch giveaway #{id} now? The post goes out in «{channel}» at {time}.',
  'launch.yes': 'Yes, launch',
  'launch.no': 'No',
  'launch.posted': 'Giveaway #{id} is posted in «{channel}».',
  'launch.cancelled': 'Launch cancelled.',

  // --- active giveaway management card (§4.1; §8.4) --------------------------
  'manage.title': 'GIVEAWAY #{id}',
  'manage.status': 'Status',
  'manage.statusRunning': 'running',
  'manage.statusScheduled': 'scheduled',
  'manage.statusFinished': 'finished',
  'manage.statusCancelled': 'cancelled',
  'manage.statusDraft': 'draft',
  'manage.statusVerifying': 'verifying',
  'manage.channel': 'Channel',
  'manage.participants': 'Participants',
  'manage.participantsSummary': '{n} · tokens: {tokens}',
  'manage.winners': 'Winners',
  'manage.results': 'Results',
  'manage.allSettings': 'All settings',
  'manage.edit': 'Edit',
  'manage.linkTrackers': 'Link trackers',
  'manage.drawNow': 'Draw the results now',
  'manage.cancelGiveaway': 'Cancel giveaway',
  'manage.openPost': 'Open post',
  'manage.drawConfirm': 'Draw the results for giveaway #{id} now?',
  'manage.drawYes': 'Yes, draw',
  'manage.cancelConfirm':
    "Cancel giveaway #{id}? This can't be undone.",
  'manage.cancelYes': 'Yes, cancel',
  'manage.cancelDone': 'Giveaway #{id} was cancelled.',
  'manage.back': '← Back',

  // --- edit running giveaway (§8.5) -------------------------------------------
  'edit.title': 'What to change in giveaway #{id}',
  'edit.blockquote':
    'The text, picture and button change right in the channel. New conditions apply to people who join after the edit, and to the winners check.',
  'edit.postAndButton': 'Post and button',
  'edit.entryFilters': 'Entry filters',
  'edit.time': 'Time',
  'edit.results': 'Results',
  'edit.dailyToken': 'Daily token',
  'edit.saved': 'Changes saved.',
  'edit.conflict':
    'The giveaway was changed elsewhere. Showing the latest version.',
  'edit.onlyScheduled':
    'The start time can only be changed while the giveaway is scheduled.',
  'edit.notAllowed':
    "Giveaway #{id} can't be edited in its current state.",

  // --- participant conditions screen (§4.1 C; §8.6) --------------------------
  'conditions.title': '🎟 Giveaway #{id} in «{channel}»',
  'conditions.blockquote':
    'Meet the conditions below and tap «Join». The bot checks everything and gives you a token.',
  'conditions.subscription': 'Subscription to «{channel}»',
  'conditions.subscriptionUnverifiable': 'Subscription to «{channel}» (unverifiable)',
  'conditions.captcha': 'Captcha',
  'conditions.premium': 'Telegram Premium required',
  'conditions.accountLevel':
    'Account level at least {level}: yours is {current}',
  'conditions.channelBoosts': 'Boost «{channel}» {count} times',
  'conditions.channelBoostsDetail': 'Boost {required} times (yours is {have})',
  'conditions.countries': 'Countries',
  'conditions.countriesAllowed': 'Available only from: {countries}',
  'conditions.countriesUnknown':
    'Country could not be determined; available only from: {countries}',
  'conditions.oneDevice': 'One device, one entry',
  'conditions.oneDeviceNote':
    'One Telegram account can enter once.',
  'conditions.subscribe': 'Subscribe to «{channel}»',
  'conditions.join': 'Join',
  'conditions.checkAgain': 'Check again',
  'conditions.openPost': 'Open post',
  'conditions.met': 'Met',
  'conditions.notMet': 'Not met',
  'conditions.friendsOnly':
    'This giveaway is only for invited friends.',
  'conditions.alreadyJoined': 'You have already joined this giveaway.',
  'conditions.giveawayEnded': 'This giveaway has ended.',
  'conditions.giveawayCancelled': 'This giveaway was cancelled.',

  // --- my giveaways list (§4.1 B; §8.3) --------------------------------------
  'mygiveaways.title': 'My giveaways',
  'mygiveaways.empty': 'You have no giveaways yet.',
  'mygiveaways.item':
    '{status} #{id} · {channel} · {participants}',
  'mygiveaways.statusRunning': '🟢',
  'mygiveaways.statusScheduled': '🕓',
  'mygiveaways.statusDraft': '📝',
  'mygiveaways.statusFinished': '🏁',
  'mygiveaways.statusCancelled': '⛔',
  'mygiveaways.page': 'Page {page}',
  'mygiveaways.prevPage': 'Previous',
  'mygiveaways.nextPage': 'Next',

  // --- profile & stars/stats (§4.3; §8.9) ------------------------------------
  'profile.title': 'PROFILE',
  'profile.breadcrumb': 'Main menu › Profile',
  'profile.summary': 'Stars: {balance}',
  'profile.starsLine': 'Stars',
  'profile.statsLine': 'Stats',
  'profile.info':
    'Stars shows your balance and spending options. Stats shows your giveaways and wins.',
  'profile.stars': 'Stars',
  'profile.stats': 'Stats',
  'stars.title': 'Stars',
  'stars.balance': 'Balance: {balance}',
  'stars.info':
    'Your Stars balance and history. Withdrawals are not available in Phase 1.',
  'stars.history': 'History',
  'stars.noHistory': 'No Stars activity yet.',
  'stars.withdraw': 'Withdraw',
  'stars.withdrawUnavailable':
    'Withdrawals will be available later.',
  'stats.title': 'Stats',
  'stats.giveaways': 'Giveaways: {n}',
  'stats.wins': 'Wins: {n}',
  'stats.participants': 'Participants: {n}',
  'stats.empty': 'No stats yet.',

  // --- referrals (§4.4; §8.8) ------------------------------------------------
  'referrals.title': 'Referrals',
  'referrals.description':
    "Invite friends with your personal link. As a partner you'll earn a share of the bot's revenue or equivalent rewards from invited users in future updates.",
  'referrals.yourLink': 'Your link: {link}',
  'referrals.invited': 'Invited users: {n}',
  'referrals.share': 'Share link',
  'referrals.empty': 'No invited users yet.',
  'referrals.rewardNote':
    '+1 token for each friend; +2 more for the 5th friend and +5 more for the 10th friend.',

  // --- commands (§4.5; §8.11) ------------------------------------------------
  'commands.title': 'Commands',
  'commands.start': '/start — open the main menu',
  'commands.menu': '/menu — show the main menu',
  'commands.giveaways': '/giveaways — manage your giveaways',
  'commands.profile': '/profile — view Stars and stats',
  'commands.language': '/language — change language',
  'commands.help': '/help — show commands and help',
  'commands.admin': '/admin — open the admin console',

  // --- news & support (§4.6; §8.11) ------------------------------------------
  'news.title': 'News',
  'news.open': 'Open news channel',
  'news.description': 'Follow the official bot news channel.',
  'support.title': 'Support',
  'support.open': 'Open support chat',
  'support.description':
    'Need help? Contact the official support group.',

  // --- language selector (§4.7; §8.12) ---------------------------------------
  'lang.title': 'Language',
  'lang.header': 'Language · زبان · Язык',
  'lang.explanation':
    'Choose your language below; all messages update immediately.',
  'lang.en': '🇬🇧',
  'lang.ru': '🇷🇺',
  'lang.fa': '🇮🇷',
  'lang.item': '{label}',
  'lang.itemActive': '{label} ✅',
  'lang.mainMenu': 'Main menu',
  'lang.switched': 'Language changed.',
  'lang.current': 'Current language: {language}',

  // --- admin console (§11.2) -------------------------------------------------
  'adm.title': 'Admin console',
  'adm.denied': 'Admin access is required.',
  'adm.menu.overview': 'Overview',
  'adm.menu.broadcast': 'Broadcast',
  'adm.menu.giveaways': 'Giveaways',
  'adm.menu.users': 'Users',
  'adm.menu.admins': 'Admins',
  'adm.menu.audit': 'Audit log',
  'adm.overview.title': 'Overview',
  'adm.overview.mau': 'MAU estimate (30 days): {n}',
  'adm.overview.activeGiveaways': 'Active giveaways: {n}',
  'adm.overview.participantsToday': 'Participants today: {n}',
  'adm.overview.queueDepth': 'Task queue depth: {n}',
  'adm.broadcast.title': 'Broadcast',
  'adm.broadcast.compose': 'Send the broadcast text.',
  'adm.broadcast.empty': 'Write the broadcast text first.',
  'adm.broadcast.preview': 'Preview',
  'adm.broadcast.confirm':
    'Send broadcast to all active users?',
  'adm.broadcast.send': 'Send broadcast',
  'adm.broadcast.cancel': 'Cancel broadcast',
  'adm.broadcast.jobs': 'Running broadcasts',
  'adm.broadcast.sent': 'Sent: {sent}',
  'adm.broadcast.failed': 'Failed: {failed}',
  'adm.broadcast.none': 'No active broadcasts.',
  'adm.giveaways.title': 'Giveaways',
  'adm.giveaways.searchPrompt':
    'Send a giveaway ID, owner or channel to search.',
  'adm.giveaways.forceCancel': 'Force cancel',
  'adm.giveaways.forceDraw': 'Force draw',
  'adm.giveaways.view': 'View card',
  'adm.giveaways.notFound': 'No matching giveaways.',
  'adm.users.title': 'Users',
  'adm.users.searchPrompt':
    'Send a Telegram user ID to look up.',
  'adm.users.block': 'Block user',
  'adm.users.unblock': 'Unblock user',
  'adm.users.tokens': 'Tokens: {n}',
  'adm.users.wins': 'Wins: {n}',
  'adm.users.participations': 'Participations: {n}',
  'adm.users.notFound': 'User not found.',
  'adm.users.blocked': 'User blocked.',
  'adm.users.unblocked': 'User unblocked.',
  'adm.admins.title': 'Admins',
  'adm.admins.add': 'Add admin',
  'adm.admins.remove': 'Remove admin',
  'adm.admins.role': 'Role',
  'adm.admins.roleSuper': 'super',
  'adm.admins.roleOperator': 'operator',
  'adm.admins.roleSupport': 'support',
  'adm.admins.prompt':
    'Send the Telegram user ID and role.',
  'adm.admins.superOnly':
    'Only super admins can manage admins.',
  'adm.admins.added': 'Admin added.',
  'adm.admins.removed': 'Admin removed.',
  'adm.audit.title': 'Audit log',
  'adm.audit.empty': 'No audit entries yet.',
  'adm.audit.entry': '{admin} · {action} · {time}',
  'adm.action.broadcast': 'Broadcast',
  'adm.action.cancelGiveaway': 'Cancel giveaway',
  'adm.action.draw': 'Force draw',
  'adm.action.blockUser': 'Block user',
  'adm.action.unblockUser': 'Unblock user',
  'adm.action.addAdmin': 'Add admin',
  'adm.action.removeAdmin': 'Remove admin',

  // --- draw results & notes (§9.5, §9.7) -------------------------------------
  'draw.resultsTitle': '🎉 Giveaway #{id} results',
  'draw.resultsIntro':
    'Giveaway #{id} in «{channel}» has ended. Congratulations to the winners!',
  'draw.rank': 'Rank',
  'draw.winner': 'Winner',
  'draw.participants.one': '{n} participant entered',
  'draw.participants.few': '{n} participants entered',
  'draw.participants.many': '{n} participants entered',
  'draw.participants.other': '{n} participants entered',
  'draw.fewerParticipants':
    'Only {n} participants entered — fewer participants than winners, so every participant wins.',
  'draw.redrawn': 'Redrawn for {n} removed winners.',
  'draw.fingerprint': 'Provably fair draw',
  'draw.commitHash': 'Commit hash: {hash}',
  'draw.seed': 'Revealed seed: {seed}',
  'draw.resultsChannelNote': 'Results published in «{channel}».',
  'draw.ownerDm': 'Results for giveaway #{id}',
  'draw.winnerDm': 'You won giveaway #{id} in «{channel}». Winners: {n}.',
  'draw.ownerUsers': 'Participants: {n}',
  'draw.ownerFake': 'Fake entries: {n}',
  'draw.ownerWinners': 'Winners',
  'draw.cancelledNotice':
    'This giveaway was cancelled by the owner.',

  // --- tokens (§4.1 TOKENS; §8.8) --------------------------------------------
  'tokens.title': 'Tokens',
  'tokens.balance': 'Token balance: {n}',
  'tokens.perFriend': 'Per friend',
  'tokens.firstToken': 'First entry token',
  'tokens.friendBonus5': '5th friend +2 more',
  'tokens.friendBonus10': '10th friend +5 more',
  'tokens.dailyToken': 'Daily token',
  'tokens.dailyTokenNote': 'A daily return visit grants a token.',
  'tokens.dailyClaimed': 'Daily token claimed.',
  'tokens.dailyAlreadyClaimed':
    "You already claimed today's token.",
  'tokens.friendsOnly': 'Friends only',
  'tokens.referralGrant': 'Referral token: +{n}',
  'tokens.entryGrant': 'Entry token: +{n}',
  'tokens.ledgerEmpty': 'No token history yet.',
  'tokens.count.one': '{n} token',
  'tokens.count.few': '{n} tokens',
  'tokens.count.many': '{n} tokens',
  'tokens.count.other': '{n} tokens',

  // --- results helpers (§7.1 R3; QA §3) --------------------------------------
  'validate.requiredChannels': 'You can add up to 10 required channels or chats.',
  'validate.winnerCount': 'Winner count must be a whole number from 1 to 1000.',
  'validate.joinBtnEmpty': 'Join button text cannot be empty.',
  'validate.joinBtnTooLong': 'Join button text can be at most 40 characters.',
  'validate.joinBtnStyle': 'Choose a valid join button colour.',
  'validate.resultsInChannel': 'Choose how results are posted in the channel.',
  'validate.endCondition': 'Choose whether results are drawn by time or by participant count.',
  'validate.targetCount': 'Participant target must be a whole number greater than 0.',
  'validate.fallbackAt': 'The 6-month fallback draw time is missing or invalid.',
  'validate.endAt': 'The results time must be after the giveaway starts.',
  'validate.input': 'That giveaway data is not valid. Please review the draft.',
  'validate.version': 'This giveaway was updated elsewhere. Refresh and try again.',
  'validate.notEditable': 'This giveaway can no longer be edited.',
  'validate.friendsOnlyLocked': 'Friends only cannot be changed while the giveaway is running.',
  'validate.scheduledAtLocked': 'The scheduled start time can only be changed before the giveaway starts.',

  'results.more': '+{n} more',
  'results.participants.one': '{n} participant',
  'results.participants.few': '{n} participants',
  'results.participants.many': '{n} participants',
  'results.participants.other': '{n} participants',

  // --- Mini App (spec §12; feature §4.2) ------------------------------------
  'ma.verify': 'Verify',
  'ma.scheduled': 'scheduled',
  'ma.claim': 'Claim daily token',
  'ma.empty': 'No active giveaways yet.',
  'ma.botNotAdmin': 'The bot is not admin in this channel. Ask the owner to fix this.',
  'ma.winners': 'Winners: {n}',
  'ma.participants': 'Participants: {n}',
  'ma.live': 'Live giveaway',
  'ma.joinTitle': 'Join Giveaway',
  'ma.giveawayId': '#giveaway-{id}',
  'ma.endsIn': 'Ends in',
  'ma.days': 'Days',
  'ma.hrs': 'Hrs',
  'ma.mins': 'Mins',
  'ma.secs': 'Secs',
  'ma.requiredChannels': 'Required channels',
  'ma.subscribe': 'Subscribe',
  'ma.language': 'Language',
  'ma.langEn': 'English',
  'ma.langFa': 'فارسی',
  'ma.langRu': 'Русский',
  'ma.freeEntry': 'Free to enter',
  'ma.entryConfirmed': 'Entry confirmed',
  'ma.endsAtTarget': 'Ends at {n} participants',
};

export const catalog = en;
export default en;
