// FitSculpt 主应用控制器
(function () {
  let state = window.FitData.loadState();
  let currentTab = 'dashboard';
  let chartMetric = 'weight';
  let chartRange = 30;
  let activePlanDayIdx = 0;
  let mainChartHitPoints = [];
  let hoveredChartIndex = -1;
  let currentChartSlice = [];
  let shouldAnimateCharts = true;

  function animateNumber(el, toVal, opts = {}) {
    if (!el) return;
    const target = Number(toVal) || 0;
    const decimals = opts.decimals || 0;
    const suffixHtml = opts.suffixHtml || '';
    const duration = opts.duration || 460;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const format = v => `${decimals > 0 ? v.toFixed(decimals) : Math.round(v)}${suffixHtml}`;
    const writeVal = v => {
      const str = format(v);
      if (suffixHtml) el.innerHTML = str;
      else el.textContent = str;
    };

    if (reduced) {
      el._numVal = target;
      writeVal(target);
      return;
    }

    const from = typeof el._numVal === 'number' ? el._numVal : 0;
    if (Math.abs(target - from) < (decimals > 0 ? 0.01 : 0.5)) {
      el._numVal = target;
      writeVal(target);
      return;
    }

    if (el._numRaf) cancelAnimationFrame(el._numRaf);
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const cur = from + (target - from) * ease;
      el._numVal = cur;
      writeVal(cur);
      if (t < 1) {
        el._numRaf = requestAnimationFrame(step);
      } else {
        el._numVal = target;
        writeVal(target);
        el._numRaf = null;
      }
    }
    el._numRaf = requestAnimationFrame(step);
  }

  const THEME_KEY = 'fitsculpt_theme_v2';
  const SKIN_KEY = 'fitsculpt_skin_v2';
  const snappedCalDates = new Set();

  function getDateCalories(dateStr) {
    return state.foodLogs
      .filter(f => f.date === dateStr)
      .reduce((sum, f) => sum + (Number(f.cal) || 0), 0);
  }

  function triggerGoalSnapEffect(cal, target) {
    const skin = document.documentElement.getAttribute('data-skin') || 'classic';
    if (window.FitSnapFX && window.FitSnapFX.play) {
      window.FitSnapFX.play({ cal: Math.round(cal), target, skin });
    }
    if (window.FitMascot) {
      const msg = skin === 'thanos'
        ? `响指一打，今日热量精准达成（${Math.round(cal)} / ${target} kcal）！宇宙平衡了！`
        : `太棒了！今日热量目标已达成（${Math.round(cal)} / ${target} kcal）！`;
      window.FitMascot.celebrate('left', msg, 'awesome');
    }
  }

  function checkCalorieGoalSnap(dateStr, prevCal) {
    const nutrition = window.FitNutrition.calculateNutrition(state.profile, state.dayType);
    const threshold = Math.round(nutrition.targetCal * 0.95);
    const newCal = getDateCalories(dateStr);
    if (prevCal < threshold && newCal >= threshold && !snappedCalDates.has(dateStr)) {
      snappedCalDates.add(dateStr);
      triggerGoalSnapEffect(newCal, nutrition.targetCal);
      return true;
    }
    return false;
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if ($('themeIconSun')) $('themeIconSun').classList.toggle('hidden', !isDark);
    if ($('themeIconMoon')) $('themeIconMoon').classList.toggle('hidden', isDark);
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    const isThanos = document.documentElement.getAttribute('data-skin') === 'thanos';
    if (window.AndroidBridge && window.AndroidBridge.setStatusBarTheme) {
      window.AndroidBridge.setStatusBarTheme(isThanos || isDark);
    }
  }

  function applySkin(skin) {
    const nextSkin = skin === 'thanos' ? 'thanos' : 'classic';
    document.documentElement.setAttribute('data-skin', nextSkin);
    if ($('btnSkinClassic')) $('btnSkinClassic').classList.toggle('active', nextSkin === 'classic');
    if ($('btnSkinThanos')) $('btnSkinThanos').classList.toggle('active', nextSkin === 'thanos');
    localStorage.setItem(SKIN_KEY, nextSkin);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (window.AndroidBridge && window.AndroidBridge.setStatusBarTheme) {
      window.AndroidBridge.setStatusBarTheme(nextSkin === 'thanos' ? true : isDark);
    }
    if (window.FitMascot && window.FitMascot.setSkin) {
      window.FitMascot.setSkin(nextSkin);
    }
  }

  const $ = id => document.getElementById(id);

  const TAB_META = {
    dashboard: ['总览仪表盘', '聚焦脂肪减少与肌肉保留，拒绝盲目节食'],
    nutrition: ['营养计算与饮食', '基于瘦体重/基础代谢计算三大营养素，蛋白质优先防掉肌'],
    weight: ['体重与体态走势', '用 7 日移动均线过滤水分波动，看清真实减脂趋势'],
    training: ['无氧 + 有氧智能方案', '根据体重变化与饮食状态动态匹配抗阻与燃脂计划'],
    ai: ['AI 减脂教练', '结合你的体重趋势、饮食热量与训练记录给出针对性建议']
  };

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function persist() {
    window.FitData.saveState(state);
  }

  function getComputedContext() {
    const nutrition = window.FitNutrition.calculateNutrition(state.profile, state.dayType);
    const trend = window.FitNutrition.analyzeWeightTrend(state.weights, state.profile.targetWeight);
    const dietRecent = window.FitNutrition.analyzeDietRecent(state.foodLogs, nutrition, 7);
    const plan = window.FitTraining.generatePlan(state, nutrition, trend, dietRecent);
    const diagnosis = window.FitAI.generateLocalDiagnosis(state, nutrition, trend, dietRecent);
    return { nutrition, trend, dietRecent, plan, diagnosis };
  }

  // 初始化食物下拉列表
  function initFoodPresets() {
    const sel = $('foodPresetSelect');
    const groups = {};
    window.FitData.FOOD_PRESETS.forEach((item, idx) => {
      if (!groups[item.group]) groups[item.group] = [];
      groups[item.group].push({ ...item, idx });
    });
    sel.innerHTML = Object.entries(groups).map(([g, items]) => `
      <optgroup label="${escapeHtml(g)}">
        ${items.map(it => `<option value="${it.idx}">${escapeHtml(it.name)}（${it.cal}kcal / 蛋${it.p}g 碳${it.c}g 脂${it.f}g）</option>`).join('')}
      </optgroup>
    `).join('');
    if (window.FitPopups) window.FitPopups.syncSelect(sel);
  }

  function syncModelChips() {
    const cur = ($('aiModel') && $('aiModel').value || '').trim();
    document.querySelectorAll('#aiModelChips .model-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.model === cur);
    });
  }

  // 同步表单初始值
  function syncFormInputs() {
    const p = state.profile;
    $('profGender').value = p.gender;
    $('profAge').value = p.age;
    $('profHeight').value = p.height;
    $('profWeight').value = p.weight;
    $('profTargetWeight').value = p.targetWeight;
    $('profBodyFat').value = p.bodyFat ?? '';
    $('profActivity').value = String(p.activity);
    $('profPace').value = p.pace;
    $('profDietStyle').value = p.dietStyle;

    $('planEquipment').value = state.planConfig.equipment;
    $('planDaysPerWeek').value = String(state.planConfig.daysPerWeek);
    $('planLevel').value = state.planConfig.level;

    $('aiProvider').value = state.aiConfig.provider;
    $('aiModel').value = state.aiConfig.model;
    $('aiBaseUrl').value = state.aiConfig.baseUrl || '';
    $('aiApiKey').value = state.aiConfig.apiKey || '';

    // 顶部训练日/休息日状态
    $('btnDayTraining').classList.toggle('active', state.dayType === 'training');
    $('btnDayRest').classList.toggle('active', state.dayType === 'rest');
    syncModelChips();
    if (window.FitPopups) window.FitPopups.syncAll();
  }

  // 渲染 1：总览仪表盘
  function renderDashboard(ctx) {
    const { nutrition, trend, plan, diagnosis } = ctx;
    const today = window.FitData.getTodayStr(0);

    // 体重 KPI
    const latestW = trend.latest ? trend.latest.weight : state.profile.weight;
    animateNumber($('dashCurrentWeight'), Number(latestW), { decimals: 1 });
    if (trend.sorted.length >= 2) {
      const diff = Number((trend.latest.weight - trend.first.weight).toFixed(1));
      $('dashWeightDelta').textContent = `${diff > 0 ? '+' : ''}${diff} kg`;
      $('dashWeightDelta').className = `badge ${diff <= 0 ? 'badge-primary' : 'badge-rose'}`;
    } else {
      $('dashWeightDelta').textContent = '初始记录';
      $('dashWeightDelta').className = 'badge badge-primary';
    }
    $('dashWeightTarget').textContent = `目标 ${state.profile.targetWeight} kg · 7日均重 ${trend.avg7 ?? '--'} kg`;

    // 今日饮食汇总
    const todayFoods = state.foodLogs.filter(f => f.date === today);
    const sum = todayFoods.reduce((acc, f) => {
      acc.cal += Number(f.cal) || 0;
      acc.p += Number(f.p) || 0;
      acc.c += Number(f.c) || 0;
      acc.f += Number(f.f) || 0;
      return acc;
    }, { cal: 0, p: 0, c: 0, f: 0 });

    const calPct = Math.min(100, Math.round((sum.cal / nutrition.targetCal) * 100));
    const pPct = Math.min(100, Math.round((sum.p / nutrition.proteinG) * 100));
    const cPct = Math.min(100, Math.round((sum.c / nutrition.carbsG) * 100));
    const fPct = Math.min(100, Math.round((sum.f / nutrition.fatG) * 100));

    animateNumber($('dashCalorieIn'), Math.round(sum.cal));
    $('dashCalorieTarget').textContent = nutrition.targetCal;
    $('dashCalorieBar').style.width = `${calPct}%`;
    $('dashCalorieBar').className = `progress-fill ${sum.cal > nutrition.targetCal + 150 ? 'bg-rose' : 'bg-primary'}`;
    const remain = nutrition.targetCal - Math.round(sum.cal);
    $('dashCalorieRemain').textContent = remain >= 0 ? `今日剩余额度 ${remain} kcal` : `已超出目标 ${Math.abs(remain)} kcal`;
    $('dashCalorieStatus').textContent = todayFoods.length === 0 ? '未记录' : (remain >= -100 ? '控制良好' : '略超标');
    $('dashCalorieStatus').className = `badge ${remain < -150 ? 'badge-rose' : 'badge-amber'}`;

    animateNumber($('dashProteinIn'), Math.round(sum.p));
    $('dashProteinTarget').textContent = nutrition.proteinG;
    $('dashProteinPct').textContent = `${pPct}%`;
    $('dashProteinBar').style.width = `${pPct}%`;

    $('dashMacroP').textContent = `${Math.round(sum.p)} / ${nutrition.proteinG} g`;
    $('dashMacroC').textContent = `${Math.round(sum.c)} / ${nutrition.carbsG} g`;
    $('dashMacroF').textContent = `${Math.round(sum.f)} / ${nutrition.fatG} g`;
    $('dashBarP').style.width = `${pPct}%`;
    $('dashBarC').style.width = `${cPct}%`;
    $('dashBarF').style.width = `${fPct}%`;
    $('dashWaterTarget').textContent = `${nutrition.waterL} L`;

    // 更新 Hero 核心概览横幅
    if ($('heroDayBadge')) {
      $('heroDayBadge').textContent = `${state.dayType === 'training' ? '训练日配比' : '休息日配比'} · ${plan.strategyTag}`;
    }
    if ($('heroRemainCal')) {
      if (remain >= 0) {
        animateNumber($('heroRemainCal'), remain, { suffixHtml: '<span>kcal</span>' });
      } else {
        $('heroRemainCal')._numVal = 0;
        $('heroRemainCal').innerHTML = `<span style="color:#fb7185;margin:0">超 ${Math.abs(remain)}</span><span>kcal</span>`;
      }
    }
    if ($('heroInCal')) $('heroInCal').textContent = Math.round(sum.cal);
    if ($('heroTargetCal')) $('heroTargetCal').textContent = nutrition.targetCal;
    if (currentTab === 'dashboard' && $('heroCalRing')) {
      window.FitCharts.drawHeroRing($('heroCalRing'), calPct, true);
    }

    // 今日运动 KPI
    const todayWo = state.workouts.filter(w => w.date === today);
    const woMin = todayWo.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const woBurn = todayWo.reduce((s, w) => s + (Number(w.calories) || 0), 0);
    $('dashWorkoutMin').textContent = woMin;
    $('dashWorkoutBadge').textContent = woMin > 0 ? '已打卡' : '待完成';
    $('dashWorkoutBadge').className = `badge ${woMin > 0 ? 'badge-primary' : 'badge-purple'}`;
    $('dashWorkoutBurn').textContent = woMin > 0
      ? `今日消耗约 ${woBurn} kcal（共 ${todayWo.length} 项）`
      : `预估消耗 0 kcal · 建议先无氧后有氧`;

    // AI 速评
    $('dashAiStatusPill').textContent = diagnosis.statusBadge;
    $('dashAiSummary').textContent = diagnosis.shortSummary;
    $('dashAiActions').innerHTML = diagnosis.actions.map((a, i) => `<li><strong>${i + 1}.</strong><span>${escapeHtml(a)}</span></li>`).join('');

    // 今日推荐训练预览
    const dayIdx = new Date().getDay() % plan.schedule.length;
    const todayPlan = plan.schedule[dayIdx];
    $('dashTodayPlan').innerHTML = `
      <div class="cardio-box" style="margin-bottom:10px;">
        <h5>${escapeHtml(todayPlan.dayTitle)} · <span style="font-weight:500;color:var(--text-secondary)">${escapeHtml(plan.strategyTag)}</span></h5>
        <p><strong>无氧抗阻（约 ${todayPlan.strengthMin} 分钟）：</strong>${todayPlan.exercises.slice(0, 3).map(e => escapeHtml(e.name)).join('、')} 等 ${todayPlan.exercises.length} 个动作</p>
        <p style="margin-bottom:0"><strong>有氧燃脂（${escapeHtml(todayPlan.cardio.duration)}）：</strong>${escapeHtml(todayPlan.cardio.activity)}</p>
      </div>
    `;

    // 更新侧边栏减脂里程碑进度
    const targetW = Number(state.profile.targetWeight) || latestW;
    const startW = trend.first ? Number(trend.first.weight) : latestW;
    const totalNeed = Math.max(0.1, startW - targetW);
    const doneLoss = Math.max(0, startW - latestW);
    const goalPct = startW > targetW ? Math.min(100, Math.round((doneLoss / totalNeed) * 100)) : (latestW <= targetW ? 100 : 0);
    if ($('sidebarGoalPct')) $('sidebarGoalPct').textContent = `${goalPct}%`;
    if ($('sidebarGoalBar')) $('sidebarGoalBar').style.width = `${goalPct}%`;
    if ($('sidebarGoalSub')) {
      const remainKg = Math.max(0, Number((latestW - targetW).toFixed(1)));
      $('sidebarGoalSub').textContent = remainKg > 0 ? `距目标 ${targetW}kg 还差 ${remainKg}kg` : `已达成目标体重 ${targetW}kg`;
    }

    // 迷你体重趋势图
    if (currentTab === 'dashboard') {
      const slice14 = trend.sorted.slice(-14);
      window.FitCharts.drawWeightTrendChart($('dashWeightChart'), slice14, {
        metric: 'weight',
        targetWeight: Number(state.profile.targetWeight),
        compact: true,
        animate: shouldAnimateCharts
      });
    }
  }

  // 渲染 2：营养计算与饮食记录
  function renderNutrition(ctx) {
    const { nutrition } = ctx;
    $('calcFormulaBadge').textContent = nutrition.formula;
    $('macroDayLabel').textContent = state.dayType === 'training' ? '训练日配比' : '休息日配比';

    animateNumber($('resBmr'), nutrition.bmr);
    animateNumber($('resTdee'), nutrition.tdee);
    animateNumber($('resTargetCal'), nutrition.targetCal);
    $('resDeficitLabel').textContent = `每日缺口约 -${nutrition.actualDeficit} kcal`;

    $('resProteinG').textContent = `${nutrition.proteinG} g`;
    $('resProteinKcal').textContent = `${nutrition.proteinKcal} kcal`;
    $('resProteinPerKg').textContent = `${nutrition.proteinPerKg} g/kg 体重`;

    $('resCarbsG').textContent = `${nutrition.carbsG} g`;
    $('resCarbsKcal').textContent = `${nutrition.carbsKcal} kcal`;

    $('resFatG').textContent = `${nutrition.fatG} g`;
    $('resFatKcal').textContent = `${nutrition.fatKcal} kcal`;

    $('resWater').textContent = `${nutrition.waterL} L`;
    $('resWeeklyLoss').textContent = `约 ${nutrition.weeklyLossKg} kg/周`;

    if (currentTab === 'nutrition') {
      window.FitCharts.drawMacroDonut($('macroDonutChart'), nutrition.proteinKcal, nutrition.carbsKcal, nutrition.fatKcal, nutrition.targetCal, shouldAnimateCharts);
    }

    // 饮食列表
    const selectedDate = $('foodDateInput').value || window.FitData.getTodayStr(0);
    const list = state.foodLogs.filter(f => f.date === selectedDate);
    const tbody = $('foodLogTableBody');
    const tfoot = $('foodLogTableFoot');

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="empty-state-cell">${selectedDate} 暂无饮食记录，请从上方快速选择食物添加</td></tr>`;
      tfoot.innerHTML = '';
      return;
    }

    const mealBadgeMap = {
      '早餐': 'badge-meal-breakfast',
      '午餐': 'badge-meal-lunch',
      '晚餐': 'badge-meal-dinner',
      '加餐': 'badge-meal-snack'
    };

    let sCal = 0, sP = 0, sC = 0, sF = 0;
    tbody.innerHTML = list.map(item => {
      sCal += Number(item.cal) || 0;
      sP += Number(item.p) || 0;
      sC += Number(item.c) || 0;
      sF += Number(item.f) || 0;
      const badgeCls = mealBadgeMap[item.meal] || 'badge-primary';
      return `
        <tr>
          <td><span class="badge ${badgeCls}">${escapeHtml(item.meal)}</span></td>
          <td>${escapeHtml(item.name)}</td>
          <td>${item.grams ? `${item.grams}g` : '1份'}</td>
          <td><strong>${Math.round(item.cal)}</strong></td>
          <td style="color:var(--blue);font-weight:600">${Number(item.p).toFixed(1)}</td>
          <td style="color:var(--amber)">${Number(item.c).toFixed(1)}</td>
          <td style="color:var(--purple)">${Number(item.f).toFixed(1)}</td>
          <td><button class="btn-danger-icon" data-del-food="${item.id}">删除</button></td>
        </tr>
      `;
    }).join('');

    tfoot.innerHTML = `
      <tr>
        <td colspan="3">当日合计（目标：${nutrition.targetCal} kcal / 蛋 ${nutrition.proteinG}g / 碳 ${nutrition.carbsG}g / 脂 ${nutrition.fatG}g）</td>
        <td>${Math.round(sCal)}</td>
        <td>${sP.toFixed(1)} g</td>
        <td>${sC.toFixed(1)} g</td>
        <td>${sF.toFixed(1)} g</td>
        <td>${Math.round((sCal / nutrition.targetCal) * 100)}%</td>
      </tr>
    `;
  }

  // 渲染 3：体重与体态走势
  function renderWeight(ctx) {
    const { trend } = ctx;
    const sorted = trend.sorted;
    $('weightCountHint').textContent = `共 ${sorted.length} 条记录`;

    // 统计卡片
    $('weightStatsBox').innerHTML = `
      <div class="trend-stat-row"><span>近 7 日平均体重</span><strong>${trend.avg7 ?? '--'} kg</strong></div>
      <div class="trend-stat-row"><span>周均变化速率</span><strong>${trend.sorted.length >= 4 ? `${trend.weeklyRateKg > 0 ? '+' : ''}${trend.weeklyRateKg} kg/周 (${trend.weeklyRatePct}%)` : '需记录满4天'}</strong></div>
      <div class="trend-stat-row"><span>距离目标体重</span><strong>${trend.toTarget !== null ? (trend.toTarget > 0 ? `还差 ${trend.toTarget} kg` : '已达成目标！') : '--'}</strong></div>
      <div class="trend-stat-row"><span>腰围累计变化</span><strong>${trend.waistDelta !== null ? `${trend.waistDelta > 0 ? '+' : ''}${trend.waistDelta} cm` : '记录2次腰围可见'}</strong></div>
      <div style="margin-top:4px;font-size:12.5px;color:var(--primary-dark);font-weight:600;">趋势评估：${escapeHtml(trend.statusText)}</div>
    `;

    // 绘图
    if (currentTab === 'weight') {
      currentChartSlice = chartRange >= 999 ? sorted : sorted.slice(-chartRange);
      mainChartHitPoints = window.FitCharts.drawWeightTrendChart($('mainWeightChart'), currentChartSlice, {
        metric: chartMetric,
        targetWeight: Number(state.profile.targetWeight),
        compact: false,
        activeIndex: hoveredChartIndex,
        animate: shouldAnimateCharts
      });
    }

    // 历史表格（倒序）
    const rev = [...sorted].reverse();
    const tbody = $('weightTableBody');
    if (rev.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state-cell">暂无体重记录，可在左侧表单录入今日晨起体重</td></tr>`;
      return;
    }

    tbody.innerHTML = rev.map((r, idx) => {
      const prev = rev[idx + 1];
      let deltaHtml = '<span style="color:var(--text-muted)">--</span>';
      if (prev) {
        const d = Number((r.weight - prev.weight).toFixed(2));
        const color = d < 0 ? 'var(--primary-dark)' : (d > 0 ? 'var(--rose)' : 'var(--text-muted)');
        deltaHtml = `<span style="color:${color};font-weight:600">${d > 0 ? '+' : ''}${d}</span>`;
      }
      return `
        <tr>
          <td>${escapeHtml(r.date)}</td>
          <td><strong>${Number(r.weight).toFixed(2)}</strong></td>
          <td>${deltaHtml}</td>
          <td>${r.bodyFat != null && r.bodyFat !== '' ? `${r.bodyFat}%` : '--'}</td>
          <td>${r.waist != null && r.waist !== '' ? `${r.waist} cm` : '--'}</td>
          <td style="color:var(--text-secondary)">${escapeHtml(r.note || '--')}</td>
          <td><button class="btn-danger-icon" data-del-weight="${escapeHtml(r.date)}">删除</button></td>
        </tr>
      `;
    }).join('');
  }

  // 渲染 4：智能训练方案 & 打卡
  function renderTraining(ctx) {
    const { plan } = ctx;
    $('planStrategyTag').textContent = plan.strategyTag;
    $('planRationaleBox').innerHTML = `<strong>方案匹配依据：</strong>${escapeHtml(plan.rationale)}`;

    if (activePlanDayIdx >= plan.schedule.length) activePlanDayIdx = 0;

    $('planDayTabs').innerHTML = plan.schedule.map((d, i) => `
      <button class="day-tab ${i === activePlanDayIdx ? 'active' : ''}" data-day-idx="${i}">${escapeHtml(d.dayTitle)}</button>
    `).join('');

    const day = plan.schedule[activePlanDayIdx];
    const estTotalMin = day.strengthMin + (parseInt(day.cardio.duration, 10) || 20);
    const estTotalCal = Math.round(day.strengthMin * 5.8 + day.cardio.estBurn);

    $('planDetailContainer').innerHTML = `
      <div class="plan-block">
        <h4>
          <span>第一阶段：无氧抗阻（约 ${day.strengthMin} 分钟）</span>
          <span class="badge badge-blue">${escapeHtml(day.focus)}</span>
        </h4>
        <div class="exercise-list">
          ${day.exercises.map((ex, idx) => `
            <div class="exercise-item">
              <div class="ex-top">
                <span>${idx + 1}. ${escapeHtml(ex.name)}</span>
                <span style="color:var(--primary-dark)">${escapeHtml(ex.sets)}</span>
              </div>
              <div class="ex-meta">
                <span>目标肌群：${escapeHtml(ex.target)}</span>
                <span>组间休息：${escapeHtml(ex.rest)}</span>
              </div>
              <div class="ex-tip">要点：${escapeHtml(ex.tip)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="plan-block">
        <h4>
          <span>第二阶段：有氧燃脂</span>
          <span class="badge badge-amber">${escapeHtml(day.cardio.duration)}</span>
        </h4>
        <div class="cardio-box">
          <h5>${escapeHtml(day.cardio.type)}</h5>
          <p><strong>推荐方式：</strong>${escapeHtml(day.cardio.activity)}</p>
          <p><strong>心率控制：</strong>${escapeHtml(day.cardio.heartRate)}</p>
          <p><strong>执行时机：</strong>${escapeHtml(day.cardio.timing)}</p>
          <p style="margin-bottom:0"><strong>本阶段预估消耗：</strong>约 ${day.cardio.estBurn} kcal</p>
        </div>

        <div class="cardio-box" style="background:var(--primary-soft);border-color:rgba(5,150,105,0.25);">
          <h5>减脂保肌黄金原则</h5>
          <p>• 先无氧后有氧，力量训练保持渐进负荷或至少重量不掉。</p>
          <p>• 练前 5 分钟动态热身，练后 5 分钟静态拉伸防僵硬。</p>
          <button type="button" class="btn-primary full-width" id="btnQuickFillWorkout"
            data-wname="${escapeHtml(day.dayTitle + ' + ' + day.cardio.type)}"
            data-wmin="${estTotalMin}"
            data-wcal="${estTotalCal}">
            一键填入下方今日打卡（约 ${estTotalMin} 分钟 / ${estTotalCal} kcal）
          </button>
        </div>
      </div>
    `;

    // 绑定一键填入按钮
    const quickBtn = $('btnQuickFillWorkout');
    if (quickBtn) {
      quickBtn.addEventListener('click', () => {
        $('woDate').value = window.FitData.getTodayStr(0);
        $('woCategory').value = '无氧+有氧复合';
        $('woName').value = quickBtn.dataset.wname;
        $('woMinutes').value = quickBtn.dataset.wmin;
        $('woCalories').value = quickBtn.dataset.wcal;
        if (window.FitPopups) window.FitPopups.syncAll();
        showToast('已将本日方案填入打卡表单，点击“+ 运动打卡”即可保存');
        $('workoutForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }

    // 历史运动记录表格
    const woList = [...state.workouts].sort((a, b) => b.date.localeCompare(a.date));
    const tbody = $('workoutTableBody');
    if (woList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state-cell">暂无运动打卡记录，完成训练后记得来打卡</td></tr>`;
      return;
    }
    tbody.innerHTML = woList.map(w => `
      <tr>
        <td>${escapeHtml(w.date)}</td>
        <td><span class="badge badge-purple">${escapeHtml(w.category)}</span></td>
        <td>${escapeHtml(w.name)}</td>
        <td>${w.minutes} 分钟</td>
        <td><strong>${w.calories} kcal</strong></td>
        <td><button class="btn-danger-icon" data-del-wo="${w.id}">删除</button></td>
      </tr>
    `).join('');
  }

  // 渲染 5：AI 减脂教练报告
  function renderAiReport(ctx) {
    const { diagnosis } = ctx;
    $('localAiReport').innerHTML = `
      <div class="report-section" style="background:var(--primary-soft);border-color:rgba(5,150,105,0.26);">
        <h4>综合状态判定：${escapeHtml(diagnosis.statusBadge)}</h4>
        <p style="color:var(--primary-dark)">${escapeHtml(diagnosis.fatQualityText)}</p>
      </div>
      <div class="report-section">
        <h4>饮食与营养素把关</h4>
        <p>${escapeHtml(diagnosis.dietText)}</p>
      </div>
      <div class="report-section">
        <h4>无氧与有氧结构评估</h4>
        <p>${escapeHtml(diagnosis.trainingText)}</p>
      </div>
      <div class="report-section">
        <h4>明日可执行 3 步行动清单</h4>
        <ul>
          ${diagnosis.actions.map(a => `<li>${escapeHtml(a)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  function renderSidebarGoal(trend) {
    const latestW = trend.latest ? trend.latest.weight : state.profile.weight;
    const targetW = Number(state.profile.targetWeight) || latestW;
    const startW = trend.first ? Number(trend.first.weight) : latestW;
    const totalNeed = Math.max(0.1, startW - targetW);
    const doneLoss = Math.max(0, startW - latestW);
    const goalPct = startW > targetW ? Math.min(100, Math.round((doneLoss / totalNeed) * 100)) : (latestW <= targetW ? 100 : 0);
    if ($('sidebarGoalPct')) $('sidebarGoalPct').textContent = `${goalPct}%`;
    if ($('sidebarGoalBar')) $('sidebarGoalBar').style.width = `${goalPct}%`;
    if ($('sidebarGoalSub')) {
      const remainKg = Math.max(0, Number((latestW - targetW).toFixed(1)));
      $('sidebarGoalSub').textContent = remainKg > 0 ? `距目标 ${targetW}kg 还差 ${remainKg}kg` : `已达成目标体重 ${targetW}kg`;
    }
  }

  function renderAll() {
    const nutrition = window.FitNutrition.calculateNutrition(state.profile, state.dayType);
    const trend = window.FitNutrition.analyzeWeightTrend(state.weights, state.profile.targetWeight);
    renderSidebarGoal(trend);

    if (currentTab === 'dashboard') {
      const dietRecent = window.FitNutrition.analyzeDietRecent(state.foodLogs, nutrition, 7);
      const plan = window.FitTraining.generatePlan(state, nutrition, trend, dietRecent);
      const diagnosis = window.FitAI.generateLocalDiagnosis(state, nutrition, trend, dietRecent);
      renderDashboard({ nutrition, trend, dietRecent, plan, diagnosis });
    } else if (currentTab === 'nutrition') {
      renderNutrition({ nutrition });
    } else if (currentTab === 'weight') {
      renderWeight({ trend });
    } else if (currentTab === 'training') {
      const dietRecent = window.FitNutrition.analyzeDietRecent(state.foodLogs, nutrition, 7);
      const plan = window.FitTraining.generatePlan(state, nutrition, trend, dietRecent);
      renderTraining({ plan });
    } else if (currentTab === 'ai') {
      const dietRecent = window.FitNutrition.analyzeDietRecent(state.foodLogs, nutrition, 7);
      const diagnosis = window.FitAI.generateLocalDiagnosis(state, nutrition, trend, dietRecent);
      renderAiReport({ diagnosis });
    }
    shouldAnimateCharts = false;
  }

  function switchTab(tabId, targetSectionId) {
    currentTab = tabId;
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === `tab-${tabId}`);
    });
    const [title, sub] = TAB_META[tabId] || TAB_META.dashboard;
    $('pageTitle').textContent = title;
    $('pageSubtitle').textContent = sub;
    $('sidebar').classList.remove('open');
    if ($('sidebarOverlay')) $('sidebarOverlay').classList.remove('show');

    shouldAnimateCharts = true;
    // 等待布局可见后再绘制 Canvas 图表，并在需要时滚动定位到目标细分模块
    requestAnimationFrame(() => {
      renderAll();
      if (targetSectionId) {
        requestAnimationFrame(() => {
          const targetEl = $(targetSectionId);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            targetEl.classList.remove('jump-highlight');
            void targetEl.offsetWidth;
            targetEl.classList.add('jump-highlight');
            clearTimeout(switchTab._hlTimer);
            switchTab._hlTimer = setTimeout(() => {
              targetEl.classList.remove('jump-highlight');
            }, 1350);
          }
        });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  function appendChatMessage(role, text) {
    const box = $('chatMessages');
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }

  // 绑定所有事件
  function bindEvents() {
    // 导航切换
    $('navMenu').addEventListener('click', e => {
      const btn = e.target.closest('.nav-item');
      if (btn) switchTab(btn.dataset.tab);
    });

    // 总览仪表盘卡片 & 全局直达细分模块（保留热量圆环点击预览响指特效）
    document.addEventListener('click', e => {
      if (e.target.closest('#heroCalRing')) return;
      const jumpEl = e.target.closest('[data-jump]');
      if (!jumpEl) return;
      if (e.target.closest('input, select, textarea, a') && !e.target.hasAttribute('data-jump')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      switchTab(jumpEl.dataset.jump, jumpEl.dataset.jumpTarget || '');
    });

    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const jumpEl = e.target.closest('[data-jump]');
      if (!jumpEl || e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      switchTab(jumpEl.dataset.jump, jumpEl.dataset.jumpTarget || '');
    });

    $('mobileMenuBtn').addEventListener('click', () => {
      const isOpen = $('sidebar').classList.toggle('open');
      if ($('sidebarOverlay')) $('sidebarOverlay').classList.toggle('show', isOpen);
    });

    if ($('sidebarOverlay')) {
      $('sidebarOverlay').addEventListener('click', () => {
        $('sidebar').classList.remove('open');
        $('sidebarOverlay').classList.remove('show');
      });
    }

    // 浅色/深色主题切换
    $('btnThemeToggle').addEventListener('click', () => {
      const btn = $('btnThemeToggle');
      btn.classList.remove('spinning');
      void btn.offsetWidth;
      btn.classList.add('spinning');
      setTimeout(() => btn.classList.remove('spinning'), 450);

      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      renderAll();
      showToast(next === 'dark' ? '已切换至深色运动主题' : '已切换至浅色健康主题');
    });

    // 原版 / 灭霸主题切换
    [$('btnSkinClassic'), $('btnSkinThanos')].forEach(btn => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        const nextSkin = btn.dataset.skin === 'thanos' ? 'thanos' : 'classic';
        if (document.documentElement.getAttribute('data-skin') === nextSkin) return;
        applySkin(nextSkin);
        shouldAnimateCharts = true;
        renderAll();
        showToast(nextSkin === 'thanos' ? '已切换至灭霸主题 · 灭建国上线！' : '已切换回原版苹果主题');
      });
    });

    // 训练日 / 休息日切换
    [$('btnDayTraining'), $('btnDayRest')].forEach(btn => {
      btn.addEventListener('click', () => {
        state.dayType = btn.dataset.daytype;
        persist();
        syncFormInputs();
        shouldAnimateCharts = true;
        renderAll();
        showToast(`已切换为【${state.dayType === 'training' ? '训练日' : '休息日'}】营养配比`);
      });
    });

    // 营养计算器保存
    $('profileForm').addEventListener('submit', e => {
      e.preventDefault();
      state.profile = {
        gender: $('profGender').value,
        age: Number($('profAge').value),
        height: Number($('profHeight').value),
        weight: Number($('profWeight').value),
        targetWeight: Number($('profTargetWeight').value),
        bodyFat: $('profBodyFat').value ? Number($('profBodyFat').value) : null,
        activity: Number($('profActivity').value),
        pace: $('profPace').value,
        dietStyle: $('profDietStyle').value
      };
      persist();
      shouldAnimateCharts = true;
      renderAll();
      showToast('已更新身体参数并重新计算营养目标');
    });

    // 食物日期切换
    $('foodDateInput').addEventListener('change', () => renderAll());

    // 添加预设食物
    $('btnAddPresetFood').addEventListener('click', () => {
      const idx = Number($('foodPresetSelect').value);
      const grams = Number($('foodGrams').value) || 100;
      const preset = window.FitData.FOOD_PRESETS[idx];
      if (!preset) return;
      const targetDate = $('foodDateInput').value || window.FitData.getTodayStr(0);
      const prevCal = getDateCalories(targetDate);
      const factor = grams / 100;
      state.foodLogs.push({
        id: 'f_' + Date.now() + Math.random().toString(16).slice(2, 6),
        date: targetDate,
        meal: $('foodMealType').value,
        name: preset.name,
        grams,
        cal: Math.round(preset.cal * factor),
        p: Number((preset.p * factor).toFixed(1)),
        c: Number((preset.c * factor).toFixed(1)),
        f: Number((preset.f * factor).toFixed(1))
      });
      persist();
      renderAll();
      showToast(`已添加：${preset.name} ${grams}g`);
      const snapped = checkCalorieGoalSnap(targetDate, prevCal);
      if (!snapped && window.FitMascot) {
        window.FitMascot.celebrate('left', `记好啦！${preset.name}（+${Math.round(preset.cal * factor)} kcal，蛋白 +${(preset.p * factor).toFixed(1)}g）`, 'happy');
      }
    });

    function updateCustomFoodCalcHint() {
      const hintEl = $('cfCalcHint');
      if (!hintEl) return;
      const cal = Number($('cfCal').value) || 0;
      const p = Number($('cfP').value) || 0;
      const c = Number($('cfC').value) || 0;
      const f = Number($('cfF').value) || 0;
      const est = Math.round(p * 4 + c * 4 + f * 9);
      if (cal > 0) {
        hintEl.textContent = `将按填入热量 ${cal} kcal 记录（营养素换算约 ${est} kcal）`;
      } else if (est > 0) {
        hintEl.textContent = `未填热量，保存时将自动按蛋白/碳水/脂肪换算为 ${est} kcal`;
      } else {
        hintEl.textContent = '填写营养素克数后将自动预估热量';
      }
    }

    ['cfCal', 'cfP', 'cfC', 'cfF'].forEach(id => {
      if ($(id)) $(id).addEventListener('input', updateCustomFoodCalcHint);
    });

    // 添加自定义食物
    $('btnAddCustomFood').addEventListener('click', () => {
      const name = $('cfName').value.trim();
      const cal = Number($('cfCal').value) || 0;
      const p = Number($('cfP').value) || 0;
      const c = Number($('cfC').value) || 0;
      const f = Number($('cfF').value) || 0;
      if (!name) { showToast('请输入食物名称'); $('cfName').focus(); return; }
      const targetDate = $('foodDateInput').value || window.FitData.getTodayStr(0);
      const prevCal = getDateCalories(targetDate);
      state.foodLogs.push({
        id: 'cf_' + Date.now(),
        date: targetDate,
        meal: $('foodMealType').value,
        name,
        grams: 0,
        cal: cal || Math.round(p * 4 + c * 4 + f * 9),
        p, c, f
      });
      $('cfName').value = ''; $('cfCal').value = ''; $('cfP').value = ''; $('cfC').value = ''; $('cfF').value = '';
      updateCustomFoodCalcHint();
      if (window.FitPopups) window.FitPopups.closeModal('customFoodModal');
      persist();
      renderAll();
      showToast(`已添加自定义食物：${name}`);
      const snapped = checkCalorieGoalSnap(targetDate, prevCal);
      if (!snapped && window.FitMascot) {
        window.FitMascot.celebrate('left', `已记录自定义食物「${name}」，继续保持饮食觉察！`, 'happy');
      }
    });

    // 删除饮食记录
    $('foodLogTableBody').addEventListener('click', e => {
      const btn = e.target.closest('[data-del-food]');
      if (!btn) return;
      const targetItem = state.foodLogs.find(x => x.id === btn.dataset.delFood);
      const affectedDate = targetItem ? targetItem.date : null;
      state.foodLogs = state.foodLogs.filter(x => x.id !== btn.dataset.delFood);
      if (affectedDate) {
        const nutrition = window.FitNutrition.calculateNutrition(state.profile, state.dayType);
        const threshold = Math.round(nutrition.targetCal * 0.95);
        if (getDateCalories(affectedDate) < threshold) {
          snappedCalDates.delete(affectedDate);
        }
      }
      persist();
      renderAll();
      showToast('已删除该条饮食记录');
    });

    // 点击首页热量圆环预览响指特效
    if ($('heroCalRing')) {
      $('heroCalRing').addEventListener('click', e => {
        e.stopPropagation();
        const today = window.FitData.getTodayStr(0);
        const nutrition = window.FitNutrition.calculateNutrition(state.profile, state.dayType);
        const todayCal = getDateCalories(today);
        const skin = document.documentElement.getAttribute('data-skin') || 'classic';
        if (window.FitSnapFX && window.FitSnapFX.play) {
          window.FitSnapFX.play({ cal: Math.round(todayCal), target: nutrition.targetCal, skin });
        }
      });
    }

    // 保存体重记录
    $('weightForm').addEventListener('submit', e => {
      e.preventDefault();
      const date = $('wDate').value;
      const weight = Number($('wWeight').value);
      const bodyFat = $('wBodyFat').value ? Number($('wBodyFat').value) : null;
      const waist = $('wWaist').value ? Number($('wWaist').value) : null;
      const note = $('wNote').value.trim();

      const existIdx = state.weights.findIndex(w => w.date === date);
      const rec = { date, weight, bodyFat, waist, note };
      if (existIdx >= 0) state.weights[existIdx] = rec;
      else state.weights.push(rec);

      // 如果是最新的记录，同步更新档案里的当前体重
      const sorted = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
      const latest = sorted[sorted.length - 1];
      if (latest) {
        state.profile.weight = latest.weight;
        if (latest.bodyFat) state.profile.bodyFat = latest.bodyFat;
        $('profWeight').value = latest.weight;
        if (latest.bodyFat) $('profBodyFat').value = latest.bodyFat;
      }

      $('wNote').value = '';
      persist();
      renderAll();
      showToast(`已保存 ${date} 体重：${weight} kg`);
      if (window.FitMascot) {
        window.FitMascot.celebrate('right', `体重 ${weight} kg 已记录！稳住节奏，看 7 日均线更准确~`, 'smug');
      }
    });

    // 删除体重记录
    $('weightTableBody').addEventListener('click', e => {
      const btn = e.target.closest('[data-del-weight]');
      if (!btn) return;
      state.weights = state.weights.filter(w => w.date !== btn.dataset.delWeight);
      persist();
      renderAll();
      showToast('已删除该条体重记录');
    });

    // 图表指标 & 范围切换
    $('chartMetricSelect').addEventListener('change', e => {
      chartMetric = e.target.value;
      hoveredChartIndex = -1;
      shouldAnimateCharts = true;
      renderAll();
    });
    $('chartRangeGroup').addEventListener('click', e => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      chartRange = Number(btn.dataset.range);
      hoveredChartIndex = -1;
      document.querySelectorAll('#chartRangeGroup .seg-btn').forEach(b => b.classList.toggle('active', b === btn));
      shouldAnimateCharts = true;
      renderAll();
    });

    // 体重图 Tooltip 悬停 & 手机端触摸交互
    const mainCanvas = $('mainWeightChart');
    const tooltip = $('weightChartTooltip');

    function handleChartPointer(clientX, clientY) {
      if (!mainChartHitPoints.length) return;
      const rect = mainCanvas.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      let nearest = null;
      let minDist = 34;
      mainChartHitPoints.forEach(pt => {
        const d = Math.hypot(pt.x - mx, pt.y - my);
        if (d < minDist) { minDist = d; nearest = pt; }
      });
      if (nearest) {
        if (hoveredChartIndex !== nearest.index) {
          hoveredChartIndex = nearest.index;
          window.FitCharts.drawWeightTrendChart(mainCanvas, currentChartSlice, {
            metric: chartMetric,
            targetWeight: Number(state.profile.targetWeight),
            compact: false,
            activeIndex: hoveredChartIndex,
            animate: false
          });
        }
        const unit = nearest.metric === 'weight' ? 'kg' : (nearest.metric === 'bodyFat' ? '%' : 'cm');
        const val = nearest.record[nearest.metric];
        tooltip.innerHTML = `
          <div><strong>${nearest.record.date}</strong></div>
          <div>实测：${val} ${unit}</div>
          <div>7日均线：${nearest.ma7} ${unit}</div>
          ${nearest.record.note ? `<div style="color:#34d399">备注：${escapeHtml(nearest.record.note)}</div>` : ''}
        `;
        tooltip.style.opacity = '1';
        const tx = Math.min(rect.width - 170, Math.max(10, nearest.x + 12));
        const ty = Math.max(8, nearest.y - 54);
        tooltip.style.left = `${tx}px`;
        tooltip.style.top = `${ty}px`;
      } else {
        clearChartPointer();
      }
    }

    function clearChartPointer() {
      tooltip.style.opacity = '0';
      if (hoveredChartIndex !== -1) {
        hoveredChartIndex = -1;
        window.FitCharts.drawWeightTrendChart(mainCanvas, currentChartSlice, {
          metric: chartMetric,
          targetWeight: Number(state.profile.targetWeight),
          compact: false,
          activeIndex: -1,
          animate: false
        });
      }
    }

    mainCanvas.addEventListener('mousemove', e => handleChartPointer(e.clientX, e.clientY));
    mainCanvas.addEventListener('mouseleave', clearChartPointer);
    mainCanvas.addEventListener('touchstart', e => {
      if (e.touches && e.touches[0]) handleChartPointer(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    mainCanvas.addEventListener('touchmove', e => {
      if (e.touches && e.touches[0]) handleChartPointer(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    mainCanvas.addEventListener('touchend', () => {
      setTimeout(clearChartPointer, 1600);
    }, { passive: true });

    // 训练方案配置切换
    $('btnRefreshPlan').addEventListener('click', () => {
      state.planConfig = {
        equipment: $('planEquipment').value,
        daysPerWeek: Number($('planDaysPerWeek').value),
        level: $('planLevel').value
      };
      activePlanDayIdx = 0;
      persist();
      renderAll();
      showToast('已根据你的身体数据与场地更新专属训练方案');
    });

    $('planDayTabs').addEventListener('click', e => {
      const btn = e.target.closest('.day-tab');
      if (!btn) return;
      activePlanDayIdx = Number(btn.dataset.dayIdx);
      renderAll();
    });

    // 运动打卡
    $('workoutForm').addEventListener('submit', e => {
      e.preventDefault();
      state.workouts.push({
        id: 'wo_' + Date.now(),
        date: $('woDate').value,
        category: $('woCategory').value,
        name: $('woName').value.trim(),
        minutes: Number($('woMinutes').value) || 30,
        calories: Number($('woCalories').value) || 200
      });
      $('woName').value = '';
      persist();
      renderAll();
      showToast('运动打卡已保存，AI 教练已同步你的运动数据！');
      if (window.FitMascot) {
        window.FitMascot.celebrate('right', '运动打卡成功！流汗燃脂真棒，记得拉伸和喝水~', 'awesome');
      }
    });

    $('workoutTableBody').addEventListener('click', e => {
      const btn = e.target.closest('[data-del-wo]');
      if (!btn) return;
      state.workouts = state.workouts.filter(w => w.id !== btn.dataset.delWo);
      persist();
      renderAll();
      showToast('已删除运动打卡');
    });

    // AI 诊断刷新 & API 配置
    $('btnRunDiagnosis').addEventListener('click', () => {
      renderAll();
      showToast('已根据最新体重、饮食与运动数据刷新全景诊断');
    });

    if ($('aiModelChips')) {
      $('aiModelChips').addEventListener('click', e => {
        const chip = e.target.closest('.model-chip');
        if (!chip) return;
        $('aiModel').value = chip.dataset.model;
        syncModelChips();
      });
    }
    $('aiModel').addEventListener('input', syncModelChips);

    if ($('btnToggleApiKeyVis')) {
      $('btnToggleApiKeyVis').addEventListener('click', () => {
        const input = $('aiApiKey');
        input.type = input.type === 'password' ? 'text' : 'password';
      });
    }

    $('aiProvider').addEventListener('change', e => {
      const v = e.target.value;
      if (v === 'deepseek') {
        $('aiModel').value = 'deepseek-chat';
        $('aiBaseUrl').value = 'https://api.deepseek.com/chat/completions';
        $('aiBaseUrl').placeholder = 'https://api.deepseek.com/chat/completions';
      } else if (v === 'gemini') {
        $('aiModel').value = 'gemini-2.5-flash';
        if ($('aiBaseUrl').value.includes('deepseek.com')) $('aiBaseUrl').value = '';
        $('aiBaseUrl').placeholder = 'Gemini 官方自动直连（无需填写）';
      } else if (v === 'openai') {
        if (!$('aiModel').value || $('aiModel').value === 'gemini-2.5-flash' || $('aiModel').value === 'deepseek-chat') {
          $('aiModel').value = 'gpt-4o-mini';
        }
        if ($('aiBaseUrl').value.includes('deepseek.com')) $('aiBaseUrl').value = '';
        $('aiBaseUrl').placeholder = 'https://api.openai.com/v1/chat/completions';
      }
      syncModelChips();
    });

    $('btnSaveAiConfig').addEventListener('click', () => {
      state.aiConfig = {
        provider: $('aiProvider').value,
        model: $('aiModel').value.trim(),
        baseUrl: $('aiBaseUrl').value.trim(),
        apiKey: $('aiApiKey').value.trim()
      };
      persist();
      if (window.FitPopups) window.FitPopups.closeModal('apiConfigModal');
      showToast('AI 配置已保存到本地浏览器');
    });

    // AI 聊天发送
    async function handleChatSend(text) {
      const q = text.trim();
      if (!q) return;
      appendChatMessage('user', q);
      $('chatInput').value = '';
      const loadingBubble = appendChatMessage('assistant', '正在结合你的体重、饮食与运动数据思考中...');
      loadingBubble.classList.add('loading');
      $('btnSendChat').disabled = true;

      try {
        const ctx = getComputedContext();
        const reply = await window.FitAI.askAiCoach(q, state, ctx.nutrition, ctx.trend, ctx.dietRecent);
        loadingBubble.textContent = reply;
      } catch (err) {
        loadingBubble.textContent = `调用外部 API 失败：${err.message}\n\n已为你切换说明：请检查 API Key / 网络或将接口切换回“内置减脂引擎”。`;
      } finally {
        loadingBubble.classList.remove('loading');
        $('btnSendChat').disabled = false;
        $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
      }
    }

    $('chatForm').addEventListener('submit', e => {
      e.preventDefault();
      handleChatSend($('chatInput').value);
    });

    $('quickPrompts').addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (chip) handleChatSend(chip.dataset.prompt);
    });

    // 数据管理：演示数据 / 备份 / 恢复
    $('btnLoadDemo').addEventListener('click', () => {
      state = window.FitData.createDemoData();
      persist();
      syncFormInputs();
      shouldAnimateCharts = true;
      renderAll();
      showToast('已加载 14 天科学减脂演示数据，快来体验趋势图与 AI 分析！');
    });

    $('btnExportData').addEventListener('click', () => {
      const filename = `减脂教练2.0_数据备份_${window.FitData.getTodayStr(0)}.json`;
      const jsonStr = JSON.stringify(state, null, 2);
      if (window.AndroidBridge && window.AndroidBridge.shareBackup) {
        window.AndroidBridge.shareBackup(filename, jsonStr);
        showToast('已呼出系统分享保存备份');
        return;
      }
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showToast('已导出 JSON 备份文件');
    });

    $('btnImportData').addEventListener('click', () => $('importFileInput').click());
    $('importFileInput').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed.profile || !Array.isArray(parsed.weights)) throw new Error('格式不正确');
          state = { ...window.FitData.defaultState(), ...parsed };
          persist();
          syncFormInputs();
          renderAll();
          showToast('备份数据已成功恢复！');
        } catch (err) {
          showToast('导入失败：文件格式不正确');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // 仅在可视宽度真正变化时重绘图表（避免手机软键盘弹出/收起触发全量重绘）
    let lastViewportW = window.innerWidth;
    window.addEventListener('resize', () => {
      const curW = window.innerWidth;
      if (Math.abs(curW - lastViewportW) < 8) return;
      lastViewportW = curW;
      clearTimeout(window._resizeT);
      window._resizeT = setTimeout(() => renderAll(), 180);
    });
  }

  // 启动初始化
  function init() {
    const initialSkin = localStorage.getItem(SKIN_KEY) || 'classic';
    applyTheme(localStorage.getItem(THEME_KEY) || 'light');
    applySkin(initialSkin);
    const today = window.FitData.getTodayStr(0);
    $('todayDateBadge').textContent = today;
    $('foodDateInput').value = today;
    $('wDate').value = today;
    $('woDate').value = today;

    initFoodPresets();
    syncFormInputs();
    if (window.FitPopups) window.FitPopups.init();
    bindEvents();
    renderAll();

    if (window.FitMascot) {
      window.FitMascot.init({
        skin: initialSkin,
        getContext: () => ({ state, ...getComputedContext() }),
        onNavigate: switchTab
      });
    }

    appendChatMessage(
      'assistant',
      '你好！我是你的 AI 减脂私教。\n\n我会持续跟踪你的「7日体重均线」「蛋白质/热量摄入」与「无氧+有氧训练」情况，帮你科学减脂不掉肌。你可以直接点击上方快捷问题，或输入任何减脂疑问！'
    );
  }

  init();
})();
