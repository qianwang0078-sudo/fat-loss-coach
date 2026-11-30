/**
 * FitSculpt 悬浮 Q 版看板娘（2D 十表情贴纸 · 单体可拖拽 · 左右磁吸贴边）
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'fitsculpt_mascot_single_v1';

  const MOOD_ASSETS = {
    happy: 'assets/mascots/happy.png',
    curious: 'assets/mascots/curious.png',
    awesome: 'assets/mascots/awesome.png',
    please: 'assets/mascots/please.png',
    cry: 'assets/mascots/cry.png',
    angry: 'assets/mascots/angry.png',
    shock: 'assets/mascots/shock.png',
    hmph: 'assets/mascots/hmph.png',
    smug: 'assets/mascots/smug.png',
    sleep: 'assets/mascots/sleep.png',
  };

  let widgetEl = null;
  let avatarEl = null;
  let imgEl = null;
  let bubbleEl = null;
  let textEl = null;

  let getContextFn = () => ({});
  let onNavigateFn = () => {};

  let state = {
    side: 'right',
    topPct: null,
    peeking: false,
  };

  let currentMood = 'smug';
  let bubbleTimer = null;
  let moodRestoreTimer = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.side === 'left' || parsed.side === 'right')) {
          state.side = parsed.side;
        }
        if (typeof parsed.topPct === 'number' && !Number.isNaN(parsed.topPct)) {
          state.topPct = Math.min(0.82, Math.max(0.12, parsed.topPct));
        }
        state.peeking = Boolean(parsed.peeking);
      }
    } catch (_) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function isMobileViewport() {
    return window.innerWidth <= 820;
  }

  function getAvatarSize() {
    return isMobileViewport() ? 68 : 84;
  }

  function getDockBounds() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const avatarW = getAvatarSize();
    const minDockX = isMobileViewport() ? 4 : Math.min(vw - avatarW - 14, 256 + 12);
    const maxDockX = Math.max(minDockX + 10, vw - avatarW - (isMobileViewport() ? 4 : 14));
    const minTop = isMobileViewport() ? 70 : 28;
    const maxTop = Math.max(minTop + 20, vh - avatarW - (isMobileViewport() ? 86 : 24));
    return { vw, vh, avatarW, minDockX, maxDockX, minTop, maxTop };
  }

  function setMood(mood) {
    const validMood = MOOD_ASSETS[mood] ? mood : 'smug';
    currentMood = validMood;
    if (imgEl && imgEl.getAttribute('src') !== MOOD_ASSETS[validMood]) {
      imgEl.setAttribute('src', MOOD_ASSETS[validMood]);
    }
  }

  function getIdleMood() {
    return state.peeking ? 'sleep' : 'smug';
  }

  function applyDockedPosition() {
    if (!widgetEl) return;
    const { vh, minDockX, maxDockX, minTop, maxTop } = getDockBounds();
    const defaultTop = isMobileViewport() ? Math.round(vh * 0.56) : Math.round(vh * 0.62);
    const targetTop =
      state.topPct !== null
        ? Math.min(maxTop, Math.max(minTop, Math.round(state.topPct * vh)))
        : Math.min(maxTop, Math.max(minTop, defaultTop));

    const targetLeft = state.side === 'left' ? minDockX : maxDockX;

    widgetEl.classList.remove('left', 'right', 'is-peeking');
    widgetEl.classList.add(state.side);
    if (state.peeking) {
      widgetEl.classList.add('is-peeking');
    }

    widgetEl.style.left = `${targetLeft}px`;
    widgetEl.style.top = `${targetTop}px`;
    setMood(getIdleMood());
  }

  function triggerBounce() {
    if (!widgetEl) return;
    widgetEl.classList.remove('is-bouncing');
    void widgetEl.offsetWidth;
    widgetEl.classList.add('is-bouncing');
    setTimeout(() => {
      if (widgetEl) widgetEl.classList.remove('is-bouncing');
    }, 520);
  }

  function spawnParticles(emojis) {
    if (!widgetEl) return;
    const list = emojis && emojis.length ? emojis : ['✨', '⭐', '💜'];
    const size = getAvatarSize();
    for (let i = 0; i < 4; i++) {
      const span = document.createElement('span');
      span.className = 'mascot-particle';
      span.textContent = list[i % list.length];
      span.style.left = `${Math.round(size * 0.35) + (Math.random() * 24 - 12)}px`;
      span.style.top = `${Math.round(size * 0.3)}px`;
      span.style.setProperty('--dx', `${Math.round(Math.random() * 54 - 27)}px`);
      span.style.setProperty('--dy', `${-Math.round(28 + Math.random() * 32)}px`);
      widgetEl.appendChild(span);
      setTimeout(() => span.remove(), 880);
    }
  }

  function showBubble(message, mood, duration = 4500) {
    if (!widgetEl || !bubbleEl || !textEl) return;
    clearTimeout(bubbleTimer);
    clearTimeout(moodRestoreTimer);

    if (mood) setMood(mood);
    textEl.textContent = message;
    bubbleEl.classList.add('is-open');

    if (duration > 0) {
      bubbleTimer = setTimeout(() => {
        hideBubble();
      }, duration);
    }
  }

  function hideBubble() {
    if (bubbleEl) bubbleEl.classList.remove('is-open');
    clearTimeout(moodRestoreTimer);
    moodRestoreTimer = setTimeout(() => {
      setMood(getIdleMood());
    }, 280);
  }

  function pickInteractiveReply() {
    const ctx = getContextFn() || {};
    const appState = ctx.state || {};
    const nutrition = ctx.nutrition || { calories: 0, protein: 0 };
    const dietRecent = ctx.dietRecent || [];
    const plan = ctx.plan || { calorieTarget: 1500, proteinTarget: 110 };
    const weights = (appState.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const latestWeight = weights.length ? weights[weights.length - 1] : null;
    const prevWeight = weights.length > 1 ? weights[weights.length - 2] : null;
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayWorkouts = (appState.workouts || []).filter((w) => w.date === todayStr);

    if (state.peeking) {
      return {
        mood: 'curious',
        text: '喵？喊我出来啦！拖我可以贴到屏幕另一边，点“问 AI”能直接去调教练分析数据~',
        particles: ['✨', '😺'],
      };
    }

    if (latestWeight && prevWeight && latestWeight.weight < prevWeight.weight) {
      const drop = (prevWeight.weight - latestWeight.weight).toFixed(1);
      return {
        mood: 'awesome',
        text: `超棒！最新体重掉了 ${drop} kg（当前 ${latestWeight.weight} kg），继续保持热量缺口哦！`,
        particles: ['⭐', '🎉', '✨'],
      };
    }

    if (todayWorkouts.length > 0) {
      return {
        mood: 'happy',
        text: `今天已经完成 ${todayWorkouts.length} 次训练啦！别忘了补充 ${plan.proteinTarget}g 蛋白质和喝水~`,
        particles: ['💪', '✨', '💜'],
      };
    }

    if (dietRecent.length > 0 && nutrition.calories > plan.calorieTarget + 250) {
      return {
        mood: 'angry',
        text: `哼哼！最近饮食偏高（约 ${nutrition.calories} kcal），下一顿换点低脂高蛋白吧！`,
        particles: ['💢', '🥗'],
      };
    }

    if (dietRecent.length > 0 && nutrition.calories > 0 && nutrition.calories <= plan.calorieTarget) {
      return {
        mood: 'smug',
        text: `今天热量控制得刚刚好（${nutrition.calories} / ${plan.calorieTarget} kcal），本喵很满意！`,
        particles: ['✨', '😼'],
      };
    }

    if (weights.length === 0) {
      return {
        mood: 'please',
        text: '拜托啦~ 先在首页记一笔体重或饮食，我就能帮你盯着进度啦！',
        particles: ['🥺', '💜'],
      };
    }

    if (latestWeight && prevWeight && latestWeight.weight > prevWeight.weight + 0.6) {
      return {
        mood: 'cry',
        text: '呜呜…体重微涨了一点点，别慌！多半是水分或盐分波动，坚持两天就回来啦。',
        particles: ['💧', '🤗'],
      };
    }

    const tips = [
      {
        mood: 'happy',
        text: `目标 ${plan.calorieTarget} kcal、蛋白 ${plan.proteinTarget} g，拖我可以贴到左/右边哟！`,
        particles: ['✨', '⭐'],
      },
      {
        mood: 'hmph',
        text: '少喝含糖奶茶多喝水，今晚早睡也是燃脂神器，听到没~',
        particles: ['💧', '✨'],
      },
      {
        mood: 'curious',
        text: '喵？需要分析餐食或排个周计划吗？点下面“问 AI”直接过去~',
        particles: ['❓', '💜'],
      },
    ];
    return tips[Math.floor(Math.random() * tips.length)];
  }

  function bindEvents() {
    if (!widgetEl || !avatarEl) return;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;

    avatarEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = widgetEl.getBoundingClientRect();
      originLeft = rect.left;
      originTop = rect.top;
      widgetEl.classList.add('is-dragging');
      avatarEl.setPointerCapture(e.pointerId);
    });

    avatarEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 6) {
        moved = true;
        clearTimeout(moodRestoreTimer);
        setMood('shock');
        if (bubbleEl) bubbleEl.classList.remove('is-open');
      }
      if (!moved) return;

      const { vw, avatarW, minTop, maxTop } = getDockBounds();
      const nextLeft = Math.min(vw - avatarW - 2, Math.max(2, originLeft + dx));
      const nextTop = Math.min(maxTop, Math.max(minTop, originTop + dy));
      widgetEl.style.left = `${nextLeft}px`;
      widgetEl.style.top = `${nextTop}px`;
    });

    const finishPointer = (e) => {
      if (!dragging) return;
      dragging = false;
      widgetEl.classList.remove('is-dragging');
      try {
        avatarEl.releasePointerCapture(e.pointerId);
      } catch (_) {}

      if (moved) {
        const rect = widgetEl.getBoundingClientRect();
        const { vh, minDockX, maxDockX, avatarW } = getDockBounds();
        const centerX = rect.left + avatarW / 2;
        const midX = (minDockX + maxDockX + avatarW) / 2;
        state.side = centerX < midX ? 'left' : 'right';
        state.topPct = Math.min(0.82, Math.max(0.12, rect.top / Math.max(1, vh)));
        state.peeking = false;
        saveState();
        applyDockedPosition();
        triggerBounce();
        setMood('happy');
        clearTimeout(moodRestoreTimer);
        moodRestoreTimer = setTimeout(() => setMood(getIdleMood()), 1100);
        return;
      }

      if (state.peeking) {
        state.peeking = false;
        saveState();
        applyDockedPosition();
      }
      triggerBounce();
      const reply = pickInteractiveReply();
      spawnParticles(reply.particles);
      showBubble(reply.text, reply.mood, 4800);
    };

    avatarEl.addEventListener('pointerup', finishPointer);
    avatarEl.addEventListener('pointercancel', finishPointer);

    if (bubbleEl) {
      bubbleEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-mascot-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-mascot-action');
        if (action === 'nav') {
          const targetTab = btn.getAttribute('data-target-tab') || 'ai';
          hideBubble();
          onNavigateFn(targetTab);
        } else if (action === 'swap') {
          state.side = state.side === 'left' ? 'right' : 'left';
          state.peeking = false;
          saveState();
          applyDockedPosition();
          triggerBounce();
          showBubble(
            state.side === 'left' ? '嗖地贴到左边啦！' : '嗖地贴到右边啦！',
            'happy',
            2600
          );
        } else if (action === 'peek') {
          state.peeking = !state.peeking;
          saveState();
          applyDockedPosition();
          if (state.peeking) {
            hideBubble();
          } else {
            triggerBounce();
            showBubble('我又回来啦！', 'happy', 2400);
          }
        }
      });
    }

    document.addEventListener('pointerdown', (e) => {
      if (widgetEl && !widgetEl.contains(e.target) && bubbleEl && bubbleEl.classList.contains('is-open')) {
        hideBubble();
      }
    });

    window.addEventListener('resize', () => {
      applyDockedPosition();
    });
  }

  function renderDom() {
    if (document.getElementById('mascot-widget')) {
      widgetEl = document.getElementById('mascot-widget');
      avatarEl = widgetEl.querySelector('.mascot-avatar');
      imgEl = widgetEl.querySelector('.mascot-img');
      bubbleEl = widgetEl.querySelector('.mascot-bubble');
      textEl = widgetEl.querySelector('.mascot-bubble-text');
      return;
    }

    const el = document.createElement('div');
    el.id = 'mascot-widget';
    el.className = 'mascot-widget right';
    el.innerHTML = `
      <div class="mascot-bubble" role="dialog" aria-label="减脂助手提示">
        <div class="mascot-bubble-text"></div>
        <div class="mascot-bubble-actions">
          <button type="button" class="mascot-chip primary" data-mascot-action="nav" data-target-tab="ai">问 AI</button>
          <button type="button" class="mascot-chip" data-mascot-action="swap">换一边</button>
          <button type="button" class="mascot-chip" data-mascot-action="peek">靠边藏</button>
        </div>
      </div>
      <div class="mascot-avatar" title="点击互动 · 长按拖拽可换到左/右侧">
        <img class="mascot-img" src="${MOOD_ASSETS.smug}" alt="Q版减脂小助手" draggable="false" />
      </div>
    `;
    document.body.appendChild(el);

    widgetEl = el;
    avatarEl = el.querySelector('.mascot-avatar');
    imgEl = el.querySelector('.mascot-img');
    bubbleEl = el.querySelector('.mascot-bubble');
    textEl = el.querySelector('.mascot-bubble-text');
  }

  function init(options = {}) {
    if (typeof options.getContext === 'function') getContextFn = options.getContext;
    if (typeof options.onNavigate === 'function') onNavigateFn = options.onNavigate;

    loadState();
    renderDom();
    applyDockedPosition();
    bindEvents();

    // 预加载 10 张 2D 表情贴纸，切换不闪烁
    Object.values(MOOD_ASSETS).forEach((src) => {
      const preload = new Image();
      preload.src = src;
    });

    setTimeout(() => {
      if (!state.peeking) {
        showBubble('点我互动，拖我可以贴到屏幕左右两边哦~', 'happy', 4200);
      }
    }, 900);
  }

  function celebrate(arg1, arg2, arg3) {
    let message = '';
    let mood = 'awesome';
    if (arg1 === 'left' || arg1 === 'right') {
      message = arg2 || '记录完成！继续加油~';
      mood = arg3 || 'awesome';
    } else {
      message = arg1 || '记录完成！继续加油~';
      mood = arg2 || 'awesome';
    }
    if (state.peeking) {
      state.peeking = false;
      saveState();
      applyDockedPosition();
    }
    triggerBounce();
    spawnParticles(['🎉', '⭐', '✨', '💜']);
    showBubble(message, mood, 4200);
  }

  global.FitMascot = {
    init,
    celebrate,
    showBubble,
    hideBubble,
  };
})(window);
