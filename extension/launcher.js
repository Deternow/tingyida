/* 听译答 · 网页悬浮入口
 *
 * 交互参照会译那类插件：
 *  - 右侧一个悬浮球，点开是「浮动工具卡」（不是整条侧边抽屉）；
 *  - 工具卡可拖动、可收起，尺寸固定在 392px 左右，不占满屏；
 *  - AI 解答单独一个可拖动窗口，和工具卡互相独立：收起工具卡、拖动任何一边都不影响另一边。
 *
 * 用 Shadow DOM 是为了不被网页样式污染，也不污染网页。
 */

(function () {
  if (window.__tydLauncherInjected) return;
  window.__tydLauncherInjected = true;

  const PANEL_URL = chrome.runtime.getURL('sidepanel.html');

  const host = document.createElement('div');
  host.id = 'tyd-launcher-root';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    /* ---------- 大按钮 + 悬停展开的四个小按钮 ---------- */
    .dock {
      position: fixed;
      right: 12px;
      top: 50%;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      z-index: 2147483645;
      transition: right .18s ease, opacity .18s;
    }
    .dock.hide { opacity: 0; pointer-events: none; }

    .fab {
      cursor: grab;
      width: 52px;
      height: 52px;
      border: none;
      border-radius: 50%;
      background: #185fa5;
      box-shadow: 0 3px 10px rgba(0,0,0,.28);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      transition: background .15s ease, transform .15s ease;
    }
    .fab:hover { background: #0c447c; transform: scale(1.04); }
    .dock.dragging .fab { cursor: grabbing; }
    .dock.dragging { transition: none; }

    /* 绝对定位到大按钮上方：隐藏时不占布局、也不产生可悬停的区域，
       所以鼠标扫过按钮上方不会把按钮组“带”出来 */
    .acts {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      opacity: 0;
      transform: translate(-50%, 6px);
      pointer-events: none;
      transition: opacity .15s ease, transform .15s ease;
    }
    /* 只有 .open 时才显示：.open 由大按钮的 mouseenter 加、离开后延时移除，
       这样鼠标悬停在按钮上方的空白处不会误触发 */
    .dock.open .acts {
      opacity: 1;
      transform: translate(-50%, 0);
      pointer-events: auto;
    }

    .act {
      width: 36px;
      height: 36px;
      border: none;
      border-radius: 50%;
      background: #fff;
      color: #0c447c;
      box-shadow: 0 1px 5px rgba(10,35,65,.24);
      font: 600 13px/1 system-ui, -apple-system, "Segoe UI", sans-serif;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      transition: background .15s ease, transform .15s ease;
    }
    .act:hover { background: #e6f1fb; transform: scale(1.08); }
    .act[data-act="record"] .rec-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #d94b4b;
      display: block;
    }
    .act[data-act="record"].on .rec-dot {
      width: 11px;
      height: 11px;
      border-radius: 3px;
      background: #d94b4b;
    }

    .toast {
      position: fixed;
      right: 74px;
      top: 50%;
      transform: translateY(-50%);
      max-width: 260px;
      padding: 7px 11px;
      border-radius: 8px;
      background: rgba(20, 40, 66, .92);
      color: #fff;
      font: 12px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
      box-shadow: 0 4px 14px rgba(10,35,65,.25);
      opacity: 0;
      pointer-events: none;
      transition: opacity .18s ease;
      z-index: 2147483646;
      white-space: pre-wrap;
    }
    .toast.show { opacity: 1; }

    /* ---------- 浮动工具卡 ---------- */
    .panel {
      position: fixed;
      right: 64px;
      top: 50%;
      transform: translateY(-50%) scale(.97);
      width: 392px;
      height: min(620px, 86vh);
      display: flex;
      flex-direction: column;
      background: #fff;
      border: 1px solid rgba(15, 40, 70, .12);
      border-radius: 14px;
      box-shadow: 0 12px 34px rgba(12, 40, 70, .22);
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
      transition: opacity .16s ease, transform .16s ease;
      z-index: 2147483647;
      font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
    }
    .panel.open { opacity: 1; pointer-events: auto; transform: translateY(-50%) scale(1); }
    .panel.dragging, .answer.dragging { transition: none; }

    .head {
      height: 34px;
      flex: 0 0 34px;
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 0 6px 0 10px;
      background: #f4f8fd;
      border-bottom: 1px solid #e4edf8;
      cursor: move;
      user-select: none;
    }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: #378add; }
    .name { font-weight: 600; color: #0c447c; font-size: 12.5px; }
    .grow { flex: 1 1 auto; }
    .ic {
      width: 22px; height: 22px;
      border: none; background: transparent;
      color: #5b6b7d; border-radius: 6px;
      cursor: pointer; font-size: 14px; line-height: 1;
      display: inline-flex; align-items: center; justify-content: center;
      padding: 0;
    }
    .ic:hover { background: #e2ecf9; color: #0c447c; }

    .panel iframe {
      flex: 1 1 auto;
      width: 100%;
      border: none;
      display: block;
      background: #fff;
    }

    /* ---------- 独立解答窗口 ---------- */
    .answer {
      position: fixed;
      width: 344px;
      max-height: 58vh;
      display: none;
      flex-direction: column;
      background: #fff;
      border: 1px solid rgba(15, 40, 70, .12);
      border-radius: 12px;
      box-shadow: 0 14px 38px rgba(12, 40, 70, .24);
      overflow: hidden;
      z-index: 2147483646;
      font: 13px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif;
    }
    .answer.open { display: flex; }
    .answer .body {
      padding: 8px 10px 10px;
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-word;
      color: #1f2937;
      font-size: 12.5px;
      line-height: 1.6;
    }
    .answer .meta {
      flex: 0 0 auto;
      padding: 0 10px 7px;
      color: #7b8794;
      font-size: 11px;
    }
  `;
  shadow.appendChild(style);

  /* ---------- 工具卡 ---------- */
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.innerHTML =
    '<div class="head" id="tydHead">' +
    '<span class="dot"></span><span class="name">听译答</span><span class="grow"></span>' +
    '<button class="ic" id="tydMin" title="收起">×</button>' +
    '</div>';

  const frame = document.createElement('iframe');
  // display-capture / microphone 必须显式授权，否则卡里的录制会被 Permissions Policy 拦掉
  frame.setAttribute('allow', 'microphone *; display-capture; autoplay; clipboard-read; clipboard-write');
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
  frame.src = PANEL_URL;
  panel.appendChild(frame);

  /* ---------- 独立解答窗口 ---------- */
  const ans = document.createElement('div');
  ans.className = 'answer';
  ans.innerHTML =
    '<div class="head" id="tydAnsHead">' +
    '<span class="dot"></span><span class="name">解答</span><span class="grow"></span>' +
    '<button class="ic" id="tydAnsCopy" title="复制解答">⧉</button>' +
    '<button class="ic" id="tydAnsClose" title="关闭">×</button>' +
    '</div>' +
    '<div class="body" id="tydAnsBody"></div>' +
    '<div class="meta" id="tydAnsMeta"></div>';

  const fab = document.createElement('button');
  fab.className = 'fab';
  fab.title = '听译答：悬停展开 记录 / 翻译 / 做题 / 面板';
  fab.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"></path>' +
    '<path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line>' +
    '</svg>';

  /* ---------- 悬停展开的四个小按钮 ---------- */
  const acts = document.createElement('div');
  acts.className = 'acts';
  acts.innerHTML = [
    '<button class="act" data-act="panel" title="打开完整面板">☰</button>',
    '<button class="act" data-act="solve" title="AI 做题（结果显示在独立解答窗）">答</button>',
    '<button class="act" data-act="translate" title="翻译本页英文">译</button>',
    '<button class="act" data-act="record" title="开始记录音频"><span class="rec-dot"></span></button>'
  ].join('');

  const dock = document.createElement('div');
  dock.className = 'dock';
  dock.appendChild(acts);
  dock.appendChild(fab);

  const toastEl = document.createElement('div');
  toastEl.className = 'toast';

  shadow.appendChild(panel);
  shadow.appendChild(ans);
  shadow.appendChild(dock);
  shadow.appendChild(toastEl);
  (document.body || document.documentElement).appendChild(host);

  /* ---------- 拖动 ---------- */
  function draggable(el, handle) {
    let sx = 0, sy = 0, ox = 0, oy = 0, moving = false;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      const r = el.getBoundingClientRect();
      moving = true;
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      el.style.left = r.left + 'px';
      el.style.top = r.top + 'px';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.transform = 'none';
      el.classList.add('dragging');
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!moving) return;
      const w = el.offsetWidth;
      const maxL = Math.max(8, window.innerWidth - w - 8);
      const maxT = Math.max(8, window.innerHeight - 48);
      el.style.left = Math.min(maxL, Math.max(8, ox + e.clientX - sx)) + 'px';
      el.style.top = Math.min(maxT, Math.max(8, oy + e.clientY - sy)) + 'px';
    });

    window.addEventListener('mouseup', () => {
      if (!moving) return;
      moving = false;
      el.classList.remove('dragging');
    });
  }

  draggable(panel, panel.querySelector('#tydHead'));
  draggable(ans, ans.querySelector('#tydAnsHead'));

  /* ---------- 开关 ---------- */
  let opened = false;
  function toggle(state) {
    opened = state === undefined ? !opened : state;
    panel.classList.toggle('open', opened);
    dock.classList.toggle('hide', opened);
  }
  // 大按钮：拖动移动位置；不移动的单击只切换小按钮，不打开完整面板
  let dockDragMoved = false;
  fab.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const r = dock.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const ox = r.left;
    const oy = r.top;
    dockDragMoved = false;
    dock.classList.add('dragging');

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dockDragMoved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      dockDragMoved = true;
      const p = clampDockPos(ox + dx, oy + dy);
      applyDockPos(p.left, p.top);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      dock.classList.remove('dragging');
      if (dockDragMoved) saveDockPos();
      else dock.classList.toggle('open');
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });
  panel.querySelector('#tydMin').onclick = () => toggle(false);
  ans.querySelector('#tydAnsClose').onclick = () => ans.classList.remove('open');

  /* ---------- 悬停按钮组：记录 / 翻译 / 做题 ---------- */
  let toastTimer = null;
  function toast(text, ms = 2600) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), Math.max(1200, ms));
  }

  // ---------- 大按钮位置：可拖动并记住 ----------
  const DOCK_POS_KEY = 'dockPos';

  function applyDockPos(left, top) {
    dock.style.left = left + 'px';
    dock.style.top = top + 'px';
    dock.style.right = 'auto';
    dock.style.transform = 'none';
  }

  function clampDockPos(left, top) {
    const w = dock.offsetWidth || 52;
    const h = dock.offsetHeight || 52;
    const maxL = Math.max(8, window.innerWidth - w - 8);
    const maxT = Math.max(8, window.innerHeight - h - 8);
    return {
      left: Math.min(maxL, Math.max(8, Math.round(left))),
      top: Math.min(maxT, Math.max(8, Math.round(top)))
    };
  }

  function saveDockPos() {
    const r = dock.getBoundingClientRect();
    if (!r || !r.width) return;
    try {
      chrome.storage.local.set({ [DOCK_POS_KEY]: { left: Math.round(r.left), top: Math.round(r.top) } });
    } catch (e) { /* ignore */ }
  }

  try {
    chrome.storage.local.get([DOCK_POS_KEY], (d) => {
      const p = d && d[DOCK_POS_KEY];
      if (p && typeof p.left === 'number' && typeof p.top === 'number') {
        const c = clampDockPos(p.left, p.top);
        applyDockPos(c.left, c.top);
      }
    });
  } catch (e) { /* ignore */ }

  // 展开/收起：只在鼠标进入大按钮时展开；离开大按钮或按钮组后延时收起，
  // 避免鼠标从大按钮移到小按钮的 8px 间隙里被判定为「已离开」而闪烁
  let hideTimer = null;
  function openActs() {
    clearTimeout(hideTimer);
    dock.classList.add('open');
  }
  function closeActsSoon() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => dock.classList.remove('open'), 200);
  }
  fab.addEventListener('mouseenter', openActs);
  fab.addEventListener('mouseleave', closeActsSoon);
  acts.addEventListener('mouseenter', openActs);
  acts.addEventListener('mouseleave', closeActsSoon);
  acts.addEventListener('click', openActs);

  let recOn = false;
  const recBtn = acts.querySelector('[data-act="record"]');
  function paintRec() {
    recBtn.classList.toggle('on', recOn);
    recBtn.title = recOn ? '停止记录音频' : '开始记录音频';
  }

  acts.addEventListener('click', async (e) => {
    const btn = e.target.closest('.act');
    if (!btn) return;
    const act = btn.dataset.act;

    if (act === 'panel') {
      toggle(true);
      return;
    }

    if (act === 'record') {
      // 录音逻辑在面板 iframe 里，这里只发指令；状态由面板回报
      try {
        frame.contentWindow.postMessage(
          { source: 'tyd-host', kind: 'record', action: recOn ? 'stop' : 'start' },
          '*'
        );
        toast(recOn ? '正在停止录音…' : '正在开始录音…');
      } catch (err) {
        toast('面板还没准备好，稍后重试');
      }
      return;
    }

    if (act === 'translate') {
      toast('正在翻译…', 60000);
      try {
        const { apiBase } = await chrome.storage.local.get(['apiBase']);
        const base = apiBase || 'http://127.0.0.1:8765';
        const r = await window.__tydRunTranslate(base);
        if (!r) throw new Error('页面脚本还没就绪，刷新网页后再试');
        if (r.error) throw new Error(r.error);
        toast(r.count ? `已翻译 ${r.count} 处` : '页面上没有找到英文文本');
      } catch (err) {
        toast('翻译失败：' + (err.message || err), 4200);
      }
      return;
    }

    if (act === 'solve') {
      toast('正在收集页面文本并作答…', 120000);
      try {
        const r = await chrome.runtime.sendMessage({ target: 'background', type: 'solve-page' });
        if (!r) throw new Error('后台没有响应');
        if (r.error) throw new Error(r.error);
        const who = r.mode === 'cloud' ? '云端' : '本地 Qwen';
        const cut = (r.input && r.input.truncated) || r.truncated ? '（已按上限截断）' : '';
        const rec = r.transcript_chars ? ` · 录音 ${r.transcript_chars} 字` : '';
        showAnswer(r.answer || '', `${who} · ${r.cost ?? '?'}s · 页面 ${r.page_chars || 0} 字${rec}${cut}`);
        toast('作答完成，见独立解答窗' + (cut ? '（文本已截断）' : ''));
      } catch (err) {
        toast('做题失败：' + (err.message || err), 4200);
      }
    }
  });

  // 面板回报录音状态，按钮图标跟着在「圆点 / 方块」之间切换
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.source !== 'tyd-panel' || d.kind !== 'record-state') return;
    recOn = !!d.recording;
    paintRec();
  });
  paintRec();

  /* ---------- 解答窗口：由卡片里的 iframe 通知 ---------- */
  const ansBody = ans.querySelector('#tydAnsBody');
  const ansMeta = ans.querySelector('#tydAnsMeta');

  // 解答窗位置记忆：下次打开仍在上一回落下的地方
  const ANSWER_POS_KEY = 'answerPos';
  let answerPos = null;

  function applyAnswerPos(left, top) {
    ans.style.left = left + 'px';
    ans.style.top = top + 'px';
    ans.style.right = 'auto';
    ans.style.bottom = 'auto';
    ans.style.transform = 'none';
  }

  function clampAnswerPos(left, top) {
    const w = ans.offsetWidth || 344;
    const h = ans.offsetHeight || 240;
    const maxL = Math.max(8, window.innerWidth - w - 8);
    const maxT = Math.max(8, window.innerHeight - Math.min(h, window.innerHeight - 16) - 8);
    return {
      left: Math.min(maxL, Math.max(8, Math.round(left))),
      top: Math.min(maxT, Math.max(8, Math.round(top)))
    };
  }

  function saveAnswerPos() {
    if (!ans.classList.contains('open')) return;
    const r = ans.getBoundingClientRect();
    if (!r || !r.width) return;
    answerPos = { left: Math.round(r.left), top: Math.round(r.top) };
    try {
      chrome.storage.local.set({ [ANSWER_POS_KEY]: answerPos });
    } catch (e) { /* ignore */ }
  }

  function showAnswer(text, meta) {
    if (!text) return;
    ansBody.textContent = text;
    ansMeta.textContent = meta || '';
    ans.classList.add('open');   // 先显示，才能量到真实尺寸

    if (answerPos) {
      const p = clampAnswerPos(answerPos.left, answerPos.top);
      applyAnswerPos(p.left, p.top);
    } else if (!ans.dataset.placed) {
      const r = panel.getBoundingClientRect();
      const left = opened && r.width ? r.left - 360 : 24;
      const top = opened && r.width ? r.top : 80;
      const p = clampAnswerPos(left, top);
      applyAnswerPos(p.left, p.top);
      ans.dataset.placed = '1';
      saveAnswerPos();
    }
  }

  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.source !== 'tyd-panel') return;
    if (d.kind === 'answer') showAnswer(d.text, d.meta);
  });

  try {
    chrome.storage.local.get([ANSWER_POS_KEY], (d) => {
      const p = d && d[ANSWER_POS_KEY];
      if (p && typeof p.left === 'number' && typeof p.top === 'number') {
        answerPos = p;
        ans.dataset.placed = '1';
      }
    });
  } catch (e) { /* ignore */ }

  // 拖动结束（或任何鼠标松开）后记住位置，下次直接用
  window.addEventListener('mouseup', saveAnswerPos);

  ans.querySelector('#tydAnsCopy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(ansBody.textContent || '');
      ansMeta.textContent = '已复制';
    } catch {
      ansMeta.textContent = '复制失败，请手动选中';
    }
  };

  /* ---------- 显示/隐藏悬浮球 ---------- */
  function applyVisibility(visible) {
    host.style.display = visible ? '' : 'none';
    if (!visible) toggle(false);
  }

  chrome.storage.local.get(['fabVisible'], (d) => {
    applyVisibility(d.fabVisible !== false);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && 'fabVisible' in changes) {
      applyVisibility(changes.fabVisible.newValue !== false);
    }
  });

  // 工具栏图标点按时，后台会让我们把卡片打开
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'tyd-toggle-panel') {
      toggle(true);
      try { sendResponse({ ok: true }); } catch (e) { /* ignore */ }
    }
  });

  // Esc：先关解答窗口，再关工具卡
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (ans.classList.contains('open')) {
      ans.classList.remove('open');
    } else if (opened) {
      toggle(false);
    }
  });

  // 上报“我已在这个页面就位”，侧边栏能看到，形成验证闭环
  try {
    chrome.storage.local.get(['fabPages'], (d) => {
      const pages = d && d.fabPages && typeof d.fabPages === 'object' ? d.fabPages : {};
      pages[location.host || location.pathname.slice(0, 40) || 'local'] = Date.now();
      const recent = Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 8);
      chrome.storage.local.set({ fabPages: Object.fromEntries(recent) });
    });
  } catch (e) {
    // storage 不可用就算了，不影响悬浮球
  }
})();
