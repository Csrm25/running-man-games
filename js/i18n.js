// Running Man Games 2.0 — Central Multilingual i18n System
// Supports: yue-HK (廣東話, default), zh-TW (繁體中文), en (English), ko (한국어)

export const LANG_STORAGE_KEY = 'rm_lang_v1';
export const SUPPORTED_LANGS = ['yue-HK', 'zh-TW', 'en', 'ko'];
export const LANG_LABELS = {
  'yue-HK': '廣東話',
  'zh-TW': '繁體中文',
  en: 'English',
  ko: '한국어',
};

const HTML_LANG_MAP = {
  'yue-HK': 'zh-HK',
  'zh-TW': 'zh-TW',
  en: 'en',
  ko: 'ko',
};

const DICT = {
  'yue-HK': {
    'app.title': 'Running Man 3D 互動綜藝遊戲樂園',
    'app.subtitle': '正宗《쥐를 잡자》捉老鼠・360° 立體桶大叔・潛行撕名牌・3D 拍畫片・福不福・熱血拔河',
    'header.rcoin': 'R幣',
    'header.rcoinTitle': '共用 R 幣錢包（點擊查看收支紀錄）',
    'header.streak': '🔥 連勝 {n}',
    'header.dailyLogin': '🎁 每日簽到 +20',
    'header.dailyLoginDone': '✅ 今日已簽到',
    'header.hubBtn': '🏃 {name}・玩家中心',
    'header.langLabel': '語言',
    'audio.muteOn': '🔇 總音訊：關',
    'audio.muteOff': '🔊 總音訊：開',
    'audio.bgmOn': '🎵 配樂：開',
    'audio.bgmOff': '🎵 配樂：關',
    'audio.sfxOn': '💥 音效：開',
    'audio.sfxOff': '💥 音效：關',
    'audio.voiceOn': '🗣️ 韓語口號：開',
    'audio.voiceOff': '🗣️ 韓語口號：關',
    'mode.label': '🎮 模式：',
    'mode.ai': '🤖 AI 對戰',
    'mode.self': '👤 單人自玩',
    'mode.multi': '👥 多人連線預覽 [PREVIEW]',
    'mode.roster': 'P1 (你) → P2 → P3 → P4 [PREVIEW]',
    'tab.pirate': '3D 立體桶大叔',
    'tab.pirateTag': '360° WebGL',
    'tab.bokbulbok': '3D 拍雞蛋 (福不福)',
    'tab.bokbulbokTag': '360° 生熟蛋',
    'tab.ddakji': '3D 拍畫片大戰',
    'tab.ddakjiTag': '物理翻轉',
    'tab.nametag': '潛行撕名牌追擊',
    'tab.nametagTag': '手勢撕魔術貼',
    'tab.mouse': '捉老鼠 (쥐를 잡자)',
    'tab.mouseTag': '正宗 RM 版',
    'tab.tugofwar': 'RM 熱血拔河大戰',
    'tab.tugofwarTag': '節奏發力',
    'tab.watergun': 'RM 水槍大戰',
    'tab.watergunTag': '閃避射擊',
    'tab.dart': '3D 飛鏢大轉盤',
    'tab.dartTag': '轉盤瞄準',
    'onboard.title': '🏃 歡迎來到 Running Man Games 2.0',
    'onboard.sub': '請問我哋應該點稱呼你？',
    'onboard.label': '輸入你嘅玩家稱號：',
    'onboard.placeholder': '輸入你嘅玩家稱號 (例: 劉在錫 / RM Challenger)',
    'onboard.confirm': '開波！確認進入遊戲',
    'onboard.emptyErr': '⚠️ 請輸入稱號，唔可以留空！',
    'onboard.invalidErr': '⚠️ 稱號無效',
    'name.taken': '呢個名已經有人用咗，請改用另一個名先可以入遊戲。',
    'bet.balance': '餘額: {n} R幣',
    'bet.historyBtn': '📜 下注紀錄',
    'bet.modeStandard': '標準模式',
    'bet.modeBet': '🎲 R幣下注',
    'bet.standardInfo': '標準獎懲：勝 +{win} R幣 / 負 -{loss} R幣（切換「R幣下注」可自訂賭注）',
    'bet.modeLabel': '🎲 玩法：',
    'bet.optStandard': '標準賠率 ({m}x)',
    'bet.optDouble': 'Double or Nothing (2.0x)',
    'bet.optWta': 'Winner Takes All 獎池 ({m}x)',
    'bet.stakeLabel': '下注額：',
    'bet.customPlaceholder': '自訂金額',
    'bet.allIn': '🔥 ALL-IN',
    'bet.confirmBtn': '🔒 確認落注開波',
    'bet.confirmedBtn': '✅ 已落注 {n} R幣',
    'bet.summary': '下注 {stake} R幣 ｜ 贏咗派彩 +{payout} R幣（淨賺 +{net}）｜ 輸咗沒收 -{stake} R幣',
    'bet.histTitle': '📜 R 幣下注與結算紀錄',
    'bet.histSub': '所有下注扣款與派彩結算均具備獨立交易編號，可隨時核對',
    'bet.histClose': '✕ 關閉',
    'bet.histTotalStake': '總下注',
    'bet.histTotalPayout': '總派彩',
    'bet.histNet': '淨盈虧',
    'bet.histEmpty': '暫時未有任何 R 幣下注或結算紀錄。',
    'bet.toastWin': '🎉 恭喜 {name}！贏得 +{n} R幣',
    'bet.toastLose': '💦 {name} 挑戰失敗！損失 -{n} R幣',
    'hub.title': '🏃 玩家中心',
    'hub.close': '✕ 關閉',
    'hub.tabProfile': '👤 個人資料',
    'hub.tabMissions': '🎯 每日任務',
    'hub.tabAchievements': '🏆 成就',
    'hub.tabHistory': '📜 對戰紀錄',
    'hub.tabSettings': '⚙️ 設定',
    'egg.camFront': '正面',
    'egg.camSide': '側面',
    'egg.camDiag': '斜角',
    'egg.camTop': '俯視',
    'egg.qtyCustom': '自訂',
    'egg.startBtn': '開波拍雞蛋',
    'egg.resetBtn': '重設蛋盤',
    'pirate.startBtn': '開波插劍',
    'pirate.resetBtn': '重開新局',
    'game.pirate.title': '🏴‍☠️ 3D 立體桶大叔 (臭手危機一髮)',
    'game.bokbulbok.title': '💦 3D 福不福懲罰台 (生熟雞蛋 & 3D 轉盤)',
    'game.ddakji.title': '🟦 3D 物理拍畫片對決 (畫片王爭霸)',
    'game.nametag.title': '🏷️ SBS 大樓潛行撕名牌追擊戰',
    'game.mouse.title': '🐭 捉老鼠遊戲 (쥐를 잡자 쥐를 잡자 찍찍찍!)',
    'game.tugofwar.title': '🪢 RM 熱血拔河大戰 (懲罰水池對決)',
    'game.watergun.title': '🔫 RM 水槍大戰 (Water Gun Challenge)',
    'game.dart.title': '🎯 3D 飛鏢大轉盤 (Dart Challenge)',
    'pirate.camLeft': '⟲ 左轉木桶',
    'pirate.camRight': '右轉木桶 ⟳',
    'pirate.camReset': '🎯 重置視角',
    'ddakji.reset': '🔄 重新擺位',
    'wg.left': '◀ 左移',
    'wg.right': '右移 ▶',
    'hub.sub': '單機 LocalStorage 即時存檔・交易防重複保護・餘額永不低於 0',
    'game.mouse.desc': '還原 RM 經典圍圈節拍心理戰！開場齊喊「幾多隻？」定下目標隻數，順時針跟拍子輪流出「✊ 捉到了」或「🤦 走甩了」。當最後一隻老鼠被捉到嘅下一拍，全場所有人必須一齊撳「🙌 萬歲」！數錯、早嗌或慢半拍即食氣錘淘汰！',
    'game.pirate.desc': '真 3D 立體木桶！按住滑鼠或手指左右拖曳可 360° 旋轉木桶，滾輪可縮放視角；點擊立體鎖匙窿即刻插劍！支援 AI 對戰、單人自玩、多人連線預覽及 8 / 12 / 18 / 24 孔設定。',
    'game.nametag.desc': '控制你嘅角色喺 SBS 錄影廠柱陣潛行（方向鍵 / WASD / 點擊地面），避開成員正面視線扇區同金鍾國嘅鈴鐺追捕！繞到目標背後貼近即觸發立體名牌特寫，按住名牌邊角用力向下拖曳撕開魔術貼！',
    'game.ddakji.desc': 'Three.js 3D 摺紙畫片物理對決！喺 3D 地面拖曳瞄準環對準對手畫片嘅邊緣破風位，再按住「蓄力拍落去」喺綠色黃金區放開，利用強勁氣流同撞擊力將對手塊 3D 畫片一嘢拍到凌空翻轉！',
    'game.bokbulbok.desc': '輸咗遊戲要受罰！切換「🥚 3D 生熟雞蛋福不福」（自由揀 4–16 隻或自訂數量，360° 旋轉視角點擊揀蛋敲頭爆漿！）或「🎡 3D 立體命運轉盤」（可直接喺 3D 轉盤上用滑鼠/手指用力撥動旋轉！）。',
    'game.tugofwar.desc': '4v4 Running Man 懲罰水池拔河戰！開波倒數後跟住下方黃金節奏區狂撳「🔥 發力拉繩 [Space]」（命中綠色區大幅度拉贏兼儲滿氣！），儲滿 100% 即撳「⚡ 齊心口號爆發 [E]」一嘢扯對手落水！',
    'game.watergun.desc': 'Running Man 泳池邊水槍對決！用滑鼠／觸控點擊畫面瞄準射水（或按 Space），配合左右方向鍵 / A D / 下方左右掣閃避對手水彈！',
    'game.dart.desc': '大型 3D 旋轉飛鏢轉盤！揀好難度同投擲力度，點擊轉盤或撳「射出飛鏢」將飛鏢釘上轉盤，5 鏢總分達標即贏取 R 幣！',
  },
  'zh-TW': {
    'app.title': 'Running Man 3D 互動綜藝遊戲樂園',
    'app.subtitle': '正宗《쥐를 잡자》捉老鼠・360° 立體桶大叔・潛行撕名牌・3D 拍畫片・福不福・熱血拔河',
    'header.rcoin': 'R幣',
    'header.rcoinTitle': '共用 R 幣錢包（點擊查看收支紀錄）',
    'header.streak': '🔥 連勝 {n}',
    'header.dailyLogin': '🎁 每日簽到 +20',
    'header.dailyLoginDone': '✅ 今日已簽到',
    'header.hubBtn': '🏃 {name}・玩家中心',
    'header.langLabel': '語言',
    'audio.muteOn': '🔇 總音訊：關閉',
    'audio.muteOff': '🔊 總音訊：開啟',
    'audio.bgmOn': '🎵 配樂：開啟',
    'audio.bgmOff': '🎵 配樂：關閉',
    'audio.sfxOn': '💥 音效：開啟',
    'audio.sfxOff': '💥 音效：關閉',
    'audio.voiceOn': '🗣️ 韓語口號：開啟',
    'audio.voiceOff': '🗣️ 韓語口號：關閉',
    'mode.label': '🎮 模式：',
    'mode.ai': '🤖 AI 對戰',
    'mode.self': '👤 單人遊玩',
    'mode.multi': '👥 多人連線預覽 [PREVIEW]',
    'mode.roster': 'P1 (您) → P2 → P3 → P4 [PREVIEW]',
    'tab.pirate': '3D 立體桶大叔',
    'tab.pirateTag': '360° WebGL',
    'tab.bokbulbok': '3D 拍雞蛋 (福不福)',
    'tab.bokbulbokTag': '360° 生熟蛋',
    'tab.ddakji': '3D 拍畫片大戰',
    'tab.ddakjiTag': '物理翻轉',
    'tab.nametag': '潛行撕名牌追擊',
    'tab.nametagTag': '手勢撕魔術貼',
    'tab.mouse': '捉老鼠 (쥐를 잡자)',
    'tab.mouseTag': '正宗 RM 版',
    'tab.tugofwar': 'RM 熱血拔河大戰',
    'tab.tugofwarTag': '節奏發力',
    'tab.watergun': 'RM 水槍大戰',
    'tab.watergunTag': '閃避射擊',
    'tab.dart': '3D 飛鏢大轉盤',
    'tab.dartTag': '轉盤瞄準',
    'onboard.title': '🏃 歡迎來到 Running Man Games 2.0',
    'onboard.sub': '請問我們應該如何稱呼您？',
    'onboard.label': '請輸入您的玩家稱號：',
    'onboard.placeholder': '請輸入您的玩家稱號 (例: 劉在錫 / RM Challenger)',
    'onboard.confirm': '開始遊戲',
    'onboard.emptyErr': '⚠️ 請輸入稱號，不可留空！',
    'onboard.invalidErr': '⚠️ 稱號無效',
    'name.taken': '此玩家名稱已被使用，請選擇其他名稱。',
    'bet.balance': '餘額: {n} R幣',
    'bet.historyBtn': '📜 下注紀錄',
    'bet.modeStandard': '標準模式',
    'bet.modeBet': '🎲 R幣下注',
    'bet.standardInfo': '標準獎懲：勝 +{win} R幣 / 負 -{loss} R幣（切換「R幣下注」可自訂賭注）',
    'bet.modeLabel': '🎲 玩法：',
    'bet.optStandard': '標準賠率 ({m}x)',
    'bet.optDouble': 'Double or Nothing (2.0x)',
    'bet.optWta': 'Winner Takes All 獎池 ({m}x)',
    'bet.stakeLabel': '下注金額：',
    'bet.customPlaceholder': '自訂金額',
    'bet.allIn': '🔥 ALL-IN',
    'bet.confirmBtn': '🔒 確認下注並開始',
    'bet.confirmedBtn': '✅ 已下注 {n} R幣',
    'bet.summary': '下注 {stake} R幣 ｜ 獲勝派彩 +{payout} R幣（淨賺 +{net}）｜ 落敗沒收 -{stake} R幣',
    'bet.histTitle': '📜 R 幣下注與結算紀錄',
    'bet.histSub': '所有下注扣款與派彩結算皆具備獨立交易編號，可隨時查核',
    'bet.histClose': '✕ 關閉',
    'bet.histTotalStake': '總下注',
    'bet.histTotalPayout': '總派彩',
    'bet.histNet': '淨盈虧',
    'bet.histEmpty': '目前尚無任何 R 幣下注或結算紀錄。',
    'bet.toastWin': '🎉 恭喜 {name}！贏得 +{n} R幣',
    'bet.toastLose': '💦 {name} 挑戰失敗！損失 -{n} R幣',
    'hub.title': '🏃 玩家中心',
    'hub.close': '✕ 關閉',
    'hub.tabProfile': '👤 個人資料',
    'hub.tabMissions': '🎯 每日任務',
    'hub.tabAchievements': '🏆 成就',
    'hub.tabHistory': '📜 對戰紀錄',
    'hub.tabSettings': '⚙️ 設定',
    'egg.camFront': '正面',
    'egg.camSide': '側面',
    'egg.camDiag': '斜角',
    'egg.camTop': '俯視',
    'egg.qtyCustom': '自訂',
    'egg.startBtn': '開始遊戲',
    'egg.resetBtn': '重新開始',
    'pirate.startBtn': '開始遊戲',
    'pirate.resetBtn': '重新開始',
    'game.pirate.title': '🏴‍☠️ 3D 立體桶大叔 (海盜輪盤危機)',
    'game.bokbulbok.title': '💦 3D 福不福懲罰台 (生熟雞蛋 & 3D 轉盤)',
    'game.ddakji.title': '🟦 3D 物理拍畫片對決 (畫片王爭霸)',
    'game.nametag.title': '🏷️ SBS 大樓潛行撕名牌追擊戰',
    'game.mouse.title': '🐭 捉老鼠遊戲 (쥐를 잡자 쥐를 잡자 찍찍찍!)',
    'game.tugofwar.title': '🪢 RM 熱血拔河大戰 (懲罰水池對決)',
    'game.watergun.title': '🔫 RM 水槍大戰 (Water Gun Challenge)',
    'game.dart.title': '🎯 3D 飛鏢大轉盤 (Dart Challenge)',
    'pirate.camLeft': '⟲ 左轉木桶',
    'pirate.camRight': '右轉木桶 ⟳',
    'pirate.camReset': '🎯 重置視角',
    'ddakji.reset': '🔄 重新擺位',
    'wg.left': '◀ 左移',
    'wg.right': '右移 ▶',
    'hub.sub': '單機 LocalStorage 即時存檔・交易防重複保護・餘額永不低於 0',
    'game.mouse.desc': '還原 RM 經典圍圈節拍心理戰！開場齊喊「幾隻？」定下目標隻數，順時針依節拍輪流喊「✊ 抓到了」或「🤦 溜走了」。當最後一隻老鼠被抓到的下一拍，全場所有人必須同時點擊「🙌 萬歲」！數錯、搶拍或慢半拍即遭氣錘淘汰！',
    'game.pirate.desc': '真 3D 立體木桶！按住滑鼠或手指左右拖曳可 360° 旋轉木桶，滾輪可縮放視角；點擊立體鑰匙孔即可插劍！支援 AI 對戰、單人遊玩、多人連線預覽及 8 / 12 / 18 / 24 孔設定。',
    'game.nametag.desc': '控制您的角色在 SBS 攝影棚柱陣潛行（方向鍵 / WASD / 點擊地面），避開成員正面視線扇區與金鍾國的鈴鐺追捕！繞到目標背後貼近即可觸發立體名牌特寫，按住名牌邊角用力向下拖曳撕開魔術貼！',
    'game.ddakji.desc': 'Three.js 3D 摺紙畫片物理對決！在 3D 地面拖曳瞄準環對準對手畫片的邊緣破風位，再按住「蓄力拍落去」於綠色黃金區放開，利用強勁氣流與撞擊力將對手 3D 畫片一舉拍翻！',
    'game.bokbulbok.desc': '落敗就要受罰！切換「🥚 3D 生熟雞蛋福不福」（自由選擇 4–16 顆或自訂數量，360° 旋轉視角點擊選蛋敲頭！）或「🎡 3D 立體命運轉盤」（可直接在 3D 轉盤上用滑鼠/手指用力撥動旋轉！）。',
    'game.tugofwar.desc': '4v4 Running Man 懲罰水池拔河戰！開局倒數後跟隨下方黃金節奏區連擊「🔥 發力拉繩 [Space]」（命中綠色區大幅拉贏並累積能量！），蓄滿 100% 立即按下「⚡ 齊心口號爆發 [E]」將對手拉落水！',
    'game.watergun.desc': 'Running Man 泳池邊水槍對決！使用滑鼠／觸控點擊畫面瞄準射水（或按 Space），配合左右方向鍵 / A D / 下方左右鍵閃避對手水彈！',
    'game.dart.desc': '大型 3D 旋轉飛鏢轉盤！選好難度與投擲力度，點擊轉盤或按下「射出飛鏢」將飛鏢釘上轉盤，5 鏢總分達標即可贏取 R 幣！',
  },
  en: {
    'app.title': 'Running Man 3D Variety Game Park',
    'app.subtitle': 'Catch the Mouse · 360° Pirate Barrel · Name Tag Battle · 3D Ddakji · Egg Roulette · Tug of War',
    'header.rcoin': 'R Coin',
    'header.rcoinTitle': 'Shared R Coin Wallet (Click to view history)',
    'header.streak': '🔥 Streak {n}',
    'header.dailyLogin': '🎁 Daily Check-in +20',
    'header.dailyLoginDone': '✅ Checked In Today',
    'header.hubBtn': '🏃 {name} · Player Hub',
    'header.langLabel': 'Language',
    'audio.muteOn': '🔇 Master Audio: OFF',
    'audio.muteOff': '🔊 Master Audio: ON',
    'audio.bgmOn': '🎵 BGM: ON',
    'audio.bgmOff': '🎵 BGM: OFF',
    'audio.sfxOn': '💥 SFX: ON',
    'audio.sfxOff': '💥 SFX: OFF',
    'audio.voiceOn': '🗣️ Korean Voice: ON',
    'audio.voiceOff': '🗣️ Korean Voice: OFF',
    'mode.label': '🎮 Mode:',
    'mode.ai': '🤖 AI Battle',
    'mode.self': '👤 Self Play',
    'mode.multi': '👥 Multiplayer Preview [PREVIEW]',
    'mode.roster': 'P1 (You) → P2 → P3 → P4 [PREVIEW]',
    'tab.pirate': '3D Pirate Barrel',
    'tab.pirateTag': '360° WebGL',
    'tab.bokbulbok': '3D Egg Roulette',
    'tab.bokbulbokTag': '360° Raw/Boiled',
    'tab.ddakji': '3D Ddakji Battle',
    'tab.ddakjiTag': 'Physics Flip',
    'tab.nametag': 'Name Tag Battle',
    'tab.nametagTag': 'Stealth Rip',
    'tab.mouse': 'Mouse Catching',
    'tab.mouseTag': 'Classic RM',
    'tab.tugofwar': 'RM Tug of War',
    'tab.tugofwarTag': 'Rhythm Power',
    'tab.watergun': 'Water Gun Challenge',
    'tab.watergunTag': 'Dodge & Shoot',
    'tab.dart': '3D Dart Challenge',
    'tab.dartTag': 'Spin Aim',
    'onboard.title': '🏃 Welcome to Running Man Games 2.0',
    'onboard.sub': 'What should we call you?',
    'onboard.label': 'Enter your player name:',
    'onboard.placeholder': 'Enter your name (e.g. Yoo Jae-suk / RM Challenger)',
    'onboard.confirm': 'Confirm & Start',
    'onboard.emptyErr': '⚠️ Please enter a player name!',
    'onboard.invalidErr': '⚠️ Invalid player name',
    'name.taken': 'This username is already taken. You cannot enter the game with this name.',
    'bet.balance': 'Balance: {n} R Coins',
    'bet.historyBtn': '📜 Betting History',
    'bet.modeStandard': 'Standard Mode',
    'bet.modeBet': '🎲 R Coin Bet',
    'bet.standardInfo': 'Standard: Win +{win} / Lose -{loss} R Coins (Switch to R Coin Bet to wager)',
    'bet.modeLabel': '🎲 Bet Type:',
    'bet.optStandard': 'Standard Odds ({m}x)',
    'bet.optDouble': 'Double or Nothing (2.0x)',
    'bet.optWta': 'Winner Takes All Pool ({m}x)',
    'bet.stakeLabel': 'Stake:',
    'bet.customPlaceholder': 'Custom amount',
    'bet.allIn': '🔥 ALL-IN',
    'bet.confirmBtn': '🔒 Confirm Bet & Play',
    'bet.confirmedBtn': '✅ Bet Placed: {n} R Coins',
    'bet.summary': 'Stake {stake} ｜ Win +{payout} (Net +{net}) ｜ Lose -{stake} R Coins',
    'bet.histTitle': '📜 R Coin Betting & Settlement History',
    'bet.histSub': 'All wagers and payouts are auditable with unique transaction IDs',
    'bet.histClose': '✕ Close',
    'bet.histTotalStake': 'Total Wagered',
    'bet.histTotalPayout': 'Total Payout',
    'bet.histNet': 'Net P/L',
    'bet.histEmpty': 'No R Coin betting or settlement records yet.',
    'bet.toastWin': '🎉 Congrats {name}! Won +{n} R Coins',
    'bet.toastLose': '💦 {name} lost! -{n} R Coins',
    'hub.title': '🏃 Player Hub',
    'hub.close': '✕ Close',
    'hub.tabProfile': '👤 Profile',
    'hub.tabMissions': '🎯 Daily Missions',
    'hub.tabAchievements': '🏆 Achievements',
    'hub.tabHistory': '📜 Match History',
    'hub.tabSettings': '⚙️ Settings',
    'egg.camFront': 'Front',
    'egg.camSide': 'Side',
    'egg.camDiag': 'Diagonal',
    'egg.camTop': 'Top-Down',
    'egg.qtyCustom': 'Custom',
    'egg.startBtn': 'Start Game',
    'egg.resetBtn': 'Reset Tray',
    'pirate.startBtn': 'Start Game',
    'pirate.resetBtn': 'Restart',
    'game.pirate.title': '🏴‍☠️ 3D Pirate Barrel (Unlucky Roulette)',
    'game.bokbulbok.title': '💦 3D Bokbulbok Penalty Stage (Egg & 3D Wheel)',
    'game.ddakji.title': '🟦 3D Physics Ddakji Battle (Flip King)',
    'game.nametag.title': '🏷️ SBS Building Stealth Name Tag Battle',
    'game.mouse.title': '🐭 Mouse Catching (Jwireul Japja!)',
    'game.tugofwar.title': '🪢 RM Tug of War (Penalty Pool Battle)',
    'game.watergun.title': '🔫 RM Water Gun Challenge',
    'game.dart.title': '🎯 3D Dart Roulette Challenge',
    'pirate.camLeft': '⟲ Rotate Left',
    'pirate.camRight': 'Rotate Right ⟳',
    'pirate.camReset': '🎯 Reset View',
    'ddakji.reset': '🔄 Reset Position',
    'wg.left': '◀ Move Left',
    'wg.right': 'Move Right ▶',
    'hub.sub': 'LocalStorage instant save · Duplicate-transaction protection · Balance never below 0',
    'game.mouse.desc': 'Classic RM rhythm memory battle! Shout the target mouse count, then take turns on the beat choosing "✊ Caught!" or "🤦 Missed!". On the beat right after the last mouse is caught, everyone must hit "🙌 Manse!" Miscount or miss the beat and get eliminated!',
    'game.pirate.desc': 'True 3D Pirate Barrel! Drag left/right to rotate 360°, scroll to zoom, and click any 3D keyhole slot to stab a sword! Supports AI Battle, Self Play, Multiplayer Preview, and 8 / 12 / 18 / 24 holes.',
    'game.nametag.desc': 'Sneak around the SBS studio pillars (Arrow keys / WASD / click floor), avoiding members’ vision cones and Kim Jong-kook’s bell pursuit! Approach behind a target to trigger the 3D name tag close-up and drag down to rip it off!',
    'game.ddakji.desc': 'Three.js 3D origami Ddakji physics battle! Drag the aim ring on the 3D floor to target the edge of your opponent’s Ddakji, then hold and release in the green sweet spot to flip it!',
    'game.bokbulbok.desc': 'Losers face the penalty! Switch between "🥚 3D Egg Roulette" (choose 4–16 or custom eggs, 360° camera, click to crack on forehead!) or "🎡 3D Fate Wheel" (spin directly with mouse or touch!).',
    'game.tugofwar.desc': '4v4 Running Man Penalty Pool Tug of War! Follow the golden rhythm zone and mash "🔥 Pull [Space]" (hit green to surge and charge power!). At 100%, hit "⚡ Team Burst [E]" to pull opponents into the pool!',
    'game.watergun.desc': 'Running Man poolside Water Gun Battle! Click/tap to aim and shoot water (or press Space), and use Left/Right arrows, A/D, or the move buttons to dodge incoming water blasts!',
    'game.dart.desc': 'Giant 3D spinning dart wheel! Choose difficulty and throw power, click the wheel or press Throw Dart to land 5 darts and reach the target score to win R Coins!',
  },
  ko: {
    'app.title': '런닝맨 3D 버라이어티 게임 파크',
    'app.subtitle': '쥐를 잡자 · 360° 통아저씨 · 이름표 떼기 · 3D 딱지치기 · 복불복 달걀 · 줄다리기',
    'header.rcoin': 'R코인',
    'header.rcoinTitle': '공용 R코인 지갑 (클릭하여 내역 보기)',
    'header.streak': '🔥 연승 {n}',
    'header.dailyLogin': '🎁 일일 출석 +20',
    'header.dailyLoginDone': '✅ 오늘 출석 완료',
    'header.hubBtn': '🏃 {name} · 플레이어 허브',
    'header.langLabel': '언어',
    'audio.muteOn': '🔇 전체 음소거: 끔',
    'audio.muteOff': '🔊 전체 오디오: 켬',
    'audio.bgmOn': '🎵 배경음: 켬',
    'audio.bgmOff': '🎵 배경음: 끔',
    'audio.sfxOn': '💥 효과음: 켬',
    'audio.sfxOff': '💥 효과음: 끔',
    'audio.voiceOn': '🗣️ 한국어 구호: 켬',
    'audio.voiceOff': '🗣️ 한국어 구호: 끔',
    'mode.label': '🎮 모드:',
    'mode.ai': '🤖 AI 대전',
    'mode.self': '👤 혼자 하기',
    'mode.multi': '👥 멀티플레이어 미리보기 [PREVIEW]',
    'mode.roster': 'P1 (나) → P2 → P3 → P4 [PREVIEW]',
    'tab.pirate': '3D 통아저씨',
    'tab.pirateTag': '360° WebGL',
    'tab.bokbulbok': '3D 달걀 복불복',
    'tab.bokbulbokTag': '360° 날달걀',
    'tab.ddakji': '3D 딱지치기',
    'tab.ddakjiTag': '물리 뒤집기',
    'tab.nametag': '이름표 떼기',
    'tab.nametagTag': '은신 추격전',
    'tab.mouse': '쥐를 잡자',
    'tab.mouseTag': '오리지널 RM',
    'tab.tugofwar': 'RM 열혈 줄다리기',
    'tab.tugofwarTag': '리듬 파워',
    'tab.watergun': 'RM 물총 대전',
    'tab.watergunTag': '회피 사격',
    'tab.dart': '3D 다트 룰렛',
    'tab.dartTag': '회전 조준',
    'onboard.title': '🏃 런닝맨 게임즈 2.0에 오신 것을 환영합니다',
    'onboard.sub': '어떻게 불러드릴까요?',
    'onboard.label': '플레이어 닉네임 입력:',
    'onboard.placeholder': '닉네임 입력 (예: 유재석 / RM 도전자)',
    'onboard.confirm': '확인하고 시작하기',
    'onboard.emptyErr': '⚠️ 닉네임을 입력해주세요!',
    'onboard.invalidErr': '⚠️ 올바르지 않은 닉네임입니다',
    'name.taken': '이미 사용 중인 이름입니다. 다른 이름을 선택해야 게임에 입장할 수 있습니다.',
    'bet.balance': '잔액: {n} R코인',
    'bet.historyBtn': '📜 베팅 내역',
    'bet.modeStandard': '기본 모드',
    'bet.modeBet': '🎲 R코인 베팅',
    'bet.standardInfo': '기본 보상: 승리 +{win} / 패배 -{loss} R코인 (R코인 베팅으로 전환 가능)',
    'bet.modeLabel': '🎲 베팅 방식:',
    'bet.optStandard': '기본 배당 ({m}x)',
    'bet.optDouble': '더블 오어 낫띵 (2.0x)',
    'bet.optWta': '승자 독식 풀 ({m}x)',
    'bet.stakeLabel': '베팅액:',
    'bet.customPlaceholder': '직접 입력',
    'bet.allIn': '🔥 올인 (ALL-IN)',
    'bet.confirmBtn': '🔒 베팅 확정 및 시작',
    'bet.confirmedBtn': '✅ 베팅 완료: {n} R코인',
    'bet.summary': '베팅 {stake} ｜ 승리 +{payout} (순수익 +{net}) ｜ 패배 -{stake} R코인',
    'bet.histTitle': '📜 R코인 베팅 및 정산 내역',
    'bet.histSub': '모든 베팅 차감 및 정산 내역은 고유 거래 ID로 기록됩니다',
    'bet.histClose': '✕ 닫기',
    'bet.histTotalStake': '총 베팅',
    'bet.histTotalPayout': '총 정산',
    'bet.histNet': '순손익',
    'bet.histEmpty': '아직 R코인 베팅 또는 정산 내역이 없습니다.',
    'bet.toastWin': '🎉 축하합니다 {name}님! +{n} R코인 획득',
    'bet.toastLose': '💦 {name}님 도전 실패! -{n} R코인',
    'hub.title': '🏃 플레이어 허브',
    'hub.close': '✕ 닫기',
    'hub.tabProfile': '👤 프로필',
    'hub.tabMissions': '🎯 일일 미션',
    'hub.tabAchievements': '🏆 업적',
    'hub.tabHistory': '📜 대전 기록',
    'hub.tabSettings': '⚙️ 설정',
    'egg.camFront': '정면',
    'egg.camSide': '측면',
    'egg.camDiag': '대각선',
    'egg.camTop': '위에서',
    'egg.qtyCustom': '직접 입력',
    'egg.startBtn': '게임 시작',
    'egg.resetBtn': '다시 시작',
    'pirate.startBtn': '게임 시작',
    'pirate.resetBtn': '다시 시작',
    'game.pirate.title': '🏴‍☠️ 3D 통아저씨 (복불복 해적 룰렛)',
    'game.bokbulbok.title': '💦 3D 복불복 벌칙대 (생달걀 & 3D 룰렛)',
    'game.ddakji.title': '🟦 3D 물리 딱지치기 대결 (딱지왕)',
    'game.nametag.title': '🏷️ SBS 건물 은신 이름표 떼기 추격전',
    'game.mouse.title': '🐭 쥐를 잡자 게임 (쥐를 잡자 찍찍찍!)',
    'game.tugofwar.title': '🪢 RM 열혈 줄다리기 (벌칙 수영장 대결)',
    'game.watergun.title': '🔫 RM 물총 대전 (Water Gun Challenge)',
    'game.dart.title': '🎯 3D 다트 룰렛 챌린지',
    'pirate.camLeft': '⟲ 왼쪽 회전',
    'pirate.camRight': '오른쪽 회전 ⟳',
    'pirate.camReset': '🎯 시점 초기화',
    'ddakji.reset': '🔄 위치 초기화',
    'wg.left': '◀ 왼쪽',
    'wg.right': '오른쪽 ▶',
    'hub.sub': 'LocalStorage 즉시 저장 · 중복 거래 방지 · 잔액 0 미만 방지',
    'game.mouse.desc': '오리지널 런닝맨 리듬 심리전! 목표 마리 수를 정하고 박자에 맞춰 "✊ 잡았다" 또는 "🤦 놓쳤다"를 외치세요. 마지막 쥐를 잡은 다음 박자에는 모두가 "🙌 만세!"를 눌러야 합니다. 틀리거나 늦으면 뿅망치 탈락!',
    'game.pirate.desc': '리얼 3D 통아저씨! 마우스나 터치로 좌우 드래그해 360° 회전하고 휠로 줌인/아웃하세요. 3D 구멍을 클릭해 칼을 꽂으세요! AI 대전, 혼자 하기, 멀티플레이어 미리보기 및 8/12/18/24구 설정 지원.',
    'game.nametag.desc': 'SBS 스튜디오 기둥 사이를 은신 이동(방향키 / WASD / 바닥 클릭)하며 멤버들의 시야와 김종국의 방울 추격을 피하세요! 목표 뒤로 접근하면 3D 이름표가 확대되며 아래로 드래그해 떼어낼 수 있습니다!',
    'game.ddakji.desc': 'Three.js 3D 딱지 물리 대결! 3D 바닥의 조준 링을 상대 딱지 모서리에 맞추고, 힘 게이지를 초록색 황금 구간에서 놓아 강력한 바람과 충격으로 상대 딱지를 뒤집으세요!',
    'game.bokbulbok.desc': '패배 시 벌칙 수행! "🥚 3D 달걀 복불복"(4~16개 또는 직접 입력, 360° 카메라 회전 후 클릭해 이마에 깨기!) 또는 "🎡 3D 운명의 룰렛"(마우스/터치로 직접 돌리기!)을 즐기세요.',
    'game.tugofwar.desc': '4v4 런닝맨 벌칙 수영장 줄다리기! 카운트다운 후 황금 리듬 존에 맞춰 "🔥 당기기 [Space]"를 연타하세요(초록 존 적중 시 게이지 급상승!). 100%가 되면 "⚡ 구호 폭발 [E]"로 상대를 물에 빠뜨리세요!',
    'game.watergun.desc': '런닝맨 수영장 물총 대전! 마우스/터치로 조준 발사(또는 Space)하고, 좌우 방향키 / A D / 이동 버튼으로 상대의 물대포를 피하세요!',
    'game.dart.desc': '대형 3D 회전 다트 룰렛! 난이도와 투척 파워를 선택한 뒤 룰렛을 클릭하거나 발사 버튼을 눌러 5발 합산 목표 점수를 달성하면 R코인을 획득합니다!',
  },
};

const listeners = new Set();

function loadInitialLang() {
  try {
    let saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'yue') saved = 'yue-HK';
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'yue-HK'; // Default to Hong Kong Cantonese for new visitors
}

let currentLang = loadInitialLang();
if (typeof document !== 'undefined') {
  document.documentElement.lang = HTML_LANG_MAP[currentLang] || 'zh-HK';
}

export function getLang() {
  return currentLang;
}

function resolveKey(dict, key) {
  if (!dict || !key) return undefined;
  if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
  const parts = key.split('.');
  let cur = dict;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, p)) {
      cur = cur[p];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

export function t(key, vars = {}) {
  const dict = DICT[currentLang] || DICT['yue-HK'];
  let str =
    resolveKey(dict, key) ??
    resolveKey(DICT['yue-HK'], key) ??
    resolveKey(DICT['zh-TW'], key) ??
    resolveKey(DICT.en, key) ??
    key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

export function onLangChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });
  root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', t(key));
  });
}

export function setLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return;
  currentLang = lang;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = HTML_LANG_MAP[lang] || 'zh-HK';
    applyTranslations(document);
  }
  for (const cb of listeners) {
    try {
      cb(lang);
    } catch (err) {
      console.error('[i18n] listener error:', err);
    }
  }
}
