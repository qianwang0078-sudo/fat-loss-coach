// FitSculpt 数据存储、食物库与演示数据
window.FitData = (function () {
  const STORAGE_KEY = 'fitsculpt_state_v2';

  // 每 100g 常见减脂食物标准营养库
  const FOOD_PRESETS = [
    { group: '优质蛋白', name: '鸡胸肉（生/水煮）', cal: 133, p: 24.6, c: 0.5, f: 3.0 },
    { group: '优质蛋白', name: '瘦牛肉（牛腱/里脊）', cal: 125, p: 22.0, c: 0.0, f: 3.5 },
    { group: '优质蛋白', name: '基围虾 / 虾仁', cal: 93, p: 18.6, c: 2.0, f: 0.8 },
    { group: '优质蛋白', name: '三文鱼（生）', cal: 179, p: 20.0, c: 0.0, f: 10.5 },
    { group: '优质蛋白', name: '巴沙鱼 / 龙利鱼', cal: 85, p: 15.5, c: 0.0, f: 2.2 },
    { group: '优质蛋白', name: '全鸡蛋（约2个=100g）', cal: 144, p: 13.0, c: 1.1, f: 9.5 },
    { group: '优质蛋白', name: '纯蛋白（鸡蛋白）', cal: 52, p: 11.0, c: 0.7, f: 0.2 },
    { group: '优质蛋白', name: '无糖希腊酸奶', cal: 65, p: 10.0, c: 3.6, f: 0.7 },
    { group: '优质蛋白', name: '脱脂纯牛奶', cal: 35, p: 3.4, c: 5.0, f: 0.2 },
    { group: '优质蛋白', name: '北豆腐 / 老豆腐', cal: 98, p: 12.2, c: 1.5, f: 4.8 },
    { group: '优质蛋白', name: '乳清蛋白粉（1勺约30g）', cal: 390, p: 78.0, c: 7.0, f: 5.0 },

    { group: '复合碳水', name: '蒸白米饭（熟）', cal: 116, p: 2.6, c: 25.9, f: 0.3 },
    { group: '复合碳水', name: '糙米/杂粮饭（熟）', cal: 111, p: 2.6, c: 23.0, f: 0.9 },
    { group: '复合碳水', name: '即食纯燕麦片（干）', cal: 377, p: 13.5, c: 67.0, f: 6.7 },
    { group: '复合碳水', name: '蒸红薯 / 紫薯', cal: 86, p: 1.6, c: 20.1, f: 0.1 },
    { group: '复合碳水', name: '水煮甜玉米（可食部）', cal: 96, p: 3.4, c: 21.0, f: 1.2 },
    { group: '复合碳水', name: '全麦面包（无糖）', cal: 246, p: 9.0, c: 44.0, f: 3.5 },
    { group: '复合碳水', name: '荞麦面（熟）', cal: 99, p: 5.0, c: 21.4, f: 0.1 },
    { group: '复合碳水', name: '蒸土豆', cal: 77, p: 2.0, c: 17.5, f: 0.1 },
    { group: '复合碳水', name: '香蕉（去皮）', cal: 89, p: 1.1, c: 22.8, f: 0.3 },

    { group: '健康脂肪', name: '牛油果', cal: 160, p: 2.0, c: 8.5, f: 14.7 },
    { group: '健康脂肪', name: '原味巴旦木/杏仁', cal: 579, p: 21.0, c: 21.5, f: 49.9 },
    { group: '健康脂肪', name: '橄榄油（1勺约10g）', cal: 884, p: 0.0, c: 0.0, f: 100.0 },
    { group: '健康脂肪', name: '奇亚籽', cal: 486, p: 16.5, c: 42.1, f: 30.7 },

    { group: '低卡蔬菜水果', name: '西兰花（焯水）', cal: 34, p: 2.8, c: 6.6, f: 0.4 },
    { group: '低卡蔬菜水果', name: '菠菜 / 油麦菜 / 生菜', cal: 20, p: 2.2, c: 3.2, f: 0.3 },
    { group: '低卡蔬菜水果', name: '黄瓜 / 番茄', cal: 17, p: 0.8, c: 3.7, f: 0.2 },
    { group: '低卡蔬菜水果', name: '苹果 / 蓝莓', cal: 53, p: 0.4, c: 13.8, f: 0.2 }
  ];

  function getTodayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function defaultState() {
    return {
      profile: {
        gender: 'male',
        age: 28,
        height: 175,
        weight: 76.0,
        targetWeight: 69.0,
        bodyFat: 22.5,
        activity: 1.375,
        pace: 'standard',
        dietStyle: 'balanced'
      },
      dayType: 'training',
      weights: [
        { date: getTodayStr(0), weight: 76.0, bodyFat: 22.5, waist: 86.0, note: '初始记录' }
      ],
      foodLogs: [],
      workouts: [],
      planConfig: {
        equipment: 'gym',
        daysPerWeek: 4,
        level: 'intermediate'
      },
      aiConfig: {
        provider: 'local',
        model: 'gemini-2.5-flash',
        baseUrl: '',
        apiKey: ''
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        profile: { ...base.profile, ...(parsed.profile || {}) },
        planConfig: { ...base.planConfig, ...(parsed.planConfig || {}) },
        aiConfig: { ...base.aiConfig, ...(parsed.aiConfig || {}) }
      };
    } catch (e) {
      return defaultState();
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function createDemoData() {
    const state = defaultState();
    // 模拟 14 天科学减脂过程（含自然水分波动，真实趋势约 -0.55 kg/周）
    const wSeries = [
      [ -13, 77.2, 23.4, 87.5, '开启减脂计划' ],
      [ -12, 77.0, null, null, '' ],
      [ -11, 77.3, null, null, '昨晚吃得偏咸，水分略涨' ],
      [ -10, 76.8, 23.2, 87.0, '上肢力量+爬坡' ],
      [  -9, 76.6, null, null, '' ],
      [  -8, 76.7, null, null, '大重量练腿日，肌肉储水' ],
      [  -7, 76.4, 22.9, 86.5, '第一周复盘，腰围减1cm' ],
      [  -6, 76.5, null, null, '' ],
      [  -5, 76.2, null, null, '' ],
      [  -4, 76.0, 22.7, 86.2, '状态很好，力量未掉' ],
      [  -3, 76.3, null, null, '朋友聚餐略超碳水' ],
      [  -2, 75.9, null, null, '恢复干净饮食' ],
      [  -1, 75.7, 22.4, 85.8, '背肌+椭圆机30分' ],
      [   0, 75.6, 22.3, 85.5, '晨起空腹，精神不错' ]
    ];
    state.weights = wSeries.map(([off, weight, bodyFat, waist, note]) => ({
      date: getTodayStr(off),
      weight,
      bodyFat,
      waist,
      note
    }));
    state.profile.weight = 75.6;
    state.profile.bodyFat = 22.3;

    // 模拟近 3 天饮食记录
    state.foodLogs = [
      { id: 'd1', date: getTodayStr(-2), meal: '早餐', name: '全鸡蛋 + 燕麦片', grams: 180, cal: 420, p: 24, c: 45, f: 14 },
      { id: 'd2', date: getTodayStr(-2), meal: '午餐', name: '鸡胸肉 + 糙米饭 + 西兰花', grams: 450, cal: 590, p: 56, c: 58, f: 11 },
      { id: 'd3', date: getTodayStr(-2), meal: '晚餐', name: '瘦牛肉 + 蒸红薯 + 生菜', grams: 420, cal: 560, p: 44, c: 52, f: 16 },
      { id: 'd4', date: getTodayStr(-2), meal: '加餐', name: '乳清蛋白粉 + 巴旦木', grams: 45, cal: 210, p: 27, c: 6, f: 9 },

      { id: 'd5', date: getTodayStr(-1), meal: '早餐', name: '无糖希腊酸奶 + 燕麦 + 蓝莓', grams: 240, cal: 380, p: 25, c: 48, f: 7 },
      { id: 'd6', date: getTodayStr(-1), meal: '午餐', name: '虾仁 + 白米饭 + 菠菜', grams: 450, cal: 560, p: 45, c: 68, f: 9 },
      { id: 'd7', date: getTodayStr(-1), meal: '晚餐', name: '三文鱼 + 土豆 + 西兰花', grams: 400, cal: 610, p: 42, c: 46, f: 24 },
      { id: 'd8', date: getTodayStr(-1), meal: '加餐', name: '鸡蛋白 + 香蕉', grams: 200, cal: 195, p: 18, c: 28, f: 1 },

      { id: 'd9', date: getTodayStr(0), meal: '早餐', name: '全鸡蛋（2个）+ 即食纯燕麦片', grams: 160, cal: 370, p: 21.1, c: 41.3, f: 13.5 },
      { id: 'd10', date: getTodayStr(0), meal: '午餐', name: '鸡胸肉（200g）+ 糙米饭（180g）+ 西兰花', grams: 480, cal: 500, p: 56.7, c: 49.0, f: 8.0 }
    ];

    // 模拟近 7 天运动打卡
    state.workouts = [
      { id: 'w1', date: getTodayStr(-6), category: '无氧+有氧复合', name: '上肢推力量40分 + 爬坡快走25分', minutes: 65, calories: 430 },
      { id: 'w2', date: getTodayStr(-4), category: '无氧+有氧复合', name: '下肢臀腿力量45分 + 椭圆机20分', minutes: 65, calories: 460 },
      { id: 'w3', date: getTodayStr(-3), category: '中低强度有氧', name: '户外慢跑 Zone 2 燃脂跑', minutes: 35, calories: 310 },
      { id: 'w4', date: getTodayStr(-1), category: '无氧+有氧复合', name: '上肢拉与核心40分 + 爬楼机20分', minutes: 60, calories: 420 }
    ];

    return state;
  }

  return {
    FOOD_PRESETS,
    getTodayStr,
    defaultState,
    loadState,
    saveState,
    createDemoData
  };
})();
