// AI 减脂教练：内置科学减脂诊断引擎 + 可选 Gemini / OpenAI 兼容实时对话
window.FitAI = (function () {

  function getRecentWorkoutsSummary(workouts, days = 7) {
    const cutoff = window.FitData.getTodayStr(-(days - 1));
    const recent = workouts.filter(w => w.date >= cutoff);
    const totalMin = recent.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const totalBurn = recent.reduce((s, w) => s + (Number(w.calories) || 0), 0);
    const strengthCount = recent.filter(w => w.category.includes('无氧')).length;
    const cardioCount = recent.filter(w => w.category.includes('有氧') || w.category.includes('HIIT')).length;
    return { count: recent.length, totalMin, totalBurn, strengthCount, cardioCount };
  }

  // 生成本地科学诊断报告（无需 API Key，基于真实数据深度推理）
  function generateLocalDiagnosis(state, nutrition, trend, dietRecent) {
    const wo = getRecentWorkoutsSummary(state.workouts, 7);
    const p = state.profile;

    // 1. 减脂质量与保肌评估
    let statusBadge = '减脂节奏良好';
    let fatQualityText = '';
    if (trend.status === 'insufficient') {
      statusBadge = '数据冷启动阶段';
      fatQualityText = `目前仅有 ${trend.sorted.length} 条体重记录。建议连续记录 7 天晨起空腹体重，系统将用 7 日均线过滤水分波动，精准判断是“真减脂”还是“掉水分/掉肌肉”。`;
    } else if (trend.status === 'healthy') {
      statusBadge = '黄金减脂区间（保肌燃脂）';
      fatQualityText = `近一周均重变化约 ${trend.weeklyRateKg} kg（占体重 ${Math.abs(trend.weeklyRatePct)}%/周），恰好落在国际运动营养学会推荐的 0.5%~1.0%/周“真减脂不掉肌”黄金区间。${trend.waistDelta !== null && trend.waistDelta < 0 ? `且腰围已缩小 ${Math.abs(trend.waistDelta)} cm，说明内脏脂肪和皮下脂肪正在实打实减少！` : '建议同步记录每周腰围，能更直观验证减脂效果。'}`;
    } else if (trend.status === 'too_fast') {
      statusBadge = '警告：减重偏快，防范掉肌肉';
      fatQualityText = `近期周降幅达 ${Math.abs(trend.weeklyRateKg)} kg（${Math.abs(trend.weeklyRatePct)}%/周），超过 1.2%/周的保肌安全线。如果并非减脂第 1 周的糖原排水期，很可能伴随瘦体重（肌肉）流失和基础代谢下滑，建议立刻检查热量缺口是否过大。`;
    } else if (trend.status === 'plateau') {
      statusBadge = '体重平台期 / 体态重组期';
      fatQualityText = trend.waistDelta !== null && trend.waistDelta <= -0.5
        ? `虽然体重近期变化不大（${trend.weeklyRateKg} kg/周），但你的腰围缩小了 ${Math.abs(trend.waistDelta)} cm！这是非常棒的“减脂同时增肌/充血储水”体态重组现象，请保持耐心，不要盲目继续砍热量。`
        : `近一周均重几乎停滞（${trend.weeklyRateKg} kg/周）。常见原因包括：烹调油/酱料/饮品等隐形热量、NEAT 日常步数下降，或身体对当前热量产生适应。`;
    } else {
      statusBadge = '体重小幅回升，建议排查原因';
      fatQualityText = `近一周体重均线上升 ${trend.weeklyRateKg} kg。请先区分是“高钠/高碳水/大重量练腿导致的暂时储水”，还是连续多日热量盈余。先稳住 3 天干净饮食观察均线变化，切忌焦虑暴食或极端断食。`;
    }

    // 2. 饮食与三大营养素评估
    let dietText = '';
    if (dietRecent.activeDays === 0) {
      dietText = `近 7 天暂无饮食记录。你的减脂目标热量为 ${nutrition.targetCal} kcal，核心底线是每天吃够 ${nutrition.proteinG} g 蛋白质（约 ${nutrition.proteinPerKg} g/kg 体重），建议今天先记录 1~2 餐，让 AI 为你把关营养缺口。`;
    } else {
      const calNote = dietRecent.calDiff > 150
        ? `日均摄入 ${dietRecent.avgCal} kcal，高于目标约 ${dietRecent.calDiff} kcal，热量缺口被压缩，建议减少精制碳水或烹调油脂。`
        : dietRecent.calDiff < -250
          ? `日均摄入 ${dietRecent.avgCal} kcal，低于目标 ${Math.abs(dietRecent.calDiff)} kcal，吃得过少容易掉肌肉和引发后期暴食，建议适当补回优质碳水与蛋白。`
          : `日均摄入 ${dietRecent.avgCal} kcal，与目标（${nutrition.targetCal} kcal）贴合度非常高！`;

      const proNote = dietRecent.proteinRate < 80
        ? `蛋白质日均仅 ${dietRecent.avgP} g（达成率 ${dietRecent.proteinRate}%），明显偏低！这是减脂期掉肌肉的最大隐患，建议每餐至少保证 1 掌心瘦肉/鱼虾/鸡蛋，或增加 1 勺乳清蛋白粉。`
        : `蛋白质日均 ${dietRecent.avgP} g（达成率 ${dietRecent.proteinRate}%），保肌营养基础打得很扎实！`;

      dietText = `近 7 天共记录 ${dietRecent.activeDays} 天饮食：${calNote} ${proNote}`;
    }

    // 3. 训练结构评估（无氧 vs 有氧）
    let trainingText = '';
    if (wo.count === 0) {
      trainingText = `近 7 天尚无运动打卡。单纯靠节食减重会导致约 25%~35% 的流失来自肌肉！建议每周至少安排 3 次「35~45分钟无氧抗阻 + 20~25分钟 Zone 2 有氧（心率 ${nutrition.zone2Hr}）」，给身体发出“保留肌肉、燃烧脂肪”的明确信号。`;
    } else if (wo.strengthCount === 0) {
      trainingText = `近 7 天运动 ${wo.count} 次（共 ${wo.totalMin} 分钟），但全部是有氧运动、缺少无氧抗阻！纯有氧减脂容易瘦成“泡芙人”（松弛、易反弹）。请立即在「无氧+有氧方案」中每周加入至少 2~3 次力量训练。`;
    } else if (wo.cardioCount === 0) {
      trainingText = `近 7 天完成了 ${wo.strengthCount} 次无氧抗阻（很棒，肌肉保护到位！），但缺少有氧燃脂。建议在每次力量训练后追加 20~25 分钟爬坡快走或椭圆机（${nutrition.zone2Hr}），显著加速脂肪氧化。`;
    } else {
      trainingText = `近 7 天完成 ${wo.count} 次训练（累计 ${wo.totalMin} 分钟，消耗约 ${wo.totalBurn} kcal），其中包含 ${wo.strengthCount} 次无氧与 ${wo.cardioCount} 次有氧，结构非常科学！继续坚持“先无氧后有氧”并保持大肌群重量稳定。`;
    }

    // 4. 明日 3 步行动清单
    const actions = [];
    if (dietRecent.activeDays === 0 || dietRecent.proteinRate < 85) {
      actions.push(`蛋白质优先：明天三餐优先安排够 ${nutrition.proteinG} g 蛋白质（如 2 鸡蛋 + 200g 鸡胸/牛肉 + 150g 虾/鱼）。`);
    } else {
      actions.push(`稳住营养节奏：保持目标热量 ${nutrition.targetCal} kcal，饮水达到 ${nutrition.waterL} L，减少隐形油脂。`);
    }

    if (wo.strengthCount < 2) {
      actions.push(`补足抗阻信号：明天安排 1 次 35~40 分钟无氧抗阻（深蹲/划船/推举等复合动作），练后接 20 分钟 Zone 2 有氧。`);
    } else if (trend.status === 'plateau') {
      actions.push(`打破平台期：保持力量重量不变，将练后有氧延长至 30~35 分钟，同时把日常总步数提高到 8000~10000 步。`);
    } else {
      actions.push(`巩固运动习惯：按计划完成“先无氧后有氧”，有氧心率稳定在 ${nutrition.zone2Hr}。`);
    }

    if (trend.status === 'too_fast') {
      actions.push(`安排保肌缓冲：在下一个训练日增加 40~50g 优质碳水（如半碗米饭/一根香蕉），防止皮质醇过高导致掉肌。`);
    } else {
      actions.push(`晨起空腹称重：明早如厕后空腹记录体重，并每周固定一天测量肚脐水平腰围。`);
    }

    const shortSummary = `${fatQualityText.slice(0, 88)}${fatQualityText.length > 88 ? '...' : ''}`;

    return {
      statusBadge,
      shortSummary,
      fatQualityText,
      dietText,
      trainingText,
      actions
    };
  }

  // 构建发给大模型的真实用户上下文
  function buildUserContextPrompt(state, nutrition, trend, dietRecent) {
    const p = state.profile;
    const wo = getRecentWorkoutsSummary(state.workouts, 7);
    const recentW = trend.sorted.slice(-7).map(w => `${w.date}:${w.weight}kg${w.waist ? `(腰${w.waist}cm)` : ''}`).join(', ');
    return `你是一位拥有运动营养师与力量体能教练资质的专业 AI 减脂教练。用户的核心目标是【科学减脂、保留肌肉、塑造线条】，绝非单纯追求体重秤数字下降。
以下是用户当前的真实数据：
- 基础档案：${p.gender === 'male' ? '男' : '女'}，${p.age}岁，身高 ${p.height}cm，当前体重 ${p.weight}kg，目标体重 ${p.targetWeight}kg${p.bodyFat ? `，体脂率 ${p.bodyFat}%` : ''}。
- 营养目标（${state.dayType === 'training' ? '训练日' : '休息日'}）：BMR ${nutrition.bmr} kcal，TDEE ${nutrition.tdee} kcal，目标热量 ${nutrition.targetCal} kcal，蛋白质 ${nutrition.proteinG}g，碳水 ${nutrition.carbsG}g，脂肪 ${nutrition.fatG}g，Zone2燃脂心率 ${nutrition.zone2Hr}。
- 体重趋势：7日均重 ${trend.avg7 ?? '--'}kg，周变化速率 ${trend.weeklyRateKg}kg/周（${trend.weeklyRatePct}%），状态：${trend.statusText}。近期记录：[${recentW || '暂无'}]
- 近7天饮食：记录${dietRecent.activeDays}天，日均 ${dietRecent.avgCal} kcal，蛋白质日均 ${dietRecent.avgP}g（达成率${dietRecent.proteinRate}%）。
- 近7天训练：打卡${wo.count}次（无氧${wo.strengthCount}次，有氧${wo.cardioCount}次，总时长${wo.totalMin}分钟，消耗${wo.totalBurn}kcal）。

请基于以上真实数据，给出专业、温和、具体可执行、结构清晰的中文建议（不要空泛说教，直接结合他的数字回答）。`;
  }

  // 离线本地智能问答回退引擎
  function answerLocally(question, state, nutrition, trend, dietRecent) {
    const q = question.toLowerCase();
    const diag = generateLocalDiagnosis(state, nutrition, trend, dietRecent);

    if (q.includes('真减脂') || q.includes('掉肌') || q.includes('分析')) {
      return `【综合判断：${diag.statusBadge}】\n\n1. 减脂质量：${diag.fatQualityText}\n\n2. 营养把关：${diag.dietText}\n\n3. 训练配合：${diag.trainingText}\n\n💡 记住判断真减脂的 3 个铁指标：7日体重均线稳步下降 + 力量训练重量没明显掉 + 腰围变细。`;
    }
    if (q.includes('平台期') || q.includes('不动') || q.includes('停滞')) {
      return `遇到体重平台期先别急着继续节食！按以下 4 步科学破局：\n1. 核查“隐形热量”：炒菜油、沙拉酱、坚果、奶茶/拿铁往往每天多出 200~350 kcal。\n2. 对比腰围和力量：如果腰围在变小、力量在涨，说明你在“减脂增肌”，其实没卡平台。\n3. 提升日常非运动消耗 (NEAT)：把每天步数拉到 8000~10000 步，比硬加 30 分钟跑步更不掉肌肉。\n4. 微调方案：在你的目标热量 ${nutrition.targetCal} kcal 基础上，仅从碳水微调 -100 kcal，或把练后 Zone 2 有氧（${nutrition.zone2Hr}）延长 10 分钟，坚持 10 天观察 7 日均线。`;
    }
    if (q.includes('超标') || q.includes('聚餐') || q.includes('吃多') || q.includes('补救')) {
      return `偶尔一顿聚餐吃超标完全不会毁掉你的减脂成果，次日涨秤 80% 都是高钠高碳水带来的水分潴留！\n\n✅ 科学 48 小时补救法：\n1. 绝不绝食报复：明天不要饿肚子，反而容易引发下一次暴食。\n2. 次日轻度回拨：明天将碳水减少约 40~50g（减少主食），但蛋白质依然吃够 ${nutrition.proteinG}g，多吃高钾蔬菜（菠菜/西兰花/菌菇）并多喝水（${nutrition.waterL}L+）帮助排钠消水肿。\n3. 趁糖原充足练大肌群：明天正好安排一次高质量的臀腿或背部无氧训练，练后加 25~30 分钟爬坡快走，把多余糖原高效消耗掉！`;
    }
    if (q.includes('蛋白') || q.includes('三餐') || q.includes('怎么吃')) {
      const perMealP = Math.round(nutrition.proteinG / 3);
      return `你的每日蛋白质目标是 ${nutrition.proteinG}g（平均每餐约 ${perMealP}g），给你一套超好执行的减脂三餐模板（总热量约 ${nutrition.targetCal} kcal）：\n\n🌅 早餐：全蛋 2 个 + 鸡蛋白 2 个 + 燕麦片 50g + 无糖豆浆/脱脂奶 250ml（蛋白约 32g）\n☀️ 午餐：生重 200g 鸡胸肉或瘦牛肉 + 杂粮饭 150~180g + 西兰花/绿叶菜 200g（蛋白约 48g）\n🌙 晚餐：生重 180g 虾仁/巴沙鱼/瘦肉 + 蒸红薯或玉米 150g + 清炒时蔬 200g（蛋白约 38g）\n🥤 练后加餐（若还差蛋白）：1 勺乳清蛋白粉（约 24g 蛋白）或无糖希腊酸奶 150g。\n\n小技巧：先吃蔬菜和蛋白质，最后吃主食，饱腹感强且血糖平稳！`;
    }
    if (q.includes('头晕') || q.includes('乏力') || q.includes('低血糖') || q.includes('碳水')) {
      return `减脂期出现头晕、训练乏力，通常是碳水过低或电解质/水分不足：\n1. 检查今日碳水是否达到目标 ${nutrition.carbsG}g，训练前 60~90 分钟务必安排 30~40g 易消化碳水（如 1 根香蕉或 1 片全麦面包）。\n2. 不要吃得过分“无盐无油”，出汗多时适当补充淡盐水，且每日脂肪不低于 ${nutrition.fatG}g。\n3. 若持续乏力，建议将减脂节奏切换为「温和保肌（-300 kcal）」，可持续性比短期狠饿重要得多。`;
    }
    if (q.includes('膝盖') || q.includes('伤') || q.includes('有氧换')) {
      return `如果膝盖有压力或大体重减脂，强烈建议避开跑步、跳绳、波比跳等高冲击动作，替换为以下【零膝盖冲击】高效燃脂有氧：\n1. 跑步机高坡度慢走（坡度 8~12%，速度 4.5km/h，不跑只走）\n2. 椭圆机（双脚不离踏板，冲击力几乎为零）\n3. 游泳或划船机（全身大肌群参与，燃脂极高）\n4. 动感单车/坐姿功率车（调高座椅至脚底微屈）\n保持在你的 Zone 2 心率 ${nutrition.zone2Hr} 持续 25~35 分钟即可！`;
    }

    return `收到你的问题！结合你当前的数据（目标热量 ${nutrition.targetCal} kcal，蛋白质 ${nutrition.proteinG}g，当前趋势：${trend.statusText}），我的核心建议是：\n\n• 营养上：${diag.dietText}\n• 训练上：${diag.trainingText}\n• 明日行动：${diag.actions[0]}\n\n（提示：点击右上角“API 设置”选择 DeepSeek / Gemini / OpenAI 兼容接口并填入 API Key，即可解锁大模型无限自由追问与定制食谱！）`;
  }

  // 主对话入口
  async function askAiCoach(question, state, nutrition, trend, dietRecent) {
    const cfg = state.aiConfig || { provider: 'local' };
    if (!cfg.apiKey || cfg.provider === 'local') {
      return answerLocally(question, state, nutrition, trend, dietRecent);
    }

    const systemPrompt = buildUserContextPrompt(state, nutrition, trend, dietRecent);

    if (cfg.provider === 'deepseek') {
      const url = (cfg.baseUrl || 'https://api.deepseek.com/chat/completions').trim();
      const model = (cfg.model || 'deepseek-chat').trim();
      const payload = {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: question }
        ],
        stream: false
      };
      if (model !== 'deepseek-reasoner') {
        payload.temperature = 0.7;
      }
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey.trim()}`
        },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`DeepSeek API 请求失败 (${resp.status})：${errText.slice(0, 160)}`);
      }
      const data = await resp.json();
      return data?.choices?.[0]?.message?.content || '未获取到 DeepSeek 模型回复，请检查 API Key 或余额。';
    }

    if (cfg.provider === 'gemini') {
      const model = (cfg.model || 'gemini-2.5-flash').trim();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: question }] }]
        })
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Gemini API 请求失败 (${resp.status})：${errText.slice(0, 160)}`);
      }
      const data = await resp.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || '未获取到模型回复，请检查配置。';
    }

    if (cfg.provider === 'openai') {
      const url = (cfg.baseUrl || 'https://api.openai.com/v1/chat/completions').trim();
      const model = (cfg.model || 'gpt-4o-mini').trim();
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey.trim()}`
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: question }
          ]
        })
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`API 请求失败 (${resp.status})：${errText.slice(0, 160)}`);
      }
      const data = await resp.json();
      return data?.choices?.[0]?.message?.content || '未获取到模型回复，请检查配置。';
    }

    return answerLocally(question, state, nutrition, trend, dietRecent);
  }

  return {
    generateLocalDiagnosis,
    askAiCoach
  };
})();
