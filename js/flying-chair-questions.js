// Flying Chair Expanded 64-Question 4-Language Quiz Bank + Persistent Fisher-Yates Shuffle Bag
// Zero repeats until all 64 questions are exhausted; avoids last 5 asked IDs across reshuffle boundary.
// Full parity across yue-HK, zh-TW, en, ko. iOS 15 Safari safe (try/catch localStorage).

import { EXTRA_BANK } from './flying-chair-questions-extra.js?v=20261230i';

const DECK_KEY = 'rm_fc_deck_v2';
const MAX_RECENT_HISTORY = 100;

// Helper to keep the 64-question bank compact and cleanly structured
// q: [yue-HK, zh-TW, en, ko]
// opts: [[yue, tw, en, ko], ...] (4 choices)
// a: correct choice index (0..3)
// type: 'quiz' | 'taboo' | 'trap'
const RAW_BANK = [
  // ---- 1. Classic Running Man Trivia (16) ----
  { id: 'rm01', type: 'quiz', a: 1,
    q: ['邊位成員綽號係「能力者」？', '哪位成員綽號是「能力者」？', 'Which member is nicknamed "The Commander"?', '별명이 "능력자"인 멤버는?'],
    o: [['池錫辰','池錫辰','Ji Suk-jin','지석진'], ['金鍾國','金鍾國','Kim Jong-kook','김종국'], ['李光洙','李光洙','Lee Kwang-soo','이광수'], ['哈哈','哈哈','Haha','하하']] },
  { id: 'rm02', type: 'quiz', a: 0,
    q: ['「長頸鹿」係邊位 RM 成員嘅經典綽號？', '「長頸鹿」是哪位 RM 成員的經典綽號？', 'Who is famously nicknamed "Giraffe"?', '"기린" 별명으로 유명한 멤버는?'],
    o: [['李光洙','李光洙','Lee Kwang-soo','이광수'], ['梁世燦','梁世燦','Yang Se-chan','양세찬'], ['劉在錫','劉在錫','Yoo Jae-suk','유재석'], ['宋智孝','宋智孝','Song Ji-hyo','송지효']] },
  { id: 'rm03', type: 'quiz', a: 2,
    q: ['宋智孝因為成日抽到好嘢而叫咩名？', '宋智孝因為常抽到好牌而被稱為什麼？', 'What is Song Ji-hyo’s lucky nickname?', '송지효의 행운 별명은?'],
    o: [['王鼻子','王鼻子','Big Nose','왕코'], ['背叛者','背叛者','Betrayer','배신자'], ['王牌智孝','王牌智孝','Ace Ji-hyo','에이스 지효'], ['國民 MC','國民 MC','Nation’s MC','국민 MC']] },
  { id: 'rm04', type: 'quiz', a: 3,
    q: ['RM 最標誌性嘅追擊戰要撕對方邊度？', 'RM 最具代表性的追擊戰要撕哪裡？', 'In the iconic RM chase, what do you rip off?', '런닝맨 추격전에서 떼어야 하는 것은?'],
    o: [['鞋帶','鞋帶','Shoelaces','신발끈'], ['帽仔','帽子','Cap','모자'], ['手帶','手環','Wristband','팔찌'], ['背後名牌','背後名牌','Back Name Tag','등 이름표']] },
  { id: 'rm05', type: 'quiz', a: 1,
    q: ['邊位成員成日被笑係「臭手」代表？', '哪位成員常被笑稱「臭手」代表？', 'Who is known as the king of bad luck ("Stinky Hands")?', '대표적인 "똥손" 멤버는?'],
    o: [['金鍾國','金鍾國','Kim Jong-kook','김종국'], ['池錫辰','池錫辰','Ji Suk-jin','지석진'], ['宋智孝','宋智孝','Song Ji-hyo','송지효'], ['全昭旻','全昭旻','Jeon So-min','전소민']] },
  { id: 'rm06', type: 'quiz', a: 0,
    q: ['劉在錫嘅動物綽號係咩？', '劉在錫的動物綽號是什麼？', 'What is Yoo Jae-suk’s animal nickname?', '유재석의 동물 별명은?'],
    o: [['蚱蜢','蚱蜢','Grasshopper','메뚜기'], ['老虎','老虎','Tiger','호랑이'], ['羚羊','羚羊','Impala','임팔라'], ['青蛙','青蛙','Frog','개구리']] },
  { id: 'rm07', type: 'quiz', a: 2,
    q: ['金鍾國出場追擊戰時會聽到咩聲音？', '金鍾國出場追擊戰時會聽到什麼聲音？', 'What sound signals Kim Jong-kook hunting?', '김종국 등장 시 울리는 소리는?'],
    o: [['口哨聲','哨聲','Whistle','호루라기'], ['敲門聲','敲門聲','Knocking','노크 소리'], ['鈴鐺聲','鈴鐺聲','Bells jingling','방울 소리'], ['鼓聲','鼓聲','Drumbeat','북소리']] },
  { id: 'rm08', type: 'quiz', a: 1,
    q: ['RM 開播於邊一個韓國電視台？', 'RM 開播於哪個韓國電視台？', 'Which Korean TV network broadcasts Running Man?', '런닝맨을 방송하는 한국 방송국은?'],
    o: [['KBS','KBS','KBS','KBS'], ['SBS','SBS','SBS','SBS'], ['MBC','MBC','MBC','MBC'], ['tvN','tvN','tvN','tvN']] },
  { id: 'rm09', type: 'taboo', a: 3,
    q: ['邊個口號唔係 RM 經典開場？', '哪句不是 RM 經典口號？', 'Which is NOT a classic RM game?', '런닝맨 대표 게임이 아닌 것은?'],
    o: [['拍畫片','拍畫片','Ddakji','딱지치기'], ['撕名牌','撕名牌','Name Tag Rip','이름표 뜯기'], ['捉老鼠','抓老鼠','Catch the Mouse','쥐를 잡자'], ['打高爾夫球','打高爾夫球','Pro Golf Tour','프로 골프 투어']] },
  { id: 'rm10', type: 'quiz', a: 0,
    q: ['「不要走，用跑的！」對應英文係咩？', '「不要走，用跑的！」對應英文是什麼？', 'What is the show’s famous English motto?', '"뛰어라!"를 뜻하는 프로그램 이름은?'],
    o: [['Don’t Walk, Run!','Don’t Walk, Run!','Don’t Walk, Run!','Don’t Walk, Run!'], ['Sit Down Fast!','Sit Down Fast!','Sit Down Fast!','Sit Down Fast!'], ['Sleep All Day','Sleep All Day','Sleep All Day','Sleep All Day'], ['Eat & Win','Eat & Win','Eat & Win','Eat & Win']] },
  { id: 'rm11', type: 'quiz', a: 2,
    q: ['全昭旻成日被叫做咩動物？', '全昭旻常被叫做什麼動物？', 'What cute animal represents Jeon So-min?', '전소민을 대표하는 동물 별명은?'],
    o: [['熊貓','熊貓','Panda','판다'], ['企鵝','企鵝','Penguin','펭귄'], ['青蛙','青蛙','Frog','개구리'], ['兔子','兔子','Rabbit','토끼']] },
  { id: 'rm12', type: 'quiz', a: 1,
    q: ['RM 成員「Haha」嘅代表角色叫咩？', 'RM 成員「Haha」的代表角色叫什麼？', 'What is Haha’s classic variety persona?', '하하의 대표 캐릭터는?'],
    o: [['能力者','能力者','Commander','능력자'], ['企鵝哈囉 / 小鬼','企鵝哈囉 / 小鬼','Haroro','하로로'], ['長頸鹿','長頸鹿','Giraffe','기린'], ['王牌','王牌','Ace','에이스']] },
  { id: 'rm13', type: 'quiz', a: 0,
    q: ['「參參參」遊戲進攻時要令對手點樣？', '「參參參」進攻時要讓對手怎樣？', 'In Cham Cham Cham, how do you score on attack?', '참참참 공격 시 이기는 조건은?'],
    o: [['轉去同一方向','轉向同一方向','Turn the SAME direction','같은 방향을 봄'], ['轉去反方向','轉向反方向','Turn OPPOSITE way','반대 방향을 봄'], ['合埋眼','閉上眼睛','Close eyes','눈 감기'], ['跳起','跳起來','Jump up','점프하기']] },
  { id: 'rm14', type: 'quiz', a: 3,
    q: ['「眼色遊戲」入面邊個情況會輸？', '「眼色遊戲」中什麼情況會輸？', 'How do you lose in the Nunchi game?', '눈치게임에서 탈락하는 경우는?'],
    o: [['第一個叫 1','第一個喊 1','Call 1 first','1을 먼저 외침'], ['飲水','喝水','Drink water','물 마시기'], ['微笑','微笑','Smile','미소 짓기'], ['同人撞數或叫尾數','撞號或喊最後一號','Clash or call the last number','동시 외침/마지막 숫자']] },
  { id: 'rm15', type: 'quiz', a: 1,
    q: ['「福不福」拍雞蛋驚敲到咩蛋？', '「福不福」敲雞蛋最怕敲到什麼蛋？', 'Which egg is the dreaded penalty in Bokbulbok?', '복불복 달걀 게임의 꽝 달걀은?'],
    o: [['熟蛋','熟蛋','Boiled egg','삶은 달걀'], ['生雞蛋','生雞蛋','Raw egg','날달걀'], ['皮蛋','皮蛋','Century egg','피단'], ['朱古力蛋','巧克力蛋','Chocolate egg','초콜릿 달걀']] },
  { id: 'rm16', type: 'quiz', a: 2,
    q: ['「飛椅」答錯問題會有咩懲罰？', '「飛椅」答錯問題會有什麼懲罰？', 'What happens when you miss a Flying Chair question?', '플라잉 체어에서 오답 시 벌칙은?'],
    o: [['罰企','罰站','Stand in corner','손들고 서 있기'], ['罰唱歌','罰唱歌','Sing a song','노래 부르기'], ['彈飛落泳池','彈飛進泳池','Launched into the pool!','수영장으로 발사!'], ['食辣椒','吃辣椒','Eat chili pepper','청양고추 먹기']] },

  // ---- 2. Korean / HK Food & Pop Culture (16) ----
  { id: 'fd01', type: 'quiz', a: 0,
    q: ['韓國傳統年糕湯通常喺咩節日食？', '韓國傳統年糕湯通常在什麼節日吃？', 'When is Korean tteokguk traditionally eaten?', '떡국을 주로 먹는 명절은?'],
    o: [['農曆新年','農曆新年','Lunar New Year','설날'], ['中秋節','中秋節','Chuseok','추석'], ['聖誕節','聖誕節','Christmas','크리스마스'], ['萬聖節','萬聖節','Halloween','할로윈']] },
  { id: 'fd02', type: 'quiz', a: 2,
    q: ['香港茶餐廳「鴛鴦」係咩溝咩？', '香港茶餐廳「鴛鴦」是什麼混合？', 'What two drinks make Hong Kong Yuenyeung?', '홍콩 위안양 음료는 무엇을 섞나요?'],
    o: [['可樂+檸檬','可樂+檸檬','Cola + Lemon','콜라+레몬'], ['綠茶+牛奶','綠茶+牛奶','Green tea + Milk','녹차+우유'], ['咖啡+奶茶','咖啡+奶茶','Coffee + Milk tea','커피+밀크티'], ['豆漿+紅茶','豆漿+紅茶','Soy milk + Black tea','두유+홍차']] },
  { id: 'fd03', type: 'quiz', a: 1,
    q: ['「辣炒年糕」嘅韓文發音係？', '「辣炒年糕」的韓文是？', 'Which Korean dish is spicy rice cakes?', '매콤한 한국 떡 요리는?'],
    o: [['Bibimbap','Bibimbap','Bibimbap','비빔밥'], ['Tteokbokki','Tteokbokki','Tteokbokki','떡볶이'], ['Samgyeopsal','Samgyeopsal','Samgyeopsal','삼겹살'], ['Kimchi-jjigae','Kimchi-jjigae','Kimchi-jjigae','김치찌개']] },
  { id: 'fd04', type: 'quiz', a: 3,
    q: ['香港邊款點心入面有成隻鮮蝦？', '香港哪款點心包有整隻鮮蝦？', 'Which dim sum is a translucent shrimp dumpling?', '새우가 통째로 들어간 홍콩 딤섬은?'],
    o: [['叉燒包','叉燒包','Char Siu Bao','차슈바오'], ['蛋撻','蛋塔','Egg Tart','에그타르트'], ['蘿蔔糕','蘿蔔糕','Turnip Cake','무떡'], ['蝦餃','蝦餃','Har Gow','하가우']] },
  { id: 'fd05', type: 'quiz', a: 0,
    q: ['韓國「石鍋拌飯」韓文叫咩？', '韓國「石鍋拌飯」韓文叫什麼？', 'What is Korean mixed rice called?', '한국 대표 비빔 요리는?'],
    o: [['Bibimbap','Bibimbap','Bibimbap','비빔밥'], ['Gimbap','Gimbap','Gimbap','김밥'], ['Bulgogi','Bulgogi','Bulgogi','불고기'], ['Japchae','Japchae','Japchae','잡채']] },
  { id: 'fd06', type: 'quiz', a: 1,
    q: ['菠蘿油入面夾住邊種食材？', '菠蘿油裡面夾著哪種食材？', 'What goes inside a Hong Kong pineapple bun (bo lo yau)?', '홍콩 파인애플번 사이에 넣는 것은?'],
    o: [['菠蘿片','鳳梨片','Pineapple slice','파인애플'], ['厚切冰牛油','厚切冰奶油','Cold thick butter','차가운 버터'], ['芝士','起司','Cheese slice','치즈'], ['火腿','火腿','Ham','햄']] },
  { id: 'fd07', type: 'quiz', a: 2,
    q: ['韓國烤肉「三層肉」叫咩名？', '韓國烤肉「五花肉」叫什麼？', 'Which Korean BBQ cut is pork belly?', '한국인이 사랑하는 돼지 삼겹 구이는?'],
    o: [['Galbi','Galbi','Galbi','갈비'], ['Dakgalbi','Dakgalbi','Dakgalbi','닭갈비'], ['Samgyeopsal','Samgyeopsal','Samgyeopsal','삼겹살'], ['Sundae','Sundae','Sundae','순대']] },
  { id: 'fd08', type: 'taboo', a: 3,
    q: ['邊款唔係香港街頭小食？', '哪款不是香港街頭小吃？', 'Which is NOT a classic HK street snack?', '홍콩 길거리 간식이 아닌 것은?'],
    o: [['咖哩魚蛋','咖哩魚蛋','Curry fish balls','카레 어묵볼'], ['雞蛋仔','雞蛋仔','Egg waffle','에그와플'], ['格仔餅','格仔餅','Grid waffle','와플'], ['墨西哥捲餅','墨西哥捲餅','Burrito','부리토']] },
  { id: 'fd09', type: 'quiz', a: 0,
    q: ['首爾最著名嘅購物街區「明洞」主要賣咩？', '首爾著名「明洞」商圈以什麼聞名？', 'What is Seoul’s Myeongdong district famous for?', '서울 명동이 유명한 이유는?'],
    o: [['美妝同街頭小食','美妝與街頭小吃','Skincare & street food','화장품과 길거리 음식'], ['滑雪場','滑雪場','Ski slopes','스키장'], ['潛水','潛水','Scuba diving','스쿠버다이빙'], ['牧場','牧場','Dairy farms','목장']] },
  { id: 'fd10', type: 'quiz', a: 2,
    q: ['「絲襪奶茶」入面有冇真絲襪？', '「絲襪奶茶」裡面有真的絲襪嗎？', 'Does HK "pantyhose milk tea" use real stockings?', '홍콩 스타킹 밀크티에 진짜 스타킹을 쓰나요?'],
    o: [['有！每日換','有！每天換','Yes, brand new','네, 새 스타킹'], ['只用黑色','只用黑色','Only black ones','검정색만'], ['冇！係茶袋顏色似','沒有！是茶袋像絲襪','No, it’s a stained cotton filter','아니요, 면 주머니 색깔 때문'], ['用尼龍網','用尼龍網','Nylon fishnet','나일론 그물']] },
  { id: 'fd11', type: 'quiz', a: 1,
    q: ['韓國食炸雞最鍾意配咩？', '韓國吃炸雞最喜歡配什麼？', 'What does "Chimaek" pair with fried chicken?', '"치맥"은 치킨과 무엇의 조합인가요?'],
    o: [['綠茶','綠茶','Green tea','녹차'], ['啤酒','啤酒','Beer','맥주'], ['豆漿','豆漿','Soy milk','두유'], ['咖啡','咖啡','Coffee','커피']] },
  { id: 'fd12', type: 'quiz', a: 0,
    q: ['壽司嘅醋飯主要用咩穀物煮成？', '壽司的醋飯主要用什麼穀物煮成？', 'What grain is sushi rice made from?', '초밥 밥의 주재료는?'],
    o: [['短粒白米','短粒白米','Short-grain rice','단립종 쌀'], ['燕麥','燕麥','Oats','귀리'], ['粟米','玉米','Corn','옥수수'], ['小麥','小麥','Wheat','밀']] },
  { id: 'fd13', type: 'quiz', a: 3,
    q: ['泡菜最基本嘅蔬菜主角係？', '韓式泡菜最常見的主角蔬菜是？', 'Which vegetable is classic kimchi made with?', '배추김치의 주재료 채소는?'],
    o: [['西蘭花','花椰菜','Broccoli','브로콜리'], ['茄子','茄子','Eggplant','가지'], ['粟米','玉米','Corn','옥수수'], ['大白菜','大白菜','Napa cabbage','배추']] },
  { id: 'fd14', type: 'quiz', a: 1,
    q: ['抹茶起源於邊種植物嘅葉？', '抹茶是用哪種植物的葉磨成的？', 'Matcha powder is made from which leaves?', '말차 가루는 어떤 잎으로 만드나요?'],
    o: [['咖啡葉','咖啡葉','Coffee leaves','커피 잎'], ['綠茶葉','綠茶葉','Green tea leaves','녹차 잎'], ['薄荷葉','薄荷葉','Mint leaves','민트 잎'], ['玫瑰葉','玫瑰葉','Rose leaves','장미 잎']] },
  { id: 'fd15', type: 'quiz', a: 2,
    q: ['韓式冷麵（Naengmyeon）通常點樣上枱？', '韓式冷麵通常怎麼端上桌？', 'How is Korean Naengmyeon served?', '한국 냉면은 보통 어떻게 나오나요?'],
    o: [['大火快炒','大火快炒','Stir-fried hot','뜨겁게 볶음'], ['焗爐烤','烤箱烘烤','Oven baked','오븐에 구움'], ['冰凍湯底','冰鎮湯底','Chilled icy broth','살얼음 동동 찬 육수'], ['蒸籠蒸','蒸籠蒸','Steamed','찜기에 찜']] },
  { id: 'fd16', type: 'quiz', a: 0,
    q: ['香港邊款甜品係用芒果、西米同柚子整？', '香港哪款甜品用芒果、西米與柚子做成？', 'Which HK dessert uses mango, pomelo & sago?', '망고·자몽·사고로 만든 홍콩 디저트는?'],
    o: [['楊枝甘露','楊枝甘露','Mango Pomelo Sago','망고 사고'], ['芝麻糊','芝麻糊','Black Sesame Paste','흑임자 죽'], ['紅豆沙','紅豆湯','Red Bean Soup','단팥죽'], ['杏仁茶','杏仁茶','Almond Soup','아몬드 수프']] },

  // ---- 3. Geography, Science & Everyday Logic (16) ----
  { id: 'sc01', type: 'quiz', a: 2,
    q: ['太陽系入面邊粒行星最大？', '太陽系中哪顆行星最大？', 'Which planet is the largest in our solar system?', '태양계에서 가장 큰 행성은?'],
    o: [['地球','地球','Earth','지구'], ['火星','火星','Mars','화성'], ['木星','木星','Jupiter','목성'], ['水星','水星','Mercury','수성']] },
  { id: 'sc02', type: 'quiz', a: 1,
    q: ['水喺標準氣壓幾多度會結冰？', '水在標準氣壓幾度結冰？', 'At what temperature does water freeze (°C)?', '물이 어는 온도(섭씨)는?'],
    o: [['-10°C','-10°C','-10°C','-10°C'], ['0°C','0°C','0°C','0°C'], ['10°C','10°C','10°C','10°C'], ['100°C','100°C','100°C','100°C']] },
  { id: 'sc03', type: 'quiz', a: 0,
    q: ['南韓嘅首都在邊度？', '韓國的首都在哪裡？', 'What is the capital of South Korea?', '대한민국의 수도는?'],
    o: [['首爾','首爾','Seoul','서울'], ['釜山','釜山','Busan','부산'], ['濟州','濟州','Jeju','제주'], ['仁川','仁川','Incheon','인천']] },
  { id: 'sc04', type: 'quiz', a: 3,
    q: ['彩虹有幾隻主要顏色？', '彩虹有幾種主要顏色？', 'How many classic colors are in a rainbow?', '무지개의 대표적인 색은 몇 가지인가요?'],
    o: [['4','4','4','4'], ['5','5','5','5'], ['6','6','6','6'], ['7','7','7','7']] },
  { id: 'sc05', type: 'quiz', a: 2,
    q: ['邊種氣體佔地球大氣層最多？', '哪種氣體佔地球大氣層比例最高？', 'Which gas makes up most of Earth’s atmosphere?', '지구 대기에서 가장 많은 기체는?'],
    o: [['氧氣','氧氣','Oxygen','산소'], ['二氧化碳','二氧化碳','Carbon dioxide','이산화탄소'], ['氮氣','氮氣','Nitrogen','질소'], ['氫氣','氫氣','Hydrogen','수소']] },
  { id: 'sc06', type: 'quiz', a: 1,
    q: ['富士山位於邊個國家？', '富士山位於哪個國家？', 'Mount Fuji is located in which country?', '후지산이 있는 나라는?'],
    o: [['韓國','韓國','South Korea','한국'], ['日本','日本','Japan','일본'], ['泰國','泰國','Thailand','태국'], ['瑞士','瑞士','Switzerland','스위스']] },
  { id: 'sc07', type: 'quiz', a: 0,
    q: ['一年之中有幾多個月份有 31 日？', '一年中有幾個月份有 31 天？', 'How many months in a year have 31 days?', '1년 중 31일까지 있는 달은 몇 개?'],
    o: [['7','7','7','7'], ['6','6','6','6'], ['5','5','5','5'], ['8','8','8','8']] },
  { id: 'sc08', type: 'quiz', a: 3,
    q: ['企鵝生活喺邊個半球為主？', '企鵝主要生活在哪個半球？', 'Penguins live primarily in which hemisphere?', '펭귄이 주로 사는 반구는?'],
    o: [['北極圈','北極圈','North Pole','북극'], ['赤道內陸','赤道內陸','Inland desert','사막'], ['月球','月球','Moon','달'], ['南半球','南半球','Southern Hemisphere','남반구']] },
  { id: 'sc09', type: 'quiz', a: 2,
    q: ['蜜蜂識得釀造邊種天然甜食？', '蜜蜂會釀造哪種天然甜食？', 'What sweet food do honeybees produce?', '꿀벌이 만드는 달콤한 음식은?'],
    o: [['果醬','果醬','Jam','잼'], ['楓糖','楓糖','Maple syrup','메이플 시럽'], ['蜂蜜','蜂蜜','Honey','꿀'], ['焦糖','焦糖','Caramel','캐러멜']] },
  { id: 'sc10', type: 'quiz', a: 1,
    q: ['鑽石係由邊種元素組成？', '鑽石是由哪種元素組成？', 'Diamonds are made of which element?', '다이아몬드를 이루는 원소는?'],
    o: [['鐵','鐵','Iron','철'], ['碳','碳','Carbon','탄소'], ['金','金','Gold','금'], ['銀','銀','Silver','은']] },
  { id: 'sc11', type: 'quiz', a: 0,
    q: ['地球圍繞太陽公轉一圈大概幾多日？', '地球繞太陽公轉一圈約幾天？', 'Roughly how many days does Earth take to orbit the Sun?', '지구가 태양을 한 바퀴 도는 데 걸리는 일수는?'],
    o: [['365 日','365 天','365 days','365일'], ['30 日','30 天','30 days','30일'], ['180 日','180 天','180 days','180일'], ['500 日','500 天','500 days','500일']] },
  { id: 'sc12', type: 'quiz', a: 3,
    q: ['八爪魚有幾隻心臟？', '章魚有幾顆心臟？', 'How many hearts does an octopus have?', '문어의 심장은 몇 개인가요?'],
    o: [['1','1','1','1'], ['2','2','2','2'], ['4','4','4','4'], ['3','3','3','3']] },
  { id: 'sc13', type: 'quiz', a: 2,
    q: ['光速定音速快啲？', '光速還是音速比較快？', 'Which travels faster: light or sound?', '빛과 소리 중 더 빠른 것은?'],
    o: [['音速','音速','Sound','소리'], ['一樣快','一樣快','Same speed','같다'], ['光速','光速','Light','빛'], ['睇天氣','看天氣','Depends on wind','바람에 따라 다름']] },
  { id: 'sc14', type: 'quiz', a: 1,
    q: ['羅馬數字「X」代表幾多？', '羅馬數字「X」代表多少？', 'What number is the Roman numeral "X"?', '로마 숫자 "X"는 얼마인가요?'],
    o: [['5','5','5','5'], ['10','10','10','10'], ['50','50','50','50'], ['100','100','100','100']] },
  { id: 'sc15', type: 'quiz', a: 0,
    q: ['世界上最大嘅海洋係？', '世界上最大的海洋是？', 'Which is the largest ocean on Earth?', '세계에서 가장 큰 바다는?'],
    o: [['太平洋','太平洋','Pacific Ocean','태평양'], ['大西洋','大西洋','Atlantic Ocean','대서양'], ['印度洋','印度洋','Indian Ocean','인도양'], ['北冰洋','北冰洋','Arctic Ocean','북극해']] },
  { id: 'sc16', type: 'quiz', a: 2,
    q: ['植物進行光合作用主要需要咩？', '植物進行光合作用主要需要什麼？', 'What energy source drives photosynthesis?', '식물 광합성에 꼭 필요한 에너지는?'],
    o: [['月光','月光','Moonlight','달빛'], ['音樂','音樂','Music','음악'], ['陽光','陽光','Sunlight','햇빛'], ['雪花','雪花','Snow','눈']] },

  // ---- 4. Quick Math, Variety Traps & Observation (16) ----
  { id: 'tr01', type: 'trap', a: 1,
    q: ['一公斤鐵同一公斤棉花，邊樣重啲？', '一公斤鐵與一公斤棉花，哪個重？', 'Which is heavier: 1kg of iron or 1kg of cotton?', '철 1kg과 솜 1kg 중 더 무거운 것은?'],
    o: [['鐵重啲','鐵比較重','Iron','철'], ['一樣重！','一樣重！','Same weight!','똑같다!'], ['棉花重啲','棉花比較重','Cotton','솜'], ['睇濕度','看濕度','Depends on mood','기분 따라']] },
  { id: 'tr02', type: 'trap', a: 2,
    q: ['跑步比賽你啱啱爬過第 2 名，你依家第幾？', '賽跑剛超過第 2 名，你現在第幾？', 'You pass 2nd place in a race. What place are you?', '달리기에서 2등을 제치면 몇 등인가요?'],
    o: [['第 1 名','第 1 名','1st place','1등'], ['第 3 名','第 3 名','3rd place','3등'], ['第 2 名！','第 2 名！','2nd place!','2등!'], ['第 4 名','第 4 名','4th place','4등']] },
  { id: 'tr03', type: 'quiz', a: 0,
    q: ['心算：7 × 8 = ?','心算：7 × 8 = ?','Quick math: 7 × 8 = ?','암산: 7 × 8 = ?'],
    o: [['56','56','56','56'], ['54','54','54','54'], ['48','48','48','48'], ['64','64','64','64']] },
  { id: 'tr04', type: 'quiz', a: 3,
    q: ['心算：100 - 37 = ?','心算：100 - 37 = ?','Quick math: 100 - 37 = ?','암산: 100 - 37 = ?'],
    o: [['73','73','73','73'], ['67','67','67','67'], ['53','53','53','53'], ['63','63','63','63']] },
  { id: 'tr05', type: 'trap', a: 1,
    q: ['邊個月分有 28 日？', '哪個月份有 28 天？', 'Which month has 28 days?', '28일이 있는 달은?'],
    o: [['只有 2 月','只有 2 月','Only February','2월만'], ['12 個月都有！','12 個月都有！','All 12 months!','12달 모두!'], ['只有 1 月','只有 1 月','Only January','1월만'], ['冇月份有','沒有月份','None','없음']] },
  { id: 'tr06', type: 'quiz', a: 2,
    q: ['心算：9 × 6 = ?','心算：9 × 6 = ?','Quick math: 9 × 6 = ?','암산: 9 × 6 = ?'],
    o: [['56','56','56','56'], ['48','48','48','48'], ['54','54','54','54'], ['63','63','63','63']] },
  { id: 'tr07', type: 'taboo', a: 0,
    q: ['千祈唔好撳「泳池」以外嘅安全字！', '快選一個「乾爽」安全答案！', 'Quick! Pick the safe, DRY word!', '빠르게 "뽀송한" 안전한 단어를 고르세요!'],
    o: [['大毛巾','大毛巾','Dry Towel','마른 수건'], ['水炸彈','水炸彈','Water Bomb','물폭탄'], ['跳水台','跳水台','Diving Board','다이빙대'], ['大水桶','大水桶','Ice Bucket','물양동이']] },
  { id: 'tr08', type: 'trap', a: 3,
    q: ['你喺飛椅上睇到泳池有咩動物飄緊？', '你在飛椅旁看到泳池漂著什麼？', 'Look at the pool! What yellow toy floats there?', '수영장에 떠 있는 노란 장난감은?'],
    o: [['大白鯊','大白鯊','Great Shark','상어'], ['河馬','河馬','Hippo','하마'], ['企鵝','企鵝','Penguin','펭귄'], ['黃色小鴨！','黃色小鴨！','Rubber Duck!','러버덕!']] },
  { id: 'tr09', type: 'quiz', a: 1,
    q: ['心算：12 × 4 = ?','心算：12 × 4 = ?','Quick math: 12 × 4 = ?','암산: 12 × 4 = ?'],
    o: [['44','44','44','44'], ['48','48','48','48'], ['52','52','52','52'], ['36','36','36','36']] },
  { id: 'tr10', type: 'quiz', a: 0,
    q: ['三角形內角加埋總共幾多度？', '三角形內角總和是幾度？', 'What do a triangle’s interior angles sum to?', '삼각형 세 내각의 합은?'],
    o: [['180°','180°','180°','180°'], ['90°','90°','90°','90°'], ['360°','360°','360°','360°'], ['270°','270°','270°','270°']] },
  { id: 'tr11', type: 'trap', a: 2,
    q: ['飛椅正前方共有幾張椅子並排？', '飛椅台上總共有幾張椅子？', 'Count the chairs in a row on this stage!', '무대 위 의자는 모두 몇 개인가요?'],
    o: [['2 張','2 張','2 chairs','2개'], ['3 張','3 張','3 chairs','3개'], ['4 張！','4 張！','4 chairs!','4개!'], ['6 張','6 張','6 chairs','6개']] },
  { id: 'tr12', type: 'quiz', a: 1,
    q: ['一個標準骰仔有幾多個面？', '一顆標準骰子有幾個面？', 'How many faces does a standard die have?', '보통 주사위의 면은 몇 개?'],
    o: [['4','4','4','4'], ['6','6','6','6'], ['8','8','8','8'], ['12','12','12','12']] },
  { id: 'tr13', type: 'quiz', a: 3,
    q: ['紅色加黃色溝埋會變咩色？', '紅色加黃色會變成什麼顏色？', 'Mixing red and yellow paint gives…', '빨강과 노랑을 섞으면?'],
    o: [['紫色','紫色','Purple','보라색'], ['藍色','藍色','Blue','파란색'], ['綠色','綠色','Green','초록색'], ['橙色！','橙色！','Orange!','주황색!']] },
  { id: 'tr14', type: 'quiz', a: 0,
    q: ['心算：81 ÷ 9 = ?','心算：81 ÷ 9 = ?','Quick math: 81 ÷ 9 = ?','암산: 81 ÷ 9 = ?'],
    o: [['9','9','9','9'], ['8','8','8','8'], ['7','7','7','7'], ['10','10','10','10']] },
  { id: 'tr15', type: 'taboo', a: 2,
    q: ['「誰最有可能先濕身？」快揀安全答案！', '快選一個「唔會背叛」嘅保險隊友！', 'Quick! Who’s the safest RM partner to trust?', '가장 믿을 만한 안전 파트너는?'],
    o: [['偷笑嘅光洙','偷笑的光洙','Smirking Kwang-soo','웃는 광수'], ['鬼祟嘅哈哈','鬼祟的 Haha','Sneaky Haha','수상한 하하'], ['王牌智孝！','王牌智孝！','Ace Ji-hyo!','에이스 지효!'], ['發抖嘅錫辰','發抖的錫辰','Shaking Suk-jin','떠는 석진']] },
  { id: 'tr16', type: 'quiz', a: 1,
    q: ['一打（dozen）有幾多個？', '一打總共有幾個？', 'How many items are in a dozen?', '한 다스는 몇 개인가요?'],
    o: [['10','10','10','10'], ['12','12','12','12'], ['14','14','14','14'], ['24','24','24','24']] }
];

