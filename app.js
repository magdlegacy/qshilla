/* ============================================================
   Q Shilla — نسخة أولى (وضع تجريبي بدون سيرفر)
   واجهة محادثات عربية RTL، تعمل من الملف مباشرة أو من أي هوست ثابت.
   طبقة البيانات هنا localStorage. في النسخة الحقيقية تتبدل بـ Supabase
   (نفس الدوال: listChats / getChat / sendMessage / createChat).
   ============================================================ */
(function () {
  'use strict';

  // ====== مكان واحد لتغيير اسم التطبيق ======
  const APP = { name: 'Q Shilla', tagline: 'محادثاتك أنت وأصدقاؤك. بسيطة، بالعربية، وبلا إعلانات.', icon: 'icons/icon-192.png' };
  // ====== إعدادات الباك إند (تتغير من مكان واحد) ======
  const CFG = {
    url: window.QSHILLA_SUPABASE_URL || '',
    key: window.QSHILLA_SUPABASE_KEY || '',
    ai: window.QSHILLA_AI_ENDPOINT || '/api/ai'
  };
  const LIVE = !!(CFG.url && CFG.key);
  let sb = null;
  /* Boot must never hang on the network: every startup request gets a
     hard timeout, and the UI paints from cache first (v116 fix --
     the app sat on the boot screen forever when a request stalled). */
  const withTimeout = (promise, ms, fallback) => Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise((r) => setTimeout(() => r(fallback), ms))
  ]);
  const fetchT = (url, opts, ms) => {
    const o = Object.assign({}, opts || {});
    try {
      const ctl = new AbortController();
      o.signal = ctl.signal;
      setTimeout(() => { try { ctl.abort(); } catch (e) {} }, ms || 4000);
    } catch (e) {}
    return fetch(url, o);
  };
  let draft = { name: '', phone: '', pass: '' };
  /* ---------------- اللغة ---------------- */
  const I18N = {
    ar: {
      tagline: 'محادثاتك أنت وأصدقاؤك. بسيطة، بالعربية، وبلا إعلانات.',
      yourName: 'اسمك', mobile: 'رقم الموبايل', login: 'دخول',
      free: 'مجاني بالكامل', noFees: 'بلا رسوم', yourData: 'بياناتك ملكك',
      searchChats: 'ابحث في المحادثات', greet: 'أهلاً',
      tabChats: 'المحادثات', tabUpdates: 'التحديثات', tabCalls: 'المكالمات', typing: 'يكتب الآن…', lastSeenAt: 'آخر ظهور', forward: 'إعادة توجيه', forwarded: 'تمت إعادة التوجيه', deleteForMe: 'حذف لديّ', deleteForEveryone: 'حذف لدى الجميع', clearChat: 'مسح المحادثة', deleteChat: 'حذف المحادثة', chatCleared: 'تم مسح المحادثة', chatDeleted: 'تم حذف المحادثة', chatInfo: 'معلومات المحادثة', groupInfo: 'معلومات المجموعة', membersList: 'الأعضاء', statusReply: 'الرد على الحالة…', replySent: 'تم إرسال الرد', callsTitle: 'المكالمات', noCalls: 'لا توجد مكالمات بعد', noCallsHint: 'مكالماتك الصوتية والفيديو ستظهر هنا', clearCallHistory: 'مسح سجل المكالمات', callHistoryCleared: 'تم مسح سجل المكالمات', missedCall: 'مكالمة فائتة', incomingCall: 'واردة', outgoingCall: 'صادرة', declinedCall: 'مرفوضة', cancelledCall: 'ملغاة', noAnswerCall: 'لا رد', unreadMsgs: 'رسائل غير مقروءة', savePhoto: 'حفظ', sharePhoto: 'مشاركة', emoji: 'رموز تعبيرية', react: 'تفاعل', recentUpdates: 'التحديثات الأخيرة', noStatusYet: 'لا توجد حالات بعد — اضغط «حالتي» لإضافة أول حالة', tabNumbers: 'جهات الاتصال', tabSettings: 'الإعدادات', filterAll: 'الكل', filterUnread: 'غير المقروءة', filterGroups: 'المجموعات',
      profile: 'الملف الشخصي', appearance: 'المظهر', options: 'الإعدادات',
      profileHint: 'الاسم الذي يظهر لأصدقائك', saveName: 'حفظ الاسم',
      downloadApp: 'تحميل التطبيق للأندرويد', themeColor: 'المظهر واللون', logout: 'تسجيل الخروج',
      language: 'اللغة', arabic: 'العربية', english: 'English', currentLanguage: 'لغة التطبيق',
      newChat: 'محادثة جديدة', pickHint: 'اختر شخصًا واحدًا للمحادثة الفردية، أو أكثر من شخص لإنشاء مجموعة.',
      groupName: 'اسم المجموعة (عند اختيار أكثر من شخص)', startChat: 'ابدأ المحادثة',
      numbersTitle: 'جهات الاتصال',
      appOnlyTitle: 'جهات الاتصال داخل التطبيق فقط',
      appOnlyBody: 'لعرض أرقام هاتفك، افتح Q Shilla من التطبيق المُثبَّت، لا من المتصفح.',
      downloadBtn: 'تحميل التطبيق',
      askTitle: 'هل نقرأ أرقام هاتفك؟',
      askBody: 'سنقرأ الأسماء والأرقام من هاتفك لنعرض لك من بين أصدقائك من يستخدم Q Shilla. تُرسَل الأرقام إلى الخادم للمطابقة فقط.' ,
      allowBtn: 'السماح بالوصول إلى جهات الاتصال',
      deniedTitle: 'الوصول إلى جهات الاتصال غير مسموح',
      deniedBody: 'بدون الإذن لا يمكن عرض من بين أصدقائك من يستخدم التطبيق. يمكنك فتح الإعدادات والسماح بالوصول.',
      openSettings: 'فتح الإعدادات', tryAgain: 'إعادة المحاولة',
      preparing: 'جارٍ تجهيز جهات الاتصال…', problemTitle: 'حدثت مشكلة',
      problemBody: 'تعذّرت قراءة جهات الاتصال من الهاتف.', noContacts: 'لا توجد جهات اتصال على الهاتف',
      invite: 'دعوة',
      countLine: '{0} جهة اتصال — {1} منهم عندهم Q Shilla',
      inviteText: 'جرّب Q Shilla — محادثاتنا بقت هنا: https://magdlegacy.github.io/qshilla/',
      logoutDone: 'تم تسجيل الخروج', nameSaved: 'تم تحديث الاسم',
      needName: 'اكتب اسمك', needPhone: 'اكتب رقم هاتف صحيحًا',
      rateLimit: 'محاولات كثيرة — انتظر قليلًا ثم أعد المحاولة',
      genericError: 'تعذّر إكمال العملية الآن — أعد المحاولة',
      signupError: 'تعذّر إنشاء الحساب الآن — أعد المحاولة',
      linkCopied: 'تم نسخ الرابط', cantShare: 'تعذّرت المشاركة',
      chatNotCreated: 'لم تُنشأ المحادثة', pickSomeone: 'اختر شخصًا أولًا', groupDefault: 'مجموعة جديدة',
      noChats: 'لا توجد محادثات بعد', noChatsHint: 'ابدأ محادثة من زر + أو من تبويب جهات الاتصال',
      noContactsHint: 'إن لم تظهر الأرقام، تأكد من السماح بالوصول إلى جهات الاتصال',
      searchNumbers: 'ابحث بالاسم أو الرقم', noResults: 'لا توجد نتائج',
      today: 'اليوم', yesterday: 'أمس', noName: 'بلا اسم', members: '{0} أعضاء',
      online: 'متصل الآن', lastSeen: 'آخر ظهور أمس', back: 'رجوع', search: 'بحث', menu: 'القائمة',
      preparingChat: 'جارٍ تجهيز المحادثة…', photo: 'صورة', voiceNote: 'رسالة صوتية', voice: 'رسالة صوتية', close: 'إغلاق', cancel: 'إلغاء', fileMsg: 'ملف', downloadFile: 'تحميل الملف', notifDenied: 'الإشعارات غير مسموحة — فعّلها من إعدادات الهاتف', notifUnsupported: 'الإشعارات غير متاحة هنا — حدّث التطبيق', notifSent: 'تم إرسال إشعار تجريبي', noSearchResults: 'لا توجد نتائج للبحث', searchInChat: 'ابحث في المحادثة', deleteStatus: 'حذف الحالة', viewMyStatus: 'عرض حالتي', statusDeleted: 'تم حذف الحالة', groupNeedTwo: 'اختر شخصين على الأقل للمجموعة', dmOneOnly: 'المحادثة الفردية لشخص واحد', lists: 'القوائم', broadcast: 'رسائل جماعية', starredMsgs: 'الرسائل المميزة بنجمة', linkedDevices: 'الأجهزة المرتبطة', account: 'الحساب', appLanguage: 'لغة التطبيق', thisDevice: 'هذا الجهاز', noStarred: 'لا توجد رسائل مميزة بعد', broadcastHint: 'اختر المحادثات واكتب رسالة واحدة تصل للجميع', broadcastSent: 'تم إرسال الرسالة الجماعية', archivedChats: 'المحادثات المؤرشفة',
      contactInfo: 'بيانات جهة الاتصال', groupInfo: 'بيانات الجروب', mediaLinksDocs: 'الوسائط والروابط والمستندات', aboutLabel: 'نبذة', wallpaper: 'خلفية المحادثة', wallTitle: 'خلفية المحادثة', wallSub: 'اختر خلفية تناسب ذوقك',
      wallBody: 'اختر صورة من صورك أو خلفية جاهزة. تُحفظ على هذا الجهاز وتظهر في كل المحادثات.',
      wallSaved: 'تم حفظ الخلفية', wallGlow: 'توهج ذهبي', wallNoir: 'أسود مطفي', wallGrain: 'نسيج داكن',
      wallMesh: 'شبكة ناعمة', wallWine: 'عنابي عميق', wallPhoto: 'من صوري',
      pickPhoto: 'اختيار صورة من صوري', photoReady: 'تم وضع صورتك خلفية للمحادثة', photoTooBig: 'تعذّر استخدام الصورة، جرّب صورة أصغر',
      bubbleTitle: 'لون الفقاعات', bubbleWa: 'أخضر واتساب',      wallWa: 'دعائم واتساب', wallWaPlain: 'أسود داكن', wallWaSlate: 'رمادي داكن', wallWaGreen: 'أخضر داكن',
      wallWaNavy: 'كحلي داكن', wallWaDots: 'نقاط', wallWaLines: 'خطوط مائلة', wallWaDoodle: 'زخرفة داكنة',
 bubbleGold: 'ذهبي معدني', bubbleRoyal: 'عنابي ملكي',
      save: 'حفظ', wallPreviewMsg: 'هذه معاينة للخلفية',
      takePhoto: 'التقاط صورة', fromGallery: 'اختيار من المعرض', viewPhoto: 'عرض الصورة', removePhoto: 'إزالة الصورة',
      cropPhoto: 'قصّ الصورة', cropHint: 'حرّك الصورة وكبّرها ثم احفظ', zoom: 'تكبير', save: 'حفظ',
      photoSaved: 'تم حفظ الصورة', photoSaveFailed: 'تعذّر حفظ الصورة', photoRemoved: 'تمت إزالة الصورة', changePhoto: 'تغيير الصورة',
      reply: 'رد', copy: 'نسخ', star: 'تمييز', delMsg: 'حذف الرسالة', copied: 'تم النسخ',
      copyFailed: 'تعذّر النسخ', starred: 'تم تمييز الرسالة',
      pin: 'تثبيت', unpin: 'إلغاء التثبيت', mute: 'كتم', unmute: 'إلغاء الكتم', markUnread: 'تعليم كغير مقروء',
      archive: 'أرشفة', pinned: 'تم التثبيت', unpinned: 'أُلغي التثبيت', muted: 'تم الكتم', unmuted: 'أُلغي الكتم',
      markedUnread: 'عُلّمت كغير مقروءة', archived: 'تمت الأرشفة', showArchived: 'إظهار المؤرشفة', archivedShown: 'أُظهرت المحادثات المؤرشفة',
      themeTitle: 'المظهر', themeSub: 'أخضر زمردي في الفاتح، وأزرق ليلي في الغامق', appearanceMode:'مظهر المحادثة', modeSystem:'تلقائي', modeLight:'فاتح', modeDark:'غامق',
      themeBody: 'اختر لون التمييز، ثم خلفية المحادثة من الإعدادات. يُحفظ اختيارك على هذا الجهاز.',
      quickPreview: 'معاينة سريعة', useThis: 'استخدام هذا اللون', colorSaved: 'تم حفظ اللون',
      callOnlyApp: 'المكالمات متاحة داخل التطبيق فقط', callOnlyDm: 'المكالمات الفردية فقط',
      callIncomingAudio: 'مكالمة صوتية واردة', callIncomingVideo: 'مكالمة فيديو واردة',
      callConnecting: 'جارٍ الاتصال…', callRinging: 'يرن…', callConnected: 'متصل', callEnded: 'انتهت المكالمة',
      callDeclined: 'تم رفض المكالمة', callNoAnswer: 'لا رد', callNoMic: 'تعذّر فتح الميكروفون', call: 'مكالمة',
      callAudio: 'مكالمة صوتية', callVideo: 'مكالمة فيديو', callCameraOff: 'إيقاف الكاميرا', callCameraOn: 'تشغيل الكاميرا',
      callAnswer: 'رد', callReject: 'رفض', callMute: 'كتم', callFlip: 'تبديل', callSpeaker: 'سماعة', callEnd: 'إنهاء', callCancel: 'إلغاء',
      callGroup: 'مكالمة جماعية', callIncomingGroupAudio: 'مكالمة جماعية صوتية واردة', callIncomingGroupVideo: 'مكالمة جماعية فيديو واردة', callWaitingMembers: 'في انتظار انضمام الأعضاء…', callJoining: 'جارٍ الانضمام…', callDeclinedMember: 'رفض المكالمة', callLeftMember: 'غادر المكالمة', callYou: 'أنت', callParticipants: '{0} مشاركين', callFrom: 'من {0}',
      sending: 'لحظة…', phoneTaken: 'هذا الرقم مسجّل بالفعل', nameSaveFailed: 'لم يُحفظ الاسم — أعد المحاولة',
      msgFailed: 'لم تُرسَل الرسالة — أعد المحاولة', assistantDown: 'المساعد غير متاح الآن', version: 'الإصدار',
      myMessages: 'رسائلي', you: 'أنت', send: 'إرسال', attach: 'إرفاق', typeMsg: 'اكتب رسالة', recordVoice: 'تسجيل صوتي',
      attachTitle: 'إرفاق', attGallery: 'صورة من المعرض', attCamera: 'كاميرا', attFile: 'ملف', attLocation: 'موقعي',
      noLocation: 'تعذّر تحديد موقعك الآن', playVoice: 'تشغيل الرسالة الصوتية', playFailed: 'تعذّر تشغيل الرسالة', myLocation: 'موقعي:', recording: 'جارٍ التسجيل', cancelRec: 'إلغاء التسجيل', releaseCancel: 'أفلت للإلغاء', sendRec: 'إرسال التسجيل',
      micDenied: 'يرجى السماح باستخدام الميكروفون من إعدادات الهاتف', noMic: 'التسجيل غير متاح هنا', tooBig: 'التسجيل طويل جدًا', selfSub: 'مساحة خاصة بك', oneToOne: 'محادثة فردية', newGroup: 'مجموعة جديدة',
      addFriend: 'إضافة صديق', addFriendHint: 'اكتب رقم صديقك — إن كان لديه حساب فستُفتح محادثة، وإلا فستُرسَل إليه دعوة.',
      numberPlaceholder: 'رقم الهاتف', openOrInvite: 'فتح المحادثة أو إرسال دعوة',
      notRegistered: 'هذا الرقم بلا حساب — تم تجهيز الدعوة', sayHi: 'ابدأ المحادثة', status:'الحالات', myStatus:'حالتي', addStatus:'إضافة حالة', statusText:'حالة نصية', statusPhoto:'حالة بصورة', statusHint:'اكتب حالتك…', statusPublish:'نشر الحالة', statusSaved:'تم نشر الحالة', statusFailed:'تعذّر نشر الحالة', statusTap:'اضغط للإضافة', offline:'غير متصل', offlineQueued:'ستُرسَل عند عودة الاتصال', queued:'في الانتظار', sendingQueued:'جارٍ إرسال الرسائل المعلّقة…', backOnline:'عاد الاتصال', statusView:'مشاهدة الحالة',
      privacy:'الخصوصية', notifications:'الإشعارات', chatSettings:'المحادثات', storageData:'التخزين والبيانات', appLock:'قفل التطبيق', help:'المساعدة', inviteFriend:'دعوة صديق', about:'عن التطبيق',
      lastSeenPrivacy:'آخر ظهور ومتصل الآن', profilePhotoPrivacy:'صورة الملف الشخصي', aboutPrivacy:'نبذة عني', statusPrivacy:'الحالة', everyone:'الجميع', myContacts:'جهات اتصالي', nobody:'لا أحد', readReceipts:'مؤشرات قراءة الرسائل', readReceiptsHint:'إظهار علامتي الصح الزرقاوين عند قراءة رسائلك', privacyHint:'تُحفظ اختيارات الخصوصية على هذا الجهاز.',
      msgNotifications:'إشعارات الرسائل', showPreview:'إظهار معاينة الرسالة', notifSound:'صوت الإشعارات', vibration:'الاهتزاز', groupNotifications:'إشعارات المجموعات', testNotification:'تجربة إشعار', notifHint:'قد يطلب المتصفح أو الهاتف السماح بالإشعارات أول مرة.',
      enterSend:'الإرسال بزر Enter', fontSize:'حجم خط الرسائل', fontSmall:'صغير', fontMedium:'متوسط', fontLarge:'كبير', mediaAutoDownload:'تنزيل الوسائط تلقائيًا', onWifi:'عند الاتصال بـ Wi-Fi', onMobile:'عند استخدام بيانات الهاتف', keepArchived:'الاحتفاظ بالمحادثات المؤرشفة', chatBackup:'نسخة احتياطية للمحادثات', exportChats:'تصدير نسخة JSON', backupDone:'تم تجهيز النسخة الاحتياطية',
      storageUsed:'المساحة المستخدمة على هذا الجهاز', clearCache:'مسح ذاكرة التخزين المؤقت', cacheCleared:'تم مسح ذاكرة التخزين المؤقت', chatsCount:'المحادثات', messagesCount:'الرسائل',
      setPin:'تعيين رمز PIN', changePin:'تغيير رمز PIN', removePin:'إزالة رمز PIN', currentPin:'رمز PIN الحالي', newPin:'رمز PIN جديد (4 إلى 6 أرقام)', confirmPin:'تأكيد رمز PIN', pinSaved:'تم حفظ رمز PIN', pinRemoved:'تمت إزالة رمز PIN', pinWrong:'رمز PIN غير صحيح', pinMismatch:'الرمزان غير متطابقين', pinShort:'اكتب من 4 إلى 6 أرقام', lockAfter:'القفل بعد مغادرة التطبيق', immediately:'فورًا', after1m:'بعد دقيقة', after15m:'بعد 15 دقيقة', after30m:'بعد 30 دقيقة', enterPin:'أدخل رمز PIN', unlock:'فتح', appLocked:'التطبيق مقفل', lockHint:'يُحفظ الرمز مشفرًا على هذا الجهاز فقط.',
      helpBody:'Q Shilla تطبيق محادثات بسيط: محادثات فردية ومجموعات وحالات ومكالمات. الإعدادات والخلفيات ورمز القفل تُحفظ على هذا الجهاز.', saved:'تم الحفظ', on:'تشغيل', off:'إيقاف', pickHintGroup: 'اختر أكثر من شخص واكتب اسم المجموعة'
    },
    en: {
      tagline: 'Chats with your friends. Simple, no ads.',
      yourName: 'Your name', mobile: 'Mobile number', login: 'Sign in',
      free: 'Completely free', noFees: 'No fees', yourData: 'Your data is yours',
      searchChats: 'Search chats', greet: 'Hi',
      tabChats: 'Chats', tabUpdates: 'Updates', tabCalls: 'Calls', typing: 'typing…', lastSeenAt: 'Last seen', forward: 'Forward', forwarded: 'Forwarded', deleteForMe: 'Delete for me', deleteForEveryone: 'Delete for everyone', clearChat: 'Clear chat', deleteChat: 'Delete chat', chatCleared: 'Chat cleared', chatDeleted: 'Chat deleted', chatInfo: 'Chat info', groupInfo: 'Group info', membersList: 'Members', statusReply: 'Reply to status…', replySent: 'Reply sent', callsTitle: 'Calls', noCalls: 'No calls yet', noCallsHint: 'Your voice and video calls will appear here', clearCallHistory: 'Clear call history', callHistoryCleared: 'Call history cleared', missedCall: 'Missed', incomingCall: 'Incoming', outgoingCall: 'Outgoing', declinedCall: 'Declined', cancelledCall: 'Cancelled', noAnswerCall: 'No answer', unreadMsgs: 'Unread messages', savePhoto: 'Save', sharePhoto: 'Share', emoji: 'Emoji', react: 'React', recentUpdates: 'Recent updates', noStatusYet: 'No status yet — tap My status to add the first one', tabNumbers: 'Contacts', tabSettings: 'Settings', filterAll: 'All', filterUnread: 'Unread', filterGroups: 'Groups',
      profile: 'Profile', appearance: 'Appearance', options: 'Settings',
      profileHint: 'The name your friends see', saveName: 'Save name',
      downloadApp: 'Download the Android app', themeColor: 'Theme & colour', logout: 'Sign out',
      language: 'Language', arabic: 'العربية', english: 'English', currentLanguage: 'App language',
      newChat: 'New chat', pickHint: 'Pick one person for a private chat, or several for a group.',
      groupName: 'Group name (if you picked more than one)', startChat: 'Start chat',
      numbersTitle: 'Contacts',
      appOnlyTitle: 'Contacts work in the app only',
      appOnlyBody: 'To read the numbers on your phone, open Q Shilla from the app you installed, not from the browser.',
      downloadBtn: 'Download the app',
      askTitle: 'Read your contacts?',
      askBody: 'We read the names and numbers on your phone to show you which friends already have Q Shilla. The numbers are only sent to match; we never store your contact list.',
      allowBtn: 'Allow access to contacts',
      deniedTitle: 'Contacts access is off',
      deniedBody: 'Without permission we cannot show you which friends are here. You can open settings and allow it.',
      openSettings: 'Open settings', tryAgain: 'Try again',
      preparing: 'Getting your numbers…', problemTitle: 'Something went wrong',
      problemBody: 'We could not read the numbers from your phone.', noContacts: 'No contacts on this phone',
      invite: 'Invite',
      countLine: '{0} contacts — {1} of them have Q Shilla',
      inviteText: 'Try Q Shilla — our chats moved here: https://magdlegacy.github.io/qshilla/',
      logoutDone: 'Signed out', nameSaved: 'Name updated',
      needName: 'Write your name', needPhone: 'Write a valid mobile number',
      rateLimit: 'Too many attempts — wait a bit and try again',
      genericError: 'Something went wrong — try again',
      signupError: 'Could not create the account — try again',
      linkCopied: 'Link copied', cantShare: 'Could not share',
      chatNotCreated: 'Chat was not created', pickSomeone: 'Pick someone first', groupDefault: 'New group',
      noChats: 'No chats yet', noChatsHint: 'Start one with the + button or from the Contacts tab',
      noContactsHint: 'If no numbers show up, make sure contacts access is allowed',
      searchNumbers: 'Search by name or number', noResults: 'No results',
      today: 'Today', yesterday: 'Yesterday', noName: 'No name', members: '{0} members',
      online: 'Online', lastSeen: 'Last seen yesterday', back: 'Back', search: 'Search', menu: 'Menu',
      preparingChat: 'Preparing the chat…', photo: 'Photo', voiceNote: 'Voice message', voice: 'Voice message', close: 'Close', cancel: 'Cancel', fileMsg: 'File', downloadFile: 'Download file', notifDenied: 'Notifications are not allowed — enable them in phone settings', notifUnsupported: 'Notifications are not available here — update the app', notifSent: 'Test notification sent', noSearchResults: 'No search results', searchInChat: 'Search in chat', deleteStatus: 'Delete status', viewMyStatus: 'View my status', statusDeleted: 'Status deleted', groupNeedTwo: 'Pick at least two people for a group', dmOneOnly: 'A one-to-one chat is for one person', lists: 'Lists', broadcast: 'Broadcast messages', starredMsgs: 'Starred messages', linkedDevices: 'Linked devices', account: 'Account', appLanguage: 'App language', thisDevice: 'This device', noStarred: 'No starred messages yet', broadcastHint: 'Pick chats and write one message for everyone', broadcastSent: 'Broadcast sent', archivedChats: 'Archived chats',
      contactInfo: 'Contact info', groupInfo: 'Group info', mediaLinksDocs: 'Media, links and docs', aboutLabel: 'About', wallpaper: 'Chat wallpaper', wallTitle: 'Chat wallpaper', wallSub: 'Pick a background you like',
      wallBody: 'Pick one of your own photos or a ready wallpaper. It is saved on this device and used in every chat.',
      wallSaved: 'Wallpaper saved', wallGlow: 'Gold glow', wallNoir: 'Matte black', wallGrain: 'Dark grain',
      wallMesh: 'Soft mesh', wallWine: 'Deep wine', wallPhoto: 'My photo',
      pickPhoto: 'Choose a photo from my photos', photoReady: 'Your photo is now the chat wallpaper', photoTooBig: 'That photo could not be used, try a smaller one',
      bubbleTitle: 'Bubble colour', bubbleWa: 'WhatsApp green',      wallWa: 'WhatsApp doodle', wallWaPlain: 'Plain black', wallWaSlate: 'Dark slate', wallWaGreen: 'Deep green',
      wallWaNavy: 'Deep navy', wallWaDots: 'Dots', wallWaLines: 'Diagonal lines', wallWaDoodle: 'Dark pattern',
 bubbleGold: 'Metallic gold', bubbleRoyal: 'Royal wine',
      save: 'Save', wallPreviewMsg: 'This is a wallpaper preview',
      takePhoto: 'Take photo', fromGallery: 'Choose from gallery', viewPhoto: 'View photo', removePhoto: 'Remove photo',
      cropPhoto: 'Crop photo', cropHint: 'Drag and zoom, then save', zoom: 'Zoom', save: 'Save',
      photoSaved: 'Photo saved', photoSaveFailed: 'The photo could not be saved', photoRemoved: 'Photo removed', changePhoto: 'Change photo',
      reply: 'Reply', copy: 'Copy', star: 'Star', delMsg: 'Delete message', copied: 'Copied',
      copyFailed: 'Could not copy', starred: 'Message starred',
      pin: 'Pin', unpin: 'Unpin', mute: 'Mute', unmute: 'Unmute', markUnread: 'Mark as unread',
      archive: 'Archive', pinned: 'Pinned', unpinned: 'Unpinned', muted: 'Muted', unmuted: 'Unmuted',
      markedUnread: 'Marked as unread', archived: 'Archived', showArchived: 'Show archived chats', archivedShown: 'Archived chats shown again',
      themeTitle: 'Appearance', themeSub: 'Emerald green in light, night blue in dark', appearanceMode:'Chat appearance', modeSystem:'System', modeLight:'Light', modeDark:'Dark',
      themeBody: 'Pick the accent colour, then the chat wallpaper from settings. Your choice is saved on this device.',
      quickPreview: 'Quick preview', useThis: 'Use this colour', colorSaved: 'Colour saved',
      callOnlyApp: 'Calls work inside the app only', callOnlyDm: 'One-to-one calls only',
      callIncomingAudio: 'Incoming audio call', callIncomingVideo: 'Incoming video call',
      callConnecting: 'Connecting…', callRinging: 'Ringing…', callConnected: 'Connected', callEnded: 'Call ended',
      callDeclined: 'Call declined', callNoAnswer: 'No answer', callNoMic: 'Could not open the microphone', call: 'Call',
      callAudio: 'Voice call', callVideo: 'Video call', callCameraOff: 'Turn camera off', callCameraOn: 'Turn camera on',
      callAnswer: 'Answer', callReject: 'Decline', callMute: 'Mute', callFlip: 'Flip', callSpeaker: 'Speaker', callEnd: 'End', callCancel: 'Cancel',
      callGroup: 'Group call', callIncomingGroupAudio: 'Incoming group voice call', callIncomingGroupVideo: 'Incoming group video call', callWaitingMembers: 'Waiting for members to join…', callJoining: 'Joining…', callDeclinedMember: 'Declined', callLeftMember: 'Left the call', callYou: 'You', callParticipants: '{0} participants', callFrom: 'From {0}',
      sending: 'One moment…', phoneTaken: 'That number is already registered', nameSaveFailed: 'The name was not saved — try again',
      msgFailed: 'The message was not sent — try again', assistantDown: 'The assistant is unavailable now', version: 'Version',
      myMessages: 'My messages', you: 'You', send: 'Send', attach: 'Attach', typeMsg: 'Message', recordVoice: 'Record a voice note',
      attachTitle: 'Attach', attGallery: 'Photo from library', attCamera: 'Camera', attFile: 'File', attLocation: 'My location',
      noLocation: 'Could not get your location', playVoice: 'Play voice message', playFailed: 'Could not play this message', myLocation: 'My location:', recording: 'Recording', cancelRec: 'Cancel recording', releaseCancel: 'Release to cancel', sendRec: 'Send recording',
      micDenied: 'Allow the microphone from your phone settings', noMic: 'Recording is not available here', tooBig: 'That recording is too long', selfSub: 'Just for you', oneToOne: 'One to one', newGroup: 'New group',
      addFriend: 'Add a friend', addFriendHint: 'Type your friend\'s number — if they have an account their chat opens, otherwise you send them an invite.',
      numberPlaceholder: 'Mobile number', openOrInvite: 'Open or invite',
      notRegistered: 'That number has no account — an invite is ready', sayHi: 'Say hi', status:'Status', myStatus:'My status', addStatus:'Add status', statusText:'Text status', statusPhoto:'Photo status', statusHint:'Type your status…', statusPublish:'Post status', statusSaved:'Status posted', statusFailed:'Could not post status', statusTap:'Tap to add', offline:'Offline', offlineQueued:'Will send when you are back online', queued:'Queued', sendingQueued:'Sending queued messages…', backOnline:'Back online', statusView:'View status',
      privacy:'Privacy', notifications:'Notifications', chatSettings:'Chats', storageData:'Storage and data', appLock:'App lock', help:'Help', inviteFriend:'Invite a friend', about:'About',
      lastSeenPrivacy:'Last seen and online', profilePhotoPrivacy:'Profile photo', aboutPrivacy:'About', statusPrivacy:'Status', everyone:'Everyone', myContacts:'My contacts', nobody:'Nobody', readReceipts:'Read receipts', readReceiptsHint:'Show blue ticks when your messages are read', privacyHint:'Privacy choices are saved on this device.',
      msgNotifications:'Message notifications', showPreview:'Show message preview', notifSound:'Notification sound', vibration:'Vibration', groupNotifications:'Group notifications', testNotification:'Test notification', notifHint:'Your browser or phone may ask for notification permission the first time.',
      enterSend:'Enter to send', fontSize:'Message font size', fontSmall:'Small', fontMedium:'Medium', fontLarge:'Large', mediaAutoDownload:'Media auto-download', onWifi:'On Wi-Fi', onMobile:'On mobile data', keepArchived:'Keep chats archived', chatBackup:'Chat backup', exportChats:'Export JSON backup', backupDone:'Backup ready',
      storageUsed:'Storage used on this device', clearCache:'Clear cache', cacheCleared:'Cache cleared', chatsCount:'Chats', messagesCount:'Messages',
      setPin:'Set PIN', changePin:'Change PIN', removePin:'Remove PIN', currentPin:'Current PIN', newPin:'New PIN (4 to 6 digits)', confirmPin:'Confirm PIN', pinSaved:'PIN saved', pinRemoved:'PIN removed', pinWrong:'Incorrect PIN', pinMismatch:'PINs do not match', pinShort:'Enter 4 to 6 digits', lockAfter:'Lock after leaving app', immediately:'Immediately', after1m:'After 1 minute', after15m:'After 15 minutes', after30m:'After 30 minutes', enterPin:'Enter PIN', unlock:'Unlock', appLocked:'App locked', lockHint:'The PIN is stored hashed on this device only.',
      helpBody:'Q Shilla is a simple chat app: private chats, groups, status and calls. Settings, wallpapers and the app PIN are saved on this device.', saved:'Saved', on:'On', off:'Off', pickHintGroup: 'Pick more than one person and name the group'
    }
  };
  let lang = 'en';
  const t = (k) => (I18N[lang] && I18N[lang][k]) || I18N.ar[k] || k;
  const applyLang = () => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  };
  const loadLang = () => {
    try { const v = localStorage.getItem('qshilla.lang'); if (v === 'en' || v === 'ar') lang = v; } catch (e) {}
    applyLang();
  };
  const setLang = (v) => {
    lang = v === 'en' ? 'en' : 'ar';
    try { localStorage.setItem('qshilla.lang', lang); } catch (e) {}
    applyLang();
  };

  const KEY = 'shatla.v1';
  // ====== الثيمات: الخلفية ثابتة، لون التمييز بس هو اللي بيتغير ======
  const THEMES = [
    { id: 'wa', name: 'واتساب', hex: '#00A884' },
    { id: 'sky', name: 'سماوي', hex: '#4CC3F0' },
    { id: 'orange', name: 'برتقالي', hex: '#F2933F' },
    { id: 'violet', name: 'بنفسجي', hex: '#A98BF5' },
    { id: 'rose', name: 'وردي', hex: '#F27A9B' },
    { id: 'indigo', name: 'نيلي', hex: '#6C8CF5' },
    { id: 'crimson', name: 'قرمزي', hex: '#E4576B' },
    { id: 'green', name: 'أخضر', hex: '#25D366' },
    { id: 'gold', name: 'ذهبي', hex: '#E4BE6C' }
  ];
  const isTheme = (id) => THEMES.some((t) => t.id === id);

  // ألوان الفقاعات: تُحفظ على هذا الجهاز
  const BUBBLES = [
    { id: 'wa', key: 'bubbleWa', hex: '#005C4B' },
    { id: 'gold', key: 'bubbleGold', hex: '#E4BE6C' },
    { id: 'royal', key: 'bubbleRoyal', hex: '#6E2C56' }
  ];
  const isBubble = (id) => BUBBLES.some((b) => b.id === id);
  const bubbleKey = (phone) => 'qshilla.bubble.' + (String(phone || '').replace(/\s+/g, '') || 'guest');
  const applyBubble = (id) => { document.documentElement.dataset.bubble = isBubble(id) ? id : 'wa'; };
  const savedBubble = () => { try { const b = localStorage.getItem(bubbleKey(load().me.phone)); return isBubble(b) ? b : 'wa'; } catch (e) { return 'wa'; } };
  const setBubble = (id) => { if (!isBubble(id)) return; applyBubble(id); try { localStorage.setItem(bubbleKey(load().me.phone), id); } catch (e) {} };

  // خلفيات المحادثة: تُحفظ على هذا الجهاز، والصورة تُصغَّر قبل الحفظ
  const WALLS = [
    { id: 'wa', key: 'wallWa' },
    { id: 'waplain', key: 'wallWaPlain' },
    { id: 'waslate', key: 'wallWaSlate' },
    { id: 'wagreen', key: 'wallWaGreen' },
    { id: 'wanavy', key: 'wallWaNavy' },
    { id: 'wadots', key: 'wallWaDots' },
    { id: 'walines', key: 'wallWaLines' },
    { id: 'wadoodle2', key: 'wallWaDoodle' },
    { id: 'photo', key: 'wallPhoto' }
  ];
  const isWall = (id) => WALLS.some((w) => w.id === id);
  const wallKey = (phone) => 'qshilla.wall.' + (String(phone || '').replace(/\s+/g, '') || 'guest');
  const wallPhotoKey = () => 'qshilla.wallphoto.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const wallPhoto = () => { try { return localStorage.getItem(wallPhotoKey()) || ''; } catch (e) { return ''; } };
  const savedWall = () => { try { const w = localStorage.getItem(wallKey(load().me.phone)); return isWall(w) ? w : 'wa'; } catch (e) { return 'wa'; } };
  const applyWall = (id) => {
    let v = isWall(id) ? id : 'wa';
    const ph = wallPhoto();
    if (v === 'photo' && !ph) v = 'wa';
    document.documentElement.dataset.wall = v;
    if (v === 'photo') document.documentElement.style.setProperty('--wall-photo', 'url(' + JSON.stringify(ph) + ')');
    else document.documentElement.style.removeProperty('--wall-photo');
  };
  const saveWall = (id) => { applyWall(id); try { localStorage.setItem(wallKey(load().me.phone), isWall(id) ? id : 'wa'); } catch (e) {} };
  let wallDraft = null;
  let wallReturn = '#/settings';
  const openWall = () => { wallReturn = (location.hash && location.hash !== '#/wall') ? location.hash : '#/settings'; wallDraft = null; location.hash = '#/wall'; };
  const shrinkImage = async (file, max, q) => {
    let bmp = null;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {}
    if (!bmp) { try { bmp = await createImageBitmap(file); } catch (e) {} }
    const draw = (src, w, h, limit, quality) => {
      const sc = Math.min(1, limit / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * sc));
      c.height = Math.max(1, Math.round(h * sc));
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', quality);
    };
    if (bmp) { const out = draw(bmp, bmp.width, bmp.height, max, q); if (bmp.close) bmp.close(); return out; }
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => { const out = draw(img, img.naturalWidth || img.width, img.naturalHeight || img.height, max, q); URL.revokeObjectURL(url); resolve(out); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  };
  /* A phone photo at full size can exceed localStorage and silently fail.
     Shrink until it comfortably fits, so any photo from the gallery works. */
  const wallPhotoData = async (file) => {
    let data = await shrinkImage(file, 1200, 0.82);
    if (data.length > 650000) data = await shrinkImage(file, 900, 0.74);
    if (data.length > 650000) data = await shrinkImage(file, 720, 0.66);
    return data;
  };
  const themeKey = (phone) => 'qshilla.theme.' + (String(phone || '').replace(/\s+/g, '') || 'guest');
  const applyTheme = (id) => { document.documentElement.dataset.theme = isTheme(id) ? id : 'wa'; };
  const savedTheme = () => { try { const t = localStorage.getItem(themeKey(load().me.phone)); return isTheme(t) ? t : 'wa'; } catch (e) { return 'wa'; } };
  const setTheme = (id) => {
    if (!isTheme(id)) return;
    applyTheme(id);
    try { localStorage.setItem(themeKey(load().me.phone), id); } catch (e) {}
  };

  /* Mohamed 2026-12-28: colours must be WhatsApp iPhone exactly. A saved
     old gold/teal theme+bubble on the phone repainted bubbles, buttons and
     contacts. Reset once to WhatsApp; he can still re-pick later. */
  const migrateWaLook = () => { try {
    /* v110: run once more and clear EVERY saved theme/bubble key, not
       just the current phone's -- the v107 pass could run before login
       (no phone yet), set its flag, and leave a gold theme saved under
       the real phone key to repaint the app after login. */
    if (localStorage.getItem('qshilla.waLook110')) return;
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.indexOf('qshilla.theme') === 0 || k.indexOf('qshilla.bubble') === 0)) keys.push(k); }
    keys.forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
    localStorage.setItem('qshilla.waLook110', '1');
  } catch (e) {} };
  /* ---------------- WhatsApp-like settings (device prefs) ---------------- */
  const PREF_DEFAULTS = { lastSeen:'everyone', photoPrivacy:'everyone', aboutPrivacy:'everyone', statusPrivacy:'everyone', readReceipts:true,
    notifications:true, notifPreview:true, notifSound:true, vibration:true, groupNotifications:true,
    enterSend:true, fontSize:'medium', appearance:'dark', darkDefaultApplied:true, autoWifi:true, autoMobile:false, keepArchived:true, lockHash:'', lockAfter:0 };
  const prefsKey = () => 'qshilla.prefs.' + (String((load().me || {}).phone || '').replace(/\s+/g,'') || 'guest');
  let _prefsCache=null,_prefsCacheKey=''; const prefs = () => { const _k=prefsKey(); if(_prefsCache&&_prefsCacheKey===_k) return _prefsCache; try { const parsed=JSON.parse(localStorage.getItem(_k) || '{}'); const raw=parsed&&typeof parsed==='object'?parsed:{}; const p=Object.assign({}, PREF_DEFAULTS, raw);
    /* الدارك هو الافتراضي: ترحيل مرة واحدة من الافتراضي القديم، وبعدها اختيار المستخدم يفضل محفوظًا. */
    if(!raw.darkDefaultApplied){ p.appearance='dark'; p.darkDefaultApplied=true; try{localStorage.setItem(_k,JSON.stringify(p));}catch(e){} }
    _prefsCache=p; _prefsCacheKey=_k; return p; } catch(e){ return Object.assign({}, PREF_DEFAULTS); } };
  const setPref = (k,v) => { const p=Object.assign({},prefs()); p[k]=v; _prefsCache=p; _prefsCacheKey=prefsKey(); try{localStorage.setItem(prefsKey(),JSON.stringify(p));}catch(e){} applyPrefs(); return p; };
  const applyPrefs = () => { const p=prefs(); document.documentElement.dataset.fontsize=p.fontSize; document.documentElement.dataset.receipts=p.readReceipts?'on':'off';
    const pref=['system','light','dark'].includes(p.appearance)?p.appearance:'dark';
    document.documentElement.dataset.appearancePref=pref;
    document.documentElement.dataset.appearance = pref==='system' ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
    document.documentElement.style.colorScheme=document.documentElement.dataset.appearance; };
  /* Notifications: native bridge inside the APK (WebView has no web
     Notification API), service-worker notification in the browser. */
  const nativeNotify = () => (window.QContacts && window.QContacts.notify) ? window.QContacts : null;
  const requestNotifPermission = async () => {
    try {
      const n = nativeNotify();
      if (n) { if (n.requestNotifications) n.requestNotifications(); return (n.hasNotifications && n.hasNotifications()) ? 'granted' : 'default'; }
      if ('Notification' in window) {
        if (Notification.permission === 'default') return await Notification.requestPermission();
        return Notification.permission;
      }
    } catch (e) {}
    return 'unsupported';
  };
  const notifyUser = async (title, body, chatId) => {
    const p = prefs();
    try {
      const n = nativeNotify();
      if (n) { n.notify(String(title || 'Q Shilla'), String(body || ''), String(chatId || ''), !!p.notifSound, !!p.vibration); return true; }
      if ('serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title || 'Q Shilla', { body: body || '', icon: 'icons/emerald192.png', badge: 'icons/emerald192.png', tag: 'qshilla-' + (chatId || 'msg'), renotify: true, silent: !p.notifSound, vibrate: p.vibration ? [120, 60, 120] : undefined, data: { chatId: chatId || '' } });
        return true;
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(title || 'Q Shilla', { body: body || '', icon: 'icons/emerald192.png', tag: 'qshilla-' + (chatId || 'msg') });
        return true;
      }
    } catch (e) {}
    return false;
  };
  if (window.matchMedia) { const mq=window.matchMedia('(prefers-color-scheme: light)'); const onMq=()=>{ if(prefs().appearance==='system'){ applyPrefs(); } }; if(mq.addEventListener) mq.addEventListener('change',onMq); else if(mq.addListener) mq.addListener(onMq); }
  let appLocked=false, hiddenAt=0;
  const pinHash = async (pin) => { const str='qshilla-pin-v1:'+String((load().me||{}).phone||'')+':'+pin; if(window.crypto&&crypto.subtle){const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str)); return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');} let h1=0x811c9dc5,h2=0x01000193; for(let r=0;r<5000;r++){for(let i=0;i<str.length;i++){h1=Math.imul(h1^str.charCodeAt(i),0x01000193);h2=Math.imul(h2+str.charCodeAt(i)+r,0x85ebca6b);}} return 'fb'+(h1>>>0).toString(16)+(h2>>>0).toString(16); };
  const maybeLockOnBoot = () => { const p=prefs(); if(p.lockHash) appLocked=true; };
  document.addEventListener('visibilitychange',()=>{ const p=prefs(); if(!p.lockHash) return; if(document.hidden){hiddenAt=Date.now();} else if(hiddenAt && (Date.now()-hiddenAt) >= (Number(p.lockAfter)||0)*1000){ appLocked=true; route(); } });
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- icons ---------------- */
  const ic = (d, o = '') => `<svg class="icon" viewBox="0 0 24 24" ${o}>${d}</svg>`;
  // علامة Q — لونها من متغير CSS واحد (--q)
  const qMark = () => '<svg class="qmark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11.4" cy="11.2" r="6.5"/><path d="M15.2 15.2 18.6 18.6"/></svg>';
  const I = {
    chat: ic('<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9.5 9.5 0 0 1-3.9-.9L3 21l1.9-5A8.4 8.4 0 0 1 4 11.5 8.4 8.4 0 0 1 12.4 3 8.4 8.4 0 0 1 21 11.5z"/>'),
    search: ic('<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/>'),
    dots: ic('<circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none"/>'),
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    back: ic('<path d="M15 5l-7 7 7 7"/>'),
    chev: ic('<path d="M9 5l7 7-7 7"/>'),
    star: ic('<path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="currentColor" stroke="none"/>'),
    mega: ic('<path d="M3 10v4a1 1 0 0 0 1 1h2l9 5V4L6 9H4a1 1 0 0 0-1 1z" fill="currentColor" stroke="none"/><path d="M18.5 8.5a5 5 0 0 1 0 7M6 15v4.5A1.5 1.5 0 0 0 7.5 21h.5A1.5 1.5 0 0 0 9.5 19.5V16"/>'),
    gear: ic('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>'),
    globe: ic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.6 4 5.7 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.7-4-9s1.3-6.4 4-9z"/>'),
    download: ic('<path d="M12 4v11M7 10.5 12 15.5l5-5M4.5 19.5h15"/>'),
    archive: ic('<rect x="3" y="4.5" width="18" height="4.5" rx="1.2"/><path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11A1.5 1.5 0 0 0 19 18.5V9M10 13.5h4"/>'),
    list: ic('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1.3" fill="currentColor" stroke="none"/>'),
    clip: ic('<path d="M21.4 11.1l-9.2 9.2a5 5 0 0 1-7.1-7.1l9.2-9.2a3.5 3.5 0 0 1 5 5l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>'),
    mic: ic('<path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 1 0-7 0v5A3.5 3.5 0 0 0 12 15z"/><path d="M19 11.5a7 7 0 0 1-14 0M12 18.5V22"/>'),
    send: ic('<path d="M21.5 3.5 10.5 14.5M21.5 3.5 15 21.5l-4.5-7-7-4.5 18-6.5z"/>'),
    img: ic('<rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4 17l5-5 4 4 3-3 4 4"/>'),
    file: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    pin: ic('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>'),
    camera: ic('<path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.4"/>'),
    phone: ic('<path d="M6.5 3h3l1.5 4.5-2 1.5a12 12 0 0 0 6 6l1.5-2L21 14.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4 5.2 2 2 0 0 1 6.5 3z"/>'),
    // سماعة مكالمة زي واتساب لكن أقل حدة: خط رفيع مستدير من غير تعبئة صلبة
    handset: ic('<path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>'),
    // الـ3 نقط اللي فوق زي واتساب: ثلاث نقط ممتلئة عمودية (more-vert)
    waDots: ic('<path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" fill="currentColor" stroke="none"/>'),
    video: ic('<path d="M23 7l-7 5 7 5V7z" fill="currentColor" stroke="none"/><rect x="1" y="5" width="15" height="14" rx="2" fill="currentColor" stroke="none"/>'),
    speaker: ic('<path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.5 9.5 0 0 1 0 13"/>'),
    // أيقونات شاشة المكالمة زي واتساب: ممتلئة بيضاء واضحة، مش خطوط رفيعة
    callPhone: ic('<path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" fill="currentColor" stroke="none"/>'),
    callSpeaker: ic('<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" fill="currentColor" stroke="none"/>'),
    callVideo: ic('<path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" fill="currentColor" stroke="none"/>'),
    callVideoOff: ic('<path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" fill="currentColor" stroke="none" opacity=".45"/><path d="M3 3l18 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
    callMic: ic('<path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.91-3c-.49 0-.9.36-.98.85C16.52 14.2 14.47 16 12 16s-4.52-1.8-4.93-4.15c-.08-.49-.49-.85-.98-.85-.61 0-1.09.54-1 1.14.49 3 2.89 5.35 5.91 5.78V20c0 .55.45 1 1 1s1-.45 1-1v-2.08c3.02-.43 5.42-2.78 5.91-5.78.1-.6-.39-1.14-1-1.14z" fill="currentColor" stroke="none"/>'),
    callMicOff: ic('<path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02 2.02c.1-.31.16-.65.16-1.02V5c0-1.66-1.34-3-3-3-1.66 0-3 1.34-3 3v.18l5.84 5.84zM4.27 3L3 4.27 7.73 9H5v2h2.55l1.02 1.02C8.43 14.15 10.05 16 12 16c.57 0 1.12-.1 1.63-.28l1.43 1.43c-.93.54-1.97.85-3.06.85-3.31 0-6-2.69-6-6H4.27c0 3.41 2.72 6.23 6.05 6.72V20c0 .55.45 1 1 1s1-.45 1-1v-1.28c1.32-.2 2.53-.74 3.53-1.53L19.73 21 21 19.73l-16.73-16.73zM12 14c-.21 0-.41-.03-.6-.08l2.53 2.53C13.52 14.24 12.78 14 12 14z" fill="currentColor" stroke="none"/>'),
    callFlip: ic('<path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z" fill="currentColor" stroke="none"/>'),
    videoOff: ic('<path d="M23 7l-7 5 7 5V7z" fill="currentColor" stroke="none"/><rect x="1" y="5" width="15" height="14" rx="2" fill="currentColor" stroke="none"/><path d="M2 2l20 20" stroke="#fff" stroke-width="2"/>'),
    updates: ic('<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.2 2.6"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/>'),
    users: ic('<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.5a3.2 3.2 0 0 1 0 6M17.5 14.2A6.5 6.5 0 0 1 21.5 20"/>'),
    check: ic('<path d="M20 6 9 17l-5-5"/>'),
    checks: ic('<path d="M1.5 12.5 5 16l8-8"/><path d="M9.5 12.5 13 16l8-8"/>'),
    lock: ic('<rect x="4.5" y="10" width="15" height="10.5" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>'),
    user: ic('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
    play: ic('<path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" stroke="none"/>'),
    pause: ic('<rect x="7" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/>'),
    x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
    trash: ic('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l1 13a1 1 0 0 0 1 .9h7a1 1 0 0 0 1-.9l1-13M10 11v6M14 11v6"/>'),
    palette: ic('<path d="M12 21a9 9 0 1 1 9-9c0 2.3-1.9 3.5-3.7 3.5h-1.6a1.9 1.9 0 0 0-1.4 3.2c.6.7.4 2.3-2.3 2.3z"/><circle cx="7.8" cy="10.4" r="1.15" fill="currentColor" stroke="none"/><circle cx="11.2" cy="7.6" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.4" cy="9" r="1.15" fill="currentColor" stroke="none"/>'),
    bell: ic('<path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 3h16z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>'),
    shield: ic('<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'),
    db: ic('<ellipse cx="12" cy="5.5" rx="7" ry="2.8"/><path d="M5 5.5v13c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8v-13"/><path d="M5 12c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8"/>'),
    help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2A2.6 2.6 0 1 1 12 12v1.5"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>'),
    share: ic('<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8 15.8 7.2M8.2 13.2l7.6 3.6"/>'),
    arrowOut: ic('<path d="M10 5 3 12l7 7M3 12h12a6 6 0 0 1 6 6v1"/>')
  };

  /* ---------------- state ---------------- */
  let mem = null;            // وضع العرض بدون سيرفر
  let state = null;          // الوضع الحقيقي: نسخة محلية من بيانات سوبابيز
  const load = () => {
    if (LIVE) return state || { me: { id: '', name: '', phone: '' }, users: {}, chats: [], auth: false };
    if (mem) return mem;
    try { const raw = localStorage.getItem(KEY); if (raw) { mem = JSON.parse(raw); return mem; } } catch (e) {}
    mem = seed(); persist(); return mem;
  };
  const persist = () => { if (LIVE) return; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} };
  const GCOL = ['g2', 'g3', 'g4', 'g5'];
  const gOf = (id) => GCOL[Math.abs(Array.from(String(id)).reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % GCOL.length];
  const emailOf = (phone) => String(phone || '').replace(/\D/g, '') + '@qshilla.app';
  const digits = (phone) => String(phone || '').replace(/[٠-٩]/g,(d)=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,(d)=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');
  const canonPhone = (phone) => { let d=digits(phone); if(d.startsWith('00'))d=d.slice(2); if(d.startsWith('20')&&d.length>11)d=d.slice(2); if(d&&!d.startsWith('0'))d='0'+d; return d; };

  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  function seed() {
    const now = Date.now();
    const u = {
      u1: { id: 'u1', name: 'أحمد شوقي', g: 'g2', on: true },
      u2: { id: 'u2', name: 'سارة منير', g: 'g4', on: true },
      u3: { id: 'u3', name: 'محمود العشري', g: 'g3', on: false },
      u4: { id: 'u4', name: 'كريم فتحي', g: 'g5', on: false }
    };
    const me = { id: 'me', name: 'مجد', phone: '0100 123 4567' };
    const chat = (id, type, name, members, g, msgs, unread = 0) => ({ id, type, name, members, g, msgs, unread });
    return {
      me, users: u, auth: false,
      chats: [
        chat('c2', 'group', 'اللمة', ['u1', 'u2', 'u3'], 'g1', [
          { id: 'm1', from: 'u1', type: 'text', text: 'يا جماعة مين فاضي الجمعة؟ نفسي نعمل حاجة برة البيت', ts: now - 52 * MIN },
          { id: 'm2', from: 'u2', type: 'text', text: 'أنا فاضية بعد العصر إن شاء الله', ts: now - 44 * MIN },
          { id: 'm4', from: 'u2', type: 'image', src: 'assets/demo-photo.jpg', cap: 'شوفوا المكان ده، راس سدر', ts: now - 26 * MIN },
          { id: 'm5', from: 'me', type: 'text', text: 'جامد جدًا 😍 أنا معايا العربية، نتقابل ٣ ونمشي', ts: now - 21 * MIN, status: 'read' },
          { id: 'm6', from: 'u1', type: 'voice', dur: 14, ts: now - 11 * MIN },
          { id: 'm7', from: 'u3', type: 'text', text: 'تمام، هجيب معايا الحاجة اللي على الشط', ts: now - 4 * MIN }
        ], 2),
        chat('c1', 'dm', 'u1', ['u1'], 'g2', [
          { id: 'm8', from: 'u1', type: 'text', text: 'الملف وصل يا مجد؟', ts: now - 2 * HOUR },
          { id: 'm9', from: 'me', type: 'text', text: 'وصل، بقراه دلوقتي وأرد عليك', ts: now - 1 * HOUR - 50 * MIN, status: 'read' },
          { id: 'm10', from: 'u1', type: 'text', text: 'خد وقتك 👌', ts: now - 26 * MIN }
        ], 0),
        chat('c3', 'dm', 'u2', ['u2'], 'g4', [
          { id: 'm11', from: 'me', type: 'text', text: 'ممكن تبعتلي صور الرحلة القديمة؟', ts: now - 5 * HOUR, status: 'read' },
          { id: 'm12', from: 'u2', type: 'voice', dur: 8, ts: now - 4 * HOUR - 30 * MIN },
          { id: 'm13', from: 'me', type: 'text', text: 'سمعتها، تمام هجهزها', ts: now - 4 * HOUR - 10 * MIN, status: 'delivered' }
        ], 1),
        chat('c5', 'dm', 'u4', ['u4'], 'g5', [
          { id: 'm16', from: 'u4', type: 'text', text: 'هبعتلك العقد بعد ما أراجعه', ts: now - DAY - 5 * HOUR },
          { id: 'm17', from: 'me', type: 'text', text: 'مستنيه 👍', ts: now - DAY - 4 * HOUR, status: 'read' }
        ], 0),
        chat('c6', 'group', 'أصحاب الجامعة', ['u1', 'u4'], 'g2', [
          { id: 'm18', from: 'u1', type: 'text', text: 'فاكرين يوم التخرج؟ 😂', ts: now - 2 * DAY - 3 * HOUR },
          { id: 'm19', from: 'me', type: 'text', text: 'طبعًا، أحلى يوم', ts: now - 2 * DAY - 2 * HOUR, status: 'read' }
        ], 0),
        chat('c4', 'group', 'شغل المكتب', ['u3', 'u4'], 'g5', [
          { id: 'm14', from: 'u4', type: 'text', text: 'اجتماع بكرة الساعة ١٠، متنسوش', ts: now - DAY - 2 * HOUR },
          { id: 'm15', from: 'me', type: 'text', text: 'تمام، موجود', ts: now - DAY - 1 * HOUR, status: 'read' }
        ], 0)
      ]
    };
  }

  /* ---------------- helpers ---------------- */
  const chatOf = (id) => load().chats.find((c) => c.id === id);
  const personName = (u) => {
    if (!u) return t('noName');
    const saved = u.phone ? savedNameFor(u.phone) : '';
    if (saved) return saved;
    const n = String(u.name || '').replace(/\s+/g, ' ').trim();
    if (n && n !== 'q') return n;
    if (u.phone) return String(u.phone);
    return t('noName');
  };
  const otherOf = (c) => (c.type === 'group' ? null : (load().users[c.members[0]] || { name: t('noName'), g: 'g2' }));
  const titleOf = (c) => {
    if (c.type === 'group') return c.name;
    if (c.type === 'self') {
      const me = load().me || {};
      return me.name || t('myMessages');
    }
    return personName(otherOf(c));
  };
  const avatarOf = (c) => (c.type === 'group' ? 'g1' : (c.type === 'self' ? 'g2' : (otherOf(c).g || 'g2')));
  const initialOf = (c) => {
    if (c.type === 'group') return '';
    if (c.type === 'self') return String(t('myMessages')).trim().charAt(0);
    return Array.from(personName(otherOf(c)).trim())[0] || '';
  };
  const isPhoneName = (t) => /^[0-9+\s-]+$/.test(String(t || '').trim());
  const avInner = (c) => {
    if (c.type === 'self' && myAva()) return `<img class="ava-img" src="${esc(myAva())}" alt="">`;
    if (c.type === 'group') return I.users.replace('class="icon"', 'class="icon grp-ico"');
    if (isPhoneName(titleOf(c))) return I.user.replace('class="icon"', 'class="icon grp-ico"');
    return `<span>${esc(initialOf(c))}</span>`;
  };
  const lastOf = (c) => { const v = (typeof visibleMsgs === 'function') ? visibleMsgs(c) : (c.msgs || []); return v[v.length - 1] || { ts: 0, type: 'text', text: '' }; };
  const isAr = () => lang === 'ar';
  const arDigits = (v) => (isAr() ? String(v).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]) : String(v));
  const clock = (sec) => {
    const m = Math.floor((sec || 0) / 60), r = Math.floor((sec || 0) % 60);
    return arDigits(m + ':' + String(r).padStart(2, '0'));
  };
  const timeOf = (ts) => {
    const d = new Date(ts);
    const m = String(d.getMinutes()).padStart(2, '0');
    if (isAr()) {
      const h = d.getHours(), hr = h % 12 === 0 ? 12 : h % 12;
      return arDigits(hr + ':' + m) + ' ' + (h < 12 ? 'ص' : 'م');
    }
    const h = d.getHours(), hr = h % 12 === 0 ? 12 : h % 12;
    return hr + ':' + m + ' ' + (h < 12 ? 'AM' : 'PM');
  };
  const dayLabel = (ts) => {
    const d = new Date(ts), n = new Date();
    const same = d.toDateString() === n.toDateString();
    const y = new Date(n.getTime() - DAY);
    if (same) return t('today');
    if (d.toDateString() === y.toDateString()) return t('yesterday');
    const opts = isAr() ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' };
    return arDigits(d.toLocaleDateString(isAr() ? 'ar-EG' : 'en-GB', opts));
  };;
  const shortTime = (ts) => {
    const d = new Date(ts), n = new Date();
    if (d.toDateString() === n.toDateString()) return timeOf(ts);
    if (d.toDateString() === new Date(n.getTime() - DAY).toDateString()) return t('yesterday');
    return `${d.getDate()}/${d.getMonth() + 1}`;
  };
  const preview = (m) => {
    if (!m) return '';
    if (m.type === 'image') return '📷 ' + t('photo');
    if (m.type === 'voice') return '🎤 ' + t('voiceNote') + ' (' + clock(m.dur || 0) + ')';
    if (m.type === 'file') return '📎 ' + (m.text || t('fileMsg'));
    return m.text || '';
  };
  const wave = (n, seedv) => Array.from({ length: n }, (_, i) => {
    const v = 8 + Math.round(16 * Math.abs(Math.sin((i + 1) * (seedv || 1.7) * 0.9)));
    return `<i style="height:${v}px"></i>`;
  }).join('');
  function toast(msg) {
    const t = $('#toast'); if(!t) return; t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 2200);
  }

  /* ---------------- views ---------------- */
  function viewAuth() {
    const s = load();
    const d = draft;
    return `
    <div class="auth">
      <div class="auth-top">
        <div class="logo"><img class="auth-icon" src="icons/emerald512.png" alt="Q Shilla"></div>
        <h1>${APP.name}</h1>
        <p class="sub">${t('tagline')}</p>
      </div>
      <form id="authForm" autocomplete="on">
        <div class="field">${I.user}<input name="name" placeholder="${t('yourName')}" value="${esc(d.name || s.me.name)}" autocomplete="name"></div>
        <div class="field">${I.phone}<input name="phone" dir="ltr" style="text-align:right" placeholder="${t('mobile')}" inputmode="tel" value="${esc(d.phone || s.me.phone)}"></div>
        <button class="btn" type="submit">${t('login')}</button>
      </form>
      <div class="auth-foot"><span>${t('free')}</span><i></i><span>${t('noFees')}</span><i></i><span>${t('yourData')}</span></div>
    </div>`;
  }

  /* ---------------- الأرقام (جهات الاتصال) ---------------- */
  const CONTACTS = { status: 'idle', raw: [], reg: {}, err: '' };
  const INVITE_TEXT = 'جرّب Q Shilla — محادثاتنا بقت هنا: https://magdlegacy.github.io/qshilla/';

  const normPhone = (p) => {
    let d = String(p || '').replace(/[٠-٩]/g, (x) => '٠١٢٣٤٥٦٧٨٩'.indexOf(x)).replace(/[۰-۹]/g, (x) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(x)).replace(/[^0-9]/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('20') && d.length > 11) d = d.slice(2);
    while (d.startsWith('0')) d = d.slice(1);
    return d;
  };
  const phoneVariants = (n) => (n ? [n, '0' + n, '+20' + n, '20' + n] : []);
  const normAr = (v) => String(v == null ? '' : v).toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىي]/g, 'ي')
    .replace(/\s+/g, '').trim();
  const hasBridge = () => !!(window.QContacts && window.QContacts.getContacts);
  /* Saved address-book names, persisted so chat titles/calls/notifications
     show the name Mohamed saved (WhatsApp rule), not the profile name. */
  const SAVED_NAMES_KEY = 'qshilla.savedNames.v1';
  let _savedNames = null;
  const savedNames = () => { if (_savedNames) return _savedNames; try { _savedNames = JSON.parse(localStorage.getItem(SAVED_NAMES_KEY) || '{}') || {}; } catch (e) { _savedNames = {}; } return _savedNames; };
  const savedNameFor = (phone) => { const n = normPhone(phone); return n ? String(savedNames()[n] || '').trim() : ''; };
  const rememberSavedNames = (raw) => {
    const map = {};
    (raw || []).forEach((c) => {
      const n = normPhone(c.number);
      const name = String(c.name || '').replace(/[\u200e\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
      if (n && n.length >= 8 && name && !/^[0-9+\s-]+$/.test(name) && !map[n]) map[n] = name;
    });
    if (Object.keys(map).length) { _savedNames = map; try { localStorage.setItem(SAVED_NAMES_KEY, JSON.stringify(map)); } catch (e) {} }
  };

  function contactsList() {
    const seen = new Map();
    (CONTACTS.raw || []).forEach((c) => {
      const n = normPhone(c.number);
      if (!n || n.length < 8) return;
      const name = String(c.name || '').replace(/[\u200e\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim() || c.number;
      if (!seen.has(n)) seen.set(n, { name, number: c.number, norm: n });
    });
    return Array.from(seen.values()).sort((a, b) => {
      const an = /^[0-9+\s-]+$/.test(a.name), bn = /^[0-9+\s-]+$/.test(b.name);
      if (an !== bn) return an ? 1 : -1;
      return a.name.localeCompare(b.name, 'ar', { sensitivity: 'base' });
    });
  }

  async function matchContacts() {
    const list = contactsList();
    const map = {};
    for (let i = 0; i < list.length; i += 100) {
      const chunk = list.slice(i, i + 100);
      const variants = [];
      chunk.forEach((c) => phoneVariants(c.norm).forEach((v) => variants.push(v)));
      const { data, error } = await sb.from('profiles').select('id,name,phone,avatar_url').in('phone', variants);
      if (error) { CONTACTS.err = t('genericError'); toast(t('genericError')); continue; }
      (data || []).forEach((p) => { map[normPhone(p.phone)] = p; });
    }
    CONTACTS.reg = map;
    CONTACTS.status = 'ready'; CONTACTS.at = Date.now();
  }

  window.QContactsBridge = {
    onPermission: function (granted) {
      if (!granted) { CONTACTS.status = 'denied'; route(); return; }
      CONTACTS.status = 'loading'; route();
      try { window.QContacts.getContacts(); } catch (e) { CONTACTS.status = 'error'; route(); }
    },
    onContacts: async function (json, ok) {
      if (!ok) { CONTACTS.status = 'error'; route(); return; }
      try { CONTACTS.raw = JSON.parse(json) || []; } catch (e) { CONTACTS.raw = []; }
      rememberSavedNames(CONTACTS.raw);
      CONTACTS.status = 'matching';
      if (!window.__qRecording && !(document.activeElement && document.activeElement.id === 'txt')) route();
      await matchContacts();
      if (!window.__qRecording && !(document.activeElement && document.activeElement.id === 'txt')) route();
    }
  };

  function viewContacts() {
    const head = `<div class="list-head"><div class="row">
        <div class="brand"><h2>${t('numbersTitle')}</h2></div></div></div>`;
    const tail = tabbar('contacts');
    if (!hasBridge()) {
      return head + `<div class="pad"><div class="card">
        <h3>${t('appOnlyTitle')}</h3>
        <p class="hint">${t('appOnlyBody')}</p>
        <a class="btn" href="download.html">${t('downloadBtn')}</a>
      </div></div>` + tail;
    }
    if (CONTACTS.status === 'idle') {
      return head + `<div class="pad"><div class="card">
        <h3>${t('askTitle')}</h3>
        <p class="hint">${t('askBody')}</p>
        <button class="btn" id="allowContacts">${t('allowBtn')}</button>
      </div></div>` + tail;
    }
    if (CONTACTS.status === 'denied') {
      return head + `<div class="pad"><div class="card">
        <h3>${t('deniedTitle')}</h3>
        <p class="hint">${t('deniedBody')}</p>
        <button class="btn" id="openSettings">${t('openSettings')}</button>
        <button class="btn ghost" id="allowContacts">${t('tryAgain')}</button>
      </div></div>` + tail;
    }
    if (CONTACTS.status === 'loading' || CONTACTS.status === 'matching') {
      return head + `<div class="pad"><div class="card"><p class="hint">${t('preparing')}</p></div></div>` + tail;
    }
    if (CONTACTS.status === 'error') {
      return head + `<div class="pad"><div class="card">
        <h3>${t('problemTitle')}</h3>
        <p class="hint">${t('problemBody')}</p>
        <button class="btn" id="allowContacts">${t('tryAgain')}</button>
      </div></div>` + tail;
    }
    const list = contactsList();
    const searchBox = `<div class="search" style="margin:0 0 10px">${I.search}<input id="qc" placeholder="${t('searchNumbers')}" aria-label="${t('searchNumbers')}"></div>`;
    if (!list.length) {
      return head + `<div class="pad"><div class="empty"><div class="eico">${I.users}</div><b>${t('noContacts')}</b><span>${t('noContactsHint')}</span><button class="btn" id="allowContacts">${t('tryAgain')}</button></div></div>` + tail;
    }
    const myNorm = normPhone((state && state.me && state.me.phone) || (load().me && load().me.phone) || '');
    const rows = list.map((c) => {
      const p = CONTACTS.reg[c.norm];
      if (myNorm && c.norm === myNorm) {
        return `<div class="contact-row" data-self="1" data-nm="${esc(normAr(c.name))}" data-nu="${esc(String(c.number).replace(/[^0-9]/g, ''))}">
          <div class="avatar sm g1">${avaHtml(Array.from(c.name)[0] || '', myAva())}</div>
          <div class="cmeta"><b>${esc(c.name)} <em class="you">${t('you')}</em></b><span dir="ltr">${esc(c.number)}</span></div>
          <span class="go">${I.chat}</span></div>`;
      }
      if (p) {
        return `<div class="contact-row" data-open-uid="${esc(p.id)}" data-nm="${esc(normAr(c.name + ' ' + (p.name || '')))}" data-nu="${esc(String(c.number).replace(/[^0-9]/g, ''))}">
          <div class="avatar sm g1">${avaHtml(Array.from(c.name)[0] || '', avaPublic(p.avatar_url || ''))}</div>
          <div class="cmeta"><b>${esc(c.name)}</b><span dir="ltr">${esc(c.number)}</span></div>
          <span class="go">${I.chat}</span></div>`;
      }
      return `<div class="contact-row" data-nm="${esc(normAr(c.name))}" data-nu="${esc(String(c.number).replace(/[^0-9]/g, ''))}">
        <div class="avatar sm g2"><span>${esc(Array.from(c.name)[0] || '')}</span></div>
        <div class="cmeta"><b>${esc(c.name)}</b><span dir="ltr">${esc(c.number)}</span></div>
        <button class="mini ghost" data-invite="${esc(c.name)}">${t('invite')}</button></div>`;
    }).join('');
    const regCount = list.filter((c) => CONTACTS.reg[c.norm]).length;
    return head + `<div class="pad">${searchBox}<p class="hint" id="cCount">${t('countLine').replace('{0}', list.length).replace('{1}', regCount)}</p>
      <div class="contacts" id="clist">${rows}</div>
      <div class="empty" id="cEmpty" hidden><div class="eico">${I.search}</div><b>${t('noResults')}</b></div></div>` + tail;
  }

  function wireContacts() {
    if (CONTACTS.status === 'ready' && hasBridge() && Date.now() - (CONTACTS.at || 0) > 60000) { CONTACTS.at = Date.now(); try { window.QContacts.getContacts(); } catch (e) {} }
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => go('#/' + b.dataset.tab)));
    const allow = $('#allowContacts');
    if (allow) allow.addEventListener('click', () => {
      if (!hasBridge()) return;
      if (window.QContacts.hasPermission && window.QContacts.hasPermission()) {
        CONTACTS.status = 'loading'; route();
        try { window.QContacts.getContacts(); } catch (e) { CONTACTS.status = 'error'; route(); }
        return;
      }
      try { window.QContacts.requestPermission(); } catch (e) { CONTACTS.status = 'error'; route(); }
    });
    const qc = $('#qc');
    if (qc) qc.addEventListener('input', () => {
      const q = normAr(qc.value);
      const qd = String(qc.value || '').replace(/[^0-9]/g, '');
      let shown = 0;
      $$('#clist .contact-row').forEach((row) => {
        const hit = !q || row.dataset.nm.indexOf(q) >= 0 || (qd && row.dataset.nu.indexOf(qd) >= 0);
        row.style.display = hit ? '' : 'none';
        if (hit) shown += 1;
      });
      const em = $('#cEmpty');
      if (em) em.hidden = shown !== 0;
    });
    const os = $('#openSettings');
    if (os) os.addEventListener('click', () => { try { window.QContacts.openSettings(); } catch (e) {} });
    $$('[data-self]').forEach((b) => b.addEventListener('click', async () => {
      b.style.opacity = '.6';
      const r = await sb.rpc('self_chat');
      b.style.opacity = '';
      if (r.error) return toast(t('chatNotCreated'));
      await refreshState(); go('#/chat/' + r.data);
    }));
    $$('[data-open-uid]').forEach((b) => b.addEventListener('click', async () => {
      const uid = b.dataset.openUid;
      b.disabled = true;
      const r = await sb.rpc('dm_with', { p_other: uid });
      b.disabled = false;
      if (r.error) return toast(t('chatNotCreated'));
      await refreshState(); go('#/chat/' + r.data);
    }));
    $$('[data-invite]').forEach((b) => b.addEventListener('click', () => {
      const name = b.dataset.invite || '';
      const text = (name ? name + '، ' : '') + INVITE_TEXT;
      try {
        if (window.QContacts && window.QContacts.share) window.QContacts.share(text);
        else if (navigator.share) navigator.share({ text });
        else { navigator.clipboard.writeText(text); toast(t('linkCopied')); }
      } catch (e) { toast(t('cantShare')); }
    }));
  }

  function tabbar(active) {
    const s = load();
    const unreadTotal = (s.chats || []).filter((c) => !flagOf(c.id, 'archive')).reduce((n, c) => n + unreadOf(c), 0);
    const seen = statusSeen() || {}; const meId = (s.me && s.me.id) || 'me';
    const unseenStatus = (STATUSES || []).some((d) => d && d.uid !== meId && Array.isArray(d.items) && d.items.length && (!seen[d.uid] || seen[d.uid] < d.items[d.items.length - 1].ts));
    const missed = missedUnseen();
    const badge = (n) => n ? `<span class="tab-badge">${n > 99 ? '99+' : arDigits(n)}</span>` : '';
    return `<div class="tabbar">
      <button class="tab ${active === 'chats' ? 'on' : ''}" data-tab="chats"><span class="tab-ic">${I.chat}${badge(unreadTotal)}</span><span>${t('tabChats')}</span></button>
      <button class="tab ${active === 'updates' ? 'on' : ''}" data-tab="updates"><span class="tab-ic">${I.updates}${unseenStatus ? '<span class="tab-dot"></span>' : ''}</span><span>${t('tabUpdates')}</span></button>
      <button class="tab ${active === 'calls' ? 'on' : ''}" data-tab="calls"><span class="tab-ic">${I.handset}${badge(missed)}</span><span>${t('tabCalls')}</span></button>
      <button class="tab ${active === 'contacts' ? 'on' : ''}" data-tab="contacts"><span class="tab-ic">${I.users}</span><span>${t('tabNumbers')}</span></button>
      <button class="tab ${active === 'settings' ? 'on' : ''}" data-tab="settings"><span class="tab-ic">${I.gear}</span><span>${t('tabSettings')}</span></button>
    </div>`;
  }

  /* ---------------- Calls tab (WhatsApp iPhone) ---------------- */
  function viewCalls() {
    const list = callHistory();
    const label = (x) => x.result === 'missed' ? t('missedCall')
      : x.result === 'declined' ? t('declinedCall')
      : x.result === 'cancelled' ? t('cancelledCall')
      : x.result === 'noanswer' ? t('noAnswerCall')
      : (x.dir === 'in' ? t('incomingCall') : t('outgoingCall'));
    const rows = list.map((x) => {
      const c = chatOf(x.chatId);
      const name = c ? titleOf(c) : (x.name || t('noName'));
      const missed = x.result === 'missed';
      return `<div class="call-row" data-call-chat="${esc(x.chatId)}">
        <div class="avatar ${c ? avatarOf(c) : 'g1'}">${c ? avInner(c) : `<span>${esc(String(name).charAt(0))}</span>`}</div>
        <div class="call-meta">
          <b class="${missed ? 'missed' : ''}">${esc(name)}</b>
          <span><i class="call-dir ${missed ? 'missed' : ''}">${x.dir === 'in' ? '↙' : '↗'}</i> ${esc(label(x))}${x.dur ? ' · ' + clock(x.dur) : ''} · ${esc(shortTime(x.ts))} ${esc(timeOf(x.ts))}</span>
        </div>
        <button type="button" class="ico-btn call-back" data-call-back="audio" data-chat="${esc(x.chatId)}" aria-label="${t('callAudio')}">${I.handset}</button>
        <button type="button" class="ico-btn call-back" data-call-back="video" data-chat="${esc(x.chatId)}" aria-label="${t('callVideo')}">${I.video}</button>
      </div>`;
    }).join('');
    return `
    <div class="list-head"><div class="row"><div class="brand"><h2>${t('callsTitle')}</h2></div>
      <div class="acts">${list.length ? `<button type="button" class="ico-btn glass-btn" id="btnClearCalls" aria-label="${t('clearCallHistory')}">${I.trash}</button>` : ''}</div></div></div>
    <div class="calls-body">
      ${list.length ? rows : `<div class="empty"><div class="eico">${I.handset}</div><b>${t('noCalls')}</b><span>${t('noCallsHint')}</span></div>`}
    </div>
    ${tabbar('calls')}`;
  }
  function wireCalls() {
    try { localStorage.setItem(callsSeenKey(), String(Date.now())); } catch (e) {}
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => go('#/' + b.dataset.tab)));
    $$('[data-call-back]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!chatOf(b.dataset.chat)) return toast(t('chatNotCreated'));
      callStart(b.dataset.chat, b.dataset.callBack);
    }));
    $$('.call-row').forEach((r) => r.addEventListener('click', () => { if (chatOf(r.dataset.callChat)) go('#/chat/' + r.dataset.callChat); }));
    const cc = $('#btnClearCalls');
    if (cc) cc.addEventListener('click', () => { try { localStorage.removeItem(callHistKey()); } catch (e) {} toast(t('callHistoryCleared')); route(); });
  }

  function menuSheet() {
    $$('.sheet-wrap').forEach((x) => x.remove());
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML = `<div class="sheet">
      <div class="grab"></div>
      <button class="menu-row" data-menu="profile">${I.user}<span>${t('profile')}</span></button>
      <button class="menu-row" data-menu="theme">${I.palette}<span>${t('appearance')}</span></button>
      <button class="menu-row" data-menu="language">${I.globe || I.search}<span>${t('language')}</span></button>
      <button class="menu-row" data-menu="settings">${I.dots}<span>${t('options')}</span></button>
    </div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) wrap.remove();
      const b = e.target.closest('[data-menu]');
      if (!b) return;
      wrap.remove();
      if (b.dataset.menu === 'profile') go('#/profile');
      else if (b.dataset.menu === 'theme') go('#/theme');
      else if (b.dataset.menu === 'language') go('#/language');
      else go('#/settings');
    });
  }

  const I_MUTE = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M17 9l4 6M21 9l-4 6"/></svg>';
  const flagsKey = () => 'qshilla.chatflags.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  let _flagsCache=null,_flagsKey=''; const chatFlags = () => { const k=flagsKey(); if(_flagsCache&&_flagsKey===k) return _flagsCache; try { _flagsCache=JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { _flagsCache={}; } _flagsKey=k; return _flagsCache; };
  const flagOf = (id, k) => { const f = chatFlags()[id] || {}; return !!f[k]; };
  const setFlag = (id, k, v) => {
    const all = chatFlags();
    all[id] = all[id] || {};
    all[id][k] = !!v;
    _flagsCache=all; _flagsKey=flagsKey(); try { localStorage.setItem(flagsKey(), JSON.stringify(all)); } catch (e) {}
    route();
  };
  const setFlagVal = (id, k, v) => { const all = chatFlags(); all[id] = all[id] || {}; all[id][k] = v; _flagsCache = all; _flagsKey = flagsKey(); try { localStorage.setItem(flagsKey(), JSON.stringify(all)); } catch (e) {} };
  const lastReadKey = () => 'qshilla.lastread.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const lastReadMap = () => { try { return JSON.parse(localStorage.getItem(lastReadKey()) || '{}') || {}; } catch (e) { return {}; } };
  const unreadOf = (c) => { const lr = lastReadMap()[c.id] || 0; const n = visibleMsgs(c).filter((m) => m.from !== 'me' && m.ts > lr).length; return n || (flagOf(c.id, 'unread') ? 1 : 0); };
  const markRead = (id) => { const map = lastReadMap(); map[id] = Date.now(); try { localStorage.setItem(lastReadKey(), JSON.stringify(map)); } catch (e) {} const all = chatFlags(); if (all[id] && all[id].unread) { all[id].unread = false; _flagsCache = all; try { localStorage.setItem(flagsKey(), JSON.stringify(all)); } catch (e) {} } };

  /* ---------------- Read receipts (الصحين) ----------------
     WhatsApp semantics: ◷ pending, ✓ sent (grey), ✓✓ delivered (grey),
     ✓✓ read (blue #53BDEB). Each user publishes reads/<uid>.json in the
     public media bucket (same pattern as statuses): {uid, reads:{chatId:ts},
     delivered:{chatId:ts}} where ts = newest incoming message seen/read.
     A live broadcast on 'receipts' makes the sender's ticks light up the
     moment the other side opens the chat; the stored file covers offline. */
  let RECEIPTS = {};           // uid -> {reads:{}, delivered:{}}
  let receiptChan = null, receiptTimer = null, receiptDirty = false;
  const myReceiptsKey = () => 'qshilla.myreceipts.' + ((state && state.me && state.me.id) || 'guest');
  const myReceipts = () => { try { const d = JSON.parse(localStorage.getItem(myReceiptsKey()) || '{}'); return { reads: d.reads || {}, delivered: d.delivered || {} }; } catch (e) { return { reads: {}, delivered: {} }; } };
  const saveMyReceipts = (d) => { try { localStorage.setItem(myReceiptsKey(), JSON.stringify(d)); } catch (e) {} };
  function publishReceipts() {
    if (!LIVE || !sb || !state || !state.me || !state.me.id) return;
    receiptDirty = true;
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(async () => {
      if (!receiptDirty) return; receiptDirty = false;
      const uid = state.me.id, d = myReceipts();
      const doc = { uid, reads: prefs().readReceipts ? d.reads : {}, delivered: d.delivered, at: Date.now() };
      RECEIPTS[uid] = doc;
      try { if (receiptChan) receiptChan.send({ type: 'broadcast', event: 'rcpt', payload: doc }); } catch (e) {}
      try {
        const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' });
        await sb.storage.from('media').upload('reads/' + uid + '.json', blob, { contentType: 'application/json', upsert: true, cacheControl: '0' });
      } catch (e) { receiptDirty = true; }
    }, 350);
  }
  /* Mark newest incoming message of a chat as delivered (app saw it) and,
     when the chat is actually open on screen, as read (blue ticks). */
  function markReceipt(chatId, read) {
    if (!LIVE || !state || !state.me || !state.me.id) return;
    const c = (state.chats || []).find((x) => x.id === chatId);
    if (!c || c.type === 'self') return;
    const incoming = (c.msgs || []).filter((m) => m.from !== 'me');
    if (!incoming.length) return;
    const newest = Math.max.apply(null, incoming.map((m) => m.ts || 0));
    if (!newest) return;
    const d = myReceipts(); let changed = false;
    if ((d.delivered[chatId] || 0) < newest) { d.delivered[chatId] = newest; changed = true; }
    if (read && prefs().readReceipts && (d.reads[chatId] || 0) < newest) { d.reads[chatId] = newest; changed = true; }
    if (changed) { saveMyReceipts(d); publishReceipts(); }
  }
  function markAllDelivered(openChatId) {
    if (!state) return;
    (state.chats || []).forEach((c) => markReceipt(c.id, !!openChatId && c.id === openChatId && !document.hidden));
  }
  async function loadReceipts() {
    if (!LIVE || !state || !state.me) return;
    const ids = new Set();
    (state.chats || []).forEach((c) => (c.members || []).forEach((id) => { if (id && id !== state.me.id) ids.add(id); }));
    await Promise.all(Array.from(ids).slice(0, 60).map(async (uid) => {
      try {
        const r = await fetchT(CFG.url + '/storage/v1/object/public/media/reads/' + encodeURIComponent(uid) + '.json?t=' + Date.now(), { cache: 'no-store' });
        if (r.ok) { const d = await r.json(); if (d && d.uid === uid) RECEIPTS[uid] = { reads: d.reads || {}, delivered: d.delivered || {} }; }
      } catch (e) {}
    }));
  }
  /* Status of one of my messages, from every other member's receipts:
     blue only when ALL of them read it (WhatsApp group rule). */
  function msgStatus(c, m) {
    if (!m || m.status === 'pending') return 'pending';
    if (!LIVE || !c || c.type === 'self') return 'read';
    const others = (c.members || []).filter(Boolean);
    if (!others.length) return 'sent';
    const allRead = others.every((uid) => ((RECEIPTS[uid] || {}).reads || {})[c.id] >= m.ts);
    if (allRead) return 'read';
    const allDelivered = others.every((uid) => { const r = RECEIPTS[uid] || {}; return Math.max((r.delivered || {})[c.id] || 0, (r.reads || {})[c.id] || 0) >= m.ts; });
    return allDelivered ? 'delivered' : 'sent';
  }
  const tickHtml = (c, m, withLabel) => {
    const st = msgStatus(c, m);
    if (st === 'pending') return `<span class="tick pending">◷${withLabel ? ' ' + t('queued') : ''}</span>`;
    if (st === 'sent') return `<span class="tick sent" title="sent">${I.check}</span>`;
    return `<span class="tick ${st}" title="${st}">${I.checks}</span>`;
  };
  function subscribeReceipts() {
    if (!LIVE || !sb || receiptChan) return;
    try {
      receiptChan = sb.channel('receipts', { config: { broadcast: { self: false } } });
      receiptChan.on('broadcast', { event: 'rcpt' }, (msg) => {
        const d = msg.payload || {};
        if (!d.uid || !state || d.uid === (state.me || {}).id) return;
        const prev = RECEIPTS[d.uid] || { reads: {}, delivered: {} };
        const merge = (a, b) => { const o = Object.assign({}, a); Object.keys(b || {}).forEach((k) => { o[k] = Math.max(o[k] || 0, b[k] || 0); }); return o; };
        RECEIPTS[d.uid] = { reads: merge(prev.reads, d.reads), delivered: merge(prev.delivered, d.delivered) };
        const h = location.hash || '';
        if ((h.startsWith('#/chat/') || h.startsWith('#/chats')) && !window.__qRecording) route();
      }).subscribe();
    } catch (e) { receiptChan = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const m = (location.hash || '').match(/^#\/chat\/(.+)$/);
    if (m) markReceipt(decodeURIComponent(m[1]), true);
  });


  /* ---------------- Presence, typing, reactions, call history (v112) ----------------
     Presence/typing ride a broadcast channel (heartbeat every 20s).
     "Last seen" is the last heartbeat actually seen on this device --
     never a fake fixed string. Reactions publish like receipts:
     reactions/<uid>.json in the media bucket + a live broadcast. */
  let PRESENCE = {};           // uid -> {at, typingChat, typingAt, showOnline}
  let presenceChan = null, presenceTimer = null, lastTypingSent = 0, lastTypingChat = '';
  const lastSeenKey = () => 'qshilla.lastseen.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const lastSeenMap = () => { try { return JSON.parse(localStorage.getItem(lastSeenKey()) || '{}') || {}; } catch (e) { return {}; } };
  const isOnline = (uid) => { const p = PRESENCE[uid]; return !!(p && p.showOnline && Date.now() - p.at < 50000); };
  const typingUidIn = (c) => (c.members || []).find((uid) => { const p = PRESENCE[uid]; return p && p.typingChat === c.id && Date.now() - (p.typingAt || 0) < 7000; }) || '';
  function lastSeenText(uid) {
    const ts = lastSeenMap()[uid] || 0;
    if (!ts) return '';
    const d = new Date(ts), n = new Date();
    const day = d.toDateString() === n.toDateString() ? t('today')
      : (d.toDateString() === new Date(n.getTime() - DAY).toDateString() ? t('yesterday') : dayLabel(ts));
    return t('lastSeenAt') + ' ' + day + ' ' + timeOf(ts);
  }
  function peerStatusText(c) {
    if (c.type === 'self') return t('selfSub');
    const tu = typingUidIn(c);
    if (tu) return c.type === 'group' ? (personName(load().users[tu]).split(' ')[0] + ' ' + t('typing')) : t('typing');
    if (c.type === 'group') return t('members').replace('{0}', c.members.length + 1);
    const uid = c.members[0];
    if (isOnline(uid)) return t('online');
    const ls = lastSeenText(uid);
    if (ls) return ls;
    const u = load().users[uid] || {};
    return u.phone ? String(u.phone) : '';
  }
  function sendPresence(typingChat) {
    if (!LIVE || !presenceChan || !state || !state.me || !state.me.id) return;
    try {
      presenceChan.send({ type: 'broadcast', event: 'pres', payload: {
        uid: state.me.id, at: Date.now(),
        typingChat: typingChat || '', typingAt: typingChat ? Date.now() : 0,
        showOnline: prefs().lastSeen !== 'nobody' && !document.hidden
      } });
    } catch (e) {}
  }
  function notifyTyping(chatId) {
    const now = Date.now();
    if (lastTypingChat === chatId && now - lastTypingSent < 2500) return;
    lastTypingChat = chatId; lastTypingSent = now;
    sendPresence(chatId);
  }
  function subscribePresence() {
    if (!LIVE || !sb || presenceChan) return;
    try {
      presenceChan = sb.channel('presence-v1', { config: { broadcast: { self: false } } });
      presenceChan.on('broadcast', { event: 'pres' }, (msg) => {
        const d = msg.payload || {};
        if (!d.uid || !state || d.uid === (state.me || {}).id) return;
        const prev = PRESENCE[d.uid] || {};
        const wasTyping = prev.typingChat || '';
        PRESENCE[d.uid] = { at: d.at || Date.now(), typingChat: d.typingChat || '', typingAt: d.typingAt || 0, showOnline: d.showOnline !== false };
        if (d.showOnline !== false) {
          try { const m = lastSeenMap(); m[d.uid] = Math.max(m[d.uid] || 0, d.at || Date.now()); localStorage.setItem(lastSeenKey(), JSON.stringify(m)); } catch (e) {}
        }
        const h = location.hash || '';
        const typingChanged = wasTyping !== (d.typingChat || '');
        if (typingChanged && (h.startsWith('#/chat/') || h.startsWith('#/chats')) && !window.__qRecording) route();
        else if (h.startsWith('#/chat/')) {
          const c = chatOf(decodeURIComponent(h.slice(7)));
          const st = document.querySelector('.conv-head .st');
          if (c && st) st.textContent = peerStatusText(c);
        }
      }).subscribe((status) => { if (status === 'SUBSCRIBED') sendPresence(''); });
      clearInterval(presenceTimer);
      presenceTimer = setInterval(() => sendPresence(''), 20000);
      document.addEventListener('visibilitychange', () => sendPresence(''));
    } catch (e) { presenceChan = null; }
  }

  /* Reactions: one emoji per person per message, WhatsApp style. */
  let REACTIONS = {};          // msgId -> {uid: emoji}
  let reactionChan = null, reactionTimer = null;
  const myReactionsKey = () => 'qshilla.myreactions.' + ((state && state.me && state.me.id) || 'guest');
  const myReactions = () => { try { return JSON.parse(localStorage.getItem(myReactionsKey()) || '{}') || {}; } catch (e) { return {}; } };
  function applyReaction(uid, msgId, emoji) {
    if (!msgId || !uid) return;
    REACTIONS[msgId] = REACTIONS[msgId] || {};
    if (emoji) REACTIONS[msgId][uid] = emoji; else delete REACTIONS[msgId][uid];
    if (!Object.keys(REACTIONS[msgId]).length) delete REACTIONS[msgId];
  }
  function publishReactions() {
    if (!LIVE || !sb || !state || !state.me || !state.me.id) return;
    clearTimeout(reactionTimer);
    reactionTimer = setTimeout(async () => {
      const uid = state.me.id, doc = { uid, reactions: myReactions(), at: Date.now() };
      try { if (reactionChan) reactionChan.send({ type: 'broadcast', event: 'react', payload: doc }); } catch (e) {}
      try {
        const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' });
        await sb.storage.from('media').upload('reactions/' + uid + '.json', blob, { contentType: 'application/json', upsert: true, cacheControl: '0' });
      } catch (e) {}
    }, 300);
  }
  function setMyReaction(msgId, emoji) {
    const uid = (state && state.me && state.me.id) || 'me';
    const mine = myReactions();
    const next = mine[msgId] === emoji ? '' : emoji;
    if (next) mine[msgId] = next; else delete mine[msgId];
    try { localStorage.setItem(myReactionsKey(), JSON.stringify(mine)); } catch (e) {}
    applyReaction(uid, msgId, next);
    publishReactions();
    route();
  }
  async function loadReactions() {
    const uid = state && state.me && state.me.id;
    if (uid) { const mine = myReactions(); Object.keys(mine).forEach((mid) => applyReaction(uid, mid, mine[mid])); }
    if (!LIVE || !state) return;
    const ids = new Set();
    (state.chats || []).forEach((c) => (c.members || []).forEach((id) => { if (id && id !== uid) ids.add(id); }));
    await Promise.all(Array.from(ids).slice(0, 60).map(async (u) => {
      try {
        const r = await fetchT(CFG.url + '/storage/v1/object/public/media/reactions/' + encodeURIComponent(u) + '.json?t=' + Date.now(), { cache: 'no-store' });
        if (r.ok) { const d = await r.json(); if (d && d.uid === u) Object.keys(d.reactions || {}).forEach((mid) => applyReaction(u, mid, d.reactions[mid])); }
      } catch (e) {}
    }));
  }
  function subscribeReactions() {
    if (!LIVE || !sb || reactionChan) return;
    try {
      reactionChan = sb.channel('reactions-v1', { config: { broadcast: { self: false } } });
      reactionChan.on('broadcast', { event: 'react' }, (msg) => {
        const d = msg.payload || {};
        if (!d.uid || !state || d.uid === (state.me || {}).id) return;
        Object.keys(REACTIONS).forEach((mid) => { if (REACTIONS[mid][d.uid] && !(d.reactions || {})[mid]) applyReaction(d.uid, mid, ''); });
        Object.keys(d.reactions || {}).forEach((mid) => applyReaction(d.uid, mid, d.reactions[mid]));
        if ((location.hash || '').startsWith('#/chat/') && !window.__qRecording) route();
      }).subscribe();
    } catch (e) { reactionChan = null; }
  }
  const reactHtml = (m) => {
    const r = REACTIONS[m.id];
    if (!r) return '';
    const emojis = Object.values(r);
    if (!emojis.length) return '';
    const uniq = Array.from(new Set(emojis)).slice(0, 3).join('');
    return `<span class="react-badge">${uniq}${emojis.length > 1 ? '<small>' + arDigits(emojis.length) + '</small>' : ''}</span>`;
  };

  /* Call history, saved on this device per account (WhatsApp Calls tab). */
  const callHistKey = () => 'qshilla.callhist.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const callHistory = () => { try { return JSON.parse(localStorage.getItem(callHistKey()) || '[]') || []; } catch (e) { return []; } };
  function logCallHistory(entry) {
    try {
      const list = callHistory();
      list.unshift(entry);
      localStorage.setItem(callHistKey(), JSON.stringify(list.slice(0, 100)));
    } catch (e) {}
  }
  const callsSeenKey = () => 'qshilla.callsseen.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const missedUnseen = () => {
    let seen = 0; try { seen = Number(localStorage.getItem(callsSeenKey()) || 0); } catch (e) {}
    return callHistory().filter((x) => x.result === 'missed' && x.ts > seen).length;
  };

  /* Delete-for-me + clear chat (local, like WhatsApp). */
  const deletedKey = () => 'qshilla.deletedforme.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const deletedSet = () => { try { return new Set(JSON.parse(localStorage.getItem(deletedKey()) || '[]')); } catch (e) { return new Set(); } };
  function deleteForMe(msgId) {
    const set = deletedSet(); set.add(msgId);
    try { localStorage.setItem(deletedKey(), JSON.stringify(Array.from(set).slice(-2000))); } catch (e) {}
    route();
  }
  const clearedAtOf = (id) => { const f = chatFlags()[id] || {}; return Number(f.clearedAt || 0); };
  const visibleMsgs = (c) => { const del = deletedSet(); const ca = clearedAtOf(c.id); return (c.msgs || []).filter((m) => !del.has(m.id) && (m.ts || 0) > ca); };
  const linkify = (text) => esc(text).replace(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/g, (u) => {
    const href = u.startsWith('www.') ? 'https://' + u : u;
    return `<a class="msg-link" href="${href}" target="_blank" rel="noopener" dir="ltr">${u}</a>`;
  });

  const starredKey = () => 'qshilla.starred.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const starredSet = () => { try { return new Set(JSON.parse(localStorage.getItem(starredKey()) || '[]')); } catch (e) { return new Set(); } };
  function chatRowSheet(id) {
    document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
    const app = $('#app');
    const w = document.createElement('div');
    w.className = 'sheet-wrap';
    const pin = flagOf(id, 'pin'), mute = flagOf(id, 'mute');
    w.innerHTML = `<div class="sheet">
      <div class="grab"></div>
      <button class="menu-row" data-cf="pin">${I.pin}<span>${pin ? t('unpin') : t('pin')}</span></button>
      <button class="menu-row" data-cf="mute">${I_MUTE}<span>${mute ? t('unmute') : t('mute')}</span></button>
      <button class="menu-row" data-cf="unread">${I.chat}<span>${t('markUnread')}</span></button>
      <button class="menu-row" data-cf="archive">${I.archive}<span>${t('archive')}</span></button>
      <button class="menu-row danger" data-cf="delete">${I.trash}<span>${t('deleteChat')}</span></button>
    </div>`;
    app.appendChild(w);
    w.addEventListener('click', (e) => {
      if (e.target === w) { w.remove(); return; }
      const b = e.target.closest('[data-cf]');
      if (!b) return;
      const k = b.dataset.cf;
      w.remove();
      if (k === 'pin') { setFlag(id, 'pin', !pin); toast(pin ? t('unpinned') : t('pinned')); }
      else if (k === 'mute') { setFlag(id, 'mute', !mute); toast(mute ? t('unmuted') : t('muted')); }
      else if (k === 'unread') { setFlag(id, 'unread', true); toast(t('markedUnread')); }
      else if (k === 'delete') { setFlagVal(id, 'clearedAt', Date.now()); setFlag(id, 'archive', true); toast(t('chatDeleted')); }
      else { setFlag(id, 'archive', true); toast(t('archived')); }
    });
  }
  let replyTo = null;
  function paintReply() {
    const bar = $('#replyBar');
    if (!bar) return;
    if (!replyTo) { bar.hidden = true; return; }
    bar.hidden = false;
    const n = $('#rbName'), x = $('#rbText');
    if (n) n.textContent = replyTo.name || '';
    if (x) x.textContent = replyTo.text || '';
  }
  function findMsg(mid) {
    const chats = (state && state.chats) || load().chats || [];
    for (const c of chats) {
      const m = (c.msgs || []).find((x) => x.id === mid);
      if (m) return { chat: c, msg: m };
    }
    return null;
  }
  async function deleteMsg(chatId, id) {
    if (LIVE) {
      const r = await sb.from('messages').delete().eq('id', id);
      if (r.error) return toast(t('msgFailed'));
      await refreshState();
    } else { const st = load(); const c = (st.chats || []).find((x) => x.id === chatId);
      if (c) { c.msgs = c.msgs.filter((x) => x.id !== id); persist(); }
    }
    route();
  }
  function msgSheet(mid) {
    document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
    const hit = findMsg(mid);
    if (!hit) return;
    const m = hit.msg;
    const app = $('#app');
    const w = document.createElement('div');
    w.className = 'sheet-wrap';
    w.innerHTML = `<div class="sheet">
      <div class="grab"></div>
      <div class="react-row" aria-label="${t('react')}">${['❤️','👍','😂','😮','😢','🙏'].map((e) => `<button type="button" class="react-btn" data-react="${e}">${e}</button>`).join('')}</div>
      <button class="menu-row" data-ms="reply">${I.back}<span>${t('reply')}</span></button>
      <button class="menu-row" data-ms="forward">${I.share}<span>${t('forward')}</span></button>
      <button class="menu-row" data-ms="copy">${I.file}<span>${t('copy')}</span></button>
      <button class="menu-row" data-ms="star">${I.star}<span>${t('star')}</span></button>
      <button class="menu-row" data-ms="delme">${I.trash}<span>${t('deleteForMe')}</span></button>
      ${m.from === 'me' ? `<button class="menu-row danger" data-ms="del">${I.x}<span>${t('deleteForEveryone')}</span></button>` : ''}
    </div>`;
    app.appendChild(w);
    w.addEventListener('click', async (e) => {
      if (e.target === w) { w.remove(); return; }
      const rb = e.target.closest('[data-react]');
      if (rb) { w.remove(); setMyReaction(m.id, rb.dataset.react); return; }
      const b = e.target.closest('[data-ms]');
      if (!b) return;
      const a = b.dataset.ms;
      w.remove();
      if (a === 'reply') {
        replyTo = {
          chatId: hit.chat.id,
          id: m.id,
          text: m.text || (m.type === 'image' ? t('photo') : t('voice')),
          name: m.from === 'me' ? t('you') : (personName((load().users || {})[m.from]) || '')
        };
        paintReply();
        const tx = $('#txt');
        if (tx) tx.focus();
      } else if (a === 'copy') {
        try { await navigator.clipboard.writeText(m.text || m.cap || m.src || ''); toast(t('copied')); }
        catch (err) { toast(t('copyFailed')); }
      } else if (a === 'star') { const set = starredSet(); set.has(m.id) ? set.delete(m.id) : set.add(m.id); try { localStorage.setItem(starredKey(), JSON.stringify(Array.from(set))); } catch (e) {} toast(t('starred')); route();
      } else if (a === 'forward') {
        forwardSheet(m);
      } else if (a === 'delme') {
        deleteForMe(m.id);
      } else if (a === 'del') {
        await deleteMsg(hit.chat.id, m.id);
      }
    });
  }


  function forwardSheet(m) {
    document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
    const s = load();
    const chats = (s.chats || []).filter((c) => !flagOf(c.id, 'archive'));
    const w = document.createElement('div'); w.className = 'sheet-wrap';
    w.innerHTML = `<div class="sheet"><div class="grab"></div><h3>${t('forward')}</h3>
      <div class="forward-list">${chats.map((c) => `
        <button type="button" class="menu-row" data-fwd="${esc(c.id)}">
          <span class="avatar sm ${avatarOf(c)}">${avInner(c)}</span><span>${esc(titleOf(c))}</span>
        </button>`).join('') || `<p class="hint">${t('noChats')}</p>`}</div></div>`;
    document.body.appendChild(w);
    w.addEventListener('click', async (e) => {
      if (e.target === w) { w.remove(); return; }
      const b = e.target.closest('[data-fwd]'); if (!b) return;
      const target = b.dataset.fwd; w.remove();
      const msg = { from: 'me', type: m.type, text: m.text || '', cap: m.cap || '', dur: m.dur || 0 };
      try {
        if ((m.type === 'image' || m.type === 'file') && m.src) {
          const blob = await (await fetch(m.src)).blob();
          msg.dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
          msg.mime = blob.type || '';
        }
        if (m.type === 'voice' && m.src) { msg.blob = await (await fetch(m.src)).blob(); msg.mime = msg.blob.type || 'audio/webm'; }
      } catch (err) { return toast(t('msgFailed')); }
      if (LIVE) { const ok = await liveSend(target, msg); toast(ok ? t('forwarded') : t('msgFailed')); }
      else { const c = chatOf(target); if (c) { msg.id = 'm' + Date.now(); msg.ts = Date.now(); c.msgs.push(msg); persist(); } toast(t('forwarded')); route(); }
    });
  }

  let pendingChatSearch = '';
  function viewInfo(id) {
    const c = chatOf(id); if (!c) return '';
    const s = load();
    const isGroup = c.type === 'group';
    const isSelf = c.type === 'self';
    const peer = isGroup || isSelf ? null : (s.users[c.members[0]] || {});
    const muted = flagOf(id, 'mute');
    const mediaCount = visibleMsgs(c).filter((m) => m.type === 'image' || m.type === 'file' || /https?:\/\//.test(m.text || m.cap || '')).length;
    const me = s.me || {};
    const memberRow = (name, phone, uid, avatar, g) => `<div class="info-member"><span class="avatar sm ${g || 'g1'}">${avaHtml(String(name || '?').charAt(0), avaPublic(avatar || ''))}</span><span class="info-meta"><b>${esc(name || t('noName'))}</b>${phone ? `<small dir="ltr">${esc(phone)}</small>` : ''}</span>${uid && isOnline(uid) ? `<span class="info-online">${t('online')}</span>` : ''}</div>`;
    const members = isGroup ? memberRow(t('you'), me.phone || '', null, me.avatar, 'g1') + (c.members || []).map((uid) => {
      const u = s.users[uid] || {};
      return memberRow(personName(u), u.phone || '', uid, u.avatar, u.g);
    }).join('') : '';
    const sub = isGroup ? t('members').replace('{0}', c.members.length + 1)
      : isSelf ? (me.phone || '') : peerStatusText(c);
    return `
    <div class="info-page">
      <div class="info-top">
        <button class="wa-back" id="infoBack" type="button" aria-label="${t('back')}">${I.back}<span>${esc(titleOf(c))}</span></button>
      </div>
      <div class="info-scroll">
        <div class="info-hero">
          <span class="avatar info-ava ${avatarOf(c)}">${avInner(c)}</span>
          <b>${esc(titleOf(c))}</b>
          <span>${esc(sub)}</span>
          ${peer && peer.phone ? `<span dir="ltr">${esc(peer.phone)}</span>` : ''}
        </div>
        ${isSelf ? '' : `<div class="info-actions info-actions-page">
          <button type="button" data-info="audio">${I.handset}<span>${t('callAudio')}</span></button>
          <button type="button" data-info="video">${I.video}<span>${t('callVideo')}</span></button>
          <button type="button" data-info="search">${I.search}<span>${t('search')}</span></button>
        </div>`}
        ${peer && peer.about ? `<div class="info-card"><div class="info-row static"><span class="info-row-main"><small>${t('aboutLabel')}</small><b>${esc(peer.about)}</b></span></div></div>` : ''}
        <div class="info-card">
          <div class="info-row static"><span class="info-row-ic">${I.img}</span><span class="info-row-main"><b>${t('mediaLinksDocs')}</b></span><span class="info-row-val">${mediaCount}</span></div>
          <button type="button" class="info-row" data-info="mute"><span class="info-row-ic">${I_MUTE}</span><span class="info-row-main"><b>${t('mute')}</b></span><span class="switch ${muted ? 'on' : ''}" aria-hidden="true"><i></i></span></button>
          <button type="button" class="info-row" data-info="wall"><span class="info-row-ic">${I.img}</span><span class="info-row-main"><b>${t('wallpaper')}</b></span><span class="info-chev">${I.back}</span></button>
        </div>
        ${isGroup ? `<h3 class="info-title">${t('membersList')}</h3><div class="info-card info-members-card">${members}</div>` : ''}
        <div class="info-card">
          <button type="button" class="info-row danger" data-info="clear"><span class="info-row-main"><b>${t('clearChat')}</b></span></button>
          <button type="button" class="info-row danger" data-info="delete"><span class="info-row-main"><b>${t('deleteChat')}</b></span></button>
        </div>
      </div>
    </div>`;
  }
  function wireInfo(id) {
    const back = $('#infoBack');
    if (back) back.addEventListener('click', () => go('#/chat/' + id));
    const muted = flagOf(id, 'mute');
    $$('[data-info]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.info;
      if (a === 'audio') callStart(id, 'audio');
      else if (a === 'video') callStart(id, 'video');
      else if (a === 'search') { pendingChatSearch = id; go('#/chat/' + id); }
      else if (a === 'mute') { setFlag(id, 'mute', !muted); toast(muted ? t('unmuted') : t('muted')); route(); }
      else if (a === 'wall') openWall();
      else if (a === 'clear') { setFlagVal(id, 'clearedAt', Date.now()); toast(t('chatCleared')); go('#/chat/' + id); }
      else if (a === 'delete') { setFlagVal(id, 'clearedAt', Date.now()); setFlag(id, 'archive', true); toast(t('chatDeleted')); go('#/chats'); }
    }));
  }

  function meProfile() {
    const s = load();
    return s.me || { name: '', phone: '' };
  }

  /* ---------------- صورة الملف الشخصي ---------------- */
  const avaPublic = (u) => {
    if (!u) return '';
    return /^https?:/.test(u) ? u : CFG.url + '/storage/v1/object/public/media/' + u;
  };
  const myAva = () => {
    const a = (state && state.me && state.me.avatar) || (load().me && load().me.avatar) || '';
    return avaPublic(a);
  };
  const avaHtml = (letter, url) => url
    ? `<img class="ava-img" src="${esc(url)}" alt="" loading="lazy" decoding="async">`
    : `<span>${esc(letter)}</span>`;

  let cropSrc = '', cropZoom = 1, cropX = 0, cropY = 0;

  function viewPhoto(url) {
    if (!url) return;
    const app = $('#app');
    const w = document.createElement('div');
    w.className = 'photo-view';
    w.innerHTML = `<img src="${esc(url)}" alt="">
      <div class="pv-bar">
        <button class="pv-btn" id="pvShare" aria-label="${t('sharePhoto')}">${I.share}<span>${t('sharePhoto')}</span></button>
        <a class="pv-btn" id="pvSave" href="${esc(url)}" download="qshilla-photo.jpg" target="_blank" rel="noopener" aria-label="${t('savePhoto')}">${I.download}<span>${t('savePhoto')}</span></a>
        <button class="pv-close" aria-label="${t('close')}">${I.x}</button>
      </div>`;
    app.appendChild(w);
    w.addEventListener('click', (e) => { if (!e.target.closest('.pv-bar')) w.remove(); });
    const pvClose = w.querySelector('.pv-close'); if (pvClose) pvClose.addEventListener('click', () => w.remove());
    const pvShare = w.querySelector('#pvShare');
    if (pvShare) pvShare.addEventListener('click', async () => {
      try {
        if (window.QContacts && window.QContacts.share) window.QContacts.share(url);
        else if (navigator.share) await navigator.share({ url });
        else { await navigator.clipboard.writeText(url); toast(t('linkCopied')); }
      } catch (e) {}
    });
  }

  function avatarSheet() {
    const app = $('#app');
    const has = !!myAva();
    const w = document.createElement('div');
    w.className = 'sheet-wrap';
    w.innerHTML = `<div class="sheet">
      <div class="grab"></div>
      <button class="menu-row" data-av="cam">${I.camera}<span>${t('takePhoto')}</span></button>
      <button class="menu-row" data-av="gal">${I.img}<span>${t('fromGallery')}</span></button>
      ${has ? `<button class="menu-row" data-av="view">${I.user}<span>${t('viewPhoto')}</span></button>` : ''}
      ${has ? `<button class="menu-row danger" data-av="del">${I.x}<span>${t('removePhoto')}</span></button>` : ''}
    </div>`;
    app.appendChild(w);
    w.addEventListener('click', (e) => {
      if (e.target === w) w.remove();
      const b = e.target.closest('[data-av]');
      if (!b) return;
      const a = b.dataset.av;
      w.remove();
      if (a === 'cam') pickAvatar(true);
      else if (a === 'gal') pickAvatar(false);
      else if (a === 'view') viewPhoto(myAva());
      else removeAvatar();
    });
  }


  const readAvatarFile = (file) => new Promise((resolve,reject)=>{
    const done=(src)=>{const im=new Image();im.onload=()=>im.naturalWidth?resolve(src):reject(new Error('image'));im.onerror=()=>reject(new Error('image'));im.src=src;};
    const r=new FileReader();r.onload=()=>done(String(r.result||''));r.onerror=()=>reject(new Error('image'));r.readAsDataURL(file);
  });
  function pickAvatar(camera) {
    const inp = $(camera ? '#avaCam' : '#avaFile');
    if (inp) { inp.value = ''; inp.click(); }
  }

  function wireAvatarInputs() {
    ['#avaFile', '#avaCam'].forEach((sel) => {
      const inp = $(sel);
      if (!inp) return;
      inp.addEventListener('change', async () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        try {
          cropSrc = await readAvatarFile(f);
          cropZoom = 1; cropX = 0; cropY = 0;
          go('#/avatar');
        } catch (e) { toast(t('photoTooBig')); }
      });
    });
  }

  async function removeAvatar() {
    if (!LIVE) return;
    const { data: ses } = await sb.auth.getSession();
    const uid = ses && ses.session ? ses.session.user.id : null;
    if (!uid) return toast(t('photoSaveFailed'));
    await sb.storage.from('media').remove(['avatars/' + uid + '.jpg']);
    const r = await sb.from('profiles').update({ avatar_url: null }).eq('id', uid);
    if (r.error) return toast(t('photoSaveFailed'));
    const st = load(); st.me.avatar = ''; persist();
    await refreshState();
    toast(t('photoRemoved'));
    route();
  }

  function viewCrop() {
    if (!cropSrc) return viewProfile();
    return `<div class="conv-head">
      <button class="ico-btn" data-nav="#/profile" aria-label="${t('back')}">${I.back}</button>
      <div class="who"><p class="nm">${t('cropPhoto')}</p><p class="st">${t('cropHint')}</p></div>
      <button type="button" class="btn crop-save" id="cropSave">${t('save')}</button>
    </div>
    <div class="crop-wrap">
      <div class="crop-stage" id="cropStage">
        <img id="cropImg" alt="" draggable="false">
        <div class="crop-ring"></div>
      </div>
      <input class="crop-zoom" id="cropZoom" type="range" min="1" max="3" step="0.01" value="${cropZoom}" aria-label="${t('zoom')}">
    </div>`;
  }

  function wireCrop() {
    const stage = $('#cropStage'), img = $('#cropImg'), zoom = $('#cropZoom');
    if (!stage || !img) return;
    img.onerror=()=>toast(t('photoTooBig')); img.src=cropSrc;
    const S = () => stage.clientWidth || 300;
    const apply = () => {
      const w = S() * cropZoom;
      const max = Math.max(0, (w - S()) / 2);
      cropX = Math.max(-max, Math.min(max, cropX));
      cropY = Math.max(-max, Math.min(max, cropY));
      img.style.width = S() + 'px'; img.style.height = S() + 'px'; img.style.left='0'; img.style.top='0';
      img.style.transform = 'translate(' + cropX + 'px,' + cropY + 'px) scale(' + cropZoom + ')';
    };
    apply(); requestAnimationFrame(apply); img.addEventListener('load', apply, { once:true });
    if (zoom) zoom.addEventListener('input', () => { cropZoom = parseFloat(zoom.value) || 1; apply(); });
    let drag = null;
    const down = (e) => { drag = { x: e.clientX, y: e.clientY, ox: cropX, oy: cropY }; stage.setPointerCapture(e.pointerId); };
    const move = (e) => { if (!drag) return; cropX = drag.ox + (e.clientX - drag.x); cropY = drag.oy + (e.clientY - drag.y); apply(); };
    const up = () => { drag = null; };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    const sv = $('#cropSave');
    if (sv) sv.addEventListener('click', saveAvatar);
    $$('[data-nav]').forEach((b) => b.addEventListener('click', () => go(b.dataset.nav)));
  }

  let avatarSaving = false;
  async function saveAvatar() {
    if (avatarSaving) return;
    const stage = $('#cropStage'), img = $('#cropImg'), btn = $('#cropSave');
    if (!stage || !img || !img.naturalWidth) return toast(t('photoSaveFailed'));
    avatarSaving = true;
    if (btn) { btn.disabled = true; btn.textContent = t('sending'); }
    try {
      if (!LIVE) throw new Error('offline-config');
      const S = stage.clientWidth || 300;
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ctx.fillStyle = '#0B0B0C';
      ctx.fillRect(0, 0, 512, 512);
      const iw=img.naturalWidth||512, ih=img.naturalHeight||512, side=Math.min(iw,ih)/cropZoom;
      const sx=Math.max(0,Math.min(iw-side,(iw-side)/2-(cropX/S)*side)), sy=Math.max(0,Math.min(ih-side,(ih-side)/2-(cropY/S)*side));
      ctx.drawImage(img,sx,sy,side,side,0,0,512,512);
      /* toBlob directly: fetching a data URL can fail silently in Android WebView,
         which made Save look dead on the phone (2026-12-28). */
      let blob = await new Promise((resolve) => {
        try { cv.toBlob(resolve, 'image/jpeg', 0.9); } catch (e) { resolve(null); }
      });
      if (!blob) {
        const dataUrl = cv.toDataURL('image/jpeg', 0.9);
        const bin = atob(dataUrl.split(',')[1] || '');
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        blob = new Blob([bytes], { type: 'image/jpeg' });
      }
      if (!blob || !blob.size) throw new Error('blob');
      const { data: ses } = await sb.auth.getSession();
      const uid = ses && ses.session ? ses.session.user.id : null;
      if (!uid) throw new Error('session');
      const path = 'avatars/' + uid + '.jpg';
      const up = await sb.storage.from('media').upload(path, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '0' });
      if (up.error) throw up.error;
      const url = CFG.url + '/storage/v1/object/public/media/' + path + '?t=' + Date.now();
      const r = await sb.from('profiles').update({ avatar_url: url }).eq('id', uid);
      if (r.error) throw r.error;
      const st = load(); st.me.avatar = url; persist();
      await refreshState();
      cropSrc = '';
      toast(t('photoSaved'));
      go('#/profile');
    } catch (e) {
      toast(t('photoSaveFailed'));
      if (btn) { btn.disabled = false; btn.textContent = t('save'); }
    } finally { avatarSaving = false; }
  }

  function viewProfile() {
    const s = load();
    const me = meProfile();
    const name = me.name || t('noName');
    return `<div class="list-head"><div class="row">
        <div class="brand"><button class="ico-btn" id="backChats" aria-label="${t('back')}">${I.back}</button><h2>${t('profile')}</h2></div>
      </div></div>
      <div class="pad">
        <div class="profile-top">
          <button class="avatar big g1 ava-btn" id="avaBtn" aria-label="${t('changePhoto')}">${avaHtml(name.charAt(0), myAva())}<span class="ava-cam">${I.camera}</span></button>
          <b class="pname">${esc(name)}</b>
          <span class="pphone" dir="ltr">${esc(me.phone || '')}</span>
        </div>
        <div class="card">
          <label class="hint" for="pfName">${t('profileHint')}</label>
          <input id="pfName" class="input" value="${esc(me.name || '')}" placeholder="${t('yourName')}">
          <button class="btn" id="saveName">${t('saveName')}</button>
        </div>
        <input type="file" id="avaFile" accept="image/*" hidden>
        <input type="file" id="avaCam" accept="image/*" capture="environment" hidden>
      </div>${tabbar('settings')}`;
  }

  function wireProfile() {
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => go('#/' + b.dataset.tab)));
    const back = $('#backChats');
    if (back) back.addEventListener('click', () => go('#/chats'));
    const av = $('#avaBtn');
    if (av) av.addEventListener('click', avatarSheet);
    wireAvatarInputs();
    const save = $('#saveName');
    if (save) save.addEventListener('click', async () => {
      const inp = $('#pfName'); const v = ((inp && inp.value) || '').trim();
      if (!v) return toast(t('needName'));
      save.disabled = true;
      try {
        if (LIVE) {
          const { data: ses } = await sb.auth.getSession();
          const uid = ses && ses.session ? ses.session.user.id : null;
          if (!uid) { save.disabled = false; return toast(t('nameSaveFailed')); }
          const r = await sb.from('profiles').update({ name: v }).eq('id', uid);
          if (r.error) { save.disabled = false; return toast(t('nameSaveFailed')); }
          await refreshState();
        } else { const st = load(); st.me.name = v; persist(); }
      } catch (e) { save.disabled = false; return toast(t('nameSaveFailed')); }
      toast(t('nameSaved'));
      go('#/settings');
    });
  }

  function viewLanguage() {
    const opt = (code, label) => `<button class="menu-row" data-lang="${code}">
      <span class="lname">${label}</span>
      <span class="lchk">${lang === code ? I.check : ''}</span></button>`;
    return `<div class="list-head"><div class="row">
        <div class="brand"><button class="ico-btn" id="backChats" aria-label="back">${I.back}</button><h2>${t('language')}</h2></div>
      </div></div>
      <div class="pad">
        <p class="hint">${t('currentLanguage')}: ${lang === 'ar' ? t('arabic') : t('english')}</p>
        <div class="card">${opt('ar', t('arabic'))}${opt('en', t('english'))}</div>
      </div>`;
  }

  function wireLanguage() {
    const back = $('#backChats');
    if (back) back.addEventListener('click', () => go('#/chats'));
    $$('[data-lang]').forEach((b) => b.addEventListener('click', () => {
      setLang(b.dataset.lang);
      route();
    }));
  }

  const setRow=(id,icon,label,sub='',tone='')=>`<button class="menu-row set-row" id="${id}"><span class="set-ico ${tone}">${icon}</span><span class="set-meta"><b>${label}</b>${sub?`<small>${sub}</small>`:''}</span><span class="sp-chev">${I.chev}</span></button>`;
  const toggleRow=(key,label,hint='')=>{const p=prefs();return `<div class="menu-row set-row"><span class="set-meta"><b>${label}</b>${hint?`<small>${hint}</small>`:''}</span><button class="switch ${p[key]?'on':''}" data-toggle="${key}" role="switch" aria-checked="${!!p[key]}" aria-label="${label}"><i></i></button></div>`;};
  const choiceRow=(key,label)=>{const p=prefs();const opts=[['everyone',t('everyone')],['contacts',t('myContacts')],['nobody',t('nobody')]];return `<div class="set-choice"><b>${label}</b><div class="seg">${opts.map(o=>`<button class="${p[key]===o[0]?'on':''}" data-choice="${key}:${o[0]}">${o[1]}</button>`).join('')}</div></div>`;};
  const subHead=(title)=>`<div class="list-head settings-head"><div class="row"><div class="brand"><button class="ico-btn" data-nav="#/settings" aria-label="${t('back')}">${I.back}</button><h2>${title}</h2></div></div></div>`;
  function viewSettings() {
    const p=prefs();
    return `<div class="list-head settings-head settings-root"><div class="row">
        <div class="brand"><h2>${t('options')}</h2></div>
      </div></div>
      <div class="pad settings-pad">
        <button class="settings-profile" id="goProfile"><span class="avatar g1">${avaHtml((meProfile().name || '?').charAt(0), myAva())}</span><span class="sp-meta"><b>${esc(meProfile().name || t('noName'))}</b><span dir="ltr">${esc(meProfile().phone || '')}</span></span><span class="sp-chev">${I.chev}</span></button>
        <div class="card set-card">
          ${setRow('goLists',I.list,t('lists'),'','tone-green')}
          ${setRow('goBroadcast',I.mega,t('broadcast'),'','tone-teal')}
          ${setRow('goStarred',I.star,t('starredMsgs'),'','tone-yellow')}
          ${setRow('goLinked',I.phone,t('linkedDevices'),'','tone-green')}
        </div>
        <div class="card set-card">
          ${setRow('goAccount',I.user,t('account'),'','tone-blue')}
          ${setRow('goPrivacy',I.shield,t('privacy'),'','tone-blue')}
          ${setRow('goChatSet',I.chat,t('chatSettings'),'','tone-green')}
          ${setRow('goNotif',I.bell,t('notifications'),'','tone-red')}
          ${setRow('goStorage',I.db,t('storageData'),'','tone-green')}
          ${setRow('goLang',I.globe,t('appLanguage'),lang==='ar'?t('arabic'):t('english'),'tone-indigo')}
          ${setRow('goHelp',I.help,t('help'),'','tone-grey')}
          ${setRow('goInvite',I.share,t('inviteFriend'),'','tone-green')}
        </div>
        <div class="card set-card">
          ${setRow('goDownload',I.download,t('downloadApp'),'','tone-teal')}
          <button class="menu-row set-row" id="goUnarchive"><span class="set-ico tone-grey">${I.archive}</span><span class="set-meta"><b>${t('showArchived')}</b></span><span class="sp-chev">${I.chev}</span></button>
        </div>
        <div class="card set-card"><button class="menu-row set-row danger" id="doLogout"><span class="set-ico tone-red">${I.lock}</span><span class="set-meta"><b>${t('logout')}</b></span></button></div>
        <p class="hint center">Q Shilla — ${t('version')} 1.2.2</p>
      </div>${tabbar('settings')}`;
  }
  function viewLists(){const chats=load().chats||[];const un=chats.filter(c=>unreadOf(c)).length;const gr=chats.filter(c=>c.type==='group').length;const ar=chats.filter(c=>flagOf(c.id,'archive')).length;
    return subHead(t('lists'))+`<div class="pad settings-pad"><div class="card set-card">
    <button class="menu-row" data-nav="#/chats">${I.chat}<span>${t('filterAll')} · ${chats.length}</span></button>
    <button class="menu-row" data-nav="#/chats">${I.bell}<span>${t('filterUnread')} · ${un}</span></button>
    <button class="menu-row" data-nav="#/chats">${I.users}<span>${t('filterGroups')} · ${gr}</span></button>
    <button class="menu-row" id="goUnarchive2">${I.file}<span>${t('archivedChats')} · ${ar}</span></button>
    </div></div>`+tabbar('settings');}
  function viewStarred(){const set=starredSet();const rows=[];
    (load().chats||[]).forEach(c=>(c.msgs||[]).forEach(m=>{if(set.has(m.id))rows.push({c,m});}));
    rows.sort((a,b)=>b.m.ts-a.m.ts);
    return subHead(t('starredMsgs'))+`<div class="pad settings-pad">${rows.length?rows.map(({c,m})=>`<button class="menu-row" data-open-star="${esc(c.id)}"><span class="set-meta"><b>${esc(titleOf(c))}</b><small>${esc(preview(m))}</small></span><span class="star-mark">★</span></button>`).join(''):`<div class="empty"><b>${t('noStarred')}</b></div>`}</div>`+tabbar('settings');}
  function viewBroadcast(){const chats=(load().chats||[]).filter(c=>c.type==='dm');
    return subHead(t('broadcast'))+`<div class="pad settings-pad"><p class="hint">${t('broadcastHint')}</p><div class="card set-card">
    ${chats.map(c=>`<label class="menu-row"><input type="checkbox" class="bc-pick" value="${esc(c.id)}"><span>${esc(titleOf(c))}</span></label>`).join('')}
    </div><textarea id="bcText" class="input" rows="3" placeholder="${t('typeMsg')}"></textarea>
    <button class="btn" id="bcSend">${t('send')}</button></div>`+tabbar('settings');}
  function viewLinked(){return subHead(t('linkedDevices'))+`<div class="pad settings-pad"><div class="card"><h3>${t('thisDevice')}</h3><p class="hint">Q Shilla 1.2.2 · ${esc(navigator.userAgent.includes('QShillaApp')?'Android':'Web')}</p></div></div>`+tabbar('settings');}
  function viewAccount(){const me=meProfile();
    return subHead(t('account'))+`<div class="pad settings-pad"><div class="card set-card">
    ${setRow('goProfile2',I.user,t('profile'),esc(me.name||''),'tone-blue')}
    <div class="menu-row"><span class="set-meta"><b>${t('mobile')}</b><small dir="ltr">${esc(me.phone||'')}</small></span></div>
    ${setRow('goPrivacy2',I.shield,t('privacy'),'','tone-blue')}
    ${setRow('goLock3',I.lock,t('appLock'),prefs().lockHash?t('on'):t('off'),'tone-blue')}
    </div></div>`+tabbar('settings');}
  function wireWaSettings(){
    $$('[data-tab]').forEach(b=>b.addEventListener('click',()=>go('#/'+b.dataset.tab)));
    $$('[data-nav]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.nav)));
    $$('[data-open-star]').forEach(b=>b.addEventListener('click',()=>go('#/chat/'+b.dataset.openStar)));
    const nav=(id,h)=>{const el=$(id);if(el)el.addEventListener('click',()=>h?go(h):openWall());};
    nav('#goProfile2','#/profile');nav('#goPrivacy2','#/privacy');nav('#goLock3','#/applock');
    const un=$('#goUnarchive2');if(un)un.addEventListener('click',()=>{const all=chatFlags();Object.keys(all).forEach(k=>{if(all[k])all[k].archive=false;});_flagsCache=all;try{localStorage.setItem(flagsKey(),JSON.stringify(all));}catch(e){}toast(t('archivedShown'));go('#/chats');});
    const bs=$('#bcSend');if(bs)bs.addEventListener('click',async()=>{
      const text=($('#bcText')||{}).value.trim();const ids=$$('.bc-pick').filter(x=>x.checked).map(x=>x.value);
      if(!text||!ids.length)return toast(t('pickSomeone'));
      bs.disabled=true;
      for(const id of ids){ if(LIVE) await liveSend(id,{from:'me',type:'text',text}); }
      bs.disabled=false;toast(t('broadcastSent'));go('#/chats');
    });
  }
  function viewPrivacy(){return subHead(t('privacy'))+`<div class="pad settings-pad"><div class="card set-card">${choiceRow('lastSeen',t('lastSeenPrivacy'))}${choiceRow('photoPrivacy',t('profilePhotoPrivacy'))}${choiceRow('aboutPrivacy',t('aboutPrivacy'))}${choiceRow('statusPrivacy',t('statusPrivacy'))}${toggleRow('readReceipts',t('readReceipts'),t('readReceiptsHint'))}${setRow('goLock2',I.lock,t('appLock'),prefs().lockHash?t('on'):t('off'),'tone-blue')}</div><p class="hint">${t('privacyHint')}</p></div>`+tabbar('settings');}
  function viewNotif(){return subHead(t('notifications'))+`<div class="pad settings-pad"><div class="card set-card">${toggleRow('notifications',t('msgNotifications'))}${toggleRow('notifPreview',t('showPreview'))}${toggleRow('notifSound',t('notifSound'))}${toggleRow('vibration',t('vibration'))}${toggleRow('groupNotifications',t('groupNotifications'))}</div><button class="btn" id="testNotif">${t('testNotification')}</button><p class="hint" style="margin-top:12px">${t('notifHint')}</p></div>`+tabbar('settings');}
  function viewChatSet(){const p=prefs();const fonts=[['small',t('fontSmall')],['medium',t('fontMedium')],['large',t('fontLarge')]];
    return subHead(t('chatSettings'))+`<div class="pad settings-pad"><div class="card set-card">${setRow('goWall2',I.img,t('wallpaper'),'','tone-teal')}${setRow('goTheme2',I.palette,t('themeColor'),'','tone-indigo')}${toggleRow('enterSend',t('enterSend'))}<div class="set-choice"><b>${t('fontSize')}</b><div class="seg">${fonts.map(o=>`<button class="${p.fontSize===o[0]?'on':''}" data-choice="fontSize:${o[0]}">${o[1]}</button>`).join('')}</div></div>${toggleRow('keepArchived',t('keepArchived'))}</div>
    <div class="card set-card"><p class="hint" style="padding:12px 6px 4px">${t('mediaAutoDownload')}</p>${toggleRow('autoWifi',t('onWifi'))}${toggleRow('autoMobile',t('onMobile'))}</div>
    <div class="card"><h3>${t('chatBackup')}</h3><button class="btn" id="exportChats">${t('exportChats')}</button></div></div>`+tabbar('settings');}
  function viewStorage(){let bytes=0;try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);bytes+=(k.length+(localStorage.getItem(k)||'').length)*2;}}catch(e){}
    const chats=load().chats||[];const msgs=chats.reduce((a,c)=>a+(c.msgs||[]).length,0);const mb=(bytes/1048576).toFixed(2);
    return subHead(t('storageData'))+`<div class="pad settings-pad"><div class="card"><h3>${t('storageUsed')}</h3><p class="storage-big" dir="ltr">${mb} MB</p><p class="hint">${t('chatsCount')}: ${chats.length} · ${t('messagesCount')}: ${msgs}</p><button class="btn ghost" id="clearCache">${t('clearCache')}</button></div></div>`+tabbar('settings');}
  function viewAppLock(){const p=prefs();const times=[[0,t('immediately')],[60,t('after1m')],[900,t('after15m')],[1800,t('after30m')]];
    return subHead(t('appLock'))+`<div class="pad settings-pad"><div class="card"><h3>${p.lockHash?t('changePin'):t('setPin')}</h3><p class="hint">${t('lockHint')}</p>
    ${p.lockHash?`<input id="curPin" class="input pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="${t('currentPin')}">`:''}
    <input id="newPin" class="input pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="${t('newPin')}">
    <input id="confPin" class="input pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="${t('confirmPin')}">
    <button class="btn" id="savePin">${t('save')}</button>
    ${p.lockHash?`<button class="btn ghost danger-btn" id="removePin" style="margin-top:10px">${t('removePin')}</button>`:''}</div>
    <div class="card set-card"><div class="set-choice"><b>${t('lockAfter')}</b><div class="seg seg-wrap">${times.map(o=>`<button class="${Number(p.lockAfter)===o[0]?'on':''}" data-choice="lockAfter:${o[0]}">${o[1]}</button>`).join('')}</div></div></div></div>`+tabbar('settings');}
  function viewHelp(){return subHead(t('help'))+`<div class="pad settings-pad"><div class="card"><h3>Q Shilla</h3><p class="hint">${t('helpBody')}</p><p class="hint">${t('version')} 1.2.2</p><button class="btn" id="goInvite2">${t('inviteFriend')}</button></div></div>`+tabbar('settings');}
  function viewLock(){return `<div class="lock-screen"><img class="auth-icon" src="icons/emerald512.png" alt=""><h2>${t('appLocked')}</h2><p>${t('enterPin')}</p><input id="unlockPin" class="input pin-input" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="PIN"><button class="btn" id="unlockBtn">${t('unlock')}</button></div>`;}
  function wireSubSettings(){
    $$('[data-tab]').forEach(b=>b.addEventListener('click',()=>go('#/'+b.dataset.tab)));
    $$('[data-nav]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.nav)));
    $$('[data-toggle]').forEach(b=>b.addEventListener('click',async()=>{const k=b.dataset.toggle;const v=!prefs()[k];setPref(k,v);route();if(k==='notifications'&&v){const r=await requestNotifPermission();toast(r==='granted'?t('saved'):r==='denied'?t('notifDenied'):r==='unsupported'?t('notifUnsupported'):t('saved'));}else toast(t('saved'));}));
    $$('[data-choice]').forEach(b=>b.addEventListener('click',()=>{const [k,v]=b.dataset.choice.split(':');const keep={};['curPin','newPin','confPin'].forEach(id=>{const el=document.getElementById(id);if(el)keep[id]=el.value;});setPref(k,k==='lockAfter'?Number(v):v);route();Object.keys(keep).forEach(id=>{const el=document.getElementById(id);if(el)el.value=keep[id];});toast(t('saved'));}));
    const nav=(id,h)=>{const el=$(id);if(el)el.addEventListener('click',()=>go(h));};
    nav('#goWall2',null);nav('#goTheme2','#/theme');nav('#goLock2','#/applock');
    const tn=$('#testNotif');if(tn)tn.addEventListener('click',async()=>{const p=prefs();if(p.vibration&&navigator.vibrate&&!nativeNotify()){try{navigator.vibrate(120);}catch(e){}}const r=await requestNotifPermission();const ok=await notifyUser('Q Shilla',p.notifPreview?(lang==='ar'?'هذه تجربة إشعار':'This is a test notification'):'Q Shilla','');toast(ok?t('notifSent'):r==='denied'?t('notifDenied'):t('notifUnsupported'));});
    const ex=$('#exportChats');if(ex)ex.addEventListener('click',()=>{const data={app:'Q Shilla',exportedAt:new Date().toISOString(),me:{name:(load().me||{}).name||'',phone:(load().me||{}).phone||''},chats:(load().chats||[]).map(c=>({id:c.id,type:c.type,name:titleOf(c),members:c.members||[],messages:(c.msgs||[]).map(m=>({from:m.from,type:m.type,text:m.text||m.cap||'',src:(m.src&&m.src.startsWith('http'))?m.src:'',ts:m.ts}))}))};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='qshilla-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast(t('backupDone'));});
    const cc=$('#clearCache');if(cc)cc.addEventListener('click',async()=>{try{if('caches' in window){const ks=await caches.keys();await Promise.all(ks.filter(k=>k.indexOf('qshilla-')===0).map(k=>caches.delete(k)));}localStorage.removeItem('qshilla.cache.v1');}catch(e){}toast(t('cacheCleared'));route();});
    const inv=$('#goInvite2');if(inv)inv.addEventListener('click',shareInvite);
    const sp=$('#savePin');if(sp)sp.addEventListener('click',async()=>{const p=prefs();const cur=($('#curPin')||{}).value||'';const np=($('#newPin')||{}).value||'';const cf=($('#confPin')||{}).value||'';
      if(p.lockHash && await pinHash(cur)!==p.lockHash)return toast(t('pinWrong'));
      if(!/^\d{4,6}$/.test(np))return toast(t('pinShort'));
      if(np!==cf)return toast(t('pinMismatch'));
      setPref('lockHash',await pinHash(np));toast(t('pinSaved'));route();});
    const rp=$('#removePin');if(rp)rp.addEventListener('click',async()=>{const cur=($('#curPin')||{}).value||'';if(await pinHash(cur)!==prefs().lockHash)return toast(t('pinWrong'));setPref('lockHash','');appLocked=false;toast(t('pinRemoved'));route();});
  }
  function shareInvite(){const text=t('inviteText');try{if(window.QContacts&&window.QContacts.share)window.QContacts.share(text);else if(navigator.share)navigator.share({text}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(text).then(()=>toast(t('linkCopied'))).catch(()=>toast(t('cantShare')));else toast(t('cantShare'));}catch(e){toast(t('cantShare'));}}
  function wireLock(){const btn=$('#unlockBtn'),inp=$('#unlockPin');let tries=0,until=0;const goUnlock=async()=>{if(Date.now()<until)return toast(t('rateLimit'));if(await pinHash((inp||{}).value||'')===prefs().lockHash){appLocked=false;tries=0;route();}else{tries++;if(tries>=5){until=Date.now()+30000;tries=0;toast(t('rateLimit'));}else toast(t('pinWrong'));if(inp){inp.value='';inp.focus();}}};if(btn)btn.addEventListener('click',goUnlock);if(inp){inp.focus();inp.addEventListener('keydown',e=>{if(e.key==='Enter')goUnlock();});}}
  function wireSettings() {
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => go('#/' + b.dataset.tab)));
    const gp = $('#goProfile'); if (gp) gp.addEventListener('click', () => go('#/profile'));
    const back = $('#backChats');
    if (back) back.addEventListener('click', () => go('#/chats'));
    const dl = $('#goDownload');
    if (dl) dl.addEventListener('click', () => { location.href = 'download.html'; });
    const th = $('#goTheme');
    if (th) th.addEventListener('click', () => go('#/theme'));
    const wl = $('#goWall');
    if (wl) wl.addEventListener('click', () => openWall());
    const un = $('#goUnarchive');
    if (un) un.addEventListener('click', () => {
      const all = chatFlags();
      Object.keys(all).forEach((k) => { all[k].archive = false; });
      try { localStorage.setItem(flagsKey(), JSON.stringify(all)); } catch (e) {}
      toast(t('archivedShown'));
      go('#/chats');
    });
    const navS=(id,h)=>{const el=$(id);if(el)el.addEventListener('click',()=>go(h));};
    navS('#goLists','#/lists');navS('#goBroadcast','#/broadcast');navS('#goStarred','#/starred');navS('#goLinked','#/linked');navS('#goAccount','#/account');navS('#goPrivacy','#/privacy');navS('#goLock','#/applock');navS('#goNotif','#/notifications');navS('#goChatSet','#/chatsettings');navS('#goStorage','#/storage');navS('#goHelp','#/help');
    const inv=$('#goInvite');if(inv)inv.addEventListener('click',shareInvite);
    const lg = $('#goLang');
    if (lg) lg.addEventListener('click', () => go('#/language'));
    const lo = $('#doLogout');
    if (lo) lo.addEventListener('click', async () => {
      try { callTeardown(); callHide(); Object.values(CALL.channels).forEach((ch) => sb.removeChannel(ch)); CALL.channels = {}; CALL.channelReady = {}; } catch (e) {}
      let signOutFailed = false;
      try { if (LIVE) { const r = await sb.auth.signOut(); if (r && r.error) signOutFailed = true; } } catch (e) { signOutFailed = true; }
      try {
        localStorage.removeItem('qshilla.cache.v1');
        localStorage.removeItem('qshilla.outbox.v1');
        localStorage.removeItem('qshilla.statusSeen');
      } catch (e) {}
      CONTACTS.status = 'idle'; CONTACTS.raw = []; CONTACTS.reg = {};
      STATUSES = []; knownIncoming = null; replyTo = null; draft = { name: '', phone: '' };
      const st = load();
      st.auth = false; st.me = { name: '', phone: '' }; persist();
      state = null;
      go('#/auth');
      toast(signOutFailed ? t('genericError') : t('logoutDone'));
    });
  }

  /* ---------------- مكالمات صوت وفيديو (WebRTC) ---------------- */
  const CALL = {
    pc: null, local: null, remote: null, ch: null, chatId: null, peer: null,
    channels: {}, channelReady: {}, pendingIce: [], offerTimer: null, callSeq: 0,
    kind: 'audio', role: null, startedAt: 0, timer: null, ringing: null,
    state: null, videoOff: false, timeout: null, peerAvatar: '',
    group: false, callId: null, roster: [], peers: {}, joined: {}, hostId: null, callerName: '',
    ICE: [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turns:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' }
    ]
  };

  const callEl = () => document.getElementById('callLayer');

  function callLayer() {
    let el = callEl();
    if (el) return el;
    el = document.createElement('div');
    el.id = 'callLayer';
    el.className = 'call-layer';
    document.body.appendChild(el);
    return el;
  }

  function callRender(state, extra) {
    if (CALL.group) return groupCallRender(state, extra);
    clearTimeout(callHideTimer);
    const el = callLayer();
    const s = extra || {};
    CALL.state = state;
    const video = !!(s.video || CALL.kind === 'video');
    el.className = 'call-layer wa-call state-' + state + (video ? ' is-video' : ' is-audio')
      + (CALL.remote && CALL.remote.getVideoTracks && CALL.remote.getVideoTracks().length ? ' has-remote' : '')
      + (CALL.local && CALL.local.getVideoTracks && CALL.local.getVideoTracks().length ? ' has-local-video' : '');
    el.removeAttribute('hidden');
    el.style.display = 'flex';
    el.style.visibility = 'visible';
    el.style.opacity = '1';
    el.style.zIndex = '999';
    const avatar = s.avatar || CALL.peerAvatar || '';
    const initial = esc(String(s.name || CALL.peerName || 'Q').charAt(0));
    const avatarHtml = avatar
      ? `<div class="call-avatar"><img src="${esc(avatar)}" alt=""></div>`
      : `<div class="call-avatar"><span>${initial}</span></div>`;
    const kindLabel = video ? t('callVideo') : t('callAudio');
    let actions = '';
    if (state === 'incoming') {
      actions = `
        <button type="button" class="wa-call-btn end" id="callDecline" aria-label="${t('callReject')}">${I.callPhone}<span>${t('callReject')}</span></button>
        <button type="button" class="wa-call-btn accept" id="callAccept" aria-label="${t('callAnswer')}">${video ? I.callVideo : I.callPhone}<span>${t('callAnswer')}</span></button>`;
    } else if (state === 'active') {
      actions = `
        <button type="button" class="wa-call-btn ${s.speaker ? 'on' : ''}" id="callSpeaker" aria-label="${t('callSpeaker')}">${I.callSpeaker}<span>${t('callSpeaker')}</span></button>
        <button type="button" class="wa-call-btn ${CALL.videoOff ? 'on' : ''}" id="callVideoToggle" aria-label="${video && !CALL.videoOff ? t('callCameraOff') : t('callCameraOn')}">${video && CALL.videoOff ? I.callVideoOff : I.callVideo}<span>${t('callVideo')}</span></button>
        <button type="button" class="wa-call-btn ${s.muted ? 'on' : ''}" id="callMute" aria-label="${t('callMute')}">${s.muted ? I.callMicOff : I.callMic}<span>${t('callMute')}</span></button>
        ${video ? `<button type="button" class="wa-call-btn" id="callFlip" aria-label="${t('callFlip')}">${I.callFlip}<span>${t('callFlip')}</span></button>` : ''}
        <button type="button" class="wa-call-btn end" id="callEnd" aria-label="${t('callEnd')}">${I.callPhone}<span>${t('callEnd')}</span></button>`;
    } else if (state === 'outgoing') {
      actions = `
        <button type="button" class="wa-call-btn ${s.speaker ? 'on' : ''}" id="callSpeaker" aria-label="${t('callSpeaker')}">${I.callSpeaker}<span>${t('callSpeaker')}</span></button>
        <button type="button" class="wa-call-btn ${CALL.videoOff ? 'on' : ''}" id="callVideoToggle" aria-label="${t('callVideo')}">${video && CALL.videoOff ? I.callVideoOff : I.callVideo}<span>${t('callVideo')}</span></button>
        <button type="button" class="wa-call-btn ${s.muted ? 'on' : ''}" id="callMute" aria-label="${t('callMute')}">${s.muted ? I.callMicOff : I.callMic}<span>${t('callMute')}</span></button>
        <button type="button" class="wa-call-btn end" id="callEnd" aria-label="${t('callCancel')}">${I.callPhone}<span>${t('callCancel')}</span></button>`;
    }
    el.innerHTML = `
      ${video ? `<video id="callRemoteVideo" class="call-remote-video" autoplay playsinline></video>
                 <video id="callLocalVideo" class="call-local-video" autoplay playsinline muted></video>
                 <div class="call-video-shade"></div>` : ''}
      <div class="call-card">
        <div class="call-who">
          ${avatarHtml}
          <b>${esc(s.name || CALL.peerName || '')}</b>
          <span class="call-kind">${esc(kindLabel)}</span>
          <span class="call-state">${esc(s.label || '')}</span>
          ${state === 'active' ? `<span class="call-timer" id="callTimer">${CALL.startedAt ? clock(Math.floor((Date.now() - CALL.startedAt) / 1000)) : '00:00'}</span>` : ''}
        </div>
        <audio id="callRemoteAudio" autoplay></audio>
        <div class="call-actions">${actions}</div>
      </div>`;
    const au = el.querySelector('#callRemoteAudio');
    if (au && CALL.remote) { au.srcObject = CALL.remote; au.volume = CALL.speaker ? 1 : 0.9; au.play && au.play().catch(() => {}); }
    if (video) {
      const rv = el.querySelector('#callRemoteVideo');
      if (rv && CALL.remote) { rv.muted = true; rv.srcObject = CALL.remote; rv.play && rv.play().catch(() => {}); }
      const lv = el.querySelector('#callLocalVideo');
      if (lv && CALL.local) { lv.srcObject = CALL.local; lv.play && lv.play().catch(() => {}); }
    }
    const bind = (id, fn) => { const b = el.querySelector('#' + id); if (b) b.addEventListener('click', fn); };
    bind('callAccept', () => callAccept());
    bind('callDecline', () => callHangup(true));
    bind('callEnd', () => callHangup(false));
    bind('callMute', () => callToggleMute());
    bind('callFlip', () => callFlipCamera());
    bind('callSpeaker', () => callToggleSpeaker());
    bind('callVideoToggle', () => callToggleVideo());
  }

  let callHideTimer = null;
  function scheduleCallHide(ms) { const seq = CALL.callSeq; clearTimeout(callHideTimer); callHideTimer = setTimeout(() => { if (seq === CALL.callSeq && !CALL.role) callHide(); }, ms); }
  function callHide() {
    const el = callEl();
    if (el) el.remove();
    clearInterval(CALL.timer);
    stopRing();
  }

  /* Ring tones generated with WebAudio (no audio file needed).
     Outgoing = WhatsApp-style ringback while calling someone.
     Incoming = melodic ringtone + vibration. The AudioContext is
     unlocked on the first tap anywhere, because Android WebView
     keeps it suspended until a user gesture. */
  let ringCtx = null;
  function ensureRingCtx() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ringCtx) ringCtx = new AC();
      if (ringCtx.state === 'suspended') ringCtx.resume().catch(() => {});
      return ringCtx;
    } catch (e) { return null; }
  }
  ['pointerdown', 'touchstart', 'keydown', 'click'].forEach((ev) =>
    document.addEventListener(ev, () => { ensureRingCtx(); }, { passive: true }));

  function stopRing() {
    if (CALL.ringing) { try { CALL.ringing.stop(); } catch (e) {} CALL.ringing = null; }
    if (navigator.vibrate) { try { navigator.vibrate(0); } catch (e) {} }
  }

  function startRing(kind) {
    stopRing();
    const mode = kind === 'outgoing' ? 'outgoing' : 'incoming';
    let soundOn = true, vibOn = true;
    try { const p = prefs(); soundOn = p.notifSound !== false; vibOn = p.vibration !== false; } catch (e) {}
    const ctx = soundOn ? ensureRingCtx() : null;
    let master = null, iv = null, vibIv = null, stopped = false;
    const tone = (freq, at, dur, vol, type) => {
      if (!ctx || !master || stopped) return;
      try {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        const t0 = ctx.currentTime + at;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
        g.gain.setValueAtTime(vol, t0 + Math.max(0.03, dur - 0.05));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g); g.connect(master);
        osc.start(t0); osc.stop(t0 + dur + 0.05);
      } catch (e) {}
    };
    const burst = () => {
      if (stopped) return;
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (mode === 'outgoing') {
        /* Ringback: dual 440+480 Hz, 1.2s on, then silence. */
        tone(440, 0, 1.2, 0.055);
        tone(480, 0, 1.2, 0.055);
      } else {
        /* Incoming melody, clearly different from ringback. */
        [880, 659, 880, 1046, 880, 659].forEach((f, i) => tone(f, i * 0.22, 0.2, 0.11, 'triangle'));
        tone(1318, 1.32, 0.34, 0.09, 'triangle');
      }
    };
    if (ctx) {
      try {
        master = ctx.createGain();
        master.gain.value = mode === 'incoming' ? 0.9 : 0.8;
        master.connect(ctx.destination);
      } catch (e) { master = null; }
      burst();
      iv = setInterval(burst, mode === 'outgoing' ? 4000 : 3000);
    }
    if (mode === 'incoming' && vibOn && navigator.vibrate) {
      const vib = () => { try { navigator.vibrate([450, 200, 450, 200, 450]); } catch (e) {} };
      vib();
      vibIv = setInterval(vib, 3000);
    }
    CALL.ringing = {
      mode,
      stop() {
        stopped = true;
        if (iv) clearInterval(iv);
        if (vibIv) clearInterval(vibIv);
        if (master) { try { master.disconnect(); } catch (e) {} }
        if (navigator.vibrate) { try { navigator.vibrate(0); } catch (e) {} }
      }
    };
  }

  function callChannel(chatId) {
    if (!chatId || !sb) return null;
    if (CALL.channels[chatId]) return CALL.channels[chatId];
    const ch = sb.channel('call-' + chatId, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'sig' }, (msg) => callOnSignal(chatId, msg.payload || {}));
    CALL.channelReady[chatId] = new Promise((resolve) => {
      let done = false;
      const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
      try {
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') finish(true);
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { finish(false); if (CALL.channels[chatId] === ch) { delete CALL.channels[chatId]; delete CALL.channelReady[chatId]; } }
        });
      } catch (e) { finish(false); }
      setTimeout(() => finish(false), 6000);
    });
    CALL.channels[chatId] = ch;
    return ch;
  }

  /* Listen for incoming calls on every DM and group, not only the chat currently
     open. Previously the callee received nothing unless that exact chat
     was already on screen, so calls appeared completely broken. */
  function ensureCallChannels() {
    if (!LIVE || !state || !sb) return;
    (state.chats || []).forEach((c) => { if (c && (c.type === 'dm' || c.type === 'group')) callChannel(c.id); });
  }

  async function callSend(data, chatId) {
    const targetChatId = chatId || CALL.chatId;
    if (!targetChatId) return false;
    const ch = callChannel(targetChatId);
    if (!ch) return false;
    let ready = await CALL.channelReady[targetChatId];
    if (!ready) { const ch2 = callChannel(targetChatId); if (!ch2) return false; ready = await CALL.channelReady[targetChatId]; if (!ready) return false; }
    const payload = Object.assign({
      from: (state && state.me && state.me.id) || 'me',
      fromPhone: (state && state.me && state.me.phone) || '',
      fromName: (state && state.me && state.me.name) || '',
      chatId: targetChatId, kind: CALL.kind, group: !!CALL.group, callId: CALL.callId || ''
    }, data);
    try {
      const result = await ch.send({ type: 'broadcast', event: 'sig', payload });
      return result === 'ok' || result === undefined;
    } catch (e) { return false; }
  }

  async function callMedia(kind) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('media-unavailable');
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    let stream;
    if (kind === 'video') {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
      } catch (videoError) {
        /* Older APKs have no CAMERA permission. Connect as audio instead
           of failing the whole call; the new APK grants camera too. */
        stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
        CALL.kind = 'audio';
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
    }
    CALL.local = stream;
    stream.getAudioTracks().forEach((t) => { t.enabled = !CALL.muted; });
    stream.getVideoTracks().forEach((t) => { t.enabled = !CALL.videoOff; });
    return stream;
  }

  function callPeer() {
    const pc = new RTCPeerConnection({ iceServers: CALL.ICE });
    pc.onicecandidate = (e) => { if (e.candidate) callSend({ t: 'ice', c: e.candidate }); };
    pc.ontrack = (e) => {
      CALL.remote = (e.streams && e.streams[0]) || CALL.remote || new MediaStream();
      if ((!e.streams || !e.streams[0]) && e.track && !CALL.remote.getTracks().includes(e.track)) CALL.remote.addTrack(e.track);
      const layer = callEl(); if (layer && e.track && e.track.kind === 'video') layer.classList.add('has-remote');
      const rv = document.getElementById('callRemoteVideo');
      if (rv) { rv.muted = true; rv.srcObject = CALL.remote; rv.play && rv.play().catch(() => {}); }
      const au = document.getElementById('callRemoteAudio');
      if (au) { au.srcObject = CALL.remote; au.volume = CALL.speaker ? 1 : 0.85; au.play && au.play().catch(() => {}); }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') callConnected();
      if (pc.connectionState === 'failed') {
        if (CALL.role) { stopRing(); callRender('ended', { name: CALL.peerName, label: t('callEnded'), video: CALL.kind === 'video' }); scheduleCallHide(1800); }
        callTeardown();
      }
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') callConnected();
    };
    CALL.pc = pc;
    return pc;
  }

  function callConnected() {
    if (!CALL.role) return;
    if (CALL.group) return groupCallConnected();
    if (!CALL.startedAt) CALL.startedAt = Date.now();
    clearTimeout(CALL.timeout); CALL.timeout = null;
    stopRing();
    callRender('active', { name: CALL.peerName, label: t('callConnected'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
    clearInterval(CALL.timer);
    CALL.timer = setInterval(() => {
      const t = document.getElementById('callTimer');
      if (!t) return;
      const s = Math.floor((Date.now() - CALL.startedAt) / 1000);
      t.textContent = clock(s);
    }, 1000);
  }

  async function flushPendingIce() {
    if (!CALL.pc || !CALL.pc.remoteDescription) return;
    const queued = CALL.pendingIce.splice(0);
    for (const candidate of queued) {
      try { await CALL.pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) {}
    }
  }

  function callPeerAvatar(c) {
    try {
      const other = c && c.members && c.members[0];
      const u = other && load().users[other];
      return (u && u.avatar) ? avaPublic(u.avatar) : '';
    } catch (e) { return ''; }
  }

  function armCallTimeout(seq) {
    clearTimeout(CALL.timeout);
    CALL.timeout = setTimeout(() => {
      if (seq !== CALL.callSeq || CALL.startedAt || !CALL.role) return;
      const chatId = CALL.chatId;
      CALL.endReason = CALL.role === 'callee' ? 'missed' : 'noanswer';
      if (chatId) callSend({ t: CALL.role === 'callee' ? 'decline' : 'hangup' }, chatId);
      callRender('ended', { name: CALL.peerName, label: t('callNoAnswer'), video: CALL.kind === 'video' });
      scheduleCallHide(1800);
      callTeardown();
    }, 45000);
  }

  async function callStart(chatId, kind) {
    ensureRingCtx();
    if (CALL.role) {
      /* Stale call state with no visible screen must never block a new
         call (reported: tapping call showed no interface at all). */
      if (!callEl()) callTeardown();
      else return;
    }
    if (!LIVE) return toast(t('callOnlyApp'));
    const c = chatOf(chatId);
    if (c && c.type === 'group') return groupCallStart(c, kind);
    if (!c || c.type !== 'dm') return toast(t('callOnlyDm'));
    CALL.chatId = chatId; CALL.ch = callChannel(chatId);
    CALL.role = 'caller'; CALL.kind = kind || 'audio'; CALL.peerName = titleOf(c);
    CALL.histId = 'h' + Date.now(); CALL.histDir = 'out'; CALL.histTs = Date.now(); CALL.endReason = '';
    CALL.peerAvatar = callPeerAvatar(c);
    CALL.muted = false; CALL.speaker = false; CALL.videoOff = false;
    CALL.startedAt = 0; CALL.pendingIce = [];
    const seq = ++CALL.callSeq;
    /* Show the WhatsApp call screen and start ringback immediately,
       before microphone/signaling finish. */
    callRender('outgoing', { name: CALL.peerName, label: t('callConnecting'), video: CALL.kind === 'video' });
    startRing('outgoing');
    armCallTimeout(seq);
    try {
      if (!LIVE || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('media-unavailable');
      const stream = await callMedia(CALL.kind);
      if (seq !== CALL.callSeq || CALL.role !== 'caller') { stream.getTracks().forEach((t) => t.stop()); return; }
      callRender('outgoing', { name: CALL.peerName, label: t('callConnecting'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
      const pc = callPeer();
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const sendOffer = () => {
        if (seq === CALL.callSeq && CALL.role === 'caller' && !CALL.startedAt) {
          callSend({ t: 'offer', sdp: pc.localDescription, kind: CALL.kind }, chatId);
        }
      };
      const sent = await callSend({ t: 'offer', sdp: pc.localDescription, kind: CALL.kind }, chatId);
      if (!sent && seq === CALL.callSeq) throw new Error('signaling-unavailable');
      if (seq === CALL.callSeq && CALL.role === 'caller' && !CALL.startedAt) {
        callRender('outgoing', { name: CALL.peerName, label: t('callRinging'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
      }
      clearInterval(CALL.offerTimer);
      let repeats = 0;
      CALL.offerTimer = setInterval(() => {
        repeats += 1;
        if (repeats > 22 || CALL.startedAt || CALL.role !== 'caller') { clearInterval(CALL.offerTimer); CALL.offerTimer = null; return; }
        sendOffer();
      }, 2000);
    } catch (e) {
      if (seq !== CALL.callSeq) return;
      stopRing();
      callRender('ended', { name: CALL.peerName, label: t('callNoMic'), video: CALL.kind === 'video' });
      scheduleCallHide(2200);
      callTeardown();
    }
  }

  /* ---------------- Group voice/video calls (mesh WebRTC) ----------------
     Every joined member connects directly to every other joined member.
     Signaling rides the same Supabase broadcast channel as DM calls,
     addressed with `to`. The lower user id always makes the offer for a
     pair, which prevents offer glare when several members join at once. */
  const myCallId = () => (state && state.me && state.me.id) || '';
  function groupPeerInfo(uid) {
    const u = (load().users || {})[uid] || {};
    return { name: personName(u), avatar: u.avatar ? avaPublic(u.avatar) : '' };
  }
  function groupInitPeers(stateName) {
    CALL.peers = {};
    (CALL.roster || []).forEach((uid) => {
      if (!uid || uid === myCallId()) return;
      const info = groupPeerInfo(uid);
      CALL.peers[uid] = { uid, pc: null, remote: null, state: stateName || 'ringing', pendingIce: [], name: info.name, avatar: info.avatar };
    });
  }
  function groupJoinedOthers() {
    return Object.keys(CALL.joined || {}).filter((uid) => uid !== myCallId() && CALL.peers[uid] && CALL.peers[uid].state !== 'left' && CALL.peers[uid].state !== 'declined');
  }
  function groupCallRender(state, extra) {
    clearTimeout(callHideTimer);
    const el = callLayer();
    const s = extra || {};
    CALL.state = state;
    const video = !!(s.video || CALL.kind === 'video');
    el.className = 'call-layer wa-call is-group state-' + state + (video ? ' is-video' : ' is-audio');
    el.removeAttribute('hidden');
    el.style.display = 'flex'; el.style.visibility = 'visible'; el.style.opacity = '1'; el.style.zIndex = '999';
    const kindLabel = t('callGroup') + ' · ' + (video ? t('callVideo') : t('callAudio'));
    let actions = '';
    if (state === 'incoming') {
      actions = `
        <button type="button" class="wa-call-btn end" id="callDecline" aria-label="${t('callReject')}">${I.callPhone}<span>${t('callReject')}</span></button>
        <button type="button" class="wa-call-btn accept" id="callAccept" aria-label="${t('callAnswer')}">${video ? I.callVideo : I.callPhone}<span>${t('callAnswer')}</span></button>`;
    } else {
      actions = `
        <button type="button" class="wa-call-btn ${s.speaker ? 'on' : ''}" id="callSpeaker" aria-label="${t('callSpeaker')}">${I.callSpeaker}<span>${t('callSpeaker')}</span></button>
        <button type="button" class="wa-call-btn ${CALL.videoOff ? 'on' : ''}" id="callVideoToggle" aria-label="${video && !CALL.videoOff ? t('callCameraOff') : t('callCameraOn')}">${video && CALL.videoOff ? I.callVideoOff : I.callVideo}<span>${t('callVideo')}</span></button>
        <button type="button" class="wa-call-btn ${s.muted ? 'on' : ''}" id="callMute" aria-label="${t('callMute')}">${s.muted ? I.callMicOff : I.callMic}<span>${t('callMute')}</span></button>
        ${video ? `<button type="button" class="wa-call-btn" id="callFlip" aria-label="${t('callFlip')}">${I.callFlip}<span>${t('callFlip')}</span></button>` : ''}
        <button type="button" class="wa-call-btn end" id="callEnd" aria-label="${state === 'active' ? t('callEnd') : t('callCancel')}">${I.callPhone}<span>${state === 'active' ? t('callEnd') : t('callCancel')}</span></button>`;
    }
    const stateLabel = (peer) => peer.state === 'connected' ? t('callConnected')
      : peer.state === 'declined' ? t('callDeclinedMember')
      : peer.state === 'left' ? t('callLeftMember')
      : peer.state === 'joining' ? t('callJoining') : t('callRinging');
    const tile = (uid, name, avatar, peerState, isLocal) => `
      <div class="group-call-tile ${peerState === 'declined' || peerState === 'left' ? 'is-dim' : ''}">
        ${video ? `<video ${isLocal ? 'id="callLocalVideo"' : `data-peer-video="${esc(uid)}"`} class="group-call-video" autoplay playsinline ${isLocal ? 'muted' : ''}></video>` : ''}
        <div class="group-call-face">${avatar ? `<img src="${esc(avatar)}" alt="">` : `<span>${esc(String(name || 'Q').charAt(0))}</span>`}</div>
        ${isLocal ? '' : `<audio data-peer-audio="${esc(uid)}" autoplay></audio>`}
        <div class="group-call-meta"><b>${esc(name)}</b><span>${esc(isLocal ? (CALL.muted ? t('callMute') : t('callConnected')) : stateLabel({ state: peerState }))}</span></div>
      </div>`;
    let body = '';
    if (state === 'incoming') {
      const initial = esc(String(CALL.peerName || 'Q').charAt(0));
      body = `<div class="call-who">
          <div class="call-avatar"><span>${initial}</span></div>
          <b>${esc(CALL.peerName || '')}</b>
          <span class="call-kind">${esc(kindLabel)}</span>
          <span class="call-state">${esc(s.label || (video ? t('callIncomingGroupVideo') : t('callIncomingGroupAudio')))}</span>
          ${CALL.callerName ? `<span class="call-state">${esc(t('callFrom').replace('{0}', CALL.callerName))}</span>` : ''}
        </div>`;
    } else {
      const me = load().me || {};
      const tiles = [tile(myCallId(), t('callYou'), myAva ? myAva() : '', 'connected', true)]
        .concat(Object.values(CALL.peers).map((peer) => tile(peer.uid, peer.name, peer.avatar, peer.state, false)));
      const joinedCount = 1 + groupJoinedOthers().length;
      body = `<div class="group-call-head">
          <b>${esc(CALL.peerName || '')}</b>
          <span class="call-kind">${esc(kindLabel)} · ${esc(t('callParticipants').replace('{0}', joinedCount))}</span>
          <span class="call-state">${esc(s.label || '')}</span>
          ${state === 'active' ? `<span class="call-timer" id="callTimer">${CALL.startedAt ? clock(Math.floor((Date.now() - CALL.startedAt) / 1000)) : '00:00'}</span>` : ''}
        </div>
        <div class="group-call-grid tiles-${Math.min(tiles.length, 9)}">${tiles.join('')}</div>`;
    }
    el.innerHTML = `<div class="call-card group-call-card">${body}<div class="call-actions">${actions}</div></div>`;
    const lv = el.querySelector('#callLocalVideo');
    if (lv && CALL.local) { lv.srcObject = CALL.local; lv.play && lv.play().catch(() => {}); }
    Object.values(CALL.peers).forEach((peer) => {
      if (!peer.remote) return;
      const rv = el.querySelector(`[data-peer-video="${peer.uid}"]`);
      if (rv) {
        rv.muted = true; rv.srcObject = peer.remote; rv.play && rv.play().catch(() => {});
        if (peer.remote.getVideoTracks && peer.remote.getVideoTracks().length) rv.closest('.group-call-tile').classList.add('has-video');
      }
      const au = el.querySelector(`[data-peer-audio="${peer.uid}"]`);
      if (au) { au.srcObject = peer.remote; au.volume = CALL.speaker ? 1 : 0.9; au.play && au.play().catch(() => {}); }
    });
    const bind = (id, fn) => { const b = el.querySelector('#' + id); if (b) b.addEventListener('click', fn); };
    bind('callAccept', () => callAccept());
    bind('callDecline', () => callHangup(true));
    bind('callEnd', () => callHangup(false));
    bind('callMute', () => callToggleMute());
    bind('callFlip', () => callFlipCamera());
    bind('callSpeaker', () => callToggleSpeaker());
    bind('callVideoToggle', () => callToggleVideo());
  }
  function groupCallConnected() {
    if (!CALL.group || !CALL.role) return;
    if (!CALL.startedAt) CALL.startedAt = Date.now();
    clearTimeout(CALL.timeout); CALL.timeout = null;
    stopRing();
    callRender('active', { name: CALL.peerName, label: t('callConnected'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
    clearInterval(CALL.timer);
    CALL.timer = setInterval(() => {
      const el = document.getElementById('callTimer');
      if (el && CALL.startedAt) el.textContent = clock(Math.floor((Date.now() - CALL.startedAt) / 1000));
    }, 1000);
  }
  function groupPeerPc(uid) {
    const peer = CALL.peers[uid];
    if (!peer) return null;
    if (peer.pc) return peer.pc;
    const pc = new RTCPeerConnection({ iceServers: CALL.ICE });
    peer.pc = pc;
    pc.onicecandidate = (e) => { if (e.candidate) callSend({ t: 'gice', to: uid, c: e.candidate }, CALL.chatId); };
    pc.ontrack = (e) => {
      peer.remote = (e.streams && e.streams[0]) || peer.remote || new MediaStream();
      if ((!e.streams || !e.streams[0]) && e.track && !peer.remote.getTracks().includes(e.track)) peer.remote.addTrack(e.track);
      if (peer.state !== 'connected') peer.state = 'joining';
      callRerender();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') { peer.state = 'connected'; groupCallConnected(); }
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') groupPeerGone(uid, 'left');
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') { peer.state = 'connected'; groupCallConnected(); }
      if (pc.iceConnectionState === 'failed') groupPeerGone(uid, 'left');
    };
    if (CALL.local) CALL.local.getTracks().forEach((track) => pc.addTrack(track, CALL.local));
    return pc;
  }
  async function groupFlushIce(peer) {
    if (!peer || !peer.pc || !peer.pc.remoteDescription) return;
    const queued = peer.pendingIce.splice(0);
    for (const candidate of queued) {
      try { await peer.pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) {}
    }
  }
  async function groupOffer(uid) {
    const peer = CALL.peers[uid];
    if (!peer || !CALL.local || peer.state === 'left' || peer.state === 'declined') return;
    const pc = groupPeerPc(uid);
    if (!pc || pc.signalingState !== 'stable' || pc.remoteDescription) return;
    try {
      peer.state = 'joining';
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await callSend({ t: 'goffer', to: uid, sdp: pc.localDescription, kind: CALL.kind }, CALL.chatId);
    } catch (e) {}
  }
  function groupMaybeOffer(uid) {
    if (String(myCallId()) < String(uid)) groupOffer(uid);
  }
  function groupSendInvite() {
    const inviteTo = Object.values(CALL.peers)
      .filter((peer) => peer.state === 'ringing')
      .map((peer) => peer.uid);
    if (!inviteTo.length) { clearInterval(CALL.offerTimer); CALL.offerTimer = null; return; }
    callSend({ t: 'ginvite', inviteTo, roster: CALL.roster, host: myCallId(), groupName: CALL.peerName, kind: CALL.kind }, CALL.chatId);
  }
  function armGroupTimeout(seq) {
    clearTimeout(CALL.timeout);
    CALL.timeout = setTimeout(() => {
      if (seq !== CALL.callSeq || !CALL.group || !CALL.role || CALL.startedAt) return;
      const chatId = CALL.chatId;
      if (CALL.role === 'callee' && !CALL.joined[myCallId()]) {
        CALL.endReason = 'missed';
        if (chatId) callSend({ t: 'gdecline', to: CALL.hostId }, chatId);
      } else if (!groupJoinedOthers().length) {
        CALL.endReason = 'noanswer';
        if (chatId) callSend({ t: CALL.role === 'caller' ? 'gcancel' : 'gleave' }, chatId);
      } else return;
      callRender('ended', { name: CALL.peerName, label: t('callNoAnswer'), video: CALL.kind === 'video' });
      scheduleCallHide(1800);
      callTeardown();
    }, 45000);
  }
  function groupCheckAlone() {
    if (!CALL.group || !CALL.role) return;
    const others = Object.values(CALL.peers);
    const anyJoined = groupJoinedOthers().length > 0;
    const allGone = others.length && others.every((peer) => peer.state === 'declined' || peer.state === 'left');
    if (CALL.startedAt && !anyJoined && allGone) {
      callRender('ended', { name: CALL.peerName, label: t('callEnded'), video: CALL.kind === 'video' });
      scheduleCallHide(1600);
      callTeardown();
    } else if (CALL.role === 'caller' && !CALL.startedAt && allGone) {
      CALL.endReason = 'noanswer';
      callRender('ended', { name: CALL.peerName, label: t('callNoAnswer'), video: CALL.kind === 'video' });
      scheduleCallHide(1800);
      callTeardown();
    }
  }
  function groupPeerGone(uid, stateName) {
    const peer = CALL.peers[uid];
    if (!peer || peer.state === 'left' || peer.state === 'declined') return;
    peer.state = stateName || 'left';
    delete CALL.joined[uid];
    if (peer.pc) { try { peer.pc.close(); } catch (e) {} peer.pc = null; }
    peer.remote = null;
    if (CALL.role) callRerender();
    groupCheckAlone();
  }
  async function groupCallStart(c, kind) {
    CALL.group = true;
    CALL.chatId = c.id; CALL.ch = callChannel(c.id);
    CALL.role = 'caller'; CALL.kind = kind || 'audio'; CALL.peerName = titleOf(c);
    CALL.callId = 'gc' + Date.now() + Math.random().toString(36).slice(2, 8);
    CALL.hostId = myCallId(); CALL.callerName = (load().me || {}).name || '';
    CALL.roster = [myCallId()].concat((c.members || []).filter(Boolean));
    CALL.joined = {}; CALL.joined[myCallId()] = true;
    groupInitPeers('ringing');
    CALL.histId = 'h' + Date.now(); CALL.histDir = 'out'; CALL.histTs = Date.now(); CALL.endReason = '';
    CALL.peerAvatar = ''; CALL.muted = false; CALL.speaker = false; CALL.videoOff = false;
    CALL.startedAt = 0; CALL.pendingIce = [];
    const seq = ++CALL.callSeq;
    callRender('outgoing', { name: CALL.peerName, label: t('callConnecting'), video: CALL.kind === 'video' });
    startRing('outgoing');
    armGroupTimeout(seq);
    try {
      const stream = await callMedia(CALL.kind);
      if (seq !== CALL.callSeq || !CALL.group || CALL.role !== 'caller') { stream.getTracks().forEach((track) => track.stop()); return; }
      callRender('outgoing', { name: CALL.peerName, label: t('callWaitingMembers'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
      groupSendInvite();
      clearInterval(CALL.offerTimer);
      let repeats = 0;
      CALL.offerTimer = setInterval(() => {
        repeats += 1;
        if (repeats > 22 || !CALL.group || CALL.role !== 'caller') { clearInterval(CALL.offerTimer); CALL.offerTimer = null; return; }
        groupSendInvite();
      }, 2000);
    } catch (e) {
      if (seq !== CALL.callSeq) return;
      callSend({ t: 'gcancel' }, c.id);
      stopRing();
      callRender('ended', { name: CALL.peerName, label: t('callNoMic'), video: CALL.kind === 'video' });
      scheduleCallHide(2200);
      callTeardown();
    }
  }
  async function groupCallAccept() {
    const seq = CALL.callSeq;
    ensureRingCtx();
    stopRing();
    callRender('outgoing', { name: CALL.peerName, label: t('callConnecting'), video: CALL.kind === 'video' });
    try {
      const stream = await callMedia(CALL.kind);
      if (seq !== CALL.callSeq || !CALL.group || CALL.role !== 'callee') { stream.getTracks().forEach((track) => track.stop()); return; }
      CALL.joined[myCallId()] = true;
      if (CALL.hostId) CALL.joined[CALL.hostId] = true;
      Object.values(CALL.peers).forEach((peer) => { if (peer.state === 'ringing') peer.state = 'joining'; });
      callRender('outgoing', { name: CALL.peerName, label: t('callWaitingMembers'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
      armGroupTimeout(seq);
      await callSend({ t: 'gjoin', kind: CALL.kind }, CALL.chatId);
      if (CALL.hostId) groupMaybeOffer(CALL.hostId);
    } catch (e) {
      callSend({ t: 'gdecline', to: CALL.hostId }, CALL.chatId);
      callRender('ended', { name: CALL.peerName, label: t('callNoMic'), video: CALL.kind === 'video' });
      scheduleCallHide(2000);
      callTeardown();
    }
  }
  function groupCallHangup(decline) {
    const chatId = CALL.chatId;
    const wasRinging = CALL.role === 'callee' && !CALL.joined[myCallId()];
    if (!CALL.startedAt) CALL.endReason = decline ? 'declined' : (wasRinging ? 'missed' : 'cancelled');
    CALL.callSeq += 1;
    if (chatId) {
      if (decline || wasRinging) callSend({ t: 'gdecline', to: CALL.hostId }, chatId);
      else if (CALL.role === 'caller' && !groupJoinedOthers().length) callSend({ t: 'gcancel' }, chatId);
      else callSend({ t: 'gleave' }, chatId);
    }
    stopRing();
    callRender('ended', { name: CALL.peerName, label: decline ? t('callDeclined') : t('callEnded'), video: CALL.kind === 'video' });
    scheduleCallHide(1200);
    callTeardown();
  }
  async function groupOnSignal(chatId, msg) {
    const me = myCallId();
    if (msg.t === 'ginvite') {
      if (!Array.isArray(msg.inviteTo) || !msg.inviteTo.includes(me)) return;
      if (CALL.role && CALL.group && CALL.chatId === chatId && CALL.callId === msg.callId) {
        if (!CALL.joined[me]) callSend({ t: 'gringing', to: msg.from }, chatId);
        return;
      }
      if (CALL.role) {
        callSend({ t: 'gdecline', to: msg.from, group: true, callId: msg.callId, kind: msg.kind }, chatId);
        return;
      }
      const c = chatOf(chatId);
      CALL.group = true;
      CALL.chatId = chatId; CALL.ch = callChannel(chatId);
      CALL.role = 'callee'; CALL.kind = msg.kind || 'audio';
      CALL.callId = msg.callId || ''; CALL.hostId = msg.host || msg.from;
      CALL.callerName = msg.fromName || '';
      CALL.roster = Array.isArray(msg.roster) && msg.roster.length ? msg.roster : [msg.from, me];
      CALL.joined = {}; CALL.joined[CALL.hostId] = true;
      groupInitPeers('ringing');
      CALL.peerName = c ? titleOf(c) : (msg.groupName || t('callGroup'));
      CALL.histId = 'h' + Date.now(); CALL.histDir = 'in'; CALL.histTs = Date.now(); CALL.endReason = '';
      CALL.peerAvatar = ''; CALL.muted = false; CALL.speaker = false; CALL.videoOff = false; CALL.startedAt = 0;
      const seq = ++CALL.callSeq;
      callRender('incoming', { name: CALL.peerName, label: CALL.kind === 'video' ? t('callIncomingGroupVideo') : t('callIncomingGroupAudio'), video: CALL.kind === 'video' });
      startRing('incoming');
      armGroupTimeout(seq);
      callSend({ t: 'gringing', to: msg.from }, chatId);
      return;
    }
    if (!CALL.group || !CALL.role || chatId !== CALL.chatId) return;
    if (msg.callId && CALL.callId && msg.callId !== CALL.callId) return;
    if (msg.to && msg.to !== me && msg.t !== 'gjoin' && msg.t !== 'gleave' && msg.t !== 'gcancel') return;
    const peer = CALL.peers[msg.from];
    if (msg.t === 'gringing') {
      if (peer && peer.state === 'ringing') callRerender();
      return;
    }
    if (msg.t === 'gdecline') {
      if (peer) { peer.state = 'declined'; delete CALL.joined[msg.from]; callRerender(); groupCheckAlone(); }
      return;
    }
    if (msg.t === 'gcancel') {
      if (CALL.role === 'callee' && !CALL.joined[me]) {
        CALL.endReason = 'missed';
        stopRing();
        callRender('ended', { name: CALL.peerName, label: t('callEnded'), video: CALL.kind === 'video' });
        scheduleCallHide(1600);
        callTeardown();
      } else if (peer) groupPeerGone(msg.from, 'left');
      return;
    }
    if (msg.t === 'gleave') { groupPeerGone(msg.from, 'left'); return; }
    if (msg.t === 'gjoin') {
      if (!peer) return;
      CALL.joined[msg.from] = true;
      if (peer.state === 'ringing' || peer.state === 'declined') peer.state = 'joining';
      if (CALL.joined[me]) {
        callSend({ t: 'ghere', to: msg.from, kind: CALL.kind }, chatId);
        groupMaybeOffer(msg.from);
      }
      callRerender();
      return;
    }
    if (msg.t === 'ghere') {
      if (!peer) return;
      CALL.joined[msg.from] = true;
      if (peer.state === 'ringing') peer.state = 'joining';
      groupMaybeOffer(msg.from);
      callRerender();
      return;
    }
    if (msg.t === 'goffer') {
      if (!peer || !CALL.local) return;
      CALL.joined[msg.from] = true;
      if (msg.kind === 'video' && CALL.kind !== 'video') CALL.kind = 'video';
      try {
        const pc = groupPeerPc(msg.from);
        if (pc.signalingState !== 'stable' && !msg.renegotiate) return;
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        await groupFlushIce(peer);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        peer.state = 'joining';
        await callSend({ t: 'ganswer', to: msg.from, sdp: pc.localDescription, kind: CALL.kind }, chatId);
        callRerender();
      } catch (e) {}
      return;
    }
    if (msg.t === 'ganswer') {
      if (!peer || !peer.pc) return;
      try {
        if (!peer.pc.remoteDescription || peer.pc.signalingState === 'have-local-offer') {
          await peer.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          await groupFlushIce(peer);
        }
        peer.state = 'joining';
        callRerender();
      } catch (e) {}
      return;
    }
    if (msg.t === 'gice' && msg.c) {
      if (!peer) return;
      if (peer.pc && peer.pc.remoteDescription) {
        try { await peer.pc.addIceCandidate(new RTCIceCandidate(msg.c)); } catch (e) {}
      } else peer.pendingIce.push(msg.c);
    }
  }


  async function callOnSignal(chatId, msg) {
    if (!msg || !msg.t) return;
    if (msg.from && state && state.me && msg.from === state.me.id) return;
    if (msg.group || String(msg.t).charAt(0) === 'g') return groupOnSignal(chatId, msg);
    if (msg.t === 'offer' && msg.renegotiate && CALL.role && chatId === CALL.chatId && CALL.pc) {
      /* Peer upgraded an audio call to video. */
      try {
        CALL.kind = msg.kind || 'video';
        await CALL.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        await flushPendingIce();
        const answer = await CALL.pc.createAnswer();
        await CALL.pc.setLocalDescription(answer);
        await callSend({ t: 'answer', sdp: CALL.pc.localDescription, kind: CALL.kind }, chatId);
        if (CALL.startedAt) callRender('active', { name: CALL.peerName, label: t('callConnected'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
      } catch (e) {}
      return;
    }
    if (msg.t === 'ice' && msg.c && chatId !== CALL.chatId) {
      CALL.preIce = CALL.preIce || {}; (CALL.preIce[chatId] = CALL.preIce[chatId] || []).push(msg.c); return;
    }
    if (msg.t === 'offer') {
      if (CALL.role) {
        if (CALL.role === 'callee' && chatId === CALL.chatId && !CALL.startedAt) {
          callSend({ t: 'ringing', kind: CALL.kind }, chatId);
        } else if (CALL.role === 'callee' && chatId === CALL.chatId && CALL.pc && CALL.pc.localDescription) {
          callSend({ t: 'answer', sdp: CALL.pc.localDescription, kind: CALL.kind }, chatId);
        } else if (chatId !== CALL.chatId) {
          callSend({ t: 'decline' }, chatId);
        }
        return;
      }
      CALL.chatId = chatId; CALL.ch = callChannel(chatId);
      CALL.role = 'callee'; CALL.kind = msg.kind || 'audio'; CALL.pendingOffer = msg.sdp;
      CALL.histId = 'h' + Date.now(); CALL.histDir = 'in'; CALL.histTs = Date.now(); CALL.endReason = ''; CALL.pendingIce = (CALL.preIce && CALL.preIce[chatId]) || []; if (CALL.preIce) delete CALL.preIce[chatId];
      const c = chatOf(chatId);
      CALL.peerName = c ? titleOf(c) : t('call');
      CALL.peerAvatar = callPeerAvatar(c);
      CALL.muted = false; CALL.speaker = false; CALL.videoOff = false; CALL.startedAt = 0;
      const seq = ++CALL.callSeq;
      callRender('incoming', { name: CALL.peerName, label: CALL.kind === 'video' ? t('callIncomingVideo') : t('callIncomingAudio'), video: CALL.kind === 'video' });
      startRing('incoming');
      armCallTimeout(seq);
      callSend({ t: 'ringing', kind: CALL.kind }, chatId);
      return;
    }
    if (chatId !== CALL.chatId) return;
    if (msg.t === 'ringing' && CALL.role === 'caller' && !CALL.startedAt) {
      if (!CALL.ringing) startRing('outgoing');
      callRender('outgoing', { name: CALL.peerName, label: t('callRinging'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
      return;
    }
    if (msg.t === 'answer' && CALL.pc && CALL.role === 'caller') {
      clearInterval(CALL.offerTimer); CALL.offerTimer = null;
      clearTimeout(CALL.timeout); CALL.timeout = null;
      stopRing();
      if (msg.kind) CALL.kind = msg.kind;
      try {
        if (!CALL.pc.remoteDescription || CALL.pc.signalingState === 'have-local-offer') {
          await CALL.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          await flushPendingIce();
        }
      } catch (e) { callRender('ended', { name: CALL.peerName, label: t('callEnded'), video: CALL.kind === 'video' }); scheduleCallHide(1800); callTeardown(); }
      return;
    }
    if (msg.t === 'ice' && msg.c) {
      if (CALL.pc && CALL.pc.remoteDescription) {
        try { await CALL.pc.addIceCandidate(new RTCIceCandidate(msg.c)); } catch (e) {}
      } else {
        CALL.pendingIce.push(msg.c);
      }
      return;
    }
    if (msg.t === 'hangup' || msg.t === 'decline') {
      if (!CALL.startedAt) CALL.endReason = msg.t === 'decline' ? 'declined' : (CALL.role === 'callee' ? 'missed' : 'cancelled');
      const label = msg.t === 'decline' ? t('callDeclined') : t('callEnded');
      stopRing();
      if (CALL.pc || CALL.role) {
        callRender('ended', { name: CALL.peerName, label, video: CALL.kind === 'video' });
        scheduleCallHide(1600);
      }
      callTeardown();
    }
  }

  async function callAccept() {
    if (CALL.group) return groupCallAccept();
    const seq = CALL.callSeq;
    ensureRingCtx();
    stopRing();
    clearTimeout(CALL.timeout); CALL.timeout = null;
    callRender('outgoing', { name: CALL.peerName, label: t('callConnecting'), video: CALL.kind === 'video' });
    try {
      const stream = await callMedia(CALL.kind);
      if (seq !== CALL.callSeq || CALL.role !== 'callee') { stream.getTracks().forEach((t) => t.stop()); return; }
      callRender('outgoing', { name: CALL.peerName, label: t('callConnecting'), video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
      const pc = callPeer();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(CALL.pendingOffer));
      await flushPendingIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      const sent = await callSend({ t: 'answer', sdp: pc.localDescription, kind: CALL.kind }, CALL.chatId);
      if (!sent) throw new Error('signaling-unavailable');
    } catch (e) {
      callRender('ended', { name: CALL.peerName, label: t('callNoMic'), video: CALL.kind === 'video' });
      scheduleCallHide(2000);
      callTeardown();
    }
  }

  function callRerender() {
    const state = CALL.startedAt ? 'active' : (CALL.state === 'incoming' ? 'incoming' : 'outgoing');
    const label = state === 'active' ? t('callConnected') : (CALL.group ? t('callWaitingMembers') : (CALL.role === 'caller' ? t('callRinging') : t('callConnecting')));
    callRender(state, { name: CALL.peerName, label, video: CALL.kind === 'video', muted: CALL.muted, speaker: CALL.speaker });
  }

  function callToggleMute() {
    CALL.muted = !CALL.muted;
    if (CALL.local) CALL.local.getAudioTracks().forEach((t) => { t.enabled = !CALL.muted; });
    callRerender();
  }

  async function callToggleVideo() {
    ensureRingCtx();
    if (CALL.kind === 'video') {
      CALL.videoOff = !CALL.videoOff;
      if (CALL.local) CALL.local.getVideoTracks().forEach((t) => { t.enabled = !CALL.videoOff; });
      callRerender();
      return;
    }
    /* Upgrade an audio call to video, like WhatsApp. */
    const seq = CALL.callSeq;
    try {
      const vs = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      const track = vs.getVideoTracks()[0];
      if (!track) return;
      if (seq !== CALL.callSeq || !CALL.role) { track.stop(); return; }
      if (!CALL.local) CALL.local = new MediaStream();
      CALL.local.addTrack(track);
      CALL.kind = 'video'; CALL.videoOff = false;
      callRerender();
      if (CALL.group) {
        for (const uid of Object.keys(CALL.peers)) {
          const peer = CALL.peers[uid];
          if (!peer.pc || peer.state === 'left' || peer.state === 'declined') continue;
          try {
            peer.pc.addTrack(track, CALL.local);
            const offer = await peer.pc.createOffer();
            await peer.pc.setLocalDescription(offer);
            await callSend({ t: 'goffer', to: uid, renegotiate: true, sdp: peer.pc.localDescription, kind: 'video' }, CALL.chatId);
          } catch (e) {}
        }
      } else if (CALL.pc) {
        CALL.pc.addTrack(track, CALL.local);
        const offer = await CALL.pc.createOffer();
        await CALL.pc.setLocalDescription(offer);
        await callSend({ t: 'offer', renegotiate: true, sdp: CALL.pc.localDescription, kind: 'video' }, CALL.chatId);
      }
    } catch (e) { toast(t('callNoMic')); }
  }

  async function callFlipCamera() {
    if ((!CALL.pc && !CALL.group) || CALL.kind !== 'video') return;
    const cur = CALL.local && CALL.local.getVideoTracks()[0];
    if (!cur) return;
    const next = cur && cur.getSettings().facingMode === 'environment' ? 'user' : 'environment';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: next }, audio: false });
      const track = s.getVideoTracks()[0];
      const pcs = CALL.group ? Object.values(CALL.peers).map((x) => x.pc).filter(Boolean) : [CALL.pc];
      for (const pc of pcs) {
        const sender = pc.getSenders().find((x) => x.track && x.track.kind === 'video');
        if (sender) { try { await sender.replaceTrack(track); } catch (e) {} }
      }
      cur.stop();
      CALL.local.removeTrack(cur);
      track.enabled = !CALL.videoOff;
      CALL.local.addTrack(track);
      const lv = document.getElementById('callLocalVideo');
      if (lv) lv.srcObject = CALL.local;
      if (CALL.group) callRerender();
    } catch (e) {}
  }

  function callToggleSpeaker() {
    CALL.speaker = !CALL.speaker;
    document.querySelectorAll('#callRemoteAudio,[data-peer-audio]').forEach((au) => { au.volume = CALL.speaker ? 1 : 0.6; });
    callRerender();
  }

  function callHangup(decline) {
    if (CALL.group) return groupCallHangup(decline);
    if (!CALL.startedAt) CALL.endReason = decline ? 'declined' : (CALL.role === 'callee' ? 'missed' : 'cancelled');
    const chatId = CALL.chatId;
    CALL.callSeq += 1;
    if (chatId) callSend({ t: decline ? 'decline' : 'hangup' }, chatId);
    stopRing();
    callRender('ended', { name: CALL.peerName, label: decline ? t('callDeclined') : t('callEnded'), video: CALL.kind === 'video' });
    scheduleCallHide(1200);
    callTeardown();
  }

  function callTeardown() {
    if (CALL.histId) {
      const dur = CALL.startedAt ? Math.max(1, Math.round((Date.now() - CALL.startedAt) / 1000)) : 0;
      logCallHistory({
        id: CALL.histId, chatId: CALL.chatId, name: CALL.peerName || '',
        kind: CALL.kind, dir: CALL.histDir || (CALL.role === 'callee' ? 'in' : 'out'),
        result: CALL.startedAt ? 'answered' : (CALL.endReason || (CALL.role === 'callee' ? 'missed' : 'cancelled')),
        ts: CALL.histTs || Date.now(), dur
      });
      CALL.histId = null; CALL.endReason = '';
    }
    clearInterval(CALL.timer);
    clearInterval(CALL.offerTimer); CALL.offerTimer = null;
    clearTimeout(CALL.timeout); CALL.timeout = null;
    stopRing();
    if (CALL.pc) { try { CALL.pc.close(); } catch (e) {} }
    Object.values(CALL.peers || {}).forEach((peer) => { if (peer.pc) { try { peer.pc.close(); } catch (e) {} } });
    if (CALL.local) { CALL.local.getTracks().forEach((track) => track.stop()); }
    CALL.pc = null; CALL.local = null; CALL.remote = null; CALL.role = null;
    CALL.chatId = null; CALL.ch = null; CALL.pendingIce = [];
    CALL.startedAt = 0; CALL.pendingOffer = null; CALL.state = null; CALL.videoOff = false; CALL.peerAvatar = '';
    CALL.group = false; CALL.callId = null; CALL.roster = []; CALL.peers = {}; CALL.joined = {}; CALL.hostId = null; CALL.callerName = '';
  }


  /* ---------------- Status / Stories (24h) ---------------- */
  let STATUSES = [];
  const statusSeenKey = () => 'qshilla.statusseen.' + (String((load().me || {}).phone || '').replace(/\s+/g, '') || 'guest');
  const statusSeen = () => { try { return JSON.parse(localStorage.getItem(statusSeenKey()) || '{}'); } catch (e) { return {}; } };
  const markStatusSeen = (uid, ts) => { try { const m = statusSeen(); m[uid] = Math.max(m[uid] || 0, ts); localStorage.setItem(statusSeenKey(), JSON.stringify(m)); } catch (e) {} };
  let statusesAt = 0;
  async function loadStatuses(force) {
    if (!LIVE || !state) { STATUSES = []; return; }
    if (!force && Date.now() - statusesAt < 60000 && STATUSES.length) return;
    statusesAt = Date.now();
    try {
      const partnerIds = new Set([state.me.id]);
      state.chats.forEach((c) => (c.members || []).forEach((id) => partnerIds.add(id)));
      const list = await sb.storage.from('media').list('statuses', { limit: 100, sortBy: { column: 'updated_at', order: 'desc' } });
      const files = (list.data || []).filter((f) => /\.json$/i.test(f.name) && partnerIds.has(f.name.replace(/\.json$/i, '')));
      const docs = await Promise.all(files.map(async (f) => {
        try {
          const r = await fetchT(CFG.url + '/storage/v1/object/public/media/statuses/' + encodeURIComponent(f.name) + '?t=' + Date.now(), { cache: 'no-store' });
          return r.ok ? await r.json() : null;
        } catch (e) { return null; }
      }));
      const cutoff = Date.now() - DAY;
      STATUSES = docs.filter(Boolean).map((d) => ({ uid: d.uid, name: d.name || '', items: (d.items || []).filter((i) => i.ts > cutoff).sort((a,b)=>a.ts-b.ts) }))
        .filter((d) => d.items.length).sort((a,b)=>b.items[b.items.length-1].ts-a.items[a.items.length-1].ts);
    } catch (e) { /* keep previous statuses on transient failure */ }
  }
  function statusStrip() {
    const s = load(); const meId = s.me.id || 'me'; const seen = statusSeen();
    const mine = STATUSES.find((d) => d.uid === meId);
    const others = STATUSES.filter((d) => d.uid !== meId);
    const ring = (d, isMe) => {
      const u = isMe ? s.me : (s.users[d.uid] || { name: d.name });
      const ava = isMe ? myAva() : avaPublic(u.avatar || '');
      const last = d.items[d.items.length - 1];
      const unseen = !isMe && (!seen[d.uid] || seen[d.uid] < last.ts);
      return `<button type="button" class="status-item" data-status="${esc(d.uid)}" aria-label="${t('statusView')} ${esc(u.name || d.name || '')}">
        <span class="status-ring ${unseen ? 'unseen' : 'seen'}"><span class="avatar ${u.g || 'g1'}">${avaHtml(String(u.name || d.name || '?').charAt(0), ava)}</span></span>
        <span class="status-name">${esc(isMe ? t('myStatus') : (u.name || d.name || t('noName')))}</span>
        <span class="status-time">${shortTime(last.ts)}</span></button>`;
    };
    return `<div class="status-strip" aria-label="${t('status')}">
      ${mine ? ring(mine, true) : `<button type="button" class="status-item" data-status-add="1" aria-label="${t('addStatus')}">
        <span class="status-ring none"><span class="avatar g1">${avaHtml(String(s.me.name || '?').charAt(0), myAva())}</span><span class="status-plus">+</span></span>
        <span class="status-name">${t('myStatus')}</span><span class="status-time">${t('statusTap')}</span></button>`}
      ${others.map((d) => ring(d, false)).join('')}
    </div>`;
  }
  function statusSheet() {
    $$('.sheet-wrap').forEach((x) => x.remove());
    const w = document.createElement('div'); w.className = 'sheet-wrap';
    w.innerHTML = `<div class="sheet status-sheet"><div class="grab"></div><h3>${t('addStatus')}</h3>
      <div class="status-compose"><textarea id="statusText" rows="3" maxlength="280" placeholder="${t('statusHint')}"></textarea>
      <div class="status-colors">${['#008069','#7C4DFF','#C2185B','#1565C0','#EF6C00','#37474F'].map((c,i)=>`<button class="status-color ${i===0?'on':''}" data-bg="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
      <button class="btn" id="statusPostText">${t('statusPublish')}</button>
      ${STATUSES.some((d) => d.uid === (load().me.id || 'me')) ? `<button class="menu-row" id="statusViewMine">${I.user}<span>${t('viewMyStatus')}</span></button><button class="menu-row danger" id="statusDeleteMine">${I.x}<span>${t('deleteStatus')}</span></button>` : ''}
      <button class="menu-row" id="statusPhotoBtn">${I.img}<span>${t('statusPhoto')}</span></button>
      <input type="file" id="statusFile" accept="image/*" hidden></div></div>`;
    document.body.appendChild(w);
    let bg = '#008069';
    w.addEventListener('click', (e) => { if (e.target === w) w.remove(); });
    $$('.status-color', w).forEach((b) => b.addEventListener('click', () => { bg = b.dataset.bg; $$('.status-color', w).forEach((x)=>x.classList.toggle('on',x===b)); }));
    $('#statusPostText', w).addEventListener('click', async () => {
      const text = $('#statusText', w).value.trim(); if (!text) return toast(t('statusHint')); const btn = $('#statusPostText', w); btn.disabled = true;
      const ok = await publishStatus({ type:'text', text, bg, ts:Date.now() }); btn.disabled = false; if (ok) w.remove();
    });
    $('#statusPhotoBtn', w).addEventListener('click', () => { const fi = $('#statusFile', w); fi.value = ''; fi.click(); });
    const vm = $('#statusViewMine', w); if (vm) vm.addEventListener('click', () => { w.remove(); statusViewer(load().me.id || 'me'); });
    const dm = $('#statusDeleteMine', w); if (dm) dm.addEventListener('click', async () => {
      try { const { data: ses } = await sb.auth.getSession(); const uid = ses && ses.session ? ses.session.user.id : null;
        if (uid) await sb.storage.from('media').remove(['statuses/' + uid + '.json']);
        STATUSES = STATUSES.filter((d) => d.uid !== uid); w.remove(); toast(t('statusDeleted')); route();
      } catch (e) { toast(t('statusFailed')); }
    });
    $('#statusFile', w).addEventListener('change', async () => {
      const f = $('#statusFile', w).files[0]; if (!f) return;
      try { const dataUrl = await shrinkImage(f, 1080, .88); const cap = $('#statusText', w).value.trim();
        const ok = await publishStatus({ type:'image', text:cap, dataUrl, ts:Date.now() }); if (ok) w.remove();
      } catch (e) { toast(t('photoTooBig')); }
    });
  }
  async function publishStatus(item) {
    if (!LIVE) { toast(t('statusSaved')); return true; }
    try {
      const { data: ses } = await sb.auth.getSession(); const uid = ses && ses.session ? ses.session.user.id : null;
      if (!uid) throw new Error('auth');
      if (item.type === 'image' && item.dataUrl) {
        const blob = await (await fetch(item.dataUrl)).blob();
        const path = 'statuses/' + uid + '-' + item.ts + '.jpg';
        const up = await sb.storage.from('media').upload(path, blob, { contentType:'image/jpeg', upsert:true });
        if (up.error) throw up.error;
        item.src = CFG.url + '/storage/v1/object/public/media/' + path; delete item.dataUrl;
      }
      const mine = STATUSES.find((d) => d.uid === uid);
      const items = ((mine && mine.items) || []).concat([item]).filter((i)=>i.ts>Date.now()-DAY);
      const doc = { uid, name: load().me.name || '', items };
      const blob = new Blob([JSON.stringify(doc)], { type:'application/json' });
      const up = await sb.storage.from('media').upload('statuses/' + uid + '.json', blob, { contentType:'application/json', upsert:true, cacheControl:'0' });
      if (up.error) throw up.error;
      await loadStatuses(true); toast(t('statusSaved')); route(); return true;
    } catch (e) { toast(t('statusFailed')); return false; }
  }
  function statusViewer(uid) {
    document.querySelectorAll('.status-viewer').forEach((x) => x.remove());
    const d = STATUSES.find((x) => x.uid === uid); if (!d) return;
    const s = load(); const u = uid === s.me.id ? s.me : (s.users[uid] || { name:d.name });
    let idx = 0, timer = null;
    const w = document.createElement('div'); w.className = 'status-viewer';
    const render = () => {
      const item = d.items[idx]; if (!item) return close();
      markStatusSeen(uid, item.ts);
      w.innerHTML = `<div class="status-bars">${d.items.map((_,i)=>`<span class="${i<idx?'done':i===idx?'active':''}"><i></i></span>`).join('')}</div>
        <div class="status-vhead"><span class="avatar sm ${u.g||'g1'}">${avaHtml(String(u.name||d.name||'?').charAt(0), uid===s.me.id?myAva():avaPublic(u.avatar||''))}</span>
        <span class="status-vmeta"><b>${esc(uid===s.me.id?t('myStatus'):(u.name||d.name||''))}</b><span>${shortTime(item.ts)} · ${timeOf(item.ts)}</span></span>
        <button class="ico-btn" id="statusClose" aria-label="${t('close')||'Close'}">${I.x}</button></div>
        ${item.type==='image' ? `<img class="status-vimg" src="${esc(item.src||'')}" alt="">${item.text?`<p class="status-vcap">${esc(item.text)}</p>`:''}` : `<div class="status-vtext" style="background:${/^#[0-9a-fA-F]{6}$/.test(item.bg||'') ? item.bg : '#008069'}"><p>${esc(item.text||'')}</p></div>`}
        <button class="status-nav prev" id="statusPrev" aria-label="Previous"></button><button class="status-nav next" id="statusNext" aria-label="Next"></button>
        ${uid !== s.me.id ? `<div class="status-reply"><input id="statusReplyInput" placeholder="${t('statusReply')}" autocomplete="off"><button type="button" id="statusReplySend" aria-label="${t('send')}">${I.send}</button></div>` : ''}`;
      $('#statusClose',w).addEventListener('click',close);
      const sri = $('#statusReplyInput', w), srs = $('#statusReplySend', w);
      if (sri) { sri.addEventListener('focus', () => clearTimeout(timer)); sri.addEventListener('keydown', (e) => { if (e.key === 'Enter' && srs) srs.click(); }); }
      if (srs) srs.addEventListener('click', async () => {
        const v = (sri.value || '').trim(); if (!v) return;
        srs.disabled = true;
        try {
          const dm = await sb.rpc('dm_with', { p_other: uid });
          if (dm.error) throw dm.error;
          const ok = await liveSend(dm.data, { from: 'me', type: 'text', text: v, reply: { text: item.type === 'image' ? t('photo') : (item.text || ''), name: t('status') } });
          toast(ok ? t('replySent') : t('msgFailed'));
          if (ok) close();
        } catch (err) { toast(t('msgFailed')); srs.disabled = false; }
      });
      w.onpointerdown = (e) => { if (!e.target.closest('.status-reply')) clearTimeout(timer); };
      w.onpointerup = () => { clearTimeout(timer); timer = setTimeout(() => { idx++; render(); }, 5000); };
      $('#statusPrev',w).addEventListener('click',()=>{idx=Math.max(0,idx-1);render();});
      $('#statusNext',w).addEventListener('click',()=>{idx++;render();});
      clearTimeout(timer); timer=setTimeout(()=>{idx++;render();},5000);
    };
    const close=()=>{clearTimeout(timer);w.remove();route();};
    $('#app').appendChild(w); render();
  }
  function wireStatusStrip() {
    $$('[data-status-add]').forEach((b)=>b.addEventListener('click',statusSheet));
    $$('[data-status]').forEach((b)=>b.addEventListener('click',()=>{
      if (b.dataset.status === (load().me.id||'me')) statusSheet(); else statusViewer(b.dataset.status);
    }));
  }

  function viewChats() {
    const s = load();
    const chats = s.chats.slice()
      .filter((c) => !flagOf(c.id, 'archive'))
      .sort((a, b) => {
        const pa = flagOf(a.id, 'pin') ? 1 : 0, pb = flagOf(b.id, 'pin') ? 1 : 0;
        if (pa !== pb) return pb - pa;
        return lastOf(b).ts - lastOf(a).ts;
      });
    return `
    <div class="list-head">
      <div class="row">
        <div class="brand qchats-brand"><img class="qchats-icon" src="icons/emerald192.png" alt=""><div class="qchats-text"><h2 class="qchats-title" dir="ltr"><span class="qchats-q">Q</span> <span class="qchats-word">Chats</span></h2><p class="qchats-hi"><span class="qchats-hi-word">HI</span> <b>${esc((s.me && s.me.name) || '')}</b></p></div></div>
        <div class="acts">
          <button type="button" class="ico-btn glass-btn" id="btnMore" aria-label="${t('menu')}">${I.dots}</button>
          <button type="button" class="ico-btn glass-btn compose" id="fabNew" aria-label="${t('newChat')}">${I.plus}</button>
        </div>
      </div>
      <div class="search">${I.search}<input id="q" placeholder="${t('searchChats')}" aria-label="${t('searchChats')}"></div>
      <div class="filter-chips"><button class="chip on" data-filter="all">${t('filterAll')}</button><button class="chip" data-filter="unread">${t('filterUnread')}</button><button class="chip" data-filter="group">${t('filterGroups')}</button></div>
    </div>
    <div class="chats" id="chats">
      ${chats.length === 0 ? `<div class="empty"><div class="eico">${I.chat}</div><b>${t('noChats')}</b><span>${t('noChatsHint')}</span></div>` : ''}
      ${chats.map((c) => {
        const l = lastOf(c);
        const mine = l && l.from === 'me';
        return `
        <div class="chat-item ${unreadOf(c) ? 'unread' : ''}" data-open="${c.id}" data-cid="${c.id}" data-type="${c.type}" data-unread="${unreadOf(c) ? 1 : 0}">
          <div class="avatar ${avatarOf(c)}">${avInner(c)}${c.type === 'dm' && isOnline(c.members[0]) ? '<i class="dot"></i>' : ''}</div>
          <div class="body">
            <div class="top"><span class="nm">${esc(titleOf(c))}${flagOf(c.id, 'pin') ? `<span class="cflag">${I.pin}</span>` : ''}</span><span class="tm">${flagOf(c.id, 'mute') ? `<span class="cflag">${I_MUTE}</span>` : ''}${l && l.ts ? shortTime(l.ts) : ''}</span></div>
            <div class="last">
              ${typingUidIn(c) ? `<span class="typing-now">${esc(c.type === 'group' ? personName(load().users[typingUidIn(c)]).split(' ')[0] + ' ' + t('typing') : t('typing'))}</span>` : `
              ${mine && l.ts ? tickHtml(c, l, false) : ''}
              ${c.type === 'group' && !mine && l ? `<em>${esc(personName(load().users[l.from]).split(' ')[0])}:</em>` : ''}
              <span>${esc(l.ts ? preview(l) : t('sayHi'))}</span>`}
            </div>
          </div>
          ${unreadOf(c) ? `<span class="badge">${unreadOf(c)}</span>` : ''}
        </div>`;
      }).join('')}
    </div>
    ${tabbar('chats')}`;
  }

  // مكان الستوري زي واتساب: تبويب «التحديثات» لوحده، والحالات في أوله
  function viewUpdates() {
    const s = load(); const meId = s.me.id || 'me'; const seen = statusSeen();
    const mine = STATUSES.find((d) => d.uid === meId);
    const others = STATUSES.filter((d) => d.uid !== meId);
    const row = (d) => {
      const u = s.users[d.uid] || { name: d.name };
      const last = d.items[d.items.length - 1];
      const unseen = !seen[d.uid] || seen[d.uid] < last.ts;
      return `<button type="button" class="updates-row" data-status="${esc(d.uid)}" aria-label="${t('statusView')} ${esc(u.name || d.name || '')}">
        <span class="status-ring ${unseen ? 'unseen' : 'seen'}"><span class="avatar ${u.g || 'g1'}">${avaHtml(String(u.name || d.name || '?').charAt(0), avaPublic(u.avatar || ''))}</span></span>
        <span class="updates-meta"><b>${esc(u.name || d.name || t('noName'))}</b><span>${shortTime(last.ts)}</span></span></button>`;
    };
    return `
    <div class="list-head updates-head"><div class="row"><div class="brand"><h2>${t('tabUpdates')}</h2></div></div></div>
    <div class="updates-body">
      <h3 class="updates-title">${t('status')}</h3>
      ${statusStrip()}
      <h3 class="updates-title">${t('recentUpdates')}</h3>
      ${others.length ? others.map(row).join('') : `<p class="updates-empty">${t('noStatusYet')}</p>`}
    </div>
    ${tabbar('updates')}`;
  }
  function wireUpdates() {
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => go('#/' + b.dataset.tab)));
    wireStatusStrip();
  }

  function viewChat(id) {
    const c = chatOf(id);
    if (!c) return `<div class="pad"><div class="card"><p class="hint">${t('preparingChat')}</p><button class="btn" data-nav="#/chats">${t('back')}</button></div></div>`;
    const s = load();
    const allMsgs = visibleMsgs(c); const limit = window.__msgLimit && window.__msgLimit[id] ? window.__msgLimit[id] : 120; const msgs = allMsgs.slice(-limit); const hasEarlier = allMsgs.length > msgs.length;
    let lastDay = '';
    const lrMark = (window.__unreadMark && window.__unreadMark[id]) || lastReadMap()[id] || 0;
    if (!window.__unreadMark) window.__unreadMark = {};
    if (!window.__unreadMark[id]) window.__unreadMark[id] = lrMark;
    let unreadShown = false;
    const body = msgs.map((m, i) => {
      const out = m.from === 'me';
      const day = dayLabel(m.ts);
      let dayHtml = '';
      if (day !== lastDay) { lastDay = day; dayHtml = `<div class="day">${esc(day)}</div>`; }
      let unreadHtml = '';
      if (!unreadShown && !out && lrMark && m.ts > lrMark) { unreadShown = true; unreadHtml = `<div class="unread-div"><span>${t('unreadMsgs')}</span></div>`; }
      const sender = !out && c.type === 'group' ? `<span class="sender">${esc(personName((s.users || {})[m.from]).split(' ')[0])}</span>` : ''; const quoteHtml = m.reply ? `<div class="quote"><b>${esc(m.reply.name || '')}</b><span>${esc(m.reply.text || '')}</span></div>` : ''; const starHtml = starredSet().has(m.id) ? '<span class="star-mark">★</span>' : '';
      const meta = `<div class="meta"><span>${timeOf(m.ts)}</span>${out ? tickHtml(c, m, true) : ''}</div>`;
      if (m.type === 'image') {
        return dayHtml + unreadHtml + `<div class="bubble ${out ? 'out' : 'in'} img" data-mid="${esc(m.id)}">${sender}${quoteHtml}<img src="${esc(m.src)}" alt="${t('photo')}" loading="lazy" decoding="async">${m.cap ? `<div class="cap">${linkify(m.cap)}</div>` : ''}${starHtml}${reactHtml(m)}${meta}</div>`;
      }
      if (m.type === 'file') {
        return dayHtml + unreadHtml + `<div class="bubble ${out ? 'out' : 'in'} file" data-mid="${esc(m.id)}">${sender}${quoteHtml}<a class="file-link" href="${esc(m.src || '#')}" download="${esc(m.text || t('fileMsg'))}" target="_blank" rel="noopener"><span class="att-ic">${I.file}</span><span>${esc(m.text || t('fileMsg'))}</span><small>${t('downloadFile')}</small></a>${starHtml}${reactHtml(m)}${meta}</div>`;
      }
      if (m.type === 'voice') {
        const dur = clock(m.dur || 0);
        if (m.src) {
          return dayHtml + unreadHtml + `<div class="bubble ${out ? 'out' : 'in'} voice" data-mid="${esc(m.id)}">
          ${sender}${quoteHtml}<div class="vp" data-vp>
            <button class="vp-btn" data-vp-toggle aria-label="${t('playVoice')}">${I.play}</button>
            <div class="vp-mid">
              <div class="vp-wave">${wave(34, (m.dur || 2) / 3)}</div>
              <div class="vp-prog"><i data-vp-bar></i></div>
            </div>
            <span class="vdur" data-vp-time>${dur}</span>
            <audio data-voice preload="metadata" src="${esc(m.src)}"></audio>
            <button type="button" class="vp-rate" data-vp-rate aria-label="Speed">1×</button>
          </div>
          ${reactHtml(m)}${meta}</div>`;
        }
        return dayHtml + unreadHtml + `<div class="bubble ${out ? 'out' : 'in'} voice" data-mid="${esc(m.id)}">
          ${sender}${quoteHtml}<div class="voice-row"><button class="play">${I.play}</button><div class="wave">${wave(30, (m.dur || 1) / 3)}</div><span class="vdur">${dur}</span></div>
          ${reactHtml(m)}${meta}</div>`;
      }
      return dayHtml + unreadHtml + `<div class="bubble ${out ? 'out' : 'in'}" data-mid="${esc(m.id)}">${sender}${quoteHtml}<span class="msg-text">${linkify(m.text)}</span>${starHtml}${reactHtml(m)}${meta}</div>`;
    }).join('');

    const isSelf = c.type === 'self';
    const statusTxt = peerStatusText(c);
    const statusOff = !isSelf && !typingUidIn(c) && !(c.type === 'dm' && isOnline(c.members[0]));
    const unreadOthers = (s.chats || []).reduce((n, x) => n + (x.id === c.id || flagOf(x.id, 'archive') ? 0 : unreadOf(x)), 0);
    return `
    <div class="conv-bg"></div>
    <div class="conv-head wa-head">
      <button class="wa-back" id="btnBackChat" type="button" data-nav="#/chats" aria-label="${t('back')}">${I.back}${unreadOthers ? `<span class="wa-back-n">${unreadOthers}</span>` : ''}</button>
      <button class="wa-who" id="btnChatInfo" type="button" aria-label="${esc(titleOf(c))}">
        <span class="avatar sm wa-avatar ${avatarOf(c)}">${avInner(c)}</span>
        <span class="who">
          <span class="nm">${esc(titleOf(c))}</span>
          <span class="st ${statusOff ? 'off' : ''}">${esc(statusTxt)}</span>
        </span>
      </button>
      <span class="wa-head-actions">${isSelf ? '' : `<button class="ico-btn js-call-video" type="button" aria-label="${t('callVideo')}" title="${t('callVideo')}">${I.video}</button><button class="ico-btn js-call-audio" type="button" aria-label="${t('callAudio')}" title="${t('callAudio')}">${I.handset}</button>`}</span>
    </div>
    <div class="msgs" id="msgs">${hasEarlier ? `<button type="button" class="btn ghost earlier-btn" id="btnEarlier">${t('search') === 'بحث' ? 'الرسائل الأقدم' : 'Earlier messages'}</button>` : ''}${body}</div>
    <div class="rec-bar" id="recBar" hidden>
      <button type="button" class="rec-trash" id="recCancel" aria-label="${t('cancelRec')}">${I.trash}</button>
      <span class="rdot"></span><span class="rclock">0:00</span>
      <span class="rwave" aria-hidden="true">${'<i></i>'.repeat(18)}</span>
      <span class="rtext">${t('recording')}</span>
      <button type="button" class="rec-pause" id="recPause" aria-label="Pause">${I.pause}</button>
      <button type="button" class="round rec-send" id="recSend" aria-label="${t('sendRec')}">${I.send}</button>
    </div>
    <div class="reply-bar" id="replyBar" hidden>
      <div class="rb-body"><b id="rbName"></b><span id="rbText"></span></div>
      <button class="rb-x" id="rbX" aria-label="${t('cancel')}">${I.x}</button>
    </div>
    <div class="composer" id="composer">
      <button type="button" class="round ghost wa-plus" id="btnImg" aria-label="${t('attach')}">${I.plus}</button>
      <button type="button" class="round ghost" id="btnEmoji" aria-label="${t('emoji')}">😊</button>
      <div class="input" id="txtWrap"><textarea id="txt" rows="1" placeholder="${t('typeMsg')}" aria-label="${t('typeMsg')}" autocomplete="off" autocapitalize="sentences" enterkeyhint="send"></textarea></div>
      <button type="button" class="round ghost" id="btnCam" aria-label="${t('attCamera')}">${I.camera}</button>
      <button type="button" class="round ghost" id="btnMic" aria-label="${t('recordVoice')}">${I.mic}</button>
      <button type="button" class="round send" id="btnSend" aria-label="${t('send')}" hidden>${I.send}</button>
    </div>
    <div class="emoji-panel" id="emojiPanel" hidden>${['😀','😂','🥰','😍','😘','😎','🤔','😴','😢','😭','😡','🥳','👍','👎','👏','🙏','💪','🔥','❤️','💔','🎉','🌹','☕','🍕','⚽','🚗','🏠','💰','⏰','✅','❌','⭐','👀','🤝','💯','🙂','😉','😅','🤣','😇','🫡','👌','✌️','🤲','🌙','☀️','🎵','📸'].map((e) => `<button type="button" class="emoji-btn" data-emoji="${e}">${e}</button>`).join('')}</div>
    <input type="file" id="file" accept="image/*" hidden>
    <input type="file" id="fileCam" accept="image/*" capture="environment" hidden>
    <input type="file" id="fileAny" hidden>`;
  }

  function viewTheme() {
    const cur = savedTheme();
    return `
    <div class="conv-head">
      <button class="ico-btn" data-nav="#/chats" aria-label="${t('back')}">${I.back}</button>
      <div class="who"><p class="nm">${t('themeTitle')}</p><p class="st">${t('themeSub')}</p></div>
    </div>
    <div class="theme-wrap">
      <p class="hint">${t('themeBody')}</p>
      <div class="set-choice appearance-choice"><b>${t('appearanceMode')}</b><div class="seg">${[['system',t('modeSystem')],['light',t('modeLight')],['dark',t('modeDark')]].map(o=>`<button class="${(prefs().appearance||'dark')===o[0]?'on':''}" data-appearance="${o[0]}">${o[1]}</button>`).join('')}</div></div>
      <div class="theme-grid">
        ${THEMES.map((t) => `
          <button class="theme-card ${t.id === cur ? 'on' : ''}" data-pick="${t.id}" aria-pressed="${t.id === cur}">
            <span class="sw" style="--sw:${t.hex}"></span>
            <span class="tn">${t.name}</span>
            <span class="chk">${I.check}</span>
          </button>`).join('')}
      </div>
      <p class="hint" style="margin:18px 2px 10px">${t('bubbleTitle')}</p>
      <div class="theme-grid">
        ${BUBBLES.map((b) => `
          <button class="theme-card ${b.id === savedBubble() ? 'on' : ''}" data-bub="${b.id}" aria-pressed="${b.id === savedBubble()}">
            <span class="sw" style="--sw:${b.hex}"></span>
            <span class="tn">${t(b.key)}</span>
            <span class="chk">${I.check}</span>
          </button>`).join('')}
      </div>
      <button class="btn ghost" id="goWallTheme" style="margin-top:14px">${t('wallpaper')}</button>
      <div class="theme-prev">
        <div class="tp-head">${qMark()}<b>${t('quickPreview')}</b></div>
        <div class="tp-body">
          <div class="bubble in">${t('quickPreview')}</div>
          <div class="bubble out">حسنًا، سأجهّز الأمر الآن<span class="meta"><span>٣:٣٠ م</span><span class="tick">${I.checks}</span></span></div>
        </div>
        <div class="tp-foot"><button class="btn" data-nav="#/chats">${t('useThis')}</button></div>
      </div>
    </div>`;
  }

  /* ---------------- render ---------------- */
  function routeInner() { paintNet();
    document.querySelectorAll('.sheet-wrap,.status-viewer,.photo-view').forEach((x) => x.remove());
    const ap = document.getElementById('app');
    if (ap) ap.classList.toggle('chat-open', (location.hash || '').indexOf('#/chat/') === 0);
    let h = location.hash || '#/auth';
    const app = $('#app');
    applyPrefs();
    const authed = !LIVE || !!(state && state.me && state.me.id) || !!(loadCachePeek());
    if (appLocked && prefs().lockHash) { try { callHide(); } catch (e) {} app.innerHTML=viewLock(); wireLock(); return; }
    if (LIVE && !authed && !h.startsWith('#/auth')) h = '#/auth';
    if (h.startsWith('#/info/')) {
      const iid = decodeURIComponent(h.slice(7));
      app.innerHTML = viewInfo(iid); wireInfo(iid);
    } else if (h.startsWith('#/chat/')) {
      const cid = decodeURIComponent(h.slice(7));
      const oldTxt = document.getElementById('txt');
      const keep = oldTxt && document.activeElement === oldTxt
        ? { v: oldTxt.value, s: oldTxt.selectionStart, e: oldTxt.selectionEnd } : null;
      if (window.__qRecording && window.__qRecChat && window.__qRecChat !== cid && window.__qCancelRec) window.__qCancelRec();
      app.innerHTML = viewChat(cid);
      wireChat(cid);
      if (keep) { const nt = document.getElementById('txt'); if (nt) { nt.value = keep.v; nt.focus({ preventScroll: true }); try { nt.setSelectionRange(keep.s, keep.e); } catch (e) {} nt.dispatchEvent(new Event('input')); } }
    } else if (h.startsWith('#/profile')) {
      app.innerHTML = viewProfile(); wireProfile();
    } else if (h.startsWith('#/language')) {
      app.innerHTML = viewLanguage(); wireLanguage();
    } else if (h.startsWith('#/lists')) { app.innerHTML=viewLists(); wireWaSettings();
    } else if (h.startsWith('#/broadcast')) { app.innerHTML=viewBroadcast(); wireWaSettings();
    } else if (h.startsWith('#/starred')) { app.innerHTML=viewStarred(); wireWaSettings();
    } else if (h.startsWith('#/linked')) { app.innerHTML=viewLinked(); wireWaSettings();
    } else if (h.startsWith('#/account')) { app.innerHTML=viewAccount(); wireWaSettings();
    } else if (h.startsWith('#/privacy')) { app.innerHTML=viewPrivacy(); wireSubSettings();
    } else if (h.startsWith('#/notifications')) { app.innerHTML=viewNotif(); wireSubSettings();
    } else if (h.startsWith('#/chatsettings')) { app.innerHTML=viewChatSet(); wireSubSettings();
    } else if (h.startsWith('#/storage')) { app.innerHTML=viewStorage(); wireSubSettings();
    } else if (h.startsWith('#/applock')) { app.innerHTML=viewAppLock(); wireSubSettings();
    } else if (h.startsWith('#/help')) { app.innerHTML=viewHelp(); wireSubSettings();
    } else if (h.startsWith('#/settings')) {
      app.innerHTML = viewSettings(); wireSettings();
    } else if (h.startsWith('#/calls')) {
      app.innerHTML = viewCalls(); wireCalls();
    } else if (h.startsWith('#/updates')) {
      app.innerHTML = viewUpdates(); wireUpdates();
    } else if (h.startsWith('#/contacts')) {
      app.innerHTML = viewContacts(); wireContacts();
    } else if (h.startsWith('#/theme')) {
      app.innerHTML = viewTheme(); wireTheme();
    } else if (h.startsWith('#/avatar')) {
      app.innerHTML = viewCrop(); wireCrop();
    } else if (h.startsWith('#/wall')) {
      app.innerHTML = viewWall(); wireWall();
    } else if (h.startsWith('#/chats')) {
      app.innerHTML = viewChats(); wireChats();
    } else if (h.startsWith('#/auth')) {
      app.innerHTML = viewAuth(); wireAuth();
    } else {
      location.hash = authed ? '#/chats' : '#/auth';
    }
  }
  let __routeHealed=false;
  const route = () => { try { routeInner(); } catch (e) {
    /* v117 self-heal: a corrupt cache/render error must never leave
       the app stuck on the boot screen. Drop the cached state (the
       login session is kept) and repaint from a clean slate. */
    if (__routeHealed) { try { document.getElementById('app').innerHTML = viewAuth(); wireAuth(); } catch (_) {} return; }
    __routeHealed = true;
    try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
    state = null; STATUSES = [];
    try { if (location.hash !== '#/auth') location.hash = '#/auth'; routeInner(); }
    catch (_) { try { document.getElementById('app').innerHTML = viewAuth(); wireAuth(); } catch (__) {} }
  } };
  const go = (h) => { location.hash = h; };

  const AUTH_SALT = 'qshilla-login-v1';
  const sha256hex = async (str) => {
    const buf = new TextEncoder().encode(str);
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  const passFor = (phone) => sha256hex(AUTH_SALT + ':' + phone);

  function wireAuth() {
    $('#authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const name = (f.get('name') || '').toString().trim();
      const phone = digits(f.get('phone'));
      draft = { name, phone: digits(f.get('phone')) };
      const btn = $('#authForm .btn');
      if (!LIVE) {
        const st = load();
        st.me.name = name || t('noName'); st.me.phone = phone; st.auth = true;
        persist(); applyTheme(savedTheme()); go('#/chats'); return;
      }
      if (!name) return toast(t('needName'));
      if (phone.length < 9) return toast(t('needPhone'));
      btn.disabled = true; btn.textContent = t('sending');
      const done = () => { btn.disabled = false; btn.textContent = t('login'); };
      let res = null;
      try {
        const canon = canonPhone(phone);
        const variants = Array.from(new Set([phone, canon, canon.replace(/^0/, ''), '20' + canon.replace(/^0/, '')]));
        for (const v of variants) {
          res = await sb.auth.signInWithPassword({ email: emailOf(v), password: await passFor(v) });
          if (!res.error) break;
          if (!/invalid/i.test(res.error.message || '')) break;
        }
        if (res && res.error && /invalid/i.test(res.error.message || '')) {
          const up = await sb.auth.signUp({ email: emailOf(canon), password: await passFor(canon), options: { data: { name, phone: canon } } });
          if (up.error && /already|registered|exists/i.test(up.error.message || '')) { done(); return toast(t('phoneTaken')); }
          if (up.error) { done(); const m = up.error.message || ''; return toast(/rate|limit/i.test(m) ? t('rateLimit') : t('signupError')); }
          res = (up.data && up.data.session) ? up : await sb.auth.signInWithPassword({ email: emailOf(canon), password: await passFor(canon) });
        }
      } catch (e) { done(); return toast(t('genericError')); }
      done();
      if (!res || res.error || !(res.data && res.data.session)) {
        const m = (res && res.error && res.error.message) || '';
        return toast(/rate|limit/i.test(m) ? t('rateLimit') : t('genericError'));
      }
      draft = { name: '', phone: '' };
      await refreshState(); subscribeRealtime(); knownIncoming = incomingIds(); applyTheme(savedTheme()); applyBubble(savedBubble()); applyWall(savedWall()); if (prefs().notifications) requestNotifPermission(); go('#/chats');
    });
  }

  async function refreshState() {
    const sesRes = await withTimeout(sb.auth.getSession(), 3000, null);
    const ses = sesRes && sesRes.data;
    const uid = ses && ses.session ? ses.session.user.id : null;
    if (!uid) { if (!state) state = null; return false; }
    const rows = await withTimeout(Promise.all([
      sb.from('profiles').select('id,name,phone,avatar_url'),
      sb.from('chats').select('id,kind,name,created_at'),
      sb.from('chat_members').select('chat_id,user_id'),
      sb.from('messages').select('id,chat_id,sender_id,kind,body,media_path,duration,created_at,reply_text,reply_name').order('created_at', { ascending: false }).limit(400)
    ]), 8000, null);
    /* A stalled/failed refresh must never blank a working app:
       keep the cached state and report failure instead. */
    if (!rows || rows.some((r) => !r || r.error)) return false;
    const [p, c, m, ms] = rows;
    const users = {};
    (p.data || []).forEach((u) => { users[u.id] = { id: u.id, name: u.name || t('noName'), phone:u.phone||'', avatar:u.avatar_url||'', g: gOf(u.id), on: false }; });
    const meP = (p.data || []).find((u) => u.id === uid) || { name: '' };
    const mine = new Set((m.data || []).filter((r) => r.user_id === uid).map((r) => r.chat_id));
    const byChat = {};
    (ms.data || []).slice().reverse().forEach((r) => { (byChat[r.chat_id] = byChat[r.chat_id] || []).push({
      id: r.id,
      from: r.sender_id ? (r.sender_id === uid ? 'me' : r.sender_id) : 'q',
      type: r.kind,
      text: r.body || '',
      cap: r.kind === 'image' ? (r.body || '') : '',
      src: r.media_path ? CFG.url + '/storage/v1/object/public/media/' + r.media_path : '',
      dur: r.duration || 0,
      ts: Date.parse(r.created_at),
      reply: r.reply_text ? { text: r.reply_text, name: r.reply_name || '' } : null,
      status: 'sent'
    }); });
    if (!users.q) users.q = { id: 'q', name: 'Q', g: 'g1', on: true };
    const chats = (c.data || []).filter((ch) => mine.has(ch.id)).map((ch) => {
      const others = (m.data || []).filter((r) => r.chat_id === ch.id && r.user_id !== uid).map((r) => r.user_id);
      return { id: ch.id, type: ch.kind, name: ch.name, members: others, g: ch.kind === 'group' ? 'g1' : gOf(others[0]), msgs: byChat[ch.id] || [], unread: 0 };
    });
    state = { me: { id: uid, name: meP.name || '', phone: (meP.phone || ''), avatar: meP.avatar_url || '' }, users, chats, auth: true };
    _prefsCache = null; _flagsCache = null; migrateWaLook(); applyTheme(savedTheme()); applyBubble(savedBubble()); applyWall(savedWall()); applyPrefs();
    ensureCallChannels();
    outbox().filter((item)=>!item.owner||item.owner===uid).forEach((item)=>{const c=state.chats.find((x)=>x.id===item.chatId);if(c&&!c.msgs.some((m)=>m.id===item.qid))c.msgs.push({id:item.qid,from:'me',type:item.msg.type,text:item.msg.text||'',cap:item.msg.cap||'',src:item.msg.dataUrl||'',dur:item.msg.dur||0,ts:item.ts,reply:item.msg.reply||null,status:'pending'})});
    saveCache(); paintNet();
    /* Statuses/receipts/reactions are decoration: load them in the
       background, never block opening the app on them. */
    Promise.all([loadStatuses(), loadReceipts(), loadReactions()])
      .then(() => { saveCache(); if (!window.__qRecording) route(); }).catch(() => {});
    /* Seeing incoming messages = delivered; the open chat = read. */
    const _open = (location.hash || '').match(/^#\/chat\/(.+)$/);
    markAllDelivered(_open ? decodeURIComponent(_open[1]) : null);
    return true;
  }


  /* ---------------- Offline cache + outbox ---------------- */
  const CACHE_KEY='qshilla.cache.v1', OUTBOX_KEY='qshilla.outbox.v1';
  const readJSON=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'')||d}catch(e){return d}};
  const writeJSON=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
  const outbox=()=>readJSON(OUTBOX_KEY,[]);
  const saveOutbox=(q)=>writeJSON(OUTBOX_KEY,q);
  function saveCache(){ if(!state) return; try{ const slim=JSON.parse(JSON.stringify(state,(k,v)=>k==='src'&&typeof v==='string'&&v.startsWith('data:')&&v.length>200000?'':v)); writeJSON(CACHE_KEY,{state:slim,statuses:STATUSES,savedAt:Date.now()}); }catch(e){} }
  const loadCachePeek=()=>{try{const c=readJSON(CACHE_KEY,null);return !!(c&&c.state&&c.state.me&&c.state.me.id);}catch(e){return false}};
  function loadCache(){ try{ const c=readJSON(CACHE_KEY,null); if(c&&c.state&&c.state.me&&c.state.me.id){
      const st=c.state; st.users=(st.users&&typeof st.users==='object')?st.users:{};
      st.chats=Array.isArray(st.chats)?st.chats.filter((x)=>x&&x.id).map((x)=>{x.members=Array.isArray(x.members)?x.members:[];x.msgs=Array.isArray(x.msgs)?x.msgs.filter((m)=>m&&typeof m==='object'):[];return x}):[];
      state=st;
      STATUSES=Array.isArray(c.statuses)?c.statuses.filter((d)=>d&&d.uid).map((d)=>({uid:d.uid,name:d.name||'',items:Array.isArray(d.items)?d.items.filter((i)=>i&&i.ts):[]})):[];
      return true; } }catch(e){ try{localStorage.removeItem(CACHE_KEY)}catch(_){} }
    return false; }
  function paintNet(){
    let el=document.getElementById('netBar');
    if(!el){el=document.createElement('div');el.id='netBar';document.body.appendChild(el)}
    const q=outbox().length, off=!navigator.onLine;
    el.className='net-bar'+(off||q?' on':'')+(off?' off':' sending');
    el.textContent=off?('● '+t('offline')+(q?' · '+q+' '+t('queued'):'')):(q?('● '+t('sendingQueued')+' '+q):'');
  }
  async function queueMessage(chatId,msg){
    const q=outbox(); const qid='q'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
    const item={qid,chatId,ts:Date.now(),owner:(state&&state.me&&state.me.id)||'',msg:{type:msg.type,text:msg.text||'',cap:msg.cap||'',dataUrl:msg.dataUrl||'',reply:msg.reply||null,dur:msg.dur||0,mime:msg.mime||''}};
    if(msg.type==='voice'&&msg.blob){item.msg.dataUrl=await new Promise((res)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>res('');r.readAsDataURL(msg.blob)})}
    q.push(item);saveOutbox(q);
    const c=state&&state.chats.find((x)=>x.id===chatId);
    if(c)c.msgs.push({id:qid,from:'me',type:msg.type,text:msg.text||'',cap:msg.cap||'',src:msg.dataUrl||item.msg.dataUrl||'',dur:msg.dur||0,ts:item.ts,reply:msg.reply||null,status:'pending'});
    saveCache();paintNet();toast(t('offlineQueued'));route();
  }
  let flushing=false;
  async function flushOutbox(){
    if(flushing||!navigator.onLine||!LIVE)return; flushing=true;paintNet();
    try{
      let q=outbox().filter((item)=>!item.owner||(state&&state.me&&item.owner===state.me.id));
      while(q.length&&navigator.onLine){
        const item=q[0]; const ok=await liveSend(item.chatId,Object.assign({},item.msg,{_queued:true}),true);
        if(!ok)break;
        q=outbox().filter((x)=>x.qid!==item.qid);saveOutbox(q);paintNet();
      }
      if(!outbox().length){try{await refreshState()}catch(e){} route()}
    }finally{flushing=false;paintNet()}
  }
  window.addEventListener('offline',paintNet);
  window.addEventListener('online',()=>{paintNet();toast(t('backOnline'));flushOutbox()});

  async function liveSend(chatId, msg, fromQueue) {
    if (!navigator.onLine && !fromQueue) { await queueMessage(chatId,msg); return false; }
    let uid;
    try { const { data: ses } = await sb.auth.getSession(); uid = ses.session.user.id; }
    catch(e){ if(!fromQueue) await queueMessage(chatId,msg); return false; }
    const row = { chat_id: chatId, sender_id: uid, kind: msg.type, body: msg.text || msg.cap || null, duration: msg.dur || null };
    if (msg.reply) { row.reply_text = msg.reply.text || ''; row.reply_name = msg.reply.name || ''; }
    if ((msg.type === 'image' || msg.type === 'file') && msg.dataUrl) {
      try {
        const blob = await (await fetch(msg.dataUrl)).blob();
        const ext = msg.type === 'image' ? 'jpg' : ((msg.text || '').split('.').pop() || 'bin').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'bin';
        const path = chatId + '/' + Date.now() + '.' + ext;
        const up = await sb.storage.from('media').upload(path, blob, { contentType: msg.type === 'image' ? 'image/jpeg' : (msg.mime || 'application/octet-stream') });
        if (up.error) throw up.error;
        row.media_path = path;
      } catch (e) { if (!fromQueue) await queueMessage(chatId, msg); return false; }
    }
    if (msg.type === 'voice' && (msg.blob || msg.dataUrl)) { if(!msg.blob) msg.blob=await (await fetch(msg.dataUrl)).blob();
      const ext = (msg.mime || '').indexOf('mp4') > -1 ? 'mp4' : 'webm';
      const path = chatId + '/' + Date.now() + '.' + ext;
      const up = await sb.storage.from('media').upload(path, msg.blob, { contentType: msg.mime || 'audio/webm' });
      if (up.error) { if(!fromQueue) await queueMessage(chatId,msg); return false; }
      row.media_path = path;
    }
    const ins = await sb.from('messages').insert(row).select().single();
    if (ins.error) { if(!fromQueue) await queueMessage(chatId,msg); return false; }
    if(!fromQueue){await refreshState(); route();}
    if (/^(@Q|يا Q|يا كيو)/i.test(msg.text || '')) askAssistant(chatId);
    return true;
  }

  async function askAssistant(chatId) {
    const ch = state.chats.find((c) => c.id === chatId);
    const last = (ch ? ch.msgs : []).slice(-12).map((m) => ({
      role: m.from === 'q' ? 'assistant' : 'user',
      content: (state.users[m.from] ? state.users[m.from].name + ': ' : '') + (m.text || '')
    }));
    try {
      const r = await fetch(CFG.ai, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, messages: last }) });
      if (!r.ok) throw new Error('ai');
      await refreshState(); route();
    } catch (e) { toast(t('assistantDown')); }
  }

  function wireTheme() {
    $$('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      setTheme(b.dataset.pick);
      route();
      toast(t('colorSaved'));
    }));
    $$('[data-appearance]').forEach((b) => b.addEventListener('click', () => {
      setPref('appearance', b.dataset.appearance);
      route();
      toast(t('saved'));
    }));
    $$('[data-bub]').forEach((b) => b.addEventListener('click', () => {
      setBubble(b.dataset.bub);
      route();
      toast(t('colorSaved'));
    }));
    const gw = $('#goWallTheme'); if (gw) gw.addEventListener('click', () => openWall());
    $$('[data-nav]').forEach((b) => b.addEventListener('click', () => go(b.dataset.nav)));
  }

  /* ---------------- خلفية المحادثة ---------------- */
  function viewWall() {
    const cur = wallDraft || savedWall();
    const ph = wallPhoto();
    return `
    <div class="conv-head">
      <button class="ico-btn" data-nav="${wallReturn}" aria-label="${t('back')}">${I.back}</button>
      <div class="who"><p class="nm">${t('wallTitle')}</p><p class="st">${t('wallSub')}</p></div>
    </div>
    <div class="theme-wrap">
      <p class="hint">${t('wallBody')}</p>
      <div class="wall-grid">
        ${WALLS.map((w) => `
          <button class="wall-card ${w.id === cur ? 'on' : ''}" data-wall="${w.id}" aria-pressed="${w.id === cur}">
            <span class="wall-sw w-${w.id}"${w.id === 'photo' && ph ? ` style="background-image:url(${JSON.stringify(ph)})"` : ''}></span>
            <span class="tn">${t(w.key)}</span>
            ${w.id === cur ? `<span class="chk">${I.check}</span>` : ''}
          </button>`).join('')}
      </div>
      <div class="wall-prev" data-w="${cur}"${cur === 'photo' && ph ? ` style="background-image:url(${JSON.stringify(ph)})"` : ''}>
        <span class="wp-b in">${t('quickPreview')}</span>
        <span class="wp-b out">${t('wallPreviewMsg')}</span>
      </div>
      <label class="btn wall-file">${ph ? t('changePhoto') : t('pickPhoto')}<input type="file" accept="image/*" id="wallFile" hidden></label>
      ${ph ? `<button class="btn ghost" id="wallRemove" style="margin-top:10px">${t('removePhoto')}</button>` : ''}
      <button class="btn ghost" id="wallSave" style="margin-top:10px">${t('save')}</button>
    </div>`;
  }

  function wireWall() {
    $$('[data-wall]').forEach((b) => b.addEventListener('click', () => {
      wallDraft = b.dataset.wall;
      if (wallDraft === 'photo' && !wallPhoto()) { const f = $('#wallFile'); if (f) f.click(); return; }
      saveWall(wallDraft); /* applies and persists at once, like WhatsApp */
      route();
    }));
    const f = $('#wallFile');
    if (f) f.addEventListener('change', async () => {
      const file = f.files && f.files[0];
      if (!file) return;
      try {
        const data = await wallPhotoData(file);
        localStorage.setItem(wallPhotoKey(), data);
        wallDraft = 'photo';
        saveWall('photo'); /* no second Save tap: the photo is the wallpaper now */
        route();
        toast(t('photoReady'));
      } catch (e) { toast(t('photoTooBig')); }
      f.value = '';
    });
    const rm = $('#wallRemove');
    if (rm) rm.addEventListener('click', () => {
      try { localStorage.removeItem(wallPhotoKey()); } catch (e) {}
      wallDraft = 'wa'; saveWall('wa'); route(); toast(t('photoRemoved'));
    });
    const sv = $('#wallSave');
    if (sv) sv.addEventListener('click', () => {
      saveWall(wallDraft || savedWall());
      toast(t('wallSaved'));
      go(wallReturn);
    });
    $$('[data-nav]').forEach((b) => b.addEventListener('click', () => go(b.dataset.nav)));
  }

  function wireChats() {
    const tb = $('#btnTheme');
    if (tb) tb.addEventListener('click', () => go('#/theme'));
    const mb = $('#btnMore');
    if (mb) mb.addEventListener('click', menuSheet);
    $$('[data-nav]').forEach((b) => b.addEventListener('click', () => go(b.dataset.nav)));
    $$('[data-open]').forEach((n) => n.addEventListener('click', () => go('#/chat/' + n.dataset.open)));
    let lpRow = null, lpX = 0, lpY = 0;
    $$('#chats .chat-item').forEach((n) => {
      n.addEventListener('pointerdown', (e) => { lpX = e.clientX; lpY = e.clientY; lpRow = setTimeout(() => { lpRow = null; chatRowSheet(n.dataset.cid); }, 450); });
      n.addEventListener('pointermove', (e) => { if (lpRow && Math.hypot(e.clientX - lpX, e.clientY - lpY) > 10) { clearTimeout(lpRow); lpRow = null; } });
      ['pointerup', 'pointercancel'].forEach((ev) =>
        n.addEventListener(ev, () => { if (lpRow) { clearTimeout(lpRow); lpRow = null; } }));
      n.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => go('#/' + b.dataset.tab)));
    const fab = $('#fabNew'); if (fab) fab.addEventListener('click', newChatSheet);
    wireStatusStrip();
    let curFilter = 'all';
    const q = $('#q');
    const applyList = () => {
      const v = normAr(q ? q.value : '');
      $$('#chats .chat-item').forEach((n) => {
        const c = chatOf(n.dataset.open);
        const fOk = curFilter === 'all' || (curFilter === 'unread' && n.dataset.unread === '1') || (curFilter === 'group' && n.dataset.type === 'group');
        const sOk = !v || (c && (normAr(titleOf(c) || '').includes(v) || normAr(preview(lastOf(c)) || '').includes(v) || visibleMsgs(c).some((m) => normAr(m.text || m.cap || '').includes(v))));
        n.style.display = fOk && sOk ? '' : 'none';
      });
    };
    $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      $$('[data-filter]').forEach((x) => x.classList.toggle('on', x === b));
      curFilter = b.dataset.filter; applyList();
    }));
    if (q) q.addEventListener('input', applyList);
  }

  function newChatSheet() {
    const s = load();
    const ids = Object.keys(s.users || {}).filter((id) => id !== 'q' && id !== (s.me && s.me.id));
    document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
    const app = $('#app');
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML = `<div class="sheet">
      <div class="grab"></div>
      <h3>${t('newChat')}</h3>
      <div class="modes">
        <button class="mode on" data-mode="dm">${t('oneToOne')}</button>
        <button class="mode" data-mode="group">${t('newGroup')}</button>
        <button class="mode" data-mode="add">${t('addFriend')}</button>
      </div>
      <p class="hint" id="sheetHint">${t('pickHint')}</p>
      <div id="addBox" hidden>
        <input type="text" id="addNum" dir="ltr" inputmode="tel" placeholder="${t('numberPlaceholder')}">
        <button class="btn" id="addGo">${t('openOrInvite')}</button>
      </div>
      <div id="pickList">
      ${ids.map((id) => `<div class="pick" data-uid="${id}">
        <div class="avatar sm ${s.users[id].g}"><span>${esc(personName(s.users[id]).charAt(0))}</span></div>
        <span class="nm">${esc(personName(s.users[id]))}</span><span class="chk">${I.check}</span></div>`).join('')}
      <input type="text" id="gname" placeholder="${t('groupName')}" hidden>
      </div>
      <button class="btn" id="goNew">${t('startChat')}</button>
    </div>`;
    app.appendChild(wrap);
    const picked = new Set();
    let mode = 'dm';
    const setMode = (m) => {
      mode = m;
      $$('.mode', wrap).forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
      $('#pickList', wrap).hidden = m === 'add';
      $('#addBox', wrap).hidden = m !== 'add';
      $('#gname', wrap).hidden = m !== 'group' || picked.size < 2;
      $('#goNew', wrap).hidden = m === 'add';
      $('#sheetHint', wrap).textContent = m === 'group' ? t('pickHintGroup') : (m === 'add' ? t('addFriendHint') : t('pickHint'));
    };
    $$('.mode', wrap).forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
    const addGo = $('#addGo', wrap);
    if (addGo) addGo.addEventListener('click', async () => {
      const num = digits($('#addNum', wrap).value);
      if (num.length < 9) return toast(t('needPhone'));
      if (!LIVE || !sb) return toast(t('genericError'));
      if (canonPhone(num) === canonPhone((load().me || {}).phone || '')) return toast(t('you'));
      addGo.disabled = true;
      const vars = phoneVariants(normPhone(num));
      const r = await sb.from('profiles').select('id,name,phone').in('phone', vars);
      addGo.disabled = false;
      if (r.error) return toast(t('genericError'));
      const hit = (r.data || []).find((x) => x.id !== (state && state.me && state.me.id));
      if (hit) {
        const dm = await sb.rpc('dm_with', { p_other: hit.id });
        if (dm.error) return toast(t('chatNotCreated'));
        wrap.remove();
        await refreshState(); go('#/chat/' + dm.data);
        return;
      }
      const text = INVITE_TEXT;
      if (window.QContacts && window.QContacts.share) window.QContacts.share(text);
      else if (navigator.share) navigator.share({ text });
      else { navigator.clipboard.writeText(text); toast(t('linkCopied')); }
      toast(t('notRegistered'));
    });
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) wrap.remove();
      const p = e.target.closest('.pick');
      if (p) {
        const id = p.dataset.uid;
        if (picked.has(id)) { picked.delete(id); p.classList.remove('on'); }
        else {
          if (mode === 'dm' && picked.size >= 1) { picked.clear(); $$('.pick.on', wrap).forEach((x) => x.classList.remove('on')); }
          picked.add(id); p.classList.add('on');
        }
        $('#gname', wrap).hidden = mode !== 'group' || picked.size < 2;
      }
    });
    $('#goNew', wrap).addEventListener('click', () => {
      if (!picked.size) return toast(t('pickSomeone'));
      if (mode === 'group' && picked.size < 2) return toast(t('groupNeedTwo'));
      const arr = Array.from(picked);
      const group = mode === 'group';
      const name = group ? ($('#gname', wrap).value.trim() || t('groupDefault')) : null;
      const goBtn = $('#goNew', wrap); goBtn.disabled = true;
      if (LIVE) {
        const p = group ? { p_kind: 'group', p_name: name, p_members: arr } : { p_other: arr[0] };
        sb.rpc(group ? 'create_chat' : 'dm_with', p).then(async (r) => {
          goBtn.disabled = false;
          if (r.error) return toast(t('chatNotCreated'));
          wrap.remove();
          await refreshState(); go('#/chat/' + r.data);
        });
        return;
      }
      const c = { id: 'c' + Date.now(), type: group ? 'group' : 'dm', name, members: arr, g: group ? 'g1' : s.users[arr[0]].g, msgs: [], unread: 0 };
      s.chats.push(c); persist(); wrap.remove(); go('#/chat/' + c.id);
    });
  }

  function wireChat(id) {
    const bb = $('#btnBackChat');
    if (bb) bb.addEventListener('click', (e) => { e.preventDefault(); go('#/chats'); });
    $$('.conv-head [data-nav]').forEach((b) => { if (b !== bb) b.addEventListener('click', () => go(b.dataset.nav)); });
    const ca = $('#btnCallAudio');
    if (ca) ca.addEventListener('click', () => callStart(id, 'audio'));
    const cv = $('#btnCallVideo');
    if (cv) cv.addEventListener('click', () => callStart(id, 'video'));
    $$('.js-call-audio').forEach((b) => b.addEventListener('click', () => callStart(id, 'audio')));
    $$('.js-call-video').forEach((b) => b.addEventListener('click', () => callStart(id, 'video')));
    const doChatSearch = () => {
      document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
      const wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
      wrap.innerHTML = `<div class="sheet"><div class="grab"></div><h3>${t('searchInChat')}</h3>
        <div class="search"><input id="chatSearchInput" placeholder="${t('searchInChat')}"></div>
        <p class="hint" id="chatSearchCount"></p>
        <button type="button" class="btn" id="chatSearchNext">${t('search')}</button></div>`;
      document.body.appendChild(wrap);
      let hits = [], idx = -1;
      const input = wrap.querySelector('#chatSearchInput');
      const count = wrap.querySelector('#chatSearchCount');
      const run = () => {
        const q = normAr(input.value);
        hits = q ? $$('#msgs .bubble').filter((b) => normAr(b.textContent).includes(q)) : [];
        idx = hits.length ? 0 : -1;
        count.textContent = hits.length ? (idx + 1) + ' / ' + hits.length : (q ? t('noSearchResults') : '');
        if (hits.length) { hits[0].scrollIntoView({ behavior: 'smooth', block: 'center' }); hits[0].classList.add('search-hit'); setTimeout(() => hits[0].classList.remove('search-hit'), 1800); }
      };
      input.addEventListener('input', run);
      wrap.querySelector('#chatSearchNext').addEventListener('click', () => {
        if (!hits.length) return run();
        idx = (idx + 1) % hits.length;
        count.textContent = (idx + 1) + ' / ' + hits.length;
        hits[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
        hits[idx].classList.add('search-hit'); setTimeout(() => hits[idx].classList.remove('search-hit'), 1800);
      });
      wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
      setTimeout(() => input.focus(), 50);
    };
    const chatMenu = () => {
      document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
      const wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
      const muted = flagOf(id, 'mute');
      wrap.innerHTML = `<div class="sheet"><div class="grab"></div>
        <button type="button" class="menu-row" data-cm="search">${I.search}<span>${t('searchInChat')}</span></button>
        <button type="button" class="menu-row" data-cm="mute">${I_MUTE}<span>${muted ? t('unmute') : t('mute')}</span></button>
        <button type="button" class="menu-row" data-cm="wall">${I.img}<span>${t('wallpaper')}</span></button>
        <button type="button" class="menu-row" data-cm="archive">${I.archive}<span>${t('archive')}</span></button>
        <button type="button" class="menu-row" data-cm="clear">${I.trash}<span>${t('clearChat')}</span></button>
        <button type="button" class="menu-row danger" data-cm="delete">${I.x}<span>${t('deleteChat')}</span></button></div>`;
      document.body.appendChild(wrap);
      wrap.addEventListener('click', (e) => {
        if (e.target === wrap) { wrap.remove(); return; }
        const b = e.target.closest('[data-cm]'); if (!b) return;
        wrap.remove();
        if (b.dataset.cm === 'search') doChatSearch();
        else if (b.dataset.cm === 'mute') { setFlag(id, 'mute', !muted); toast(muted ? t('unmuted') : t('muted')); }
        else if (b.dataset.cm === 'wall') openWall();
        else if (b.dataset.cm === 'clear') { setFlagVal(id, 'clearedAt', Date.now()); toast(t('chatCleared')); route(); }
        else if (b.dataset.cm === 'delete') { setFlagVal(id, 'clearedAt', Date.now()); setFlag(id, 'archive', true); toast(t('chatDeleted')); go('#/chats'); }
        else { setFlag(id, 'archive', true); toast(t('archived')); go('#/chats'); }
      });
    };
    const bs = document.getElementById('btnChatSearch'); if (bs) bs.addEventListener('click', doChatSearch);
    const bst = document.getElementById('btnChatSearchTop'); if (bst) bst.addEventListener('click', chatMenu);
    const bci = document.getElementById('btnChatInfo'); if (bci) bci.addEventListener('click', () => go('#/info/' + id));
    if (pendingChatSearch === id) { pendingChatSearch = ''; setTimeout(doChatSearch, 60); }
    if (LIVE && chatOf(id) && chatOf(id).type === 'dm') callChannel(id);
    const box = $('#msgs');
    if (!box) return;
    paintReply();
    box.addEventListener('click', (e) => {
      const im = e.target.closest('.bubble.img img');
      if (im && im.src) viewPhoto(im.src);
    });
    const rbX = $('#rbX');
    if (rbX) rbX.addEventListener('click', () => { replyTo = null; paintReply(); });
    let lpTimer = null, lpX = 0, lpY = 0;
    box.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-mid]');
      if (!b) return;
      lpX = e.clientX; lpY = e.clientY;
      lpTimer = setTimeout(() => { lpTimer = null; msgSheet(b.dataset.mid); }, 450);
    });
    box.addEventListener('pointermove', (e) => { if (lpTimer && Math.hypot(e.clientX - lpX, e.clientY - lpY) > 10) { clearTimeout(lpTimer); lpTimer = null; } });
    ['pointerup', 'pointercancel', 'scroll'].forEach((ev) =>
      box.addEventListener(ev, () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } }));
    box.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-mid]')) e.preventDefault(); });
    box.scrollTop = box.scrollHeight;
    const headEl = $('.conv-head');
    const syncHead = () => { if (headEl) headEl.classList.toggle('scrolled', box.scrollTop > 4); };
    box.addEventListener('scroll', syncHead, { passive: true });
    syncHead();
    const s = load();
    const c = chatOf(id);
    if (c) { c.unread = 0; markRead(id); markReceipt(id, !document.hidden); } persist();

    const send = (msg) => {
      if (replyTo && replyTo.chatId === id) { msg.reply = { text: replyTo.text, name: replyTo.name }; replyTo = null; paintReply(); }
      if (LIVE) { liveSend(id, msg); return; }
      msg.id = 'm' + Date.now(); msg.ts = Date.now();
      if (msg.from === 'me') msg.status = 'delivered';
      c.msgs.push(msg); persist();
      route(); // re-render
    };

    const txt = $('#txt'), btnSend = $('#btnSend'), btnMic = $('#btnMic');
    const growTxt = () => { if (!txt) return; txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 118) + 'px'; };
    const btnCamEl = $('#btnCam');
    const syncSend = () => {
      const has = txt.value.trim().length > 0;
      if (btnSend) btnSend.hidden = !has;
      if (btnMic) btnMic.hidden = has;
      if (btnCamEl) btnCamEl.hidden = has;
    };
    const txtWrap = $('#txtWrap');
    if (txtWrap) txtWrap.addEventListener('click', () => { if (document.activeElement !== txt) txt.focus(); });
    txt.addEventListener('focus', () => { setTimeout(() => { const b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; }, 320); });
    const draftKey = 'qshilla.draft.' + id;
    try { const dv = localStorage.getItem(draftKey); if (dv) txt.value = dv; } catch (e) {}
    txt.addEventListener('input', () => { syncSend(); growTxt(); if (txt.value) notifyTyping(id); try { txt.value ? localStorage.setItem(draftKey, txt.value) : localStorage.removeItem(draftKey); } catch (e) {} });
    syncSend(); growTxt();
    const doSend = () => {
      sendPresence(''); lastTypingChat = '';
      const v = txt.value.trim();
      if (!v) return;
      txt.value = ''; try { localStorage.removeItem(draftKey); } catch (e) {}
      syncSend();
      send({ from: 'me', type: 'text', text: v });
    };
    txt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && prefs().enterSend) { e.preventDefault(); doSend(); }
    });
    if (btnSend) btnSend.addEventListener('click', doSend);
    const btnEmoji = $('#btnEmoji'), emojiPanel = $('#emojiPanel');
    if (btnEmoji && emojiPanel) btnEmoji.addEventListener('click', () => { emojiPanel.hidden = !emojiPanel.hidden; });
    $$('[data-emoji]').forEach((b) => b.addEventListener('click', () => {
      const st = txt.selectionStart || txt.value.length;
      txt.value = txt.value.slice(0, st) + b.dataset.emoji + txt.value.slice(txt.selectionEnd || st);
      txt.focus(); try { txt.setSelectionRange(st + b.dataset.emoji.length, st + b.dataset.emoji.length); } catch (e) {}
      txt.dispatchEvent(new Event('input'));
    }));

    const pickImage = (input) => { if (!input) return; input.value = ''; input.click(); };
    const readDataUrl = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    const wireFile = (input) => { if (!input) return; input.addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 12 * 1024 * 1024) return toast(t('tooBig'));
      try { const dataUrl = await shrinkImage(f, 1280, 0.82); send({ from: 'me', type: 'image', src: dataUrl, dataUrl, cap: '' }); }
      catch (err) { toast(t('msgFailed')); }
    }); };
    wireFile($('#file'));
    wireFile($('#fileCam'));
    const fileAny = $('#fileAny');
    if (fileAny) fileAny.addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 12 * 1024 * 1024) return toast(t('tooBig'));
      try { const dataUrl = await readDataUrl(f); send({ from: 'me', type: 'file', text: f.name, src: dataUrl, dataUrl, mime: f.type || 'application/octet-stream' }); }
      catch (err) { toast(t('msgFailed')); }
    });

    const attachSheet = () => {
      document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
      const wrap = document.createElement('div');
      wrap.className = 'sheet-wrap';
      wrap.innerHTML = `<div class="sheet attach-sheet">
        <div class="grab"></div>
        <h3>${t('attachTitle')}</h3>
        <button class="att-row" data-att="gallery"><span class="att-ic">${I.img}</span><span>${t('attGallery')}</span></button>
        <button class="att-row" data-att="camera"><span class="att-ic">${I.camera}</span><span>${t('attCamera')}</span></button>
        <button class="att-row" data-att="file"><span class="att-ic">${I.file}</span><span>${t('attFile')}</span></button>
        <button class="att-row" data-att="location"><span class="att-ic">${I.pin}</span><span>${t('attLocation')}</span></button>
      </div>`;
      document.body.appendChild(wrap);
      wrap.addEventListener('click', (ev) => { if (ev.target === wrap) wrap.remove(); });
      $$('[data-att]', wrap).forEach((b) => b.addEventListener('click', () => {
        const kind = b.dataset.att;
        wrap.remove();
        if (kind === 'gallery') return pickImage($('#file'));
        if (kind === 'camera') return pickImage($('#fileCam'));
        if (kind === 'file') return pickImage($('#fileAny'));
        if (kind === 'location') {
          if (!navigator.geolocation) { toast(t('noLocation')); return; }
          navigator.geolocation.getCurrentPosition((pos) => {
            const { latitude, longitude } = pos.coords;
            const link = 'https://maps.google.com/?q=' + latitude.toFixed(5) + ',' + longitude.toFixed(5);
            send({ from: 'me', type: 'text', text: t('myLocation') + ' ' + link });
          }, () => toast(t('noLocation')), { timeout: 8000 });
        }
      }));
    };
    const bi = $('#btnImg'); if (bi) bi.addEventListener('click', attachSheet);
    const bc=$('#btnCam'); if(bc) bc.addEventListener('click',()=>pickImage($('#fileCam')));
    let rec = null, recTimer = null, recStart = 0, recElapsed = 0, chunks = [], recStream = null, recMimeType = '', recPending = false, recSettled = true;
    const recBar = () => document.getElementById('recBar');
    const stopTracks = () => { if (recStream) { recStream.getTracks().forEach((t) => t.stop()); recStream = null; } };
    const recSecs = () => Math.round((recElapsed + (rec && rec.state === 'recording' ? Date.now() - recStart : 0)) / 1000);
    const paintRec = () => {
      const bar = recBar(); if (!bar) return;
      const active = !!(rec || recPending);
      bar.hidden = !active;
      const appEl = document.getElementById('app'); if (appEl) appEl.classList.toggle('recording', active);
      if (!active) return;
      const d = recSecs();
      const clock = bar.querySelector('.rclock');
      if (clock) clock.textContent = Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0');
      bar.querySelectorAll('.rwave i').forEach((b, i) => { b.style.height = (5 + Math.round(Math.abs(Math.sin(Date.now() / 240 + i * 1.7)) * 15)) + 'px'; });
      const tx = bar.querySelector('.rtext');
      if (tx) tx.textContent = rec && rec.state === 'paused' ? '' : t('recording');
    };
    const cleanupRec = () => {
      clearInterval(recTimer); recTimer = null; stopTracks();
      rec = null; recPending = false; recElapsed = 0; chunks = [];
      window.__qRecording = false; window.__qRecChat = null;
      paintRec();
    };
    const settleRec = (cancelled) => {
      if (recSettled) return; recSettled = true;
      const dur = recSecs(); const mime = recMimeType; const parts = chunks.slice();
      cleanupRec();
      if (cancelled || !parts.length || dur < 1) return;
      const blob = new Blob(parts, { type: mime || 'audio/webm' });
      if (blob.size > 12 * 1024 * 1024) { toast(t('tooBig')); return; }
      send({ from: 'me', type: 'voice', dur, blob, mime: blob.type });
    };
    const stopRec = (cancelled) => {
      if (recPending && !rec) { recPending = false; window.__qRecording = false; paintRec(); return; }
      if (!rec) { cleanupRec(); return; }
      /* Safety: if onstop never fires in the WebView, force-settle so the
         bar can never stay stuck and block the composer again. */
      setTimeout(() => settleRec(cancelled), 1200);
      try { if (rec.state !== 'inactive') rec.stop(); else settleRec(cancelled); }
      catch (e) { settleRec(cancelled); }
      rec.onstop = () => settleRec(cancelled);
    };
    window.__qCancelRec = () => stopRec(true);
    const startRec = async () => {
      if (rec || recPending) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast(t('noMic')); return; }
      recPending = true; recSettled = false; recElapsed = 0; chunks = [];
      window.__qRecording = true; window.__qRecChat = id; paintRec();
      try { recStream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { cleanupRec(); recSettled = true; toast(t('micDenied')); return; }
      if (!recPending) { stopTracks(); return; } /* cancelled while asking permission */
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].filter((m) => MediaRecorder.isTypeSupported(m))[0] || '';
      try { rec = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined); }
      catch (e) { cleanupRec(); recSettled = true; toast(t('noMic')); return; }
      recMimeType = rec.mimeType || mime || 'audio/webm';
      rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
      rec.onerror = () => settleRec(true);
      recPending = false; recStart = Date.now();
      try { rec.start(250); } catch (e) { settleRec(true); return; }
      paintRec();
      recTimer = setInterval(() => { paintRec(); if (recSecs() >= 120) stopRec(false); }, 250);
    };
    const mic = $('#btnMic');
    if (mic) mic.addEventListener('click', startRec);
    const rSend = document.getElementById('recSend');
    const rCancel = document.getElementById('recCancel');
    const rPause = document.getElementById('recPause');
    if (rSend) rSend.addEventListener('click', () => stopRec(false));
    if (rCancel) rCancel.addEventListener('click', () => stopRec(true));
    if (rPause) rPause.addEventListener('click', () => {
      if (!rec) return;
      try {
        if (rec.state === 'recording') { recElapsed += Date.now() - recStart; rec.pause(); rPause.innerHTML = I.mic; }
        else if (rec.state === 'paused') { recStart = Date.now(); rec.resume(); rPause.innerHTML = I.pause; }
      } catch (e) {}
      paintRec();
    });

    $$('[data-vp]').forEach((vp) => {
      const audio = vp.querySelector('audio');
      const btn = vp.querySelector('[data-vp-toggle]');
      const bar = vp.querySelector('[data-vp-bar]');
      const time = vp.querySelector('[data-vp-time]');
      const rateBtn = vp.querySelector('[data-vp-rate]');
      let rate = Number(prefs().voiceRate) || 1;
      const paintRate = () => { audio.playbackRate = rate; if (rateBtn) rateBtn.textContent = arDigits(String(rate).replace('.5', '.٥')) + '×'; };
      if (rateBtn) rateBtn.addEventListener('click', (e) => { e.stopPropagation(); rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; setPref('voiceRate', rate); paintRate(); });
      paintRate();
      const total = () => (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0);
      const fmt = (sec) => arDigits(Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0'));
      const paint = () => {
        const d = total();
        const p = d ? Math.min(1, audio.currentTime / d) : 0;
        if (bar) bar.style.width = (p * 100) + '%';
        vp.classList.toggle('playing', !audio.paused);
        if (time) time.textContent = fmt(audio.paused && audio.currentTime === 0 ? (d || 0) : audio.currentTime);
        if (bar && vp.querySelector('.vp-wave')) {
          const bars = vp.querySelectorAll('.vp-wave i');
          const upto = Math.round(bars.length * p);
          bars.forEach((b, i) => b.classList.toggle('on', i < upto));
        }
      };
      audio.addEventListener('loadedmetadata', paint);
      audio.addEventListener('timeupdate', paint);
      audio.addEventListener('ended', () => { btn.innerHTML = I.play; paint(); });
      audio.addEventListener('error', () => { btn.innerHTML = I.play; });
      btn.addEventListener('click', async () => {
        $$('[data-vp]').forEach((o) => { const oa = o.querySelector('audio'); if (oa && oa !== audio && !oa.paused) { oa.pause(); const ob = o.querySelector('[data-vp-toggle]'); if (ob) ob.innerHTML = I.play; o.classList.remove('playing'); } });
        if (audio.paused) {
          try { await audio.play(); btn.innerHTML = I.pause; } catch (e) { toast(t('playFailed')); }
        } else {
          audio.pause();
          btn.innerHTML = I.play;
        }
        paint();
      });
      paint();
    });
    $$('.play').forEach((p) => p.addEventListener('click', () => {
      const playing = p.dataset.on === '1';
      $$('.play').forEach((o) => { o.dataset.on = '0'; o.innerHTML = I.play; });
      if (!playing) { p.dataset.on = '1'; p.innerHTML = I.pause; }
    }));
  }

  let refreshTimer = null;
  let knownIncoming = null;
  const incomingIds = () => { const set = new Set(); (state && state.chats || []).forEach((c) => (c.msgs || []).forEach((m) => { if (m.from !== 'me') set.add(m.id); })); return set; };
  const scheduleRefresh = () => {
    if (refreshTimer) return;
    refreshTimer = setTimeout(async () => {
      refreshTimer = null;
      if (!knownIncoming) knownIncoming = incomingIds();
      const before = knownIncoming;
      await refreshState();
      const fresh = [];
      (state && state.chats || []).forEach((c) => (c.msgs || []).forEach((m) => { if (m.from !== 'me' && !before.has(m.id)) fresh.push({ c, m }); }));
      knownIncoming = incomingIds();
      if (fresh.length) {
        const p = prefs();
        const { c, m } = fresh[fresh.length - 1];
        const isGroup = c.type === 'group';
        const openHere = (location.hash || '') === '#/chat/' + c.id && !document.hidden;
        if (p.notifications && (!isGroup || p.groupNotifications) && !flagOf(c.id, 'mute') && !openHere) {
          if (p.vibration && navigator.vibrate && !nativeNotify()) { try { navigator.vibrate(120); } catch (e) {} }
          notifyUser(titleOf(c), p.notifPreview ? preview(m) : 'Q Shilla', c.id);
        }
      }
      const h = location.hash || '';
      if ((h.startsWith('#/chat/') || h.startsWith('#/chats')) && !window.__qRecording) route();
    }, 300);
  };
  let realtimeOn = false;
  const subscribeRealtime = () => {
    if (realtimeOn || !sb) return; realtimeOn = true;
    try { sb.channel('msgs').on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => scheduleRefresh()).subscribe(); } catch (e) { realtimeOn = false; }
    subscribeReceipts();
    subscribePresence();
    subscribeReactions();
  };

  /* Delegated backup: the chats-list 3-dots and story buttons must open
     even if a re-render dropped their direct handlers (reported on phone
     2026-12-28: both taps did nothing). Direct handlers stay; the guard
     stops a double-open when both fire for one tap. */
  let lastSheetOpenAt = 0;
  const openSheetOnce = (fn) => {
    const now = Date.now();
    if (now - lastSheetOpenAt < 450) return;
    lastSheetOpenAt = now;
    fn();
  };
  document.addEventListener('click', (e) => {
    const callBtn = e.target.closest && e.target.closest('#btnCallAudio,#btnCallVideo,.js-call-audio,.js-call-video');
    if (callBtn) {
      const match = (location.hash || '').match(/^#\/chat\/(.+)$/);
      if (match) callStart(decodeURIComponent(match[1]), (callBtn.id === 'btnCallVideo' || callBtn.classList.contains('js-call-video')) ? 'video' : 'audio');
      return;
    }
    const cropSave = e.target.closest && e.target.closest('#cropSave');
    if (cropSave) { saveAvatar(); return; }
    const more = e.target.closest && e.target.closest('#btnMore');
    if (more) { openSheetOnce(menuSheet); return; }
    const add = e.target.closest && e.target.closest('[data-status-add]');
    if (add) { openSheetOnce(statusSheet); return; }
    const st = e.target.closest && e.target.closest('[data-status]');
    if (st) {
      openSheetOnce(() => {
        if (st.dataset.status === (load().me.id || 'me')) statusSheet();
        else statusViewer(st.dataset.status);
      });
    }
  });

  /* ---------------- boot ---------------- */
  // وضع المعاينة: أي رابط داخلي بيفتح التطبيق على طول من غير شاشة الدخول
  const qTheme = new URLSearchParams(location.search).get('theme');
  [() => migrateWaLook(), () => applyTheme(qTheme || savedTheme()),
   () => { const b = localStorage.getItem('qshilla.bubble'); if (b) document.documentElement.dataset.bubble = b; },
   () => applyBubble(savedBubble()), () => applyWall(savedWall()),
   () => loadLang(), () => applyPrefs()].forEach((fn) => { try { fn(); } catch (e) {} });
  try { if (hasBridge() && window.QContacts.hasPermission && window.QContacts.hasPermission()) setTimeout(() => { try { window.QContacts.getContacts(); } catch (e) {} }, 1200); } catch (e) {}
  window.addEventListener('hashchange', route);
  if (LIVE) {
    sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true } });
    (async () => {
      paintNet();
      /* Paint FIRST from the on-device cache: the app opens instantly
         and can never sit on the boot screen waiting for the network. */
      const hadCache = loadCache();
      if (hadCache) {
        if (!location.hash || location.hash === '#/auth') location.hash = '#/chats';
        maybeLockOnBoot(); route(); paintNet();
      }
      try {
        const data = await withTimeout(sb.auth.getSession().then((r) => r.data), 2500, null);
        if (data && data.session) {
          const ok = await withTimeout(refreshState(), 9000, false);
          flushOutbox(); subscribeRealtime(); knownIncoming = incomingIds();
          if (!location.hash || location.hash === '#/auth') location.hash = '#/chats';
          if (!hadCache || ok) { maybeLockOnBoot(); if (!window.__qRecording) route(); }
        } else if (!hadCache) {
          if (!location.hash) location.hash = '#/auth';
          maybeLockOnBoot(); route();
        } else {
          /* Cached account, session check slow/failed: stay open and
             revalidate + subscribe in the background. */
          flushOutbox();
          refreshState().then(() => { if (state && state.me && state.me.id) { subscribeRealtime(); knownIncoming = incomingIds(); if (!window.__qRecording) route(); } }).catch(() => {});
        }
      } catch (e) {
        if (!hadCache) { if (!location.hash) location.hash = '#/auth'; route(); }
      }
      /* Last resort: if the boot screen is somehow still up, paint. */
      if (document.querySelector('#app .boot')) {
        if (!location.hash) location.hash = hadCache ? '#/chats' : '#/auth';
        try { route(); } catch (e) {}
      }
    })();
  } else {
    if (!location.hash) location.hash = '#/auth';
    route();
  }
  window.__shatla = { reset() { try { localStorage.removeItem(KEY); } catch (e) {} mem = null; location.hash = '#/auth'; location.reload(); } };
})();
