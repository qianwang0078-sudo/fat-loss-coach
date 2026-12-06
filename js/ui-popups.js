// Apple iOS 18 × macOS Sequoia 磨砂玻璃弹窗与自定义选择器引擎
window.FitPopups = (function () {
  'use strict';

  const SELECT_CONFIG = {
    foodMealType: {
      title: '选择餐次',
      subtitle: '合理分配三餐与加餐热量，保持全天饱腹与代谢平稳',
      mode: 'rich',
      richOptions: {
        '早餐': {
          title: '早餐',
          sub: '晨间开启代谢 · 推荐高蛋白 + 慢碳',
          color: 'amber',
          badge: '早'
        },
        '午餐': {
          title: '午餐',
          sub: '全天主力供能 · 碳水蛋白均衡搭配',
          color: 'green',
          badge: '午'
        },
        '晚餐': {
          title: '晚餐',
          sub: '轻盈高蛋白 · 控油少精制碳水',
          color: 'blue',
          badge: '晚'
        },
        '加餐': {
          title: '加餐 / 练后补充',
          sub: '练前供能或练后防掉肌加餐',
          color: 'purple',
          badge: '加'
        }
      }
    },
    foodPresetSelect: {
      title: '选择常见减脂食物',
      subtitle: '数值按每 100g 可食部标准营养估算，支持搜索与分类筛选',
      mode: 'food'
    },
    profGender: { title: '选择性别' },
    profActivity: { title: '选择日常活动水平' },
    profPace: { title: '选择减脂节奏（热量缺口）' },
    profDietStyle: { title: '选择碳水策略' },
    chartMetricSelect: { title: '选择趋势图指标' },
    planEquipment: { title: '选择训练场地 / 器械' },
    planDaysPerWeek: { title: '选择每周训练天数' },
    planLevel: { title: '选择当前体能基础' },
    woCategory: { title: '选择运动类型' },
    aiProvider: { title: '选择 AI 接口类型' }
  };

  const DATE_TITLES = {
    foodDateInput: '选择饮食记录日期',
    wDate: '选择体重记录日期',
    woDate: '选择运动打卡日期'
  };

  const CHEVRON_SVG = `<svg class="ui-trigger-chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
  const CHECK_SVG = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const CALENDAR_SVG = `<svg class="ui-trigger-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
  const SEARCH_SVG = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;

  const selectMap = new Map();
  const dateMap = new Map();

  let backdropEl = null;
  let activePopup = null; // { type: 'select'|'date'|'modal', el, trigger, onClose }
  let initialized = false;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isMobile() {
    return window.innerWidth <= 820;
  }

  function splitLabelParts(text) {
    const raw = String(text || '').trim();
    const m = raw.match(/^(.+?)[（(]([^）)]+)[）)]\s*$/);
    if (!m) return { title: raw, sub: '' };
    return { title: m[1].trim(), sub: m[2].trim() };
  }

  function ensureBackdrop() {
    if (backdropEl) return backdropEl;
    backdropEl = document.createElement('div');
    backdropEl.className = 'ui-popup-backdrop';
    backdropEl.setAttribute('aria-hidden', 'true');
    backdropEl.addEventListener('click', () => closeActivePopup());
    document.body.appendChild(backdropEl);
    return backdropEl;
  }

  function lockBodyScroll(locked) {
    document.body.classList.toggle('ui-modal-open', Boolean(locked));
  }

  function closeActivePopup() {
    if (!activePopup) return;
    const prev = activePopup;
    activePopup = null;

    if (prev.trigger) {
      prev.trigger.classList.remove('is-open');
      prev.trigger.setAttribute('aria-expanded', 'false');
    }

    if (prev.type === 'modal') {
      prev.el.classList.remove('is-open');
      prev.el.setAttribute('aria-hidden', 'true');
    } else if (prev.el && prev.el.parentNode) {
      prev.el.classList.remove('is-open');
      const toRemove = prev.el;
      setTimeout(() => {
        if (toRemove.parentNode) toRemove.parentNode.removeChild(toRemove);
      }, 220);
    }

    if (backdropEl) {
      backdropEl.classList.remove('is-open');
    }
    lockBodyScroll(false);

    if (typeof prev.onClose === 'function') {
      prev.onClose();
    }
  }

  function positionPopover(panel, triggerEl) {
    const rect = triggerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;

    const minWidth = Math.max(rect.width, 240);
    const maxWidth = Math.min(vw - margin * 2, Math.max(minWidth, 340));
    panel.style.width = `${Math.round(maxWidth)}px`;

    // 先测量自然高度
    panel.style.visibility = 'hidden';
    panel.style.left = '0px';
    panel.style.top = '0px';
    document.body.appendChild(panel);

    const panelRect = panel.getBoundingClientRect();
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const preferAbove = spaceBelow < Math.min(panelRect.height, 260) && spaceAbove > spaceBelow;

    let left = rect.left;
    if (left + maxWidth > vw - margin) {
      left = vw - margin - maxWidth;
    }
    left = Math.max(margin, left);

    let top;
    let maxH;
    if (preferAbove) {
      maxH = Math.max(180, spaceAbove - 8);
      const h = Math.min(panelRect.height, maxH);
      top = Math.max(margin, rect.top - h - 8);
      panel.classList.add('from-bottom');
    } else {
      maxH = Math.max(180, spaceBelow - 8);
      top = rect.bottom + 8;
      panel.classList.remove('from-bottom');
    }

    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
    panel.style.maxHeight = `${Math.round(maxH)}px`;
    panel.style.visibility = '';
  }

  function formatDisplayForSelect(sel) {
    const cfg = SELECT_CONFIG[sel.id] || {};
    const opt = sel.options[sel.selectedIndex] || sel.options[0];
    if (!opt) return { text: '请选择', color: '' };

    if (cfg.mode === 'rich' && cfg.richOptions && cfg.richOptions[opt.value]) {
      const rich = cfg.richOptions[opt.value];
      return { text: rich.title, color: rich.color || '' };
    }

    if (cfg.mode === 'food') {
      const presets = (window.FitData && window.FitData.FOOD_PRESETS) || [];
      const item = presets[Number(opt.value)];
      if (item) {
        return { text: `${item.name}（${item.cal} kcal/100g）`, color: '' };
      }
    }

    const parts = splitLabelParts(opt.textContent);
    if (sel.classList.contains('input-sm')) {
      return { text: opt.textContent.trim(), color: '' };
    }
    return {
      text: parts.sub ? `${parts.title} · ${parts.sub}` : parts.title,
      color: ''
    };
  }

  function syncSelect(sel) {
    if (!sel) return;
    const entry = selectMap.get(sel);
    if (!entry) return;
    const { trigger, labelEl, dotEl } = entry;
    const info = formatDisplayForSelect(sel);
    labelEl.textContent = info.text;
    if (dotEl) {
      if (info.color) {
        dotEl.className = `ui-trigger-dot ${info.color}`;
        dotEl.style.display = 'inline-block';
      } else {
        dotEl.style.display = 'none';
      }
    }
    trigger.disabled = Boolean(sel.disabled);
  }

  function buildOptionListForSelect(sel, container) {
    const cfg = SELECT_CONFIG[sel.id] || {};
    const currentVal = sel.value;

    const items = Array.from(sel.options).map(opt => {
      const rich = cfg.richOptions && cfg.richOptions[opt.value];
      if (rich) {
        return {
          value: opt.value,
          title: rich.title,
          sub: rich.sub,
          color: rich.color,
          badge: rich.badge,
          selected: opt.value === currentVal
        };
      }
      const parts = splitLabelParts(opt.textContent);
      return {
        value: opt.value,
        title: parts.title,
        sub: parts.sub,
        color: '',
        badge: '',
        selected: opt.value === currentVal
      };
    });

    container.innerHTML = items.map(it => `
      <button type="button" class="ui-option-item ${it.selected ? 'is-selected' : ''} ${it.badge ? 'is-rich' : ''}" data-value="${escapeHtml(it.value)}">
        ${it.badge ? `<span class="ui-option-badge ${escapeHtml(it.color)}">${escapeHtml(it.badge)}</span>` : ''}
        <span class="ui-option-text">
          <span class="ui-option-title">${escapeHtml(it.title)}</span>
          ${it.sub ? `<span class="ui-option-sub">${escapeHtml(it.sub)}</span>` : ''}
        </span>
        <span class="ui-option-check">${CHECK_SVG}</span>
      </button>
    `).join('');

    container.addEventListener('click', e => {
      const btn = e.target.closest('.ui-option-item');
      if (!btn) return;
      const val = btn.getAttribute('data-value');
      if (sel.value !== val) {
        sel.value = val;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      syncSelect(sel);
      closeActivePopup();
    });
  }

  function getFoodEntriesFromSelect(sel) {
    const presets = (window.FitData && window.FitData.FOOD_PRESETS) || [];
    const groups = new Set();
    const list = [];

    Array.from(sel.options).forEach(opt => {
      const idx = Number(opt.value);
      const p = presets[idx];
      const parentGroup = opt.parentElement && opt.parentElement.tagName === 'OPTGROUP'
        ? opt.parentElement.getAttribute('label')
        : '';
      if (p) {
        groups.add(p.group || parentGroup || '其他');
        list.push({
          value: opt.value,
          group: p.group || parentGroup || '其他',
          name: p.name,
          cal: p.cal,
          p: p.p,
          c: p.c,
          f: p.f,
          selected: opt.value === sel.value
        });
      } else {
        const g = parentGroup || '全部';
        groups.add(g);
        list.push({
          value: opt.value,
          group: g,
          name: opt.textContent.trim(),
          cal: null,
          p: null,
          c: null,
          f: null,
          selected: opt.value === sel.value
        });
      }
    });

    return { groups: Array.from(groups), list };
  }

  function openFoodPicker(sel, trigger) {
    const cfg = SELECT_CONFIG[sel.id] || {};
    const { groups, list } = getFoodEntriesFromSelect(sel);
    const mobile = isMobile();

    const backdrop = ensureBackdrop();
    const panel = document.createElement('div');
    panel.className = mobile
      ? 'ui-sheet ui-food-picker'
      : 'ui-modal ui-food-picker is-centered';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', cfg.title || '选择食物');

    panel.innerHTML = `
      ${mobile ? '<div class="ui-sheet-grabber"><span></span></div>' : ''}
      <div class="ui-popup-header">
        <div>
          <div class="ui-popup-title">${escapeHtml(cfg.title || '选择常见减脂食物')}</div>
          ${cfg.subtitle ? `<div class="ui-popup-sub">${escapeHtml(cfg.subtitle)}</div>` : ''}
        </div>
        <button type="button" class="ui-popup-close" aria-label="关闭">×</button>
      </div>
      <div class="ui-food-toolbar">
        <div class="ui-food-search">
          ${SEARCH_SVG}
          <input type="text" class="ui-food-search-input" placeholder="搜索食物名称或营养标签（如：鸡胸肉、米饭、虾）" autocomplete="off" />
        </div>
        <div class="ui-food-cats">
          <button type="button" class="ui-cat-pill active" data-group="__all__">全部</button>
          ${groups.map(g => `<button type="button" class="ui-cat-pill" data-group="${escapeHtml(g)}">${escapeHtml(g)}</button>`).join('')}
        </div>
      </div>
      <div class="ui-food-list"></div>
    `;

    document.body.appendChild(panel);

    const listEl = panel.querySelector('.ui-food-list');
    const searchInput = panel.querySelector('.ui-food-search-input');
    const catsEl = panel.querySelector('.ui-food-cats');
    let activeGroup = '__all__';
    let keyword = '';

    function renderFoods() {
      const kw = keyword.trim().toLowerCase();
      const filtered = list.filter(it => {
        const matchGroup = activeGroup === '__all__' || it.group === activeGroup;
        const matchKw = !kw || it.name.toLowerCase().includes(kw) || it.group.toLowerCase().includes(kw);
        return matchGroup && matchKw;
      });

      if (!filtered.length) {
        listEl.innerHTML = `<div class="ui-food-empty">没有找到匹配的食物，试试换个关键词，或点击下方「手动录入自定义食物」</div>`;
        return;
      }

      listEl.innerHTML = filtered.map(it => `
        <button type="button" class="ui-food-item ${it.value === sel.value ? 'is-selected' : ''}" data-value="${escapeHtml(it.value)}">
          <div class="ui-food-item-main">
            <div class="ui-food-name-row">
              <span class="ui-food-name">${escapeHtml(it.name)}</span>
              <span class="ui-food-group-tag">${escapeHtml(it.group)}</span>
            </div>
            ${it.cal !== null ? `
              <div class="ui-food-macros">
                <span class="ui-macro-tag blue">蛋 ${it.p}g</span>
                <span class="ui-macro-tag amber">碳 ${it.c}g</span>
                <span class="ui-macro-tag purple">脂 ${it.f}g</span>
              </div>
            ` : ''}
          </div>
          <div class="ui-food-item-right">
            ${it.cal !== null ? `<span class="ui-kcal-pill">${it.cal}<small>kcal</small></span>` : ''}
            <span class="ui-option-check">${CHECK_SVG}</span>
          </div>
        </button>
      `).join('');
    }

    renderFoods();

    panel.querySelector('.ui-popup-close').addEventListener('click', closeActivePopup);
    searchInput.addEventListener('input', e => {
      keyword = e.target.value;
      renderFoods();
    });
    catsEl.addEventListener('click', e => {
      const pill = e.target.closest('.ui-cat-pill');
      if (!pill) return;
      activeGroup = pill.getAttribute('data-group');
      catsEl.querySelectorAll('.ui-cat-pill').forEach(p => p.classList.toggle('active', p === pill));
      renderFoods();
    });
    listEl.addEventListener('click', e => {
      const btn = e.target.closest('.ui-food-item');
      if (!btn) return;
      const val = btn.getAttribute('data-value');
      if (sel.value !== val) {
        sel.value = val;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      syncSelect(sel);
      closeActivePopup();
    });

    backdrop.classList.add('is-open');
    lockBodyScroll(true);
    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');

    requestAnimationFrame(() => {
      panel.classList.add('is-open');
      const selectedEl = listEl.querySelector('.is-selected');
      if (selectedEl) selectedEl.scrollIntoView({ block: 'nearest' });
      if (!mobile) searchInput.focus({ preventScroll: true });
    });

    activePopup = { type: 'select', el: panel, trigger };
  }

  function openSelectPopup(sel) {
    const entry = selectMap.get(sel);
    if (!entry) return;
    const { trigger } = entry;

    if (activePopup && activePopup.trigger === trigger) {
      closeActivePopup();
      return;
    }
    closeActivePopup();

    const cfg = SELECT_CONFIG[sel.id] || {};
    if (cfg.mode === 'food') {
      openFoodPicker(sel, trigger);
      return;
    }

    const mobile = isMobile();
    const useModalOrSheet = mobile || cfg.mode === 'rich';
    const panel = document.createElement('div');
    panel.className = mobile ? 'ui-sheet' : (useModalOrSheet ? 'ui-modal is-compact' : 'ui-popover');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', useModalOrSheet ? 'true' : 'false');
    panel.setAttribute('aria-label', cfg.title || '请选择');

    const titleText = cfg.title || '请选择';
    const subText = cfg.subtitle || '';

    panel.innerHTML = `
      ${mobile ? '<div class="ui-sheet-grabber"><span></span></div>' : ''}
      ${useModalOrSheet ? `
        <div class="ui-popup-header">
          <div>
            <div class="ui-popup-title">${escapeHtml(titleText)}</div>
            ${subText ? `<div class="ui-popup-sub">${escapeHtml(subText)}</div>` : ''}
          </div>
          <button type="button" class="ui-popup-close" aria-label="关闭">×</button>
        </div>
      ` : ''}
      <div class="ui-option-list"></div>
    `;

    const listEl = panel.querySelector('.ui-option-list');
    buildOptionListForSelect(sel, listEl);

    if (useModalOrSheet) {
      const backdrop = ensureBackdrop();
      document.body.appendChild(panel);
      panel.querySelector('.ui-popup-close').addEventListener('click', closeActivePopup);
      backdrop.classList.add('is-open');
      lockBodyScroll(true);
    } else {
      positionPopover(panel, trigger);
    }

    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');

    requestAnimationFrame(() => {
      panel.classList.add('is-open');
      const selectedEl = listEl.querySelector('.is-selected');
      if (selectedEl) selectedEl.scrollIntoView({ block: 'nearest' });
    });

    activePopup = { type: 'select', el: panel, trigger };
  }

  function enhanceSelect(sel) {
    if (!sel || selectMap.has(sel)) return;
    sel.classList.add('native-select-hidden');
    sel.setAttribute('tabindex', '-1');
    sel.setAttribute('aria-hidden', 'true');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = `ui-select-trigger ${sel.classList.contains('input-sm') ? 'is-sm' : ''}`;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const dotEl = document.createElement('span');
    dotEl.className = 'ui-trigger-dot';
    dotEl.style.display = 'none';

    const labelEl = document.createElement('span');
    labelEl.className = 'ui-trigger-label';

    trigger.appendChild(dotEl);
    trigger.appendChild(labelEl);
    trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

    sel.insertAdjacentElement('afterend', trigger);

    selectMap.set(sel, { trigger, labelEl, dotEl });
    syncSelect(sel);

    trigger.addEventListener('click', e => {
      e.stopPropagation();
      openSelectPopup(sel);
    });

    sel.addEventListener('change', () => syncSelect(sel));
  }

  // =========================================================
  // 日期选择器（替换原生 <input type="date">）
  // =========================================================
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toYmd(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getTodayYmd(offset = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return toYmd(d);
  }

  function formatDateTriggerLabel(ymd) {
    if (!ymd) return '选择日期';
    const today = getTodayYmd(0);
    const yesterday = getTodayYmd(-1);
    if (ymd === today) return `${ymd} · 今天`;
    if (ymd === yesterday) return `${ymd} · 昨天`;
    return ymd;
  }

  function syncDateInput(input) {
    if (!input) return;
    const entry = dateMap.get(input);
    if (!entry) return;
    entry.labelEl.textContent = formatDateTriggerLabel(input.value);
  }

  function openDatePicker(input) {
    const entry = dateMap.get(input);
    if (!entry) return;
    const { trigger } = entry;

    if (activePopup && activePopup.trigger === trigger) {
      closeActivePopup();
      return;
    }
    closeActivePopup();

    const mobile = isMobile();
    const todayStr = getTodayYmd(0);
    const yesterdayStr = getTodayYmd(-1);
    const dayBeforeStr = getTodayYmd(-2);
    const selectedStr = input.value || todayStr;

    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(selectedStr)
      ? new Date(`${selectedStr}T00:00:00`)
      : new Date();
    let viewYear = parsed.getFullYear();
    let viewMonth = parsed.getMonth(); // 0..11

    const panel = document.createElement('div');
    panel.className = mobile ? 'ui-sheet ui-calendar-panel' : 'ui-popover ui-calendar-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', mobile ? 'true' : 'false');
    panel.setAttribute('aria-label', DATE_TITLES[input.id] || '选择日期');

    panel.innerHTML = `
      ${mobile ? '<div class="ui-sheet-grabber"><span></span></div>' : ''}
      ${mobile ? `
        <div class="ui-popup-header">
          <div>
            <div class="ui-popup-title">${escapeHtml(DATE_TITLES[input.id] || '选择日期')}</div>
          </div>
          <button type="button" class="ui-popup-close" aria-label="关闭">×</button>
        </div>
      ` : ''}
      <div class="ui-cal-quick">
        <button type="button" class="ui-cal-quick-btn" data-ymd="${todayStr}">今天</button>
        <button type="button" class="ui-cal-quick-btn" data-ymd="${yesterdayStr}">昨天</button>
        <button type="button" class="ui-cal-quick-btn" data-ymd="${dayBeforeStr}">前天</button>
      </div>
      <div class="ui-cal-nav">
        <button type="button" class="ui-cal-nav-btn" data-dir="-1" aria-label="上个月">‹</button>
        <strong class="ui-cal-month-label"></strong>
        <button type="button" class="ui-cal-nav-btn" data-dir="1" aria-label="下个月">›</button>
      </div>
      <div class="ui-cal-weekdays">
        <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
      </div>
      <div class="ui-cal-grid"></div>
    `;

    const monthLabel = panel.querySelector('.ui-cal-month-label');
    const gridEl = panel.querySelector('.ui-cal-grid');

    function renderMonth() {
      monthLabel.textContent = `${viewYear} 年 ${viewMonth + 1} 月`;
      const firstDay = new Date(viewYear, viewMonth, 1);
      const startOffset = (firstDay.getDay() + 6) % 7; // 周一为 0
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const prevDays = new Date(viewYear, viewMonth, 0).getDate();

      const cells = [];
      for (let i = startOffset - 1; i >= 0; i--) {
        const d = new Date(viewYear, viewMonth - 1, prevDays - i);
        cells.push({ ymd: toYmd(d), day: d.getDate(), outside: true });
      }
      for (let dNum = 1; dNum <= daysInMonth; dNum++) {
        const d = new Date(viewYear, viewMonth, dNum);
        cells.push({ ymd: toYmd(d), day: dNum, outside: false });
      }
      while (cells.length % 7 !== 0) {
        const idx = cells.length - (startOffset + daysInMonth) + 1;
        const d = new Date(viewYear, viewMonth + 1, idx);
        cells.push({ ymd: toYmd(d), day: d.getDate(), outside: true });
      }

      gridEl.innerHTML = cells.map(c => {
        const isToday = c.ymd === todayStr;
        const isSel = c.ymd === input.value;
        return `
          <button type="button"
            class="ui-cal-day ${c.outside ? 'is-outside' : ''} ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}"
            data-ymd="${c.ymd}">${c.day}</button>
        `;
      }).join('');
    }

    function pickDate(ymd) {
      if (!ymd) return;
      input.value = ymd;
      syncDateInput(input);
      input.dispatchEvent(new Event('change', { bubbles: true }));
      closeActivePopup();
    }

    renderMonth();

    panel.addEventListener('click', e => {
      e.stopPropagation();
      const quickBtn = e.target.closest('.ui-cal-quick-btn');
      if (quickBtn) {
        pickDate(quickBtn.getAttribute('data-ymd'));
        return;
      }
      const navBtn = e.target.closest('.ui-cal-nav-btn');
      if (navBtn) {
        const dir = Number(navBtn.getAttribute('data-dir')) || 0;
        viewMonth += dir;
        if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
        if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
        renderMonth();
        return;
      }
      const dayBtn = e.target.closest('.ui-cal-day');
      if (dayBtn) {
        pickDate(dayBtn.getAttribute('data-ymd'));
      }
    });

    if (mobile) {
      const backdrop = ensureBackdrop();
      document.body.appendChild(panel);
      panel.querySelector('.ui-popup-close').addEventListener('click', closeActivePopup);
      backdrop.classList.add('is-open');
      lockBodyScroll(true);
    } else {
      positionPopover(panel, trigger);
    }

    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => panel.classList.add('is-open'));

    activePopup = { type: 'date', el: panel, trigger };
  }

  function enhanceDateInput(input) {
    if (!input || dateMap.has(input)) return;
    input.classList.add('native-date-hidden');
    input.setAttribute('tabindex', '-1');
    input.setAttribute('aria-hidden', 'true');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = `ui-date-trigger ${input.classList.contains('input-sm') ? 'is-sm' : ''}`;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');

    const labelEl = document.createElement('span');
    labelEl.className = 'ui-trigger-label';

    trigger.insertAdjacentHTML('beforeend', CALENDAR_SVG);
    trigger.appendChild(labelEl);
    trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

    input.insertAdjacentElement('afterend', trigger);
    dateMap.set(input, { trigger, labelEl });
    syncDateInput(input);

    trigger.addEventListener('click', e => {
      e.stopPropagation();
      openDatePicker(input);
    });

    input.addEventListener('change', () => syncDateInput(input));
  }

  // =========================================================
  // 玻璃态弹窗控制器（自定义食物 / API 配置）
  // =========================================================
  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    closeActivePopup();

    const backdrop = ensureBackdrop();
    backdrop.classList.add('is-open');
    lockBodyScroll(true);

    modal.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      modal.classList.add('is-open');
      const firstInput = modal.querySelector('input:not([type="hidden"]):not(.native-date-hidden)');
      if (firstInput && !isMobile()) {
        firstInput.focus({ preventScroll: true });
      }
    });

    activePopup = { type: 'modal', el: modal, trigger: null };
  }

  function closeModal(modalId) {
    if (activePopup && activePopup.type === 'modal') {
      if (!modalId || activePopup.el.id === modalId) {
        closeActivePopup();
      }
    } else if (modalId) {
      const modal = document.getElementById(modalId);
      if (modal) {
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
      }
    }
  }

  function syncAll() {
    selectMap.forEach((_, sel) => syncSelect(sel));
    dateMap.forEach((_, input) => syncDateInput(input));
  }

  function bindGlobalEvents() {
    document.addEventListener('click', e => {
      const openBtn = e.target.closest('[data-modal-open]');
      if (openBtn) {
        e.preventDefault();
        openModal(openBtn.getAttribute('data-modal-open'));
        return;
      }

      const closeBtn = e.target.closest('[data-modal-close]');
      if (closeBtn) {
        e.preventDefault();
        closeActivePopup();
        return;
      }

      if (activePopup && activePopup.type !== 'modal') {
        if (!activePopup.el.contains(e.target) && (!activePopup.trigger || !activePopup.trigger.contains(e.target))) {
          closeActivePopup();
        }
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && activePopup) {
        e.preventDefault();
        closeActivePopup();
      }
    });

    window.addEventListener('resize', () => {
      if (activePopup && activePopup.type !== 'modal') {
        closeActivePopup();
      }
    });
  }

  function init() {
    if (initialized) {
      syncAll();
      return;
    }
    initialized = true;
    ensureBackdrop();
    document.querySelectorAll('select').forEach(enhanceSelect);
    document.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
    bindGlobalEvents();
  }

  return {
    init,
    syncSelect,
    syncAll,
    openModal,
    closeModal,
    hasOpen: () => Boolean(activePopup),
    closeActive: closeActivePopup
  };
})();
