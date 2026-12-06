/**
 * FitSculpt 热量达成「打响指」电影级动效 + 物理声学合成引擎（零外链 · 无塑料感）
 */
(function (global) {
  'use strict';

  const IMPACT_MS = 110;
  const TOTAL_MS = 2150;
  const THANOS_SNAP_AUDIO_SRC = 'assets/audio/thanos-snap.mp3';

  let audioCtx = null;
  let masterBus = null;
  let reverbNode = null;
  let cachedWhite = null;
  let cachedPink = null;
  let thanosSnapAudio = null;

  let activeCleanup = null;

  function getThanosSnapAudio() {
    if (thanosSnapAudio) return thanosSnapAudio;
    try {
      const audio = new Audio(THANOS_SNAP_AUDIO_SRC);
      audio.preload = 'none';
      thanosSnapAudio = audio;
    } catch (_) {
      thanosSnapAudio = null;
    }
    return thanosSnapAudio;
  }

  function ensureAudioGraph() {
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;

    if (!audioCtx) {
      audioCtx = new AC();

      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, audioCtx.currentTime);
      comp.knee.setValueAtTime(12, audioCtx.currentTime);
      comp.ratio.setValueAtTime(4, audioCtx.currentTime);
      comp.attack.setValueAtTime(0.002, audioCtx.currentTime);
      comp.release.setValueAtTime(0.16, audioCtx.currentTime);

      const masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.92, audioCtx.currentTime);

      comp.connect(masterGain);
      masterGain.connect(audioCtx.destination);
      masterBus = comp;

      // 预生成 0.6s 轻量房间脉冲响应（早期反射 + 温暖低通漫反射尾音）
      const sr = audioCtx.sampleRate;
      const irLen = Math.floor(sr * 0.6);
      const irBuf = audioCtx.createBuffer(2, irLen, sr);
      const earlyTapMs = [
        { ms: 11, ampL: 0.42, ampR: 0.18 },
        { ms: 26, ampL: 0.20, ampR: 0.36 },
        { ms: 43, ampL: 0.24, ampR: 0.22 },
      ];

      for (let ch = 0; ch < 2; ch++) {
        const data = irBuf.getChannelData(ch);
        let lp = 0;
        const alpha = 0.22; // ~2.8kHz 一阶低通，去掉刺耳高频毛刺
        for (let i = 0; i < irLen; i++) {
          const t = i / sr;
          const env = Math.pow(1 - i / irLen, 2.8) * Math.exp(-t * 3.1);
          const raw = (Math.random() * 2 - 1) * env;
          lp = lp + alpha * (raw - lp);
          data[i] = lp * 0.42;
        }
        earlyTapMs.forEach((tap) => {
          const idx = Math.floor((tap.ms / 1000) * sr);
          if (idx < irLen) {
            data[idx] += (ch === 0 ? tap.ampL : tap.ampR);
          }
        });
      }

      reverbNode = audioCtx.createConvolver();
      reverbNode.buffer = irBuf;
      const wetGain = audioCtx.createGain();
      wetGain.gain.setValueAtTime(0.36, audioCtx.currentTime);
      reverbNode.connect(wetGain);
      wetGain.connect(masterBus);

      // 生成并缓存白噪 & 粉红噪声（Paul Kellet 算法）
      const noiseLen = Math.floor(sr * 0.35);
      cachedWhite = audioCtx.createBuffer(1, noiseLen, sr);
      cachedPink = audioCtx.createBuffer(1, noiseLen, sr);
      const wd = cachedWhite.getChannelData(0);
      const pd = cachedPink.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < noiseLen; i++) {
        const w = Math.random() * 2 - 1;
        wd[i] = w;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    }

    return audioCtx;
  }

  function playSynthSnapSound(skin) {
    try {
      const ctx = ensureAudioGraph();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const snapAt = now + IMPACT_MS / 1000;
      const isThanos = skin === 'thanos';

      const dryBus = ctx.createGain();
      dryBus.gain.setValueAtTime(0.90, now);
      dryBus.connect(masterBus);
      if (reverbNode) dryBus.connect(reverbNode);

      // Layer A: 指腹摩擦蓄力 (snapAt - 22ms -> snapAt)
      {
        const src = ctx.createBufferSource();
        src.buffer = cachedPink;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400, snapAt - 0.024);
        bp.frequency.exponentialRampToValueAtTime(3100, snapAt);
        bp.Q.setValueAtTime(1.6, snapAt);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, snapAt - 0.024);
        g.gain.linearRampToValueAtTime(0.14, snapAt - 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, snapAt + 0.002);

        src.connect(bp);
        bp.connect(g);
        g.connect(dryBus);
        src.start(snapAt - 0.024);
        src.stop(snapAt + 0.01);
      }

      // Layer B1: 主体干脆响指瞬态（2.05kHz 带通冲击）
      {
        const src = ctx.createBufferSource();
        src.buffer = cachedWhite;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2050, snapAt);
        bp.Q.setValueAtTime(2.2, snapAt);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, snapAt - 0.001);
        g.gain.linearRampToValueAtTime(0.95, snapAt + 0.001);
        g.gain.exponentialRampToValueAtTime(0.0008, snapAt + 0.024);

        src.connect(bp);
        bp.connect(g);
        g.connect(dryBus);
        src.start(snapAt - 0.001);
        src.stop(snapAt + 0.032);
      }

      // Layer B2: 高频指尖释放空气感（3.9kHz 极短瞬态）
      {
        const src = ctx.createBufferSource();
        src.buffer = cachedWhite;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(3900, snapAt);
        bp.Q.setValueAtTime(3.0, snapAt);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, snapAt);
        g.gain.linearRampToValueAtTime(0.42, snapAt + 0.001);
        g.gain.exponentialRampToValueAtTime(0.0005, snapAt + 0.015);

        src.connect(bp);
        bp.connect(g);
        g.connect(dryBus);
        src.start(snapAt);
        src.stop(snapAt + 0.022);
      }

      // Layer C: 掌心空腔共鸣 (Helmholtz cavity pop: 640Hz 粉噪 + 360->145Hz 肉感打击包络)
      {
        const cavSrc = ctx.createBufferSource();
        cavSrc.buffer = cachedPink;
        const cavBp = ctx.createBiquadFilter();
        cavBp.type = 'bandpass';
        cavBp.frequency.setValueAtTime(640, snapAt);
        cavBp.Q.setValueAtTime(4.5, snapAt);
        const cavG = ctx.createGain();
        cavG.gain.setValueAtTime(0.0001, snapAt);
        cavG.gain.linearRampToValueAtTime(0.64, snapAt + 0.0015);
        cavG.gain.exponentialRampToValueAtTime(0.0008, snapAt + 0.030);

        cavSrc.connect(cavBp);
        cavBp.connect(cavG);
        cavG.connect(dryBus);
        cavSrc.start(snapAt);
        cavSrc.stop(snapAt + 0.038);

        const thumpOsc = ctx.createOscillator();
        thumpOsc.type = 'sine';
        thumpOsc.frequency.setValueAtTime(360, snapAt);
        thumpOsc.frequency.exponentialRampToValueAtTime(145, snapAt + 0.022);
        const thumpG = ctx.createGain();
        thumpG.gain.setValueAtTime(0.0001, snapAt);
        thumpG.gain.linearRampToValueAtTime(0.36, snapAt + 0.0018);
        thumpG.gain.exponentialRampToValueAtTime(0.0008, snapAt + 0.028);

        thumpOsc.connect(thumpG);
        thumpG.connect(dryBus);
        thumpOsc.start(snapAt);
        thumpOsc.stop(snapAt + 0.035);
      }

      // Layer D: 电影级低频重力下潜 (76Hz -> 36Hz) + 极克制的金属余晖泛音
      {
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(76, snapAt + 0.006);
        sub.frequency.exponentialRampToValueAtTime(36, snapAt + 0.68);

        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(140, snapAt);

        const subG = ctx.createGain();
        subG.gain.setValueAtTime(0.0001, snapAt + 0.005);
        subG.gain.linearRampToValueAtTime(isThanos ? 0.30 : 0.24, snapAt + 0.016);
        subG.gain.exponentialRampToValueAtTime(0.0008, snapAt + 0.82);

        sub.connect(lpf);
        lpf.connect(subG);
        subG.connect(masterBus);
        if (reverbNode) subG.connect(reverbNode);
        sub.start(snapAt + 0.005);
        sub.stop(snapAt + 0.85);

        // 克制的金属余晖泛音（送入混响营造电影空间感，绝不刺耳）
        [3420, 5140].forEach((freq, idx) => {
          const chime = ctx.createOscillator();
          chime.type = 'sine';
          chime.frequency.setValueAtTime(freq, snapAt + 0.004);
          const cg = ctx.createGain();
          const peak = isThanos ? (idx === 0 ? 0.048 : 0.030) : (idx === 0 ? 0.032 : 0.020);
          cg.gain.setValueAtTime(0.0001, snapAt + 0.003);
          cg.gain.linearRampToValueAtTime(peak, snapAt + 0.012);
          cg.gain.exponentialRampToValueAtTime(0.0005, snapAt + 0.11);

          chime.connect(cg);
          if (reverbNode) cg.connect(reverbNode);
          else cg.connect(masterBus);
          chime.start(snapAt + 0.003);
          chime.stop(snapAt + 0.13);
        });
      }
    } catch (_) {
      // 静默兜底，防止无音频设备时影响主流程
    }
  }

  function playSnapSound(skin) {
    if (skin === 'thanos') {
      const audio = getThanosSnapAudio();
      if (audio) {
        try {
          audio.pause();
          audio.currentTime = 0;
          audio.volume = 1;
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => playSynthSnapSound(skin));
          }
          return;
        } catch (_) {
          // 播放失败时回退到物理声学合成音效
        }
      }
    }
    playSynthSnapSound(skin);
  }

  function easeOutExpo(t) {
    return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function play(options = {}) {
    const skin = options.skin === 'thanos'
      ? 'thanos'
      : (document.documentElement.getAttribute('data-skin') === 'thanos' ? 'thanos' : 'classic');
    const cal = Math.round(Number(options.cal) || 0);
    const target = Math.round(Number(options.target) || 0);
    const reducedMotion = Boolean(
      global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    if (typeof activeCleanup === 'function') {
      activeCleanup();
      activeCleanup = null;
    }

    playSnapSound(skin);

    const palette = skin === 'thanos'
      ? ['#ffd166', '#f5b82e', '#ff9f0a', '#c084fc', '#f8fafc']
      : ['#f5c451', '#fff4d2', '#34c759', '#38bdf8', '#ffffff'];

    // 成就毛玻璃横幅
    const banner = document.createElement('div');
    banner.className = `snap-banner ${skin === 'thanos' ? 'is-thanos' : 'is-classic'}`;
    const titleText = skin === 'thanos' ? '响指落定 · 今日热量达成' : '今日热量目标达成';
    const subText = target > 0 ? `已摄入 ${cal} / ${target} kcal` : '每日摄入已达标';
    banner.innerHTML = `
      <span class="snap-banner-gem" aria-hidden="true"></span>
      <div class="snap-banner-copy">
        <strong>${titleText}</strong>
        <span>${subText}</span>
      </div>
    `;
    document.body.appendChild(banner);

    requestAnimationFrame(() => {
      banner.classList.add('show');
    });

    if (reducedMotion) {
      const tOut = setTimeout(() => banner.classList.remove('show'), 1800);
      const tEnd = setTimeout(() => banner.remove(), 2200);
      activeCleanup = () => {
        clearTimeout(tOut);
        clearTimeout(tEnd);
        banner.remove();
      };
      return;
    }

    // High-DPI Canvas 视觉特效
    const canvas = document.createElement('canvas');
    canvas.className = 'snap-fx-canvas';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resizeCanvas() {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resizeCanvas();

    const cx = vw * 0.5;
    const cy = vh * 0.42;
    const maxR = Math.hypot(vw, vh) * 0.56;

    // 蓄力收缩微粒 (0-110ms)
    const inwardMotes = Array.from({ length: 24 }, (_, i) => {
      const ang = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 95 + Math.random() * 145;
      return {
        ang,
        dist,
        size: 1.2 + Math.random() * 1.8,
        color: palette[i % palette.length],
      };
    });

    // 响指瞬间的 8 道极细冷峻光针
    const rays = Array.from({ length: 8 }, (_, i) => ({
      ang: (i / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.14,
      len: 75 + Math.random() * 75,
      color: palette[i % palette.length],
    }));

    // 金属微尘与余烬悬浮粒子（移动端减半以保持 60fps）
    const moteCount = vw <= 820 ? 68 : 110;
    const motes = Array.from({ length: moteCount }, (_, i) => {
      const ang = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.pow(Math.random(), 0.72) * 18.5;
      return {
        x: cx + (Math.random() - 0.5) * 14,
        y: cy + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - (Math.random() * 1.6),
        size: 1.0 + Math.random() * 3.1,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.12,
        aspect: 0.45 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        driftFreq: 1.5 + Math.random() * 2.4,
        color: palette[i % palette.length],
        life: 0.72 + Math.random() * 0.28,
        isGlint: i % 11 === 0,
      };
    });

    let impactFired = false;
    let recoilTimer = null;
    let rafId = null;
    const startMs = performance.now();

    function cleanup() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      clearTimeout(recoilTimer);
      window.removeEventListener('resize', resizeCanvas);
      const shell = document.querySelector('.app-shell');
      if (shell) shell.classList.remove('snap-recoil');
      canvas.remove();
      banner.remove();
    }
    activeCleanup = cleanup;
    window.addEventListener('resize', resizeCanvas);

    function frame(now) {
      const elapsed = now - startMs;
      if (elapsed >= TOTAL_MS) {
        cleanup();
        if (activeCleanup === cleanup) activeCleanup = null;
        return;
      }

      if (elapsed > TOTAL_MS - 380 && banner.classList.contains('show')) {
        banner.classList.remove('show');
      }

      ctx.clearRect(0, 0, vw, vh);

      if (elapsed < IMPACT_MS) {
        // Phase 1: 0-110ms 能量收缩蓄力
        const p = elapsed / IMPACT_MS;
        const contractR = (1 - easeOutCubic(p)) * 120 + 6;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = skin === 'thanos' ? `rgba(255, 209, 102, ${0.28 + p * 0.55})` : `rgba(245, 196, 81, ${0.26 + p * 0.5})`;
        ctx.lineWidth = 1.6 + p * 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, contractR, 0, Math.PI * 2);
        ctx.stroke();

        inwardMotes.forEach((m) => {
          const r = m.dist * (1 - easeOutCubic(p));
          const x = cx + Math.cos(m.ang) * r;
          const y = cy + Math.sin(m.ang) * r;
          ctx.fillStyle = m.color;
          ctx.globalAlpha = 0.35 + p * 0.65;
          ctx.beginPath();
          ctx.arc(x, y, m.size, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      } else {
        // Phase 2: 110ms 响指冲击 + 余烬消散
        if (!impactFired) {
          impactFired = true;
          const shell = document.querySelector('.app-shell');
          if (shell) {
            shell.classList.remove('snap-recoil');
            void shell.offsetWidth;
            shell.classList.add('snap-recoil');
            recoilTimer = setTimeout(() => shell.classList.remove('snap-recoil'), 180);
          }
        }

        const postMs = elapsed - IMPACT_MS;
        const postNorm = Math.min(1, postMs / (TOTAL_MS - IMPACT_MS));

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // 1. 柔和容积闪光（非刺眼纯白）
        if (postMs < 220) {
          const fp = 1 - postMs / 220;
          const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR * 0.45);
          grad.addColorStop(0, skin === 'thanos'
            ? `rgba(255, 234, 178, ${(0.38 * fp * fp).toFixed(3)})`
            : `rgba(255, 245, 214, ${(0.34 * fp * fp).toFixed(3)})`);
          grad.addColorStop(0.38, skin === 'thanos'
            ? `rgba(184, 107, 255, ${(0.18 * fp).toFixed(3)})`
            : `rgba(56, 189, 248, ${(0.14 * fp).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, vw, vh);
        }

        // 2. 双层冲击波圆环
        if (postMs < 760) {
          const wp = postMs / 760;
          const r1 = easeOutExpo(wp) * maxR * 0.82;
          ctx.strokeStyle = skin === 'thanos' ? '#ffd166' : '#f5c451';
          ctx.globalAlpha = (1 - wp) * 0.85;
          ctx.lineWidth = Math.max(0.8, 3.2 * (1 - wp));
          ctx.beginPath();
          ctx.arc(cx, cy, r1, 0, Math.PI * 2);
          ctx.stroke();

          const r2 = easeOutExpo(Math.max(0, (postMs - 30) / 730)) * maxR * 0.96;
          ctx.strokeStyle = skin === 'thanos' ? '#c084fc' : '#38bdf8';
          ctx.globalAlpha = (1 - wp) * 0.42;
          ctx.lineWidth = Math.max(1.2, 12 * (1 - wp));
          ctx.beginPath();
          ctx.arc(cx, cy, r2, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 3. 8 道极细放射火花针
        if (postMs < 270) {
          const rp = postMs / 270;
          const inner = 16 + easeOutCubic(rp) * 48;
          rays.forEach((ray) => {
            const outer = inner + ray.len * (1 - rp * 0.65);
            ctx.strokeStyle = ray.color;
            ctx.globalAlpha = (1 - rp) * 0.88;
            ctx.lineWidth = 1.5 * (1 - rp * 0.5);
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ray.ang) * inner, cy + Math.sin(ray.ang) * inner);
            ctx.lineTo(cx + Math.cos(ray.ang) * outer, cy + Math.sin(ray.ang) * outer);
            ctx.stroke();
          });
        }

        // 4. 金属灰烬与无限微光粒子扩散漂浮
        const tSec = postMs / 1000;
        motes.forEach((m) => {
          m.vx *= 0.955;
          m.vy *= 0.955;
          m.vy -= 0.045; // 轻微热对流上浮
          const curl = Math.sin(tSec * m.driftFreq + m.phase) * 0.45;
          m.x += m.vx + curl;
          m.y += m.vy;
          m.rot += m.vRot;

          const localP = postNorm / m.life;
          if (localP >= 1) return;

          const shimmer = 0.55 + 0.45 * Math.sin(tSec * 9.5 + m.phase);
          const alpha = (1 - easeOutCubic(localP)) * shimmer;
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.fillStyle = m.color;

          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.rot);
          if (m.isGlint) {
            // 极克制的星芒反光点
            const s = m.size * 1.45;
            ctx.fillRect(-s, -0.5, s * 2, 1);
            ctx.fillRect(-0.5, -s, 1, s * 2);
          } else {
            ctx.fillRect(-m.size * 0.5, -m.size * m.aspect * 0.5, m.size, m.size * m.aspect);
          }
          ctx.restore();
        });

        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);
  }

  global.FitSnapFX = {
    play,
  };
})(window);
