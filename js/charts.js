// 原生高分屏 Canvas 图表渲染引擎（适配深浅色主题 + 平滑曲线 + Hover/Touch 准星 + 60fps 缓动动画）
window.FitCharts = (function () {

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function getThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    const val = (k, fallback) => (cs.getPropertyValue(k) || '').trim() || fallback;
    return {
      text: val('--text', '#0f172a'),
      muted: val('--chart-label', '#64748b'),
      grid: val('--chart-grid', 'rgba(15,23,42,0.06)'),
      track: val('--track', '#e1f2ed'),
      surface: val('--surface-solid', '#ffffff'),
      primary: val('--primary', '#059669'),
      blue: val('--blue', '#2563eb'),
      amber: val('--amber', '#ea580c'),
      purple: val('--purple', '#7c3aed')
    };
  }

  function setupHiDPI(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(100, rect.width || canvas.width);
    const h = Math.max(100, rect.height || canvas.height);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function renderMacroDonutFrame(surf, c, pKcal, cKcal, fKcal, totalKcal, progress) {
    const { ctx, w, h } = surf;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) / 2 - 16;
    const lineWidth = 18;
    const sum = Math.max(1, pKcal + cKcal + fKcal);

    // 底层轨道环
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = c.track;
    ctx.lineWidth = lineWidth;
    ctx.stroke();

    const segments = [
      { value: pKcal, color: c.blue },
      { value: cKcal, color: c.amber },
      { value: fKcal, color: c.purple }
    ];

    const maxSweep = Math.PI * 2 * progress;
    let startAngle = -Math.PI / 2;
    let drawn = 0;

    segments.forEach(seg => {
      const fullSlice = (seg.value / sum) * Math.PI * 2;
      const avail = Math.max(0, Math.min(fullSlice, maxSweep - drawn));
      drawn += fullSlice;
      if (avail <= 0.05) return;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle + 0.04, startAngle + avail - 0.04);
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.stroke();
      startAngle += fullSlice;
    });

    ctx.fillStyle = c.text;
    ctx.font = '800 24px "Inter", "Segoe UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(totalKcal * progress)), cx, cy - 7);

    ctx.fillStyle = c.muted;
    ctx.font = '600 12px "Inter", "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillText('kcal / 日', cx, cy + 16);
  }

  function drawMacroDonut(canvas, pKcal, cKcal, fKcal, totalKcal, animate = true) {
    if (!canvas) return;
    if (canvas._rafId) cancelAnimationFrame(canvas._rafId);

    const surf = setupHiDPI(canvas);
    const c = getThemeColors();

    if (!animate || prefersReducedMotion()) {
      renderMacroDonutFrame(surf, c, pKcal, cKcal, fKcal, totalKcal, 1);
      return;
    }

    const duration = 360;
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const p = easeOutCubic(t);
      renderMacroDonutFrame(surf, c, pKcal, cKcal, fKcal, totalKcal, p);
      if (t < 1) {
        canvas._rafId = requestAnimationFrame(step);
      } else {
        canvas._rafId = null;
      }
    }
    canvas._rafId = requestAnimationFrame(step);
  }

  // 绘制平滑二次贝塞尔曲线路径
  function traceSmoothPath(ctx, points) {
    if (points.length === 0) return;
    ctx.moveTo(points[0].x, points[0].y);
    if (points.length === 1) return;
    if (points.length === 2) {
      ctx.lineTo(points[1].x, points[1].y);
      return;
    }
    for (let i = 1; i < points.length - 1; i++) {
      const xc = (points[i].x + points[i + 1].x) / 2;
      const yc = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  function renderWeightTrendFrame(surf, c, valid, maValues, minVal, maxVal, targetValue, compact, activeIndex, progress) {
    const { ctx, w, h } = surf;
    ctx.clearRect(0, 0, w, h);

    const padL = compact ? 42 : 48;
    const padR = 18;
    const padT = 18;
    const padB = compact ? 28 : 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const getX = i => valid.length === 1 ? padL + plotW / 2 : padL + (i / (valid.length - 1)) * plotW;
    const getY = v => padT + ((maxVal - v) / (maxVal - minVal)) * plotH;

    // 水平网格线与 Y 轴刻度
    const ticks = compact ? 4 : 5;
    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = c.muted;
    ctx.font = '11px "Inter", "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let t = 0; t <= ticks; t++) {
      const val = maxVal - (t / ticks) * (maxVal - minVal);
      const y = padT + (t / ticks) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(1), padL - 8, y);
    }

    // 目标参考线
    if (targetValue && targetValue >= minVal && targetValue <= maxVal) {
      const ty = getY(targetValue);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(padL, ty);
      ctx.lineTo(w - padR, ty);
      ctx.stroke();
      ctx.fillStyle = c.muted;
      ctx.textAlign = 'left';
      ctx.fillText(`目标 ${targetValue}kg`, padL + 6, ty - 8);
      ctx.restore();
    }

    const mainPts = valid.map((r, i) => ({ x: getX(i), y: getY(Number(r._val)) }));
    const maPts = maValues.map((mv, i) => ({ x: getX(i), y: getY(mv) }));

    // 曲线绘制区（动画时从左向右裁剪揭示）
    ctx.save();
    if (progress < 1) {
      ctx.beginPath();
      ctx.rect(0, 0, padL + plotW * progress + 12, h);
      ctx.clip();
    }

    // 渐变填充面积（Apple Blue 柔光渐变）
    if (mainPts.length > 1) {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      grad.addColorStop(0, 'rgba(0, 122, 255, 0.18)');
      grad.addColorStop(1, 'rgba(0, 122, 255, 0.0)');
      ctx.beginPath();
      traceSmoothPath(ctx, mainPts);
      ctx.lineTo(mainPts[mainPts.length - 1].x, padT + plotH);
      ctx.lineTo(mainPts[0].x, padT + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // 7日移动均线（平滑虚线）
    if (maPts.length >= 2) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = c.amber;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      traceSmoothPath(ctx, maPts);
      ctx.stroke();
      ctx.restore();
    }

    // 每日实测主曲线
    ctx.strokeStyle = c.primary;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    traceSmoothPath(ctx, mainPts);
    ctx.stroke();
    ctx.restore();

    // Hover / Touch 垂直准星线
    if (activeIndex >= 0 && activeIndex < mainPts.length) {
      const ap = mainPts[activeIndex];
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ap.x, padT);
      ctx.lineTo(ap.x, padT + plotH);
      ctx.stroke();
      ctx.restore();
    }

    // 数据点 & X轴标签
    const labelStep = Math.max(1, Math.ceil(valid.length / (compact ? 5 : 8)));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    valid.forEach((r, i) => {
      const { x, y } = mainPts[i];
      const pointProgressLimit = padL + plotW * progress + 6;
      if (progress === 1 || x <= pointProgressLimit) {
        const isHover = i === activeIndex;

        if (isHover) {
          ctx.beginPath();
          ctx.arc(x, y, 9, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 122, 255, 0.22)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(x, y, isHover ? 5.2 : (compact ? 3 : 4), 0, Math.PI * 2);
        ctx.fillStyle = c.surface;
        ctx.fill();
        ctx.lineWidth = isHover ? 2.8 : 2.2;
        ctx.strokeStyle = c.primary;
        ctx.stroke();
      }

      if (i % labelStep === 0 || i === valid.length - 1) {
        ctx.fillStyle = c.muted;
        ctx.font = '11px "Inter", "Segoe UI", sans-serif';
        ctx.fillText(r.date.slice(5), x, padT + plotH + 8);
      }
    });
  }

  function drawWeightTrendChart(canvas, records, options = {}) {
    if (!canvas) return [];
    if (canvas._rafId) cancelAnimationFrame(canvas._rafId);

    const metric = options.metric || 'weight';
    const targetValue = metric === 'weight' ? options.targetWeight : null;
    const compact = Boolean(options.compact);
    const activeIndex = typeof options.activeIndex === 'number' ? options.activeIndex : -1;
    const animate = Boolean(options.animate);

    const validRaw = records.filter(r => r[metric] !== null && r[metric] !== undefined && r[metric] !== '');
    if (validRaw.length === 0) {
      const { ctx, w, h } = setupHiDPI(canvas);
      const c = getThemeColors();
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = c.muted;
      ctx.font = '13.5px "Inter", "Segoe UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('暂无该指标记录，请先添加数据或点击左侧“体验数据”', w / 2, h / 2);
      return [];
    }

    const valid = validRaw.map(r => ({ ...r, _val: Number(r[metric]) }));
    const maValues = valid.map((_, i) => {
      const s = Math.max(0, i - 6);
      const sub = valid.slice(s, i + 1);
      return sub.reduce((acc, cur) => acc + cur._val, 0) / sub.length;
    });

    const vals = valid.map(r => r._val);
    if (targetValue && Math.abs(targetValue - vals[vals.length - 1]) < 15) {
      vals.push(targetValue);
    }
    let minVal = Math.min(...vals);
    let maxVal = Math.max(...vals);
    if (maxVal - minVal < 1.2) {
      minVal -= 0.8;
      maxVal += 0.8;
    } else {
      const pad = (maxVal - minVal) * 0.16;
      minVal -= pad;
      maxVal += pad;
    }

    // 预计算画布尺寸与 hitPoints，确保动画期间零重排与零纹理重建
    const surf = setupHiDPI(canvas);
    const c = getThemeColors();
    const { w, h } = surf;
    const padL = compact ? 42 : 48;
    const padR = 18;
    const padT = 18;
    const padB = compact ? 28 : 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const hitPoints = valid.map((r, i) => ({
      index: i,
      x: valid.length === 1 ? padL + plotW / 2 : padL + (i / (valid.length - 1)) * plotW,
      y: padT + ((maxVal - r._val) / (maxVal - minVal)) * plotH,
      record: r,
      ma7: Number(maValues[i].toFixed(2)),
      metric
    }));

    if (!animate || prefersReducedMotion()) {
      renderWeightTrendFrame(surf, c, valid, maValues, minVal, maxVal, targetValue, compact, activeIndex, 1);
      return hitPoints;
    }

    const duration = 360;
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const p = easeOutQuart(t);
      renderWeightTrendFrame(surf, c, valid, maValues, minVal, maxVal, targetValue, compact, activeIndex, p);
      if (t < 1) {
        canvas._rafId = requestAnimationFrame(step);
      } else {
        canvas._rafId = null;
      }
    }
    canvas._rafId = requestAnimationFrame(step);

    return hitPoints;
  }

  function renderHeroRingFrame(surf, pct) {
    const { ctx, w, h } = surf;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) / 2 - 13;
    const lineWidth = 13;
    const clamped = Math.max(0, Math.min(100, pct));

    // 底环
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = lineWidth;
    ctx.stroke();

    // Apple Watch Activity Ring 轻量柔和光晕弧（无高开销 shadowBlur）
    if (clamped > 0.2) {
      const startAng = -Math.PI / 2;
      const endAng = startAng + (clamped / 100) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAng, endAng);
      ctx.strokeStyle = 'rgba(48, 209, 88, 0.18)';
      ctx.lineWidth = lineWidth + 6;
      ctx.lineCap = 'round';
      ctx.stroke();

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#30d158');
      grad.addColorStop(1, '#64d2ff');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAng, endAng);
      ctx.strokeStyle = grad;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 25px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(pct)}%`, cx, cy - 7);

    ctx.fillStyle = '#a1a1a6';
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif';
    ctx.fillText('热量达成', cx, cy + 16);
  }

  function drawHeroRing(canvas, pct, animate = true) {
    if (!canvas) return;
    if (canvas._rafId) cancelAnimationFrame(canvas._rafId);

    const surf = setupHiDPI(canvas);
    const targetPct = Math.max(0, Math.min(100, Number(pct) || 0));
    const fromPct = typeof canvas._lastPct === 'number' ? canvas._lastPct : 0;

    if (!animate || prefersReducedMotion() || Math.abs(targetPct - fromPct) < 0.5) {
      canvas._lastPct = targetPct;
      renderHeroRingFrame(surf, targetPct);
      return;
    }

    const duration = 360;
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const cur = fromPct + (targetPct - fromPct) * easeOutCubic(t);
      canvas._lastPct = cur;
      renderHeroRingFrame(surf, cur);
      if (t < 1) {
        canvas._rafId = requestAnimationFrame(step);
      } else {
        canvas._lastPct = targetPct;
        canvas._rafId = null;
      }
    }
    canvas._rafId = requestAnimationFrame(step);
  }

  return {
    drawMacroDonut,
    drawWeightTrendChart,
    drawHeroRing
  };
})();
