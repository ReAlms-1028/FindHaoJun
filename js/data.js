/* 找浩峻！— 人物、场景与文案数据（全部为本地静态数据） */
(function () {
  'use strict';

  const QUOTE_BANK = {
    study: '我学个屁习',
    privacy: '我刚才把你们聊天看了一遍，以后请不要把家人姓名发来发去，我也警告⚠️马浩峻本人了',
    cheer: '马浩峻！马浩峻！我们喜！欢！你！',
    praise: '你真的太帅了，真的太帅了，真是又帅又可爱，真的非常帅',
    dad: '马浩峻的爸爸叫什么',
    sorry: '苏帕对不起',
    gaokao: '马浩峻高考考了376分',
    stream: '今日直播不小心把母亲发脾气的声音给录了进去，为了不丢死人，从明天起进行闭麦直播游戏，给你们带来不便，敬请谅解',
    dishes: '是你逼我的，我报菜名',
    kashiwagi: '柏木美亚我爱你',
    guarantee: '保证个屁书'
  };
  // 金句签筒：每支签对应一份小奖励；文案只用于展示，效果在 js/game.js 里结算
  const QUOTE_FORTUNES = {
    study: { title: '劳逸结合签', reward: '+40 分 · 暂停不是偷懒，是给大脑放个假。', effect: 'score', amount: 40 },
    privacy: { title: '家事保密签', reward: '幸福雷达 +1 次 · 家人姓名只在游戏里用，别在聊天里发来发去。', effect: 'radar', amount: 1 },
    cheer: { title: '亲友应援签', reward: '「应援加速」6 秒 · 亲友团的爱已送达。', effect: 'boost', seconds: 6, boostName: '应援加速' },
    praise: { title: '颜值认证签', reward: '「自信光环」7 秒 · 帅得有理有据。', effect: 'boost', seconds: 7, boostName: '自信光环' },
    dad: { title: '老爸抽查签', reward: '+80 分 · 记牢：马浩峻的爸爸叫马冲。', effect: 'score', amount: 80 },
    sorry: { title: '友好道歉签', reward: '+60 分 · 苏帕对不起——真诚永远加分。', effect: 'score', amount: 60 },
    gaokao: { title: '高考纪念签', reward: '「超常发挥」加速 8 秒 · 人生不止一张卷子。', effect: 'boost', seconds: 8, boostName: '超常发挥' },
    stream: { title: '闭麦直播签', reward: '「闭麦静心」加速 6 秒 · 今天先闭麦，好运不闭麦。', effect: 'boost', seconds: 6, boostName: '闭麦静心' },
    dishes: { title: '报菜名签', reward: '+90 分 · 是你逼我的，我报菜名——报完菜名，手气更旺。', effect: 'score', amount: 90 },
    kashiwagi: { title: '本命应援签', reward: '「本命应援」加速 8 秒 · 柏木美亚，爱意已送达。', effect: 'boost', seconds: 8, boostName: '本命应援' },
    guarantee: { title: '保证书签', reward: '幸福雷达 +1 次 · 保证个屁书，机会要自己握在手里。', effect: 'radar', amount: 1 }
  };
  const HAOJUN_QUOTES = Object.keys(QUOTE_BANK).map(function (key) { return QUOTE_BANK[key]; });

  const PALETTES = [
    { primary: '#ff7a45', dark: '#a33c1d', pale: '#ffe2d2' },
    { primary: '#ff6f9f', dark: '#a53259', pale: '#ffe0eb' },
    { primary: '#ffbd3d', dark: '#966010', pale: '#fff0c4' },
    { primary: '#4fa58f', dark: '#22614f', pale: '#d9f1e8' },
    { primary: '#ef7e76', dark: '#963e39', pale: '#ffe1dc' },
    { primary: '#e56aa5', dark: '#88305f', pale: '#fde0ee' },
    { primary: '#5f92dc', dark: '#2f5392', pale: '#deebff' },
    { primary: '#3bb9ad', dark: '#1c6b64', pale: '#d7f5f1' },
    { primary: '#6687d7', dark: '#2f4c8c', pale: '#dee9ff' },
    { primary: '#51b893', dark: '#22634b', pale: '#dbf3e8' },
    { primary: '#e8a034', dark: '#8e5a12', pale: '#ffebc9' },
    { primary: '#8a76e6', dark: '#4c3aa4', pale: '#e8e2ff' },
    { primary: '#7da9e8', dark: '#3d619c', pale: '#e2eeff' },
    { primary: '#d6a643', dark: '#6e4a16', pale: '#fff0c8' },
    { primary: '#e94f37', dark: '#82261b', pale: '#ffe0d5' },
    { primary: '#5b4bc4', dark: '#2b2170', pale: '#e6e0ff' }
  ];

  /*
   * 13 位家人 + 三位好友（isFriend: true，只一起找，不参与普通 30% 写谱掉落）。
   * 好友陈俊甫有专属必掉谱面：马浩峻写的「宛城，炎上！！」。
   * x / z 是人物在幸福里社区里的坐标；landmark 决定小家/地标的造型。
   * look 里的字段交给 world.js 搭低多边形小人。
   */
  const HAOJUN_FAMILY = [
    {
      id: 'dad', relation: '爸爸', name: '马冲', icon: '🥟',
      station: '浩峻早餐铺', zone: '社区西北角', landmark: 'breakfast',
      hint: '蒸笼冒着热气，他在早餐铺门口给你留了最香的肉包。',
      trait: '家里的定海神针', x: -15.2, z: -6.5, palette: 0,
      look: { shirt: '#ff8a4c', pants: '#3e527c', hair: '#30222b', hairStyle: 'short', accessory: 'apron', scale: 1.04 }
    },
    {
      id: 'mom', relation: '妈妈', name: '秦丽芳', icon: '🌷',
      station: '幸福花园', zone: '社区北侧', landmark: 'garden',
      hint: '花开得正热闹，她在花园的拱门下笑着等你。',
      trait: '温柔大管家', x: 0, z: -10.4, palette: 1,
      look: { shirt: '#ff7da0', pants: '#586b9e', hair: '#3b252e', hairStyle: 'long', accessory: 'pearls', scale: 1.0 }
    },
    {
      id: 'sister', relation: '妹妹', name: '马思雯', icon: '🍦',
      station: '思雯甜品屋', zone: '社区东北角', landmark: 'sweet',
      hint: '甜品屋门口飘着奶油香，她在冰激凌招牌下挑糖果。',
      trait: '古灵精怪小馋猫', x: 10.1, z: -8.6, palette: 2,
      look: { shirt: '#ffd25e', pants: '#7d5cc6', hair: '#3a232b', hairStyle: 'bob', clips: true, accessory: 'collar', scale: 0.92 }
    },
    {
      id: 'grandpa', relation: '爷爷', name: '马义', icon: '♟️',
      station: '松风棋亭', zone: '社区西侧', landmark: 'chess',
      hint: '棋盘上杀得正欢，他在红顶棋亭里摇着蒲扇。',
      trait: '棋亭常驻军师', x: -16.0, z: 1.7, palette: 3,
      look: { shirt: '#7fb7a4', pants: '#5f6178', hair: '#c9c7cc', hairStyle: 'bald', moustache: true, glasses: true, scale: 0.98 }
    },
    {
      id: 'grandma', relation: '奶奶', name: '王同娟', icon: '🥬',
      station: '同娟菜园', zone: '社区西南角', landmark: 'veggie',
      hint: '小菜园绿油油一片，她正提着篮子摘最新鲜的青菜。',
      trait: '菜园里的总司令', x: -11.8, z: 9.6, palette: 4,
      look: { shirt: '#f28a7d', pants: '#6a5776', hair: '#c9c7cc', hairStyle: 'bun', glasses: true, accessory: 'collar', scale: 0.94 }
    },
    {
      id: 'waipo', relation: '姥姥', name: '苗秀芹', icon: '💃',
      station: '晚风舞场', zone: '社区南侧', landmark: 'dance',
      hint: '彩色舞池的音乐正响，她可是广场舞的领队。',
      trait: '广场舞C位领队', x: -3.2, z: 11.6, palette: 5,
      look: { shirt: '#f26c8e', pants: '#3b466c', hair: '#47303a', hairStyle: 'bun', accessory: 'pearls', scale: 0.95 }
    },
    {
      id: 'waiye', relation: '姥爷', name: '秦启亮', icon: '🎣',
      station: '启亮鱼塘', zone: '社区东南侧', landmark: 'pond',
      hint: '鱼塘边支着一根鱼竿，他正眯着眼等鱼儿上钩。',
      trait: '姜太公级钓鱼佬', x: 6.3, z: 11.6, palette: 6,
      look: { shirt: '#6f9cde', pants: '#4e5370', hair: '#d5d2d2', hairStyle: 'bald', moustache: true, accessory: 'collar', scale: 0.97 }
    },
    {
      id: 'dayi', relation: '大姨', name: '秦丽萍', icon: '🍵',
      station: '丽萍茶铺', zone: '社区东侧', landmark: 'tea',
      hint: '茶铺里飘着茉莉香，她刚泡好一壶热茶。',
      trait: '茶铺消息灵通人士', x: 16.3, z: 3.2, palette: 7,
      look: { shirt: '#54c1b0', pants: '#76558b', hair: '#38262e', hairStyle: 'long', earrings: true, scale: 0.98 }
    },
    {
      id: 'yifu', relation: '姨夫', name: '李永峰', icon: '🔧',
      station: '永峰车铺', zone: '社区东北侧', landmark: 'repair',
      hint: '车铺门口摆着轮胎和扳手，他正在给自行车打气。',
      trait: '万能修理大师', x: 15.3, z: -4.1, palette: 8,
      look: { shirt: '#6994d8', pants: '#474a60', hair: '#2f232a', hairStyle: 'short', accessory: 'collar', scale: 1.05 }
    },
    {
      id: 'gugu', relation: '姑姑', name: '马婷', icon: '🌻',
      station: '马婷花店', zone: '社区最北侧', landmark: 'flower',
      hint: '花店被鲜花围了个圈，她正抱着一大束向日葵。',
      trait: '浪漫花艺师', x: 2.2, z: -14.0, palette: 9,
      look: { shirt: '#63c3a7', pants: '#6d5582', hair: '#4c2d37', hairStyle: 'long', accessory: 'sunflower', scale: 0.97 }
    },
    {
      id: 'gufu', relation: '姑夫', name: '庆章', icon: '🏀',
      station: '庆章球场', zone: '社区西北侧', landmark: 'court',
      hint: '篮球场今天特别热闹，他正在练一个漂亮的三分球。',
      trait: '球场气氛组组长', x: -8.3, z: -11.4, palette: 10,
      look: { shirt: '#f1b743', pants: '#3f4c70', hair: '#2c2027', hairStyle: 'short', accessory: 'collar', scale: 1.06 }
    },
    {
      id: 'biaoge', relation: '表哥', name: '利锦山', icon: '🕹️',
      station: '锦山游戏厅', zone: '社区东南角', landmark: 'arcade',
      hint: '游戏厅的霓虹灯一闪一闪，他正在挑战最高分。',
      trait: '游戏厅常胜将军', x: 14.3, z: 9.1, palette: 11,
      look: { shirt: '#8b77e8', pants: '#3c3d58', hair: '#2c2027', hairStyle: 'cap', cap: '#ffd15a', accessory: 'collar', scale: 1.02 }
    },
    {
      id: 'biaojie', relation: '表姐', name: '马烁棋', icon: '📚',
      station: '烁棋书屋', zone: '社区东侧', landmark: 'book',
      hint: '书屋门口摞着一叠绘本，她正靠在窗边看得入迷。',
      trait: '书屋里的故事大王', x: 8.9, z: -1.0, palette: 12,
      look: { shirt: '#8fb2f4', pants: '#f0a5c0', hair: '#3a2430', hairStyle: 'bob', glasses: true, accessory: 'book', scale: 0.96 }
    },
    {
      id: 'meixige', relation: '好友', name: '梅西哥', icon: '🪨', isFriend: true,
      station: '钟离应援茶座', zone: '社区正南侧', landmark: 'zhongli',
      hint: '茶座挂着岩王帝君的应援牌，梅西哥正捧着钟离的周边，等你来喝茶。',
      trait: '钟离铁杆同好', x: 0, z: 15.4, palette: 13,
      look: { shirt: '#3a3132', pants: '#28222e', hair: '#34231f', hairStyle: 'short', accessory: 'suit', scale: 1.05 }
    },
    {
      id: 'ajun', relation: '好友', name: '陈俊甫', icon: '🔥', isFriend: true,
      station: '放学后的黑板', zone: '社区西南角', landmark: 'classroom',
      hint: '放学后的教室里，黑板被拍得啪啪响——阿俊正对着黑板打「宛城，炎上！！」。',
      trait: '宛城，炎上！！黑板鼓手', x: -16.9, z: 6.4, palette: 14,
      quotes: ['我帅不帅？', '快放我进去，不然我就把这里的机子全部砸掉', '拉屎拉屎拉屎'],
      chatTitle: '黑板前的阿俊', chatIntro: '粉笔灰还没落下，陈俊甫又抬手拍向黑板上的「宛城，炎上！！」，节奏打得正响。',
      chatNote: '他一抬下巴，甩了甩额前的头发——看来对自己的帅气很有把握。',
      guaranteedChart: 'wancheng',
      look: { shirt: '#e24b34', pants: '#3d3550', hair: '#2d2025', hairStyle: 'short', accessory: 'band', ears: true, scale: 1.03 }
    },
    {
      id: 'mhaoji', relation: '好友', name: 'm-号机', icon: '🎮', isFriend: true,
      station: '中二节奏机台', zone: '社区东北角', landmark: 'chunithm',
      hint: '机台边传来震耳的「天魔咆哮」，还飘着一股很有存在感的体味。旁边的人已经默默捂鼻挪远了。',
      trait: '天魔咆哮 · 中二节奏玩家', x: 17.2, z: -8.6, palette: 15,
      quotes: ['天——魔——咆——哮——！！', 'Acid God，再来一把！', '（旁边的人默默捂住了鼻子，把椅子挪远了三格。）'],
      chatTitle: '机台前的 m-号机', chatIntro: '屏幕亮起「Acid God」的选曲画面，m-号机深吸一口气，双手扣紧了机台边缘。',
      chatNote: '音浪很大，体味也不小；旁边几位街坊的表情逐渐统一，脚步不约而同地往远处挪了三格。',
      guaranteedChart: null,
      look: { shirt: '#5147b8', pants: '#2d2a45', hair: '#252033', hairStyle: 'cap', cap: '#6ee7ea', glasses: true, accessory: 'collar', scale: 1.02 }
    }
  ];

  const HAOJUN_AVATAR = {
    id: 'haojun', relation: '你', name: '马浩峻', icon: '🌟',
    look: {
      shirt: '#ff8fa8', pants: '#384b78', hair: '#2b1d26', hairStyle: 'short',
      gift: '#ff8fa8', accessory: 'polo', scale: 1.07
    },
    palette: { primary: '#ff8fa8', dark: '#9c3757', pale: '#ffe0e9' }
  };

  const EVENT_ORDER = ['quiz', 'cheer', 'dance', 'praise', 'quote'];

  /*
   * 浩峻写谱掉落池。每找到一个真正的家人，有 30% 概率掉落其中一张；
   * 抽中后按 weight 再次抽取：10 张普通谱面各 9.6%，2 张稀有谱面各 2%。
   */
  const CHART_POOL = [
    { id: 'odd_dice', title: 'Odd Dice [ULTIMA 16]', name: 'Odd Dice', difficulty: 'ULTIMA 16', rare: false, weight: 9.6, color: '#ff8a5c' },
    { id: 'aegisfortia', title: 'Aegisfortia [ULTIMA 17]', name: 'Aegisfortia', difficulty: 'ULTIMA 17', rare: false, weight: 9.6, color: '#4d9de0' },
    { id: 'please_input_title', title: '请输入标题 [ULTIMA 15+]', name: '请输入标题', difficulty: 'ULTIMA 15+', rare: false, weight: 9.6, color: '#b28df3' },
    { id: 'anu', title: 'ANU [ULTIMA 19]', name: 'ANU', difficulty: 'ULTIMA 19', rare: false, weight: 9.6, color: '#f06595' },
    { id: 'tapioca', title: 'TAPIOCA [ULTIMA 15+]', name: 'TAPIOCA', difficulty: 'ULTIMA 15+', rare: false, weight: 9.6, color: '#f4a261' },
    { id: 'mars_mission', title: '打火星任命，打扫我的厕所！！[ULTIMA 20]', name: '打火星任命，打扫我的厕所！！', difficulty: 'ULTIMA 20', rare: false, weight: 9.6, color: '#e76f51' },
    { id: 'wancheng', title: '宛城，炎上！！[ULTIMA 15+]', name: '宛城，炎上！！', difficulty: 'ULTIMA 15+', rare: false, weight: 9.6, color: '#e63946', author: '马浩峻', authorNote: '马浩峻亲笔写的谱面 · 阿俊对话必掉' },
    { id: 'girls_exe', title: 'girls.exe [ULTIMA 16]', name: 'girls.exe', difficulty: 'ULTIMA 16', rare: false, weight: 9.6, color: '#ef7bb8' },
    { id: 'younithm', title: 'YOUNITHM [Re:Master 15+]', name: 'YOUNITHM', difficulty: 'Re:Master 15+', rare: true, weight: 2, color: '#ffcf33' },
    { id: 'melodiniq', title: 'Melodiniq [Re:Master 15+]', name: 'Melodiniq', difficulty: 'Re:Master 15+', rare: false, weight: 9.6, color: '#2ec4b6' },
    { id: 'duplicity_shade', title: 'Duplicity Shade [Re:Master 15+]', name: 'Duplicity Shade', difficulty: 'Re:Master 15+', rare: false, weight: 9.6, color: '#7c6cf2' },
    { id: 'lost_requiem', title: 'Lost Requiem [Master 17]', name: 'Lost Requiem', difficulty: 'Master 17', rare: true, weight: 2, color: '#f2b134' }
  ];
  const CHART_DROP_RATE = 0.3;

  window.HaojunData = {
    quotes: HAOJUN_QUOTES,
    quoteBank: QUOTE_BANK,
    quoteFortunes: QUOTE_FORTUNES,
    palettes: PALETTES,
    family: HAOJUN_FAMILY,
    avatar: HAOJUN_AVATAR,
    eventOrder: EVENT_ORDER,
    chartPool: CHART_POOL,
    chartDropRate: CHART_DROP_RATE
  };
})();
