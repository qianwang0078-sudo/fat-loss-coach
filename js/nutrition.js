// 科学减脂营养计算 & 体重趋势分析引擎
window.FitNutrition = (function () {

  function calculateNutrition(profile, dayType = 'training') {
    const weight = Number(profile.weight) || 70;
    const height = Number(profile.height) || 170;
    const age = Number(profile.age) || 28;
    const targetWeight = Number(profile.targetWeight) || weight;
    const bodyFat = profile.bodyFat ? Number(profile.bodyFat) : null;
    const activity = Number(profile.activity) || 1.375;
    const pace = profile.pace || 'standard';
    const dietStyle = profile.dietStyle || 'balanced';

    let bmr = 0;
    let formula = 'Mifflin-St Jeor 公式';
    let lbm = null;

    if (bodyFat && bodyFat >= 5 && bodyFat <= 55) {
      lbm = weight * (1 - bodyFat / 100);
      bmr = 370 + 21.6 * lbm;
      formula = 'Katch-McArdle 瘦体重公式';
    } else {
      if (profile.gender === 'female') {
        bmr = 10 * weight + 6.25 * height - 5 * age - 161;
      } else {
        bmr = 10 * weight + 6.25 * height - 5 * age + 5;
      }
    }

    const tdee = bmr * activity;
    const deficitMap = { gentle: 300, standard: 450, aggressive: 550 };
    let deficit = deficitMap[pace] || 450;

    // 防止过度节食造成代谢损伤和肌肉流失
    const minSafeCal = Math.max(profile.gender === 'female' ? 1200 : 1450, Math.round(bmr * 0.92));
    let targetCal = Math.max(minSafeCal, Math.round(tdee - deficit));
    const actualDeficit = Math.max(0, Math.round(tdee - targetCal));

    // 训练日/休息日热量微调（碳循环或常规微调）
    if (dietStyle === 'carb_cycle') {
      targetCal = dayType === 'training' ? targetCal + 120 : Math.max(minSafeCal, targetCal - 150);
    } else {
      targetCal = dayType === 'training' ? targetCal + 50 : Math.max(minSafeCal, targetCal - 80);
    }

    // 1. 蛋白质优先（减脂防掉肌核心）
    // 有体脂率时按瘦体重 2.3g/kg；无体脂率时按当前与目标体重加权避免大基数蛋白虚高
    let proteinG;
    if (lbm) {
      proteinG = Math.round(lbm * 2.3);
    } else {
      const refWeight = weight > targetWeight ? (weight * 0.6 + targetWeight * 0.4) : weight;
      proteinG = Math.round(refWeight * 2.0);
    }
    proteinG = Math.max(70, Math.min(240, proteinG));

    // 2. 优质脂肪（保障激素与代谢健康，不低于 0.75g/kg 或总热量 22%）
    const refFatWeight = Math.min(weight, Math.max(targetWeight, weight * 0.85));
    let fatRatio = dietStyle === 'low_carb' ? 0.32 : 0.25;
    if (dietStyle === 'carb_cycle' && dayType === 'rest') fatRatio = 0.28;
    let fatG = Math.round(Math.max(refFatWeight * 0.75, (targetCal * fatRatio) / 9));

    // 3. 碳水化合物（剩余热量，保障力量训练糖原）
    let proteinKcal = proteinG * 4;
    let fatKcal = fatG * 9;
    let remainKcal = targetCal - proteinKcal - fatKcal;
    if (remainKcal < 240) {
      // 保证最低安全碳水 60g
      remainKcal = 240;
      fatG = Math.max(35, Math.round((targetCal - proteinKcal - remainKcal) / 9));
      fatKcal = fatG * 9;
    }
    const carbsG = Math.round(remainKcal / 4);
    const carbsKcal = carbsG * 4;
    const finalCal = proteinKcal + carbsKcal + fatKcal;

    // 预计每周纯脂肪减少量（约 7700 kcal = 1 kg 脂肪）
    const weeklyLossKg = Number(((actualDeficit * 7) / 7700).toFixed(2));
    const waterL = Number((weight * 0.038).toFixed(1));
    const maxHr = 220 - age;
    const zone2Low = Math.round(maxHr * 0.62);
    const zone2High = Math.round(maxHr * 0.74);

    return {
      formula,
      bmr: Math.round(bmr),
      tdee: Math.round(tdee),
      targetCal: finalCal,
      actualDeficit,
      proteinG,
      proteinKcal,
      proteinPerKg: Number((proteinG / weight).toFixed(2)),
      carbsG,
      carbsKcal,
      fatG,
      fatKcal,
      weeklyLossKg,
      waterL,
      zone2Hr: `${zone2Low}~${zone2High} bpm`
    };
  }

  // 计算 7 日移动平均并分析减脂趋势
  function analyzeWeightTrend(weights, targetWeight) {
    const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length === 0) {
      return {
        sorted: [],
        ma7: [],
        latest: null,
        first: null,
        avg7: null,
        prevAvg7: null,
        weeklyRateKg: 0,
        weeklyRatePct: 0,
        status: 'insufficient',
        statusText: '数据积累中（记录满4天即可精准判定趋势）',
        waistDelta: null
      };
    }

    const ma7 = sorted.map((item, idx) => {
      const start = Math.max(0, idx - 6);
      const slice = sorted.slice(start, idx + 1);
      const avg = slice.reduce((s, x) => s + Number(x.weight), 0) / slice.length;
      return Number(avg.toFixed(2));
    });

    const latest = sorted[sorted.length - 1];
    const first = sorted[0];

    const last7 = sorted.slice(-7);
    const prev7 = sorted.slice(-14, -7);
    const avg7 = Number((last7.reduce((s, x) => s + Number(x.weight), 0) / last7.length).toFixed(2));
    const prevAvg7 = prev7.length > 0
      ? Number((prev7.reduce((s, x) => s + Number(x.weight), 0) / prev7.length).toFixed(2))
      : null;

    // 计算周变化速率
    let weeklyRateKg = 0;
    if (prevAvg7 !== null) {
      weeklyRateKg = Number((avg7 - prevAvg7).toFixed(2));
    } else if (sorted.length >= 4) {
      const daysDiff = Math.max(1, (new Date(latest.date) - new Date(first.date)) / 86400000);
      weeklyRateKg = Number((((latest.weight - first.weight) / daysDiff) * 7).toFixed(2));
    }

    const weeklyRatePct = Number(((weeklyRateKg / latest.weight) * 100).toFixed(2));

    // 腰围变化（减脂黄金指标）
    const waistRecords = sorted.filter(x => x.waist != null && x.waist !== '');
    const waistDelta = waistRecords.length >= 2
      ? Number((waistRecords[waistRecords.length - 1].waist - waistRecords[0].waist).toFixed(1))
      : null;

    let status = 'insufficient';
    let statusText = '数据积累中，请保持每天晨起空腹称重';

    if (sorted.length >= 4) {
      if (weeklyRatePct <= -1.25) {
        status = 'too_fast';
        statusText = '下降偏快（警惕肌肉与水分流失）';
      } else if (weeklyRatePct <= -0.35) {
        status = 'healthy';
        statusText = '黄金减脂速率（保肌燃脂理想区间）';
      } else if (weeklyRatePct <= 0.15) {
        status = 'plateau';
        statusText = waistDelta !== null && waistDelta <= -0.5
          ? '体重微平台但腰围缩小（正在发生体态重组）'
          : '体重趋于平台期（需排查隐形热量或微调有氧）';
      } else {
        status = 'rebound';
        statusText = '近期体重小幅反弹（建议核查热量与钠/碳水波动）';
      }
    }

    return {
      sorted,
      ma7,
      latest,
      first,
      avg7,
      prevAvg7,
      weeklyRateKg,
      weeklyRatePct,
      status,
      statusText,
      waistDelta,
      toTarget: targetWeight ? Number((latest.weight - targetWeight).toFixed(1)) : null
    };
  }

  // 汇总近 N 天饮食情况
  function analyzeDietRecent(foodLogs, nutritionTarget, days = 7) {
    const cutoff = window.FitData.getTodayStr(-(days - 1));
    const recent = foodLogs.filter(f => f.date >= cutoff);
    const byDate = {};
    recent.forEach(f => {
      if (!byDate[f.date]) byDate[f.date] = { cal: 0, p: 0, c: 0, f: 0 };
      byDate[f.date].cal += Number(f.cal) || 0;
      byDate[f.date].p += Number(f.p) || 0;
      byDate[f.date].c += Number(f.c) || 0;
      byDate[f.date].f += Number(f.f) || 0;
    });
    const activeDays = Object.keys(byDate).length;
    if (activeDays === 0) {
      return { activeDays: 0, avgCal: 0, avgP: 0, avgC: 0, avgF: 0, proteinRate: 0, calDiff: 0 };
    }
    let sumCal = 0, sumP = 0, sumC = 0, sumF = 0;
    Object.values(byDate).forEach(d => {
      sumCal += d.cal; sumP += d.p; sumC += d.c; sumF += d.f;
    });
    const avgCal = Math.round(sumCal / activeDays);
    const avgP = Math.round(sumP / activeDays);
    const avgC = Math.round(sumC / activeDays);
    const avgF = Math.round(sumF / activeDays);
    const proteinRate = nutritionTarget.proteinG ? Math.round((avgP / nutritionTarget.proteinG) * 100) : 0;
    const calDiff = avgCal - nutritionTarget.targetCal;
    return { activeDays, avgCal, avgP, avgC, avgF, proteinRate, calDiff };
  }

  return {
    calculateNutrition,
    analyzeWeightTrend,
    analyzeDietRecent
  };
})();
