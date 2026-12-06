/**
 * FitSculpt 悬浮 AI 泡看板助手（原版 2D 十表情贴纸 / 灭霸主题·灭建国 · 单体可拖拽 · 左右磁吸）
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'fitsculpt_mascot_single_v2';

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

  const THANOS_ASSET = 'assets/mascots/miejianguo.png';
  const THANOS_VOICE_BASE = 'assets/audio/thanos/';

  let widgetEl = null;
  let avatarEl = null;
  let imgEl = null;
  let bubbleEl = null;
  let nameEl = null;
  let textEl = null;

  let getContextFn = () => ({});
  let onNavigateFn = () => {};

  let state = {
    side: 'right',
    topPct: null,
    peeking: false,
  };

  let currentSkin = 'classic';
  let currentMood = 'smug';
  let bubbleTimer = null;
  let moodRestoreTimer = null;
  let thanosVoiceAudio = null;
  let thanosClickCount = 0;
  let lastThanosMemeText = '';
  const thanosSeenTexts = new Set();

  function stopThanosVoice() {
    if (!thanosVoiceAudio) return;
    try {
      thanosVoiceAudio.pause();
      thanosVoiceAudio.currentTime = 0;
    } catch (_) {}
    thanosVoiceAudio = null;
  }

  function isThanosVoicePlaying() {
    return Boolean(thanosVoiceAudio && !thanosVoiceAudio.paused && !thanosVoiceAudio.ended);
  }

  function playThanosVoice(voiceId, minBubbleDuration = 4800) {
    if (currentSkin !== 'thanos' || !voiceId) return;
    stopThanosVoice();
    try {
      const audio = new Audio(`${THANOS_VOICE_BASE}${voiceId}.mp3`);
      audio.volume = 1;
      thanosVoiceAudio = audio;
      const startedAt = Date.now();
      audio.addEventListener('loadedmetadata', () => {
        if (thanosVoiceAudio !== audio) return;
        if (
          Number.isFinite(audio.duration) &&
          audio.duration > 0 &&
          widgetEl &&
          widgetEl.classList.contains('bubble-open')
        ) {
          const targetDuration = Math.max(minBubbleDuration, Math.ceil(audio.duration * 1000) + 650);
          clearTimeout(bubbleTimer);
          bubbleTimer = setTimeout(() => {
            if (!isThanosVoicePlaying()) hideBubble({ stopVoice: false });
          }, targetDuration);
        }
      });
      audio.addEventListener('ended', () => {
        if (thanosVoiceAudio !== audio) return;
        thanosVoiceAudio = null;
        if (widgetEl && widgetEl.classList.contains('bubble-open')) {
          const elapsed = Date.now() - startedAt;
          const remain = Math.max(450, minBubbleDuration - elapsed);
          clearTimeout(bubbleTimer);
          bubbleTimer = setTimeout(() => {
            hideBubble({ stopVoice: false });
          }, remain);
        }
      });
      audio.addEventListener('error', () => {
        if (thanosVoiceAudio === audio) thanosVoiceAudio = null;
      });
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (thanosVoiceAudio === audio) thanosVoiceAudio = null;
        });
      }
    } catch (_) {}
  }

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
    if (currentSkin === 'thanos') {
      return isMobileViewport() ? 74 : 92;
    }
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

  function getAssetForMood(mood) {
    if (currentSkin === 'thanos') return THANOS_ASSET;
    return MOOD_ASSETS[mood] || MOOD_ASSETS.smug;
  }

  function setMood(mood) {
    const validMood = MOOD_ASSETS[mood] ? mood : 'smug';
    currentMood = validMood;
    const src = getAssetForMood(validMood);
    if (imgEl && imgEl.getAttribute('src') !== src) {
      imgEl.setAttribute('src', src);
    }
  }

  function getIdleMood() {
    return state.peeking ? 'sleep' : 'smug';
  }

  function updateHeaderMeta() {
    if (nameEl) {
      nameEl.textContent = currentSkin === 'thanos' ? '灭建国 · 无限减脂官' : '小减 AI';
    }
    if (imgEl) {
      imgEl.setAttribute('alt', currentSkin === 'thanos' ? '灭建国AI泡' : 'Q版减脂小助手');
    }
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
    const fallback = currentSkin === 'thanos' ? ['💎', '🫰', '✨', '⚡'] : ['✨', '⭐', '💜'];
    const list = emojis && emojis.length ? emojis : fallback;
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

    updateHeaderMeta();
    if (mood) setMood(mood);
    textEl.textContent = message;
    widgetEl.classList.add('bubble-open');
    bubbleEl.classList.add('is-open');

    if (duration > 0) {
      bubbleTimer = setTimeout(() => {
        if (!isThanosVoicePlaying()) hideBubble({ stopVoice: false });
      }, duration);
    }
  }

  function hideBubble(options = {}) {
    clearTimeout(bubbleTimer);
    if (options && options.stopVoice === true) {
      stopThanosVoice();
    }
    if (widgetEl) widgetEl.classList.remove('bubble-open');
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

    if (currentSkin === 'thanos') {
      if (state.peeking) {
        return {
          mood: 'curious',
          text: '灭霸你扎啤！把老夫拽出来了？拖我能贴到另一边，点“问 AI”看无限减脂分析~',
          particles: ['🍺', '💎', '⚡'],
          voice: 't00_peeking',
        };
      }

      if (thanosClickCount === 0) {
        thanosClickCount++;
        lastThanosMemeText = '灭霸你扎啤！少喝扎啤多喝水，这一杯下去今天的热量缺口直接归零！';
        thanosSeenTexts.add(lastThanosMemeText);
        return {
          mood: 'happy',
          text: lastThanosMemeText,
          particles: ['🍺', '💎', '🫰', '⚡'],
          voice: 't01_zhapi',
        };
      }

      const memePool = [
        {
          mood: 'happy',
          text: '灭霸你扎啤！少喝扎啤多喝水，这一杯下去今天的热量缺口直接归零！',
          particles: ['🍺', '💎', '🫰'],
          voice: 't01_zhapi',
        },
        {
          mood: 'angry',
          text: '灭霸你烤串！半夜撸串一时爽，明早称重直接多两斤！',
          particles: ['🍢', '🔥', '💢'],
          voice: 't02_kaochuan',
        },
        {
          mood: 'smug',
          text: '这顿夜宵是另外的价钱！想加餐？拿明天 30 分钟爬坡快走来换。',
          particles: ['💸', '🏃', '💎'],
          voice: 't03_yexiao',
        },
        {
          mood: 'awesome',
          text: `吃草减脂嘛，不寒碜！蛋白质吃够 ${plan.proteinTarget}g，肌肉一根都不掉。`,
          particles: ['🥗', '💪', '✨'],
          voice: 't04_chicao',
        },
        {
          mood: 'hmph',
          text: '灭霸退位，我灭建国亲自来抓你减脂——快把今日体重交出来！',
          particles: ['🫰', '⚡', '💎'],
          voice: 't05_tuiwei',
        },
        {
          mood: 'angry',
          text: '退！退！退！把你手里那杯全糖奶茶放下，换冰美式或无糖茶！',
          particles: ['🧋', '💢', '⚡'],
          voice: 't06_naicha',
        },
        {
          mood: 'curious',
          text: '小伙子，你这体重秤保熟吗？别盯单日浮重，看 7 日均线才是真格局！',
          particles: ['🍉', '📊', '💎'],
          voice: 't07_baoshu',
        },
        {
          mood: 'smug',
          text: `你在教我做事啊？今日 ${plan.calorieTarget} kcal 配额给你算得明明白白，照吃就完了！`,
          particles: ['😎', '💎', '✨'],
          voice: 't08_jiaowozuoshi',
        },
        {
          mood: 'please',
          text: '尊嘟假嘟？还没去举铁吗？再躺着老夫可要打响指把你脂肪留一半了！',
          particles: ['🫰', '🏋️', '🔥'],
          voice: 't09_zundu',
        },
        {
          mood: 'happy',
          text: '人生无常，大肠包小肠，唯有热量缺口永恒不变，干就完了！',
          particles: ['⚡', '🔥', '💎'],
          voice: 't10_dachang',
        },
        {
          mood: 'awesome',
          text: '我灭建国实名认证：坚持高蛋白+抗阻，这波减脂你直接在大气层！',
          particles: ['🚀', '💎', '⭐'],
          voice: 't11_daqiceng',
        },
        {
          mood: 'happy',
          text: '听我说谢谢你，因为有你，今天的爬坡有氧没白跑，代谢温暖了四季！',
          particles: ['🎶', '💦', '✨'],
          voice: 't12_xiexieni',
        },
        {
          mood: 'smug',
          text: '汗流浃背了吧老弟！就喜欢看你练完臀腿扶着墙走出健身房的样子！',
          particles: ['💦', '🏋️', '💎'],
          voice: 't13_hanliujiabei',
        },
        {
          mood: 'awesome',
          text: '老夫宣布你今天自律得泰裤辣！记得把蛋白粉和饮水量拉满！',
          particles: ['🕶️', '⚡', '⭐'],
          voice: 't14_taikula',
        },
        {
          mood: 'cry',
          text: '喝口零卡可乐配炸鸡？纯纯大冤种行为——热量全在脆皮里呢！',
          particles: ['🍗', '😭', '💢'],
          voice: 't15_dayuanzhong',
        },
        {
          mood: 'please',
          text: '疯狂星期四 V 你 50 克水煮鸡胸肉，别碰原味鸡，老夫盯着你呢！',
          particles: ['🍗', '💎', '🫰'],
          voice: 't16_v50',
        },
        {
          mood: 'cry',
          text: '家人们谁懂啊，今天称重居然掉了，老夫的六颗宝石都在为你发光！',
          particles: ['💎', '😭', '✨'],
          voice: 't17_jiarenmen',
        },
        {
          mood: 'smug',
          text: '先无氧再有氧，这训练安排很河狸，保肌燃脂双赢！',
          particles: ['🦫', '💪', '⚡'],
          voice: 't18_henheli',
        },
        {
          mood: 'hmph',
          text: '组间休息玩手机被老夫抓到了吧？露出鸡脚了吧！快做下一组！',
          particles: ['📱', '💢', '⚡'],
          voice: 't19_jijiao',
        },
        {
          mood: 'happy',
          text: '哈基米哈基米，今天也要吨吨吨喝够水，排钠消水肿就靠它！',
          particles: ['💧', '😺', '✨'],
          voice: 't20_hajimi',
        },
        {
          mood: 'angry',
          text: '小心点！门口那盘菠萝包和糖醋里脊可是碳水刺客，专背刺你热量缺口！',
          particles: ['🥐', '🗡️', '💢'],
          voice: 't21_tanshuicike',
        },
        {
          mood: 'hmph',
          text: '好好好，这么玩是吧？嘴上说减脂，手里又偷偷点了一杯芝士奶盖！',
          particles: ['🧀', '🧋', '⚡'],
          voice: 't22_zhishinaigai',
        },
        {
          mood: 'happy',
          text: '禁止蕉绿！体重只是数字波动，腰围细了裤子松了才是硬道理！',
          particles: ['🍌', '📏', '✨'],
          voice: 't23_jinzhijiaolv',
        },
        {
          mood: 'awesome',
          text: '你已经是减脂届最靓的显眼包了，每天坚持打卡比啥补剂都好使！',
          particles: ['🌟', '💎', '😎'],
          voice: 't24_xianyanbao',
        },
        {
          mood: 'smug',
          text: '当你打开软件记录第一口饭时，暴瘦的命运齿轮就开始转动了！',
          particles: ['⚙️', '💎', '🫰'],
          voice: 't25_mingyunchilun',
        },
        {
          mood: 'hmph',
          text: '我真的会栓Q，那些不吃主食的减肥法全是智商税，咱按科学配比吃！',
          particles: ['🍚', '📊', '⚡'],
          voice: 't26_shuanq',
        },
        {
          mood: 'smug',
          text: '体态管理这一块，记住老夫一句话：优雅，永不过时！',
          particles: ['🎩', '💎', '✨'],
          voice: 't27_youya',
        },
        {
          mood: 'curious',
          text: '哪李贵了？嫌减脂慢有时候找找自己原因，好不好，有没有认真记饮食？',
          particles: ['🤨', '📝', '⚡'],
          voice: 't28_naliguile',
        },
        {
          mood: 'cry',
          text: '再熬夜刷手机，皮质醇飙升，明早体重直接芭比Q了，赶紧睡觉！',
          particles: ['🌙', '🛏️', '💢'],
          voice: 't29_babiq',
        },
        {
          mood: 'curious',
          text: '给我干哪来了，这还是你的体重吗？——原来是刚吃完大餐称的，那没事了！',
          particles: ['🍲', '❓', '💎'],
          voice: 't30_gannalaile',
        },
        {
          mood: 'awesome',
          text: '不错不错，老夫宣布给你的核心训练和有氧强度再加大力度！',
          particles: ['🔥', '💪', '🫰'],
          voice: 't31_jiadalidu',
        },
      ];

      if (latestWeight && prevWeight && latestWeight.weight < prevWeight.weight) {
        const drop = (prevWeight.weight - latestWeight.weight).toFixed(1);
        memePool.push({
          mood: 'awesome',
          text: `遥遥领先！体脂刚掉了 ${drop} kg（当前 ${latestWeight.weight} kg），这很灭建国！`,
          particles: ['🏆', '🫰', '💎'],
          voice: 't32_weight_drop',
        });
      }
      if (dietRecent.length > 0 && nutrition.calories > plan.calorieTarget + 250) {
        memePool.push({
          mood: 'angry',
          text: `你被骗了！实际干到 ${nutrition.calories} kcal，超预算啦，这波是另外的价钱！`,
          particles: ['💢', '🍺', '🔥'],
          voice: 't33_cal_over',
        });
      }
      if (todayWorkouts.length > 0) {
        memePool.push({
          mood: 'happy',
          text: `今日已硬刚 ${todayWorkouts.length} 场训练，纯纯战神！记得补足 ${plan.proteinTarget}g 蛋白！`,
          particles: ['💪', '⚡', '💎'],
          voice: 't34_workout_done',
        });
      }

      let candidates = memePool.filter((item) => !thanosSeenTexts.has(item.text));
      if (candidates.length === 0) {
        thanosSeenTexts.clear();
        candidates = memePool.filter((item) => item.text !== lastThanosMemeText);
      }
      const picked = candidates[Math.floor(Math.random() * candidates.length)] || memePool[0];
      thanosClickCount++;
      lastThanosMemeText = picked.text;
      thanosSeenTexts.add(picked.text);
      return picked;
    }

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
        stopThanosVoice();
        clearTimeout(moodRestoreTimer);
        setMood('shock');
        widgetEl.classList.remove('bubble-open');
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
      if (reply.voice) playThanosVoice(reply.voice, 4800);
    };

    avatarEl.addEventListener('pointerup', finishPointer);
    avatarEl.addEventListener('pointercancel', finishPointer);

    if (bubbleEl) {
      bubbleEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-mascot-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-mascot-action');
        if (action === 'close') {
          hideBubble({ stopVoice: true });
        } else if (action === 'nav') {
          const targetTab = btn.getAttribute('data-target-tab') || 'ai';
          hideBubble({ stopVoice: false });
          onNavigateFn(targetTab);
        } else if (action === 'swap') {
          state.side = state.side === 'left' ? 'right' : 'left';
          state.peeking = false;
          saveState();
          applyDockedPosition();
          triggerBounce();
          showBubble(
            state.side === 'left' ? '已贴到左边！' : '已贴到右边！',
            'happy',
            2600
          );
        } else if (action === 'peek') {
          state.peeking = !state.peeking;
          saveState();
          applyDockedPosition();
          if (state.peeking) {
            hideBubble({ stopVoice: true });
          } else {
            triggerBounce();
            showBubble(
              currentSkin === 'thanos' ? '老夫又回来了！' : '我又回来啦！',
              'happy',
              2400
            );
            if (currentSkin === 'thanos') {
              playThanosVoice('t36_return', 2400);
            }
          }
        }
      });
    }

    // 仅在真正轻点气泡外部时收起气泡（且不打断语音），避免手机端下滑滚动误触发中断
    let outsidePointer = null;
    document.addEventListener('pointerdown', (e) => {
      if (
        widgetEl &&
        !widgetEl.contains(e.target) &&
        (widgetEl.classList.contains('bubble-open') || (bubbleEl && bubbleEl.classList.contains('is-open')))
      ) {
        outsidePointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      } else {
        outsidePointer = null;
      }
    }, { passive: true });

    document.addEventListener('pointermove', (e) => {
      if (!outsidePointer || outsidePointer.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - outsidePointer.x, e.clientY - outsidePointer.y) > 10) {
        outsidePointer.moved = true;
      }
    }, { passive: true });

    document.addEventListener('pointercancel', () => {
      outsidePointer = null;
    }, { passive: true });

    document.addEventListener('pointerup', (e) => {
      if (!outsidePointer || outsidePointer.id !== e.pointerId) return;
      const shouldHide = !outsidePointer.moved;
      outsidePointer = null;
      if (
        shouldHide &&
        widgetEl &&
        !widgetEl.contains(e.target) &&
        (widgetEl.classList.contains('bubble-open') || (bubbleEl && bubbleEl.classList.contains('is-open')))
      ) {
        hideBubble({ stopVoice: false });
      }
    }, { passive: true });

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
      nameEl = widgetEl.querySelector('.mascot-name');
      textEl = widgetEl.querySelector('.mascot-bubble-text');
      updateHeaderMeta();
      return;
    }

    const el = document.createElement('div');
    el.id = 'mascot-widget';
    el.className = 'mascot-widget right';
    el.innerHTML = `
      <div class="mascot-bubble" role="dialog" aria-label="减脂助手提示">
        <div class="mascot-bubble-head">
          <span class="mascot-name"></span>
          <button type="button" class="mascot-close" data-mascot-action="close" aria-label="关闭">×</button>
        </div>
        <div class="mascot-bubble-text"></div>
        <div class="mascot-bubble-actions">
          <button type="button" class="mascot-act primary" data-mascot-action="nav" data-target-tab="ai">问 AI</button>
          <button type="button" class="mascot-act" data-mascot-action="swap">换一边</button>
          <button type="button" class="mascot-act" data-mascot-action="peek">靠边藏</button>
        </div>
      </div>
      <div class="mascot-avatar" title="点击互动 · 长按拖拽可换到左/右侧">
        <img class="mascot-img" src="${getAssetForMood('smug')}" alt="减脂小助手" draggable="false" />
      </div>
    `;
    document.body.appendChild(el);

    widgetEl = el;
    avatarEl = el.querySelector('.mascot-avatar');
    imgEl = el.querySelector('.mascot-img');
    bubbleEl = el.querySelector('.mascot-bubble');
    nameEl = el.querySelector('.mascot-name');
    textEl = el.querySelector('.mascot-bubble-text');
    updateHeaderMeta();
  }

  let classicPreloaded = false;

  function scheduleIdlePreload(skin) {
    if (skin === 'thanos') {
      const img = new Image();
      img.src = THANOS_ASSET;
      return;
    }
    if (classicPreloaded) return;
    classicPreloaded = true;
    const list = Object.values(MOOD_ASSETS);
    let idx = 0;
    function next() {
      if (idx >= list.length || currentSkin === 'thanos') return;
      const preload = new Image();
      preload.src = list[idx++];
      setTimeout(next, 180);
    }
    setTimeout(next, 2400);
  }

  function setSkin(skin, silent = false) {
    const nextSkin = skin === 'thanos' ? 'thanos' : 'classic';
    const changed = nextSkin !== currentSkin;
    currentSkin = nextSkin;
    if (nextSkin !== 'thanos') {
      stopThanosVoice();
      scheduleIdlePreload('classic');
    } else {
      scheduleIdlePreload('thanos');
    }
    updateHeaderMeta();
    applyDockedPosition();

    if (!widgetEl || silent || !changed) return;

    if (state.peeking) {
      state.peeking = false;
      saveState();
      applyDockedPosition();
    }
    triggerBounce();
    if (nextSkin === 'thanos') {
      spawnParticles(['🍺', '💎', '🫰', '⚡']);
      showBubble('灭建国上线！灭霸你扎啤，点我解锁今日减脂热梗~', 'happy', 4400);
      playThanosVoice('t35_welcome', 4400);
    } else {
      spawnParticles(['✨', '💜', '⭐']);
      showBubble('已切回原版小减啦~ 继续科学减脂！', 'happy', 3200);
    }
  }

  function init(options = {}) {
    if (typeof options.getContext === 'function') getContextFn = options.getContext;
    if (typeof options.onNavigate === 'function') onNavigateFn = options.onNavigate;
    if (options.skin === 'thanos' || options.skin === 'classic') {
      currentSkin = options.skin;
    }

    loadState();
    renderDom();
    applyDockedPosition();
    bindEvents();

    // 延后错峰预加载当前皮肤贴纸，避免冷启动瞬间解码阻塞主线程
    scheduleIdlePreload(currentSkin);

    setTimeout(() => {
      if (!state.peeking) {
        const welcome =
          currentSkin === 'thanos'
            ? '灭建国上线！灭霸你扎啤，点我解锁今日减脂热梗~'
            : '点我互动，拖我可以贴到屏幕左右两边哦~';
        showBubble(welcome, 'happy', 4200);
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
    spawnParticles(currentSkin === 'thanos' ? ['💎', '🫰', '⚡', '⭐'] : ['🎉', '⭐', '✨', '💜']);
    showBubble(message, mood, 4200);
  }

  global.FitMascot = {
    init,
    setSkin,
    celebrate,
    showBubble,
    hideBubble,
  };
})(window);