const ALL_STATIC_BANK = RAW_BANK.concat(EXTRA_BANK);
const LANG_INDEX = { 'yue-HK': 0, 'zh-TW': 1, en: 2, ko: 3 };

function shuffleArray(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function makeNumericOptions(answer) {
  const set = new Set([answer]);
  const offsets = shuffleArray([-12, -10, -7, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 7, 10, 12]);
  for (let i = 0; i < offsets.length && set.size < 4; i += 1) {
    const cand = answer + offsets[i];
    if (cand >= 0) set.add(cand);
  }
  let fallback = answer + 1;
  while (set.size < 4) {
    set.add(fallback);
    fallback += 1;
  }
  const arr = shuffleArray(Array.from(set));
  return {
    answerIdx: arr.indexOf(answer),
    rawO: arr.map((v) => [String(v), String(v), String(v), String(v)])
  };
}

function buildProcQuestion(templateId, sceneCtx = {}) {
  const mult = Math.max(1, Number(sceneCtx.multiplier) || 1);
  const scale = mult >= 2.5 ? 2 : 1;

  if (templateId === 'proc_math') {
    const op = Math.floor(Math.random() * 4);
    let a = 0;
    let b = 0;
    let ans = 0;
    let expr = '';
    if (op === 0) {
      a = (12 + Math.floor(Math.random() * 38)) * scale;
      b = (9 + Math.floor(Math.random() * 31)) * scale;
      ans = a + b;
      expr = `${a} + ${b}`;
    } else if (op === 1) {
      a = (35 + Math.floor(Math.random() * 65)) * scale;
      b = 8 + Math.floor(Math.random() * Math.min(30, a - 10));
      ans = a - b;
      expr = `${a} - ${b}`;
    } else if (op === 2) {
      a = 4 + Math.floor(Math.random() * (mult >= 2 ? 9 : 6));
      b = 3 + Math.floor(Math.random() * 7);
      ans = a * b;
      expr = `${a} × ${b}`;
    } else {
      b = 3 + Math.floor(Math.random() * 7);
      ans = 3 + Math.floor(Math.random() * (mult >= 2 ? 12 : 8));
      a = b * ans;
      expr = `${a} ÷ ${b}`;
    }
    const { answerIdx, rawO } = makeNumericOptions(ans);
    return {
      id: `pm_${expr}`,
      type: 'quiz',
      answer: answerIdx,
      rawQ: [
        `極速心算：${expr} = ?`,
        `極速心算：${expr} = ?`,
        `Quick math: ${expr} = ?`,
        `암산: ${expr} = ?`
      ],
      rawO
    };
  }

  if (templateId === 'proc_seq') {
    const step = (2 + Math.floor(Math.random() * 6)) * (Math.random() < 0.35 ? -1 : 1);
    const start = step > 0 ? 2 + Math.floor(Math.random() * 14) : 40 + Math.floor(Math.random() * 30);
    const n1 = start;
    const n2 = start + step;
    const n3 = start + step * 2;
    const n4 = start + step * 3;
    const ans = start + step * 4;
    const { answerIdx, rawO } = makeNumericOptions(ans);
    return {
      id: `ps_${n1}_${step}`,
      type: 'quiz',
      answer: answerIdx,
      rawQ: [
        `搵規律：${n1}, ${n2}, ${n3}, ${n4}, ?`,
        `找規律：${n1}, ${n2}, ${n3}, ${n4}, ?`,
        `Next number: ${n1}, ${n2}, ${n3}, ${n4}, ?`,
        `다음 숫자: ${n1}, ${n2}, ${n3}, ${n4}, ?`
      ],
      rawO
    };
  }

  if (templateId === 'proc_stroop') {
    const palette = [
      { id: 'blue',  n: ['藍色', '藍色', 'Blue', '파랑'], e: '🔵' },
      { id: 'red',   n: ['紅色', '紅色', 'Red', '빨강'], e: '🔴' },
      { id: 'green', n: ['綠色', '綠色', 'Green', '초록'], e: '🟢' },
      { id: 'gold',  n: ['黃色', '黃色', 'Yellow', '노랑'], e: '🟡' }
    ];
    const target = palette[Math.floor(Math.random() * palette.length)];
    const fake = palette.filter((p) => p.id !== target.id)[Math.floor(Math.random() * 3)];
    const opts = shuffleArray(palette);
    return {
      id: `pst_${target.id}_${fake.id}`,
      type: 'trap',
      answer: opts.findIndex((p) => p.id === target.id),
      rawQ: [
        `錯覺挑戰！快揀【${target.n[0]}】粒波（唔好睇 ${fake.e}！）`,
        `錯覺挑戰！快選【${target.n[1]}】圓點（別看 ${fake.e}！）`,
        `Stroop check! Tap ${target.n[2]} (ignore ${fake.e})!`,
        `색깔 퀴즈! [${target.n[3]}]을 고르세요 (${fake.e} 주의)!`
      ],
      rawO: opts.map((p) => [
        `${p.e} ${p.n[0]}`,
        `${p.e} ${p.n[1]}`,
        `${p.e} ${p.n[2]}`,
        `${p.e} ${p.n[3]}`
      ])
    };
  }

  if (templateId === 'proc_scene_color') {
    const seatColors = [
      ['天藍色', '天藍色', 'Sky Blue', '하늘색'],
      ['橙色', '橙色', 'Orange', '주황색'],
      ['綠色', '綠色', 'Green', '초록색'],
      ['粉紅色', '粉紅色', 'Pink / Red', '핑크 / 빨강']
    ];
    const idx = Math.floor(Math.random() * 4);
    const num = idx + 1;
    const shuffled = shuffleArray([0, 1, 2, 3]);
    return {
      id: `psc_color_${num}`,
      type: 'trap',
      answer: shuffled.indexOf(idx),
      rawQ: [
        `現場觀察：由左數起第 ${num} 張飛椅係咩色？`,
        `現場觀察：由左數起第 ${num} 張飛椅是什麼色？`,
        `Look at the stage! What color is Chair #${num}?`,
        `무대 관찰! 왼쪽에서 ${num}번 의자 색깔은?`
      ],
      rawO: shuffled.map((ci) => seatColors[ci])
    };
  }

  if (templateId === 'proc_scene_puddle') {
    const puddleSeat = Number(sceneCtx.puddleSeat) || 2;
    const choices = shuffleArray([1, 2, 3, 4]);
    return {
      id: `psc_puddle_${puddleSeat}`,
      type: 'trap',
      answer: choices.indexOf(puddleSeat),
      rawQ: [
        '現場觀察：地下嗰灘濕水漬喺邊張飛椅前面？',
        '現場觀察：地上的水窪在哪張飛椅前面？',
        'Look closely! Which chair has a wet puddle in front?',
        '무대 바닥 물웅덩이는 몇 번 의자 앞인가요?'
      ],
      rawO: choices.map((n) => [`#${n} 號椅`, `#${n} 號椅`, `Chair #${n}`, `${n}번 의자`])
    };
  }

  if (templateId === 'proc_scene_duck') {
    const duckSeat = Number(sceneCtx.duckSeat) || 4;
    const choices = shuffleArray([1, 2, 3, 4]);
    return {
      id: `psc_duck_${duckSeat}`,
      type: 'trap',
      answer: choices.indexOf(duckSeat),
      rawQ: [
        '現場觀察：黃色小鴨飄喺邊張飛椅隔離？',
        '現場觀察：黃色小鴨漂在哪張飛椅旁邊？',
        'Look at the pool! Which chair is the rubber duck near?',
        '수영장 러버덕은 몇 번 의자 옆에 있나요?'
      ],
      rawO: choices.map((n) => [`#${n} 號椅`, `#${n} 號椅`, `Chair #${n}`, `${n}번 의자`])
    };
  }

  // proc_scene_alive
  const alive = Math.max(1, Math.min(4, Number(sceneCtx.aliveCount) || 4));
  const choices = shuffleArray([1, 2, 3, 4]);
  return {
    id: `psc_alive_${alive}`,
    type: 'quiz',
    answer: choices.indexOf(alive),
    rawQ: [
      '現場觀察：依家台上仲有幾多位成員乾爽在席？',
      '現場觀察：現在台上還有幾位成員乾爽在席？',
      'Count right now: how many players are still dry on chairs?',
      '지금 의자에 남아 있는(젖지 않은) 멤버 수는?'
    ],
    rawO: choices.map((n) => [`${n} 位`, `${n} 位`, `${n} player${n === 1 ? '' : 's'}`, `${n}명`])
  };
}

const PROC_TEMPLATES = [
  'proc_math',
  'proc_seq',
  'proc_stroop',
  'proc_scene_color',
  'proc_scene_puddle',
  'proc_scene_duck',
  'proc_scene_alive'
];

function loadDeckState() {
  try {
    const raw = localStorage.getItem(DECK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.deck)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveDeckState(st) {
  try {
    localStorage.setItem(DECK_KEY, JSON.stringify(st));
  } catch {}
}

let deckState = loadDeckState() || { deck: [], recent: [], lastProc: '' };

function refillDeck() {
  const allIds = ALL_STATIC_BANK.map((q) => q.id);
  const recentSet = new Set((deckState.recent || []).slice(-MAX_RECENT_HISTORY));
  let fresh = shuffleArray(allIds);
  const safe = fresh.filter((id) => !recentSet.has(id));
  const tail = fresh.filter((id) => recentSet.has(id));
  deckState.deck = safe.concat(tail);
}

export const TOTAL_FC_QUESTIONS = ALL_STATIC_BANK.length;

export function drawNextFcQuestion(sceneCtx = null) {
  // ~40% dynamic procedural / live 3D scene-state rounds for endless variety
  if (Math.random() < 0.40) {
    const candidates = PROC_TEMPLATES.filter((tpl) => tpl !== deckState.lastProc);
    const tpl = candidates[Math.floor(Math.random() * candidates.length)] || 'proc_math';
    deckState.lastProc = tpl;
    saveDeckState(deckState);
    return buildProcQuestion(tpl, sceneCtx || {});
  }

  if (!deckState.deck || deckState.deck.length === 0) {
    refillDeck();
  }
  const nextId = deckState.deck.shift();
  const qObj = ALL_STATIC_BANK.find((q) => q.id === nextId) || ALL_STATIC_BANK[0];
  deckState.recent = (deckState.recent || []).concat(qObj.id).slice(-MAX_RECENT_HISTORY);
  deckState.lastProc = '';
  saveDeckState(deckState);
  return {
    id: qObj.id,
    type: qObj.type,
    answer: qObj.a,
    rawQ: qObj.q,
    rawO: qObj.o
  };
}

export function getFcQuestionText(qObj, lang) {
  const idx = LANG_INDEX[lang] ?? 0;
  return qObj?.rawQ?.[idx] || qObj?.rawQ?.[2] || '';
}

export function getFcQuestionOptions(qObj, lang) {
  const idx = LANG_INDEX[lang] ?? 0;
  if (!qObj?.rawO) return ['', '', '', ''];
  return qObj.rawO.map((pair) => pair[idx] || pair[2] || '');
}

