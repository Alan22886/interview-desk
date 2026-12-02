(() => {
  'use strict';
  const M = DeskModel;
  const $ = id => document.getElementById(id);
  const make = (tag, value, cls) => {
    const element = document.createElement(tag);
    if (value != null) element.textContent = value;
    if (cls) element.className = cls;
    return element;
  };
  function button(value, action, cls, title) {
    const element = make('button', value, cls);
    element.type = 'button';
    element.onclick = action;
    if (title) { element.title = title; element.setAttribute('aria-label', title); }
    return element;
  }
  function options(element, values, current) {
    element.replaceChildren(...Object.entries(values).map(([key, label]) => {
      const option = make('option', label); option.value = key; return option;
    }));
    element.value = current;
    return element;
  }
  const select = (values, current) => options(make('select'), values, current);
  function field(label, input) {
    const element = make('label', null, 'field');
    element.append(make('span', label), input);
    return element;
  }
  const row = (...items) => { const element = make('div', null, 'row'); element.append(...items); return element; };
  const hint = value => make('p', value, 'hint');
  const LABELS = { title:'中文标题', question:'英文标题', keywords:'关键词', en:'英文回答', cn:'中文辅助', notes:'备注' };
  const LEVELS = { 1:'核心问题', 2:'普通问题' };
  const shortLanguages = { bilingual:'双语', paired:'逐段对照', en:'英文', cn:'中文', keywords:'关键词' };
  const SAMPLE = [
    '# 请做一个简短的自我介绍', '### Question', 'Tell me about yourself.',
    '### Keywords', '背景 · 能力 · 方向', '### EN',
    'I enjoy turning open-ended questions into clear, practical decisions. In a recent class project, I worked with my team to organize the data, test our assumptions, and explain the results in everyday language.',
    '', 'I’m looking for a role where I can keep building that skill while working closely with people from different teams.',
    '### CN', '我喜欢把开放式问题整理成可以行动的决策。最近在一个课程项目中，我和团队整理资料、检验假设，再用容易理解的方式说明结果。',
    '', '我希望在跨团队合作中继续磨练这项能力。', '### Notes', '练习时用自己的经历替换示例，控制在 60 秒内。',
    '# 为什么申请这个岗位？', '### Question', 'Why are you interested in this role?',
    '### Keywords', '岗位职责 · 个人动机 · 贡献', '### EN',
    'What interests me most is the opportunity to work on problems where analysis directly informs a decision. I enjoy clarifying the question, testing the evidence, and communicating what the findings mean for the team.',
    '', 'I would also like to learn how the team turns its findings into changes that can be measured over time.',
    '### CN', '我最感兴趣的是让分析直接支持决策。我喜欢先明确问题，再检验证据，并和团队讨论分析结果的实际意义。',
    '', '我也想了解团队如何把发现转化为可持续跟踪的行动。',
    '## 一次遇到困难的项目经历', '### Keywords', 'STAR · 沟通 · 复盘', '### EN', 'Choose a specific project. Describe the obstacle, what you personally did, and the result. Close with what you would do differently.',
    '## 如何处理意见不一致？', '### Keywords', '倾听 · 证据 · 决策', '### EN', 'Explain how you understood each perspective, agreed on a decision criterion, and followed up with the team.',
    '## 有什么想问面试官的？', '### Keywords', '成功标准 · 团队合作', '### EN', 'What would success look like in the first three months? How does the team share feedback on ongoing projects?'
  ].join('\n');

  let data, storageIssue = '', recoveryRaw = '', timer, before = [], selected, focusId, focusReturn, dragId, flashTimer;
  let results = [], resultIndex = 0;
  function sampleState() {
    const ws = M.workspace('通用面试练习');
    ws.cards = M.parse(SAMPLE).cards;
    return M.state([ws]);
  }
  try {
    recoveryRaw = localStorage.getItem(M.KEY + ':recovery') || '';
    const raw = localStorage.getItem(M.KEY);
    if (raw) {
      try { data = M.normalize(JSON.parse(raw)); if (!data.workspaces) throw Error('需要完整资料'); }
      catch {
        recoveryRaw = raw;
        try { localStorage.setItem(M.KEY + ':recovery', raw); } catch {}
        try { data = M.normalize(JSON.parse(localStorage.getItem(M.KEY + ':previous'))); if (!data.workspaces) throw Error('需要完整资料'); }
        catch { data = M.state(); }
        storageIssue = '本地资料读取异常。可在设置中下载异常原始数据，或还原备份。';
      }
    } else {
      data = sampleState();
    }
    if (recoveryRaw) storageIssue = '可在设置的备份和恢复中下载异常原始数据。';
  } catch { data = sampleState(); storageIssue = '浏览器阻止了本地存储，请导出资料以免丢失。'; }

  const active = () => data.workspaces.find(item => item.id === data.active);
  const settings = () => active().settings;
  const cards = () => [1, 2].flatMap(level => active().cards.filter(item => item.level === level));
  const find = id => active().cards.find(item => item.id === id);
  const trackedDialog = () => ['panel', 'search', 'focus'].map($).find(dialog => dialog.open);
  const editable = () => data.mode === 'edit';
  function status() {
    $('status').textContent = storageIssue;
    $('status').hidden = !storageIssue;
  }
  function save({ durable = false } = {}) {
    clearTimeout(timer);
    try {
      if (durable) {
        const previous = localStorage.getItem(M.KEY);
        if (previous && !recoveryRaw) {
          try { localStorage.setItem(M.KEY + ':previous', previous); } catch {}
        }
      }
      localStorage.setItem(M.KEY, JSON.stringify(data));
      localStorage.setItem('interview-desk-theme', settings().theme);
      if (!recoveryRaw) storageIssue = '';
    } catch { storageIssue = '本地保存失败。请立即导出备份，当前修改仍保留在此页面。'; }
    status();
  }
  function deferSave() {
    clearTimeout(timer);
    timer = setTimeout(save, 150);
  }
  function checkpoint() {
    active().page = window.scrollY;
    before.push(JSON.stringify(data));
    if (before.length > 20) before.shift();
  }
  function changed(ws = active()) {
    ws.updated = M.now();
    save({ durable:true });
  }
  function apply() {
    const s = settings(), root = document.documentElement;
    root.dataset.theme = s.theme;
    root.style.setProperty('--font', s.zoom + '%');
    root.style.setProperty('--leading', s.leading);
    root.style.setProperty('--brightness', s.brightness / 100);
    root.style.setProperty('--height', s.height + 'dvh');
    document.body.classList.toggle('interview', !editable());
    document.body.classList.toggle('top', s.top);
    $('focus').classList.toggle('top', s.top);
    $('desk').classList.toggle('no-nav', !s.nav);
    $('desk').classList.toggle('nav-collapsed', s.navCollapsed);
  }
  function inline(parent, source, depth = 0) {
    if (depth > 8) { parent.append(source); return; }
    const pattern = /\\([\\*_~=\`[\]])|(\x60[^\x60\n]+\x60)|(\[[^\]\n]+\]\([^\s)]+\))|(\*\*[^*\n]+\*\*|__[^_\n]+__)|(==[^=\n]+==)|(\*[^*\n]+\*|_[^_\n]+_)/g;
    let offset = 0;
    for (const match of source.matchAll(pattern)) {
      parent.append(source.slice(offset, match.index));
      offset = match.index + match[0].length;
      if (match[1]) { parent.append(match[1]); continue; }
      if (match[2]) { parent.append(make('code', match[0].slice(1, -1))); continue; }
      if (match[3]) {
        const [, label, url] = match[0].match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (/^(https?:\/\/|mailto:)/i.test(url)) {
          const anchor = make('a', label);
          anchor.href = url;
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          parent.append(anchor);
        } else parent.append(match[0]);
        continue;
      }
      const node = make(match[4] ? 'strong' : match[5] ? 'mark' : 'em');
      const n = match[6] ? 1 : 2;
      inline(node, match[0].slice(n, -n), depth + 1);
      parent.append(node);
    }
    parent.append(source.slice(offset));
  }
  const listLine = line => line.match(/^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/);
  const fenceLine = line => line.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
  function blocks(source) {
    const lines = source.replace(/\r\n?/g, '\n').split('\n');
    const result = [];
    for (let index = 0; index < lines.length;) {
      const line = lines[index], fence = fenceLine(line), list = listLine(line);
      if (!line.trim()) { index++; continue; }
      const content = [];
      if (fence) {
        index++;
        while (index < lines.length) {
          const end = fenceLine(lines[index]);
          if (end && end[1][0] === fence[1][0] && end[1].length >= fence[1].length && !end[2].trim()) { index++; break; }
          content.push(lines[index++]);
        }
        result.push({ type:'pre', content });
      } else if (list) {
        while (index < lines.length && Boolean(listLine(lines[index])?.[2]) === Boolean(list[2]) && listLine(lines[index])) {
          content.push(listLine(lines[index++])[3]);
        }
        result.push({ type:list[2] ? 'ol' : 'ul', start:Number(list[2]), content });
      } else if (/^\s*>/.test(line)) {
        while (index < lines.length && /^\s*>/.test(lines[index])) content.push(lines[index++].replace(/^\s*>\s?/, ''));
        result.push({ type:'blockquote', content });
      } else {
        content.push(lines[index++]);
        while (index < lines.length && lines[index].trim() && !listLine(lines[index]) && !fenceLine(lines[index]) && !/^\s*>/.test(lines[index])) content.push(lines[index++]);
        result.push({ type:'p', content });
      }
    }
    return result;
  }
  function renderBlocks(parent, items) {
    for (const block of items) {
      const node = make(block.type);
      if (block.type === 'ul' || block.type === 'ol') {
        if (block.start) node.start = block.start;
        for (const value of block.content) {
          const child = make('li');
          inline(child, value);
          node.append(child);
        }
      } else if (block.type === 'pre') node.append(make('code', block.content.join('\n')));
      else inline(node, block.content.join('\n'));
      parent.append(node);
    }
  }
  function prose(parent, key, items, label = true) {
    if (!items.length) return;
    const part = make('section', null, 'prose ' + key);
    if (key !== 'notes') part.lang = key === 'en' ? 'en' : 'zh-Hans';
    if (label) part.append(make('h4', key === 'en' ? 'ENGLISH' : key === 'cn' ? '中文辅助' : '备注'));
    renderBlocks(part, items);
    parent.append(part);
  }
  function answer(parent, item, language) {
    if (language === 'keywords') {
      if (!item.keywords.trim()) parent.append(hint('尚未设置关键词。'));
      return;
    }
    const en = blocks(item.en), cn = blocks(item.cn);
    if (language === 'paired' && en.length && en.length === cn.length && en.every((block, i) => block.type === 'p' && cn[i].type === 'p')) {
      en.forEach((block, i) => { prose(parent, 'en', [block], false); prose(parent, 'cn', [cn[i]], false); });
    } else {
      if (language !== 'cn') prose(parent, 'en', en, language !== 'en');
      if (language !== 'en') prose(parent, 'cn', cn, language !== 'cn');
    }
    if (language !== 'en' && language !== 'cn') prose(parent, 'notes', blocks(item.notes));
    if (!parent.childElementCount) parent.append(hint('此显示模式暂无正文。'));
  }
  function cardView(item, kind = 'board', number) {
    const s = settings(), board = kind === 'board', focused = kind === 'focus';
    const folded = board && item.level === 2 && item.collapsed && s.language !== 'keywords';
    const node = make('article', null, 'card' + (folded || (s.language === 'keywords' && board) ? ' folded' : ''));
    if (board) {
      node.dataset.id = item.id;
      node.tabIndex = -1;
      if (item.width !== 100) node.style.setProperty('--card-width', item.width + '%');
      if (item.height) node.style.setProperty('--card-size', item.height + 'px');
      if (item.id === selected) node.classList.add('selected');
      node.addEventListener('focusin', () => selectCard(item.id));
      node.addEventListener('click', () => selectCard(item.id));
    }
    const head = make('header', null, 'card-head');
    const titles = make('div'), title = make('h3');
    if (number && s.numbers) title.append(make('span', String(number).padStart(2, '0'), 'number'));
    title.append(item.title || '未命名问题');
    if (board && item.level === 2 && s.language !== 'keywords') {
      title.classList.add('toggle-title');
      const toggle = button('', () => toggleCard(item), 'title-toggle');
      toggle.setAttribute('aria-expanded', String(!folded));
      toggle.append(...title.childNodes);
      title.append(toggle);
    }
    titles.append(title);
    if (item.question && s.language !== 'cn') {
      const english = make('div', item.question, 'card-question');
      english.lang = 'en';
      titles.append(english);
    }
    head.append(titles);
    const tools = make('div', null, 'card-tools');
    if (board) {
      if (item.level === 2 && s.language !== 'keywords') {
        const toggle = button(folded ? '▾' : '▴', () => toggleCard(item), 'icon', folded ? '展开问题' : '折叠问题');
        toggle.setAttribute('aria-expanded', String(!folded));
        tools.append(toggle);
      }
      tools.append(button('⤢', () => openFocus(item.id), 'icon', '专注阅读'));
      if (!folded && s.language !== 'keywords') tools.append(button('⇡', () => goCardTop(node), 'icon', '正文回到顶部'));
      if (editable()) {
        const handle = button('⠿', () => cardActions(item), 'icon drag', '拖拽排序或打开排序操作');
        handle.draggable = true;
        handle.ondragstart = event => { dragId = item.id; event.dataTransfer.setData('text/plain', item.id); event.dataTransfer.effectAllowed = 'move'; };
        handle.ondragend = () => { dragId = null; document.querySelectorAll('.drop').forEach(card => card.classList.remove('drop')); };
        node.ondragover = event => {
          if (dragId && dragId !== item.id && find(dragId)?.level === item.level) {
            event.preventDefault(); event.dataTransfer.dropEffect = 'move'; node.classList.add('drop');
          }
        };
        node.ondragleave = event => { if (!node.contains(event.relatedTarget)) node.classList.remove('drop'); };
        node.ondrop = event => { event.preventDefault(); if (dragId && dragId !== item.id) reorder(dragId, item.id); dragId = null; };
        tools.append(button('✎', () => editCard(item), 'icon', '编辑问题'), handle);
      }
    } else if (focused && s.language !== 'keywords') tools.append(button('⇡', () => goCardTop(node), 'icon', '正文回到顶部'));
    head.append(tools);
    if (item.keywords.trim()) {
      const chips = make('div', null, 'chips');
      for (const word of item.keywords.split(/[·•\n,，、;；]+/).map(value => value.trim()).filter(Boolean)) {
        const chip = make('span', null, 'chip');
        inline(chip, word);
        chips.append(chip);
      }
      head.append(chips);
    }
    node.append(head);
    if (!folded && (s.language !== 'keywords' || !board)) {
      const scroll = make('div', null, 'card-scroll');
      scroll.tabIndex = 0;
      scroll.setAttribute('aria-label', item.title + '正文');
      answer(scroll, item, s.language);
      node.append(scroll);
      if (board) scroll.addEventListener('wheel', routeWheel, { passive:false });
      if (kind !== 'preview') {
        const positions = focused ? item.focusScroll : item.scroll, language = s.language;
        requestAnimationFrame(() => { if (scroll.isConnected) scroll.scrollTop = positions[language] || 0; });
        scroll.onscroll = () => { positions[language] = scroll.scrollTop; deferSave(); };
      }
    }
    if (board && editable() && !folded && s.language !== 'keywords') {
      const resize = make('span', '◢', 'resize');
      resize.title = '拖动调整卡片宽高';
      resize.onpointerdown = event => {
        event.preventDefault();
        resize.setPointerCapture(event.pointerId);
        const rect = node.getBoundingClientRect(), x = event.clientX, y = event.clientY, total = rect.width * 100 / item.width;
        let width = item.width, height = item.height;
        resize.onpointermove = move => {
          width = Math.round(Math.min(100, Math.max(40, (rect.width + move.clientX - x) * 100 / total)));
          height = Math.round(Math.min(1200, Math.max(180, rect.height + move.clientY - y)));
          node.style.setProperty('--card-size', height + 'px');
          node.style.setProperty('--card-width', width + '%');
        };
        resize.onpointerup = () => {
          resize.onpointermove = null;
          if (width !== item.width || height !== item.height) { checkpoint(); item.width = width; item.height = height; changed(); }
        };
        resize.onpointercancel = () => { resize.onpointermove = null; renderBoard(); };
      };
      node.append(resize);
    }
    return node;
  }
  function routeWheel(event) {
    if (!event.cancelable || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY) return;
    const cardBody = event.currentTarget, page = document.scrollingElement;
    const down = event.deltaY > 0;
    const cardAtEdge = down ? cardBody.scrollTop + cardBody.clientHeight >= cardBody.scrollHeight - 1 : cardBody.scrollTop <= 1;
    const pageCanMove = down ? page.scrollTop + page.clientHeight < page.scrollHeight - 1 : page.scrollTop > 1;
    if (!cardAtEdge || !pageCanMove) return;
    // Some trackpad and wheel sequences keep targeting the card after it reaches an edge.
    const unit = event.deltaMode === 1 ? parseFloat(getComputedStyle(cardBody).lineHeight) : event.deltaMode === 2 ? page.clientHeight : 1;
    event.preventDefault();
    window.scrollBy(0, event.deltaY * unit);
  }
  function goCardTop(node) { const scroll = node.querySelector('.card-scroll'); if (scroll) scroll.scrollTop = 0; }
  function toggleCard(item) {
    const previous = document.activeElement?.classList.contains('title-toggle') ? '.title-toggle' : 'button[aria-expanded]';
    item.collapsed = !item.collapsed;
    save();
    renderBoard();
    locateElement(item.id)?.querySelector(previous)?.focus({ preventScroll:true });
  }
  function renderBoard() {
    const s = settings();
    boardLanguage = s.language;
    for (const [id, level] of [['core', 1], ['regular', 2]]) {
      const items = active().cards.filter(item => item.level === level);
      $(id + '-count').textContent = items.length;
      if (level === 1) $(id).dataset.layout = s.layout === 'auto' ? ({ 1:'single', 3:'featured', 4:'four' }[items.length] || 'two') : s.layout;
      $(id).replaceChildren(...items.map((item, i) => cardView(item, 'board', i + 1)));
      if (!items.length) $(id).append(make('div', level === 1 ? '暂无核心问题。' : '暂无普通问题。', 'empty'));
    }
    renderNav();
  }
  function renderNav() {
    const s = settings(), nav = $('nav'), head = make('div', null, 'nav-head');
    nav.hidden = !s.nav;
    const toggle = button(s.navCollapsed ? '问题导航' : '–', () => updateSetting('navCollapsed', !s.navCollapsed), '', s.navCollapsed ? '展开导航' : '折叠导航');
    toggle.setAttribute('aria-expanded', String(!s.navCollapsed));
    if (!s.navCollapsed) head.append(make('span', '问题导航'));
    head.append(toggle);
    nav.replaceChildren(head);
    if (s.navCollapsed) return;
    for (const level of [1, 2]) {
      const items = active().cards.filter(item => item.level === level);
      if (!items.length) continue;
      nav.append(make('div', LEVELS[level] + ' · ' + items.length, 'nav-group'));
      for (const item of items) {
        const entry = button(item.title, () => locate(item.id), 'nav-item');
        entry.title = item.title;
        entry.dataset.target = item.id;
        entry.setAttribute('aria-current', String(item.id === selected));
        nav.append(entry);
      }
    }
  }
  function render() {
    apply();
    options($('workspace'), Object.fromEntries(data.workspaces.map(ws => [ws.id, ws.name])), data.active);
    options($('language'), shortLanguages, settings().language);
    options($('layout'), M.layouts, settings().layout);
    $('mode').textContent = editable() ? '进入面试' : '退出面试';
    $('mode').setAttribute('aria-pressed', String(!editable()));
    renderBoard();
    status();
  }
  function updateSetting(key, value, renderCards = true) {
    settings()[key] = value;
    apply();
    if (key === 'language') $('language').value = value;
    if (key === 'layout') $('layout').value = value;
    if (renderCards && ['language', 'layout', 'numbers'].includes(key)) renderBoard();
    if (key.startsWith('nav')) renderNav();
    save();
  }
  const locateElement = id => [...$('board').querySelectorAll('.card')].find(node => node.dataset.id === id);
  function selectCard(id) {
    selected = id;
    $('board').querySelectorAll('.card').forEach(node => node.classList.toggle('selected', node.dataset.id === id));
    $('nav').querySelectorAll('.nav-item').forEach(node => node.setAttribute('aria-current', String(node.dataset.target === id)));
  }
  function locate(id) {
    const item = find(id);
    if (!item) return;
    if (item.collapsed) { item.collapsed = false; renderBoard(); save(); }
    selectCard(id);
    const node = locateElement(id);
    node.focus({ preventScroll:true });
    node.scrollIntoView({ block:'nearest' });
    $('board').querySelector('.flash')?.classList.remove('flash');
    clearTimeout(flashTimer);
    node.classList.add('flash');
    flashTimer = setTimeout(() => node.classList.remove('flash'), 950);
  }
  function reorder(source, target) {
    const items = active().cards, item = find(source), beforeItem = find(target);
    if (!item || !beforeItem || item.level !== beforeItem.level || item === beforeItem || !editable()) return;
    checkpoint();
    const from = items.indexOf(item), to = items.indexOf(beforeItem);
    items.splice(from, 1);
    items.splice(to, 0, item);
    changed();
    renderBoard();
    locate(source);
  }
  function switchWorkspace(id) {
    if (!data.workspaces.some(item => item.id === id)) return;
    active().page = window.scrollY;
    data.active = id;
    selected = null;
    render();
    window.scrollTo(0, active().page);
    save();
  }
  function filename(name, ext) {
    return (name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim() || 'interview-desk') + '.' + ext;
  }
  function download(name, content, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([content], { type:type + ';charset=utf-8' }));
    const anchor = make('a');
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportWorkspace(ws, format) {
    if (format === 'md') download(filename(ws.name, 'md'), M.markdown(ws), 'text/markdown');
    else download(filename(ws.name, 'json'), JSON.stringify({ version:M.VERSION, type:'workspace', workspace:ws }, null, 2), 'application/json');
  }
  function exportAll() {
    download('interview-desk-backup.json', JSON.stringify(data, null, 2), 'application/json');
  }
  function panel(title, ...children) {
    $('panel-title').textContent = title;
    $('panel-body').replaceChildren(...children);
    if (!$('panel').open) $('panel').showModal();
  }
  function confirmation(title, description, action, back) {
    panel(title, make('p', description), row(button('取消', back || (() => $('panel').close())), button('确认', action, 'danger')));
  }
  function questionsActions(item, container) {
    const group = active().cards.filter(other => other.level === item.level), index = group.indexOf(item);
    const move = direction => {
      const other = group[index + direction];
      if (other) { $('panel').close(); reorder(item.id, other.id); }
    };
    const earlier = button('上移', () => move(-1)); earlier.disabled = index === 0;
    const later = button('下移', () => move(1)); later.disabled = index === group.length - 1;
    container.append(row(earlier, later, button(item.level === 1 ? '降为普通问题' : '提升为核心问题', () => {
      checkpoint();
      item.level = item.level === 1 ? 2 : 1;
      item.collapsed = item.level === 2;
      changed();
      $('panel').close();
      renderBoard();
    }), button('删除问题', () => confirmation('删除问题', '确定删除「' + item.title + '」？', () => {
      checkpoint();
      active().cards = active().cards.filter(other => other !== item);
      if (selected === item.id) selected = null;
      changed();
      $('panel').close();
      renderBoard();
    }, () => cardActions(item)), 'danger')));
    const destinations = data.workspaces.filter(ws => ws !== active());
    if (destinations.length) {
      const destination = select(Object.fromEntries(destinations.map(ws => [ws.id, ws.name])), destinations[0].id);
      destination.setAttribute('aria-label', '复制问题的目标资料');
      container.append(row(destination, button('复制到该资料', () => {
        const target = destinations.find(ws => ws.id === destination.value);
        checkpoint();
        target.cards.push(M.card({ ...item, scroll:undefined, focusScroll:undefined }));
        changed(target);
        $('panel').close();
      })));
    }
  }
  function cardActions(item) {
    if (!editable()) return;
    const content = make('div', null, 'stack');
    questionsActions(item, content);
    panel(item.title, content);
  }
  function editCard(item) {
    if (!editable()) return;
    const ws = active(), draft = item ? { ...item } : M.card({ level:2 });
    const columns = make('div', null, 'editor-grid'), inputs = make('div', null, 'stack'), preview = make('div', null, 'editor-preview');
    const level = select(LEVELS, draft.level);
    const message = make('span', '', 'hint');
    let checkpointed = false, created = Boolean(item);
    function previewCard() { preview.replaceChildren(cardView(draft, 'preview')); }
    function write() {
      previewCard();
      if (!draft.title.trim()) { message.textContent = '填写标题后保存。'; return; }
      if (!checkpointed) { checkpoint(); checkpointed = true; }
      const saved = ws.cards.find(other => other.id === draft.id);
      if (!created) { ws.cards.push(draft); created = true; }
      else if (saved !== draft) Object.assign(saved, draft);
      changed(ws);
      message.textContent = storageIssue || '已保存';
      renderBoard();
    }
    level.onchange = () => { draft.level = Number(level.value); draft.collapsed = draft.level === 2; write(); };
    inputs.append(field('问题级别', level));
    for (const key of M.fields) {
      const input = make(['en', 'cn', 'notes'].includes(key) ? 'textarea' : 'input');
      input.value = draft[key];
      input.oninput = () => { draft[key] = input.value; write(); };
      inputs.append(field(LABELS[key], input));
    }
    inputs.append(row(button('完成', () => $('panel').close(), 'primary'), message));
    if (item) inputs.append(button('更多问题操作', () => cardActions(item)));
    previewCard();
    columns.append(inputs, preview);
    panel(item ? '编辑问题' : '新建问题', hint('填写标题后自动保存。右侧实时显示 Markdown 排版。'), columns);
    inputs.querySelector('input').focus();
  }
  const template = [
    '# 中文核心问题', '', '### Question', 'English question', '', '### Keywords', '关键词一 · 关键词二', '',
    '### EN', 'First paragraph.', '', 'Second paragraph.', '', '### CN', '第一段。', '', '第二段。', '',
    '### Notes', '补充备注。', '', '## 中文普通问题', '', '### EN', 'Answer here.', ''
  ].join('\n');
  async function copyText(value) {
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(value); return true; } catch {}
    }
    const area = make('textarea');
    area.value = value;
    $('panel-body').append(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  }
  function importPanel() {
    if (!editable()) return;
    const content = make('div', null, 'stack');
    const source = make('textarea');
    source.id = 'import-text';
    source.placeholder = '# 核心问题\n\n### EN\nEnglish answer\n\n## 普通问题';
    const file = make('input');
    file.type = 'file'; file.accept = '.md,.txt,text/plain,text/markdown';
    const name = make('input'); name.placeholder = '例如：产品分析实习面试';
    const nameField = field('新资料名称', name);
    const mode = select({ new:'创建新资料', append:'追加至当前资料', replace:'替换当前资料', update:'按标题更新（找不到则追加）' }, 'new');
    const policy = select({ skip:'跳过', replace:'替换', merge:'合并', copy:'保留副本' }, 'replace');
    const output = make('div', null, 'hint'), feedback = make('div', null, 'hint');
    let parsed;
    const commit = button('导入资料', () => {
      if (!parsed?.cards.length) return;
      const execute = () => {
        checkpoint();
        const target = mode.value === 'new' ? M.workspace(name.value.trim() || '导入的面试资料') : active();
        target.cards = M.importCards(target.cards, parsed.cards, mode.value, policy.value);
        if (mode.value === 'new') { data.workspaces.push(target); switchWorkspace(target.id); }
        selected = null;
        changed(target);
        $('panel').close();
        render();
      };
      if (mode.value === 'replace') {
        const title = $('panel-title').textContent;
        confirmation('替换当前资料', '「' + active().name + '」现有问题将被替换。', execute, () => panel(title, content));
      } else execute();
    }, 'primary');
    commit.disabled = true;
    function preview() {
      parsed = M.parse(source.value);
      commit.disabled = !parsed.cards.length;
      nameField.hidden = mode.value !== 'new';
      output.replaceChildren(make('div', '识别到 ' + parsed.cards.length + ' 张卡片 · 核心 ' + parsed.cards.filter(item => item.level === 1).length + ' · 普通 ' + parsed.cards.filter(item => item.level === 2).length));
      for (const warning of parsed.warnings.slice(0, 10)) output.append(make('div', warning));
      if (parsed.warnings.length > 10) output.append(make('div', '其余未识别的标签也已随原文保留。'));
      if (parsed.cards.length) {
        const list = make('ol', null, 'import-list');
        for (const item of parsed.cards) list.append(make('li', LEVELS[item.level] + ' · ' + item.title));
        output.append(list);
      }
    }
    file.onchange = async () => {
      const input = file.files[0];
      if (!input) return;
      try {
        source.value = await input.text();
        if (!name.value) name.value = input.name.replace(/\.[^.]+$/, '');
        feedback.textContent = '';
        preview();
      } catch { feedback.textContent = '无法读取此文件。可以复制文字到输入区。'; }
    };
    source.oninput = preview;
    mode.onchange = () => { if (mode.value === 'update') policy.value = 'replace'; preview(); };
    content.append(hint('使用 # 标记核心问题，## 标记普通问题。所有内容标签均可省略。'),
      row(button('复制模板', async () => { feedback.textContent = await copyText(template) ? '模板已复制。' : '复制失败，可以下载模板。'; }),
        button('下载模板', () => download('interview-template.md', template, 'text/markdown'))),
      field('选择 .md 或 .txt 文件', file), field('粘贴 Markdown 或纯文本', source),
      field('导入方式', mode), nameField, field('同标题处理', policy), feedback, output, row(commit));
    panel('导入面试资料', content);
    preview();
  }
  function workspaceEditor(ws) {
    const draft = ws ? { ...ws } : M.workspace('');
    const container = make('div', null, 'stack');
    for (const [key, label] of [['name','资料名称'], ['company','公司'], ['role','岗位'], ['date','面试日期']]) {
      const input = make('input');
      input.type = key === 'date' ? 'date' : 'text';
      input.value = draft[key];
      input.oninput = () => { draft[key] = input.value; };
      container.append(field(label, input));
    }
    const notice = make('div', '', 'hint');
    container.append(notice, row(button('返回', workspaceManager), button('保存', () => {
      if (!draft.name.trim()) { notice.textContent = '请填写资料名称。'; return; }
      checkpoint();
      draft.name = draft.name.trim();
      if (ws) Object.assign(ws, draft);
      else { data.workspaces.push(draft); switchWorkspace(draft.id); }
      changed(ws || draft);
      render();
      workspaceManager();
    }, 'primary')));
    panel(ws ? '编辑资料信息' : '新建面试资料', container);
  }
  function workspaceManager() {
    if (!editable()) return;
    const list = make('div', null, 'stack');
    list.append(row(button('新建资料', () => workspaceEditor(), 'primary')));
    for (const ws of data.workspaces) {
      const box = make('fieldset');
      const meta = [ws.company, ws.role, ws.date, ws.cards.length + ' 个问题'];
      if (ws.updated && !Number.isNaN(Date.parse(ws.updated))) meta.push('更新于 ' + new Date(ws.updated).toLocaleString());
      box.append(make('legend', ws.name), hint(meta.filter(Boolean).join(' · ')));
      box.append(row(button('切换', () => { $('panel').close(); switchWorkspace(ws.id); }),
        button('编辑信息', () => workspaceEditor(ws)),
        button('复制资料', () => {
          checkpoint();
          const copy = M.normalize({ version:M.VERSION, type:'workspace', workspace:ws }).workspace;
          copy.id = M.uid(); copy.name += '（副本）';
          data.workspaces.push(copy);
          changed(copy);
          render();
          workspaceManager();
        }),
        button('删除资料', () => confirmation('删除资料', '确定删除「' + ws.name + '」和其中的全部问题？', () => {
          checkpoint();
          data.workspaces = data.workspaces.filter(item => item !== ws);
          if (!data.workspaces.length) data.workspaces.push(M.workspace());
          if (ws.id === data.active) {
            data.active = data.workspaces[0].id;
            selected = null;
            window.scrollTo(0, 0);
          }
          save({ durable:true });
          render();
          workspaceManager();
        }, workspaceManager), 'danger')));
      list.append(box);
    }
    panel('管理面试资料', list);
  }
  function backupPanel() {
    if (!editable()) return;
    const input = make('input'), message = make('div', '', 'hint');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async () => {
      if (!input.files.length) return;
      try {
        const restored = M.normalize(JSON.parse(await input.files[0].text()));
        if (restored.type === 'workspace') {
          confirmation('导入单份资料', '将「' + restored.workspace.name + '」添加为独立资料。', () => {
            checkpoint();
            const ws = restored.workspace;
            if (data.workspaces.some(other => other.id === ws.id)) ws.id = M.uid();
            data.workspaces.push(ws);
            switchWorkspace(ws.id);
            changed(ws);
            $('panel').close();
          }, backupPanel);
        } else {
          confirmation('恢复完整备份', '备份将替换当前的全部资料、设置和快捷键。', () => {
            checkpoint();
            data = restored; selected = null;
            recoveryRaw = '';
            try { localStorage.removeItem(M.KEY + ':recovery'); } catch {}
            save({ durable:true });
            render();
            $('panel').close();
            window.scrollTo(0, active().page);
          }, backupPanel);
        }
      } catch (error) { message.textContent = '恢复失败。' + error.message; input.value = ''; }
    };
    panel('备份和恢复', hint('资料保存在当前浏览器和网站来源。更换设备或清除网站数据前，请导出完整备份。'),
      row(button('当前资料 · Markdown', () => exportWorkspace(active(), 'md')),
        button('当前资料 · JSON', () => exportWorkspace(active(), 'json')),
        button('全部资料 · JSON', exportAll, 'primary')),
      field('从 JSON 恢复', input), message);
    if (recoveryRaw) $('panel-body').append(button('下载异常原始数据', () => download('interview-desk-recovery.json', recoveryRaw, 'application/json')));
  }
  function undo() {
    const previous = before.pop();
    if (!previous || !editable()) return;
    data = M.normalize(JSON.parse(previous));
    selected = null;
    save({ durable:true });
    render();
    window.scrollTo(0, active().page);
    $('panel').close();
  }
  const shortcutLabels = { search:'全局搜索', core1:'定位核心问题 1', core2:'定位核心问题 2', core3:'定位核心问题 3', core4:'定位核心问题 4', focus:'打开或关闭专注阅读', language:'切换内容语言', theme:'切换主题' };
  function shortcutPanel() {
    const container = make('div', null, 'stack'), enabled = make('input'), message = make('div', '', 'hint');
    enabled.type = 'checkbox'; enabled.checked = data.shortcutsEnabled;
    enabled.onchange = () => { data.shortcutsEnabled = enabled.checked; save(); };
    const label = make('label', null, 'row');
    label.append(enabled, '启用自定义快捷键');
    container.append(label, hint('点击快捷键控件后按组合键。Mod 对应 Cmd 或 Ctrl。浏览器和系统可能优先处理部分组合键。Esc 始终可关闭弹层。'));
    for (const [key, title] of Object.entries(shortcutLabels)) {
      const control = button(data.shortcuts[key], () => { control.textContent = '请按组合键'; });
      control.onblur = () => { control.textContent = data.shortcuts[key]; };
      control.onkeydown = event => {
        if (event.key === 'Escape' || event.key === 'Tab') return;
        event.preventDefault();
        event.stopPropagation();
        const combo = shortcutFrom(event);
        if (!combo) { message.textContent = '请同时按修饰键和一个字母或数字。'; return; }
        if (Object.entries(data.shortcuts).some(([other, value]) => other !== key && value === combo)) { message.textContent = '该组合键已用于其他操作。'; return; }
        data.shortcuts[key] = combo;
        control.textContent = combo;
        message.textContent = '快捷键已保存。';
        save();
      };
      container.append(row(make('span', title), control));
    }
    container.append(message, row(button('返回设置', settingsPanel), button('恢复默认快捷键', () => { data.shortcuts = { ...M.shortcuts }; save(); shortcutPanel(); })));
    panel('键盘快捷键', container);
  }
  function range(label, key, min, max, step, unit) {
    const input = make('input'), value = make('output', settings()[key] + unit);
    input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = settings()[key];
    input.setAttribute('aria-label', label);
    input.oninput = () => { updateSetting(key, Number(input.value)); value.textContent = input.value + unit; };
    const wrapper = make('label', null, 'row');
    wrapper.append(make('span', label), input, value);
    return wrapper;
  }
  function settingsPanel() {
    const s = settings(), container = make('div', null, 'stack');
    const theme = select(M.themes, s.theme);
    theme.onchange = () => updateSetting('theme', theme.value);
    container.append(field('主题', theme), range('字号', 'zoom', 75, 160, 5, '%'),
      range('行距', 'leading', 1.2, 2.2, .02, ''), range('文字亮度', 'brightness', 45, 100, 1, '%'));
    if (editable()) container.append(range('核心区阅读高度', 'height', 25, 80, 1, '%'));
    for (const [key, title] of [['nav','显示问题导航'], ['numbers','显示问题编号'], ['top','顶部阅读布局']]) {
      const input = make('input'), label = make('label', null, 'row');
      input.type = 'checkbox'; input.checked = s[key];
      input.onchange = () => updateSetting(key, input.checked);
      label.append(input, title);
      container.append(label);
    }
    const actions = row(button('快捷键', shortcutPanel));
    if (editable()) {
      actions.append(button('管理资料', workspaceManager), button('备份和恢复', backupPanel));
      const revert = button('撤销最近修改', undo);
      revert.disabled = !before.length;
      actions.append(revert);
      if (active().cards.length) actions.append(button('批量清空问题', () => confirmation('清空问题', '确定清空当前资料中的全部问题？', () => {
        checkpoint();
        active().cards = [];
        changed();
        renderBoard();
        $('panel').close();
      }, settingsPanel), 'danger'));
    }
    container.append(actions);
    panel('主题与设置', container);
  }
  function searchScore(item, words) {
    const values = [item.title, item.question, item.keywords, item.en, item.cn, item.notes].map(value => value.normalize('NFKC').toLowerCase());
    let score = 0;
    for (const word of words) {
      const weights = [10, 9, 8, 3, 3, 2];
      const weight = Math.max(0, ...values.map((value, i) => value.includes(word) ? weights[i] + (value.startsWith(word) ? 2 : 0) : 0));
      if (!weight) return -1;
      score += weight;
    }
    return score;
  }
  function paintResults() {
    const list = $('results');
    list.replaceChildren(...results.map((item, index) => {
      const entry = button(LEVELS[item.level] + ' · ' + item.title + (item.keywords ? ' — ' + item.keywords : ''), () => chooseResult(index), 'result');
      entry.id = 'search-result-' + index;
      entry.setAttribute('role', 'option');
      entry.setAttribute('aria-selected', String(resultIndex === index));
      entry.tabIndex = -1;
      return entry;
    }));
    $('query').setAttribute('role', 'combobox');
    $('query').setAttribute('aria-controls', 'results');
    $('query').setAttribute('aria-expanded', String(results.length > 0));
    if (results.length) $('query').setAttribute('aria-activedescendant', 'search-result-' + resultIndex);
    else {
      $('query').removeAttribute('aria-activedescendant');
      list.append(hint('没有找到匹配的问题。'));
    }
  }
  function search() {
    const words = $('query').value.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
    results = cards().map(item => ({ item, score:searchScore(item, words) })).filter(result => result.score >= 0)
      .sort((a, b) => b.score - a.score).map(result => result.item);
    resultIndex = 0;
    paintResults();
  }
  function chooseResult(index, peek = false) {
    const item = results[index];
    if (!item) return;
    if (peek) searchPreviewReturn = true;
    $('search').close();
    if (peek) openFocus(item.id);
    else locate(item.id);
  }
  function openSearch(retain = false) {
    if (trackedDialog()) return;
    if (!retain) $('query').value = '';
    $('search').showModal();
    search();
    $('query').focus();
  }

  let searchPreviewReturn = false;
  let boardLanguage = '';
  const focusOrder = () => searchPreviewReturn ? results : cards();
  function focusStep(direction) {
    const ordered = focusOrder(), index = ordered.findIndex(item => item.id === focusId);
    const item = ordered[index + direction];
    if (!item) return;
    focusId = item.id;
    drawFocus();
  }
  function drawFocusCard() {
    const item = find(focusId);
    if (!item) return;
    $('focus-card').replaceChildren(cardView(item, 'focus'));
  }
  function drawFocus() {
    const ordered = focusOrder(), index = ordered.findIndex(item => item.id === focusId);
    if (index < 0) return;
    const previous = button('上一题', () => focusStep(-1));
    const next = button('下一题', () => focusStep(1));
    previous.disabled = index === 0;
    next.disabled = index === ordered.length - 1;
    const language = select(shortLanguages, settings().language);
    language.setAttribute('aria-label', '专注阅读语言');
    language.onchange = () => { updateSetting('language', language.value, false); drawFocusCard(); };
    $('focus-tools').replaceChildren(previous, next, make('span', (index + 1) + ' / ' + ordered.length, 'hint'), language,
      range('字号', 'zoom', 75, 160, 5, '%'), range('行距', 'leading', 1.2, 2.2, .02, ''), button('退出专注', () => $('focus').close()));
    drawFocusCard();
  }
  function openFocus(id) {
    if (!find(id) || trackedDialog()) return;
    focusReturn = { element:document.activeElement, page:window.scrollY, id };
    focusId = id;
    drawFocus();
    $('focus').showModal();
    $('focus-card').querySelector('.card-scroll')?.focus({ preventScroll:true });
  }
  $('focus').addEventListener('close', () => {
    if (!focusReturn) return;
    const { element, page, id } = focusReturn;
    focusId = null;
    focusReturn = null;
    if (boardLanguage !== settings().language) renderBoard();
    if (element?.isConnected) element.focus({ preventScroll:true });
    else locateElement(id)?.focus({ preventScroll:true });
    if (window.scrollY !== page) window.scrollTo(0, page);
    save();
    if (searchPreviewReturn) {
      searchPreviewReturn = false;
      const index = results.findIndex(item => item.id === id);
      openSearch(true);
      if (index >= 0 && index < results.length) { resultIndex = index; paintResults(); }
    }
  });

  function shortcutFrom(event) {
    const key = event.code.match(/^(?:Key([A-Z])|Digit([0-9]))$/);
    if (!key || !(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)) return '';
    const parts = [event.ctrlKey || event.metaKey ? 'Mod' : '', event.altKey ? 'Alt' : '', event.shiftKey ? 'Shift' : '', key[1] || key[2]];
    return parts.filter(Boolean).join('+');
  }
  function cycle(values, key) {
    const keys = Object.keys(values);
    updateSetting(key, keys[(keys.indexOf(settings()[key]) + 1) % keys.length], !focusId);
    if (focusId) drawFocus();
  }
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.key === 'Process') return;
    const typing = event.target instanceof HTMLElement && (event.target.matches('input,textarea,select') || event.target.isContentEditable);
    const dialog = trackedDialog();
    const combo = shortcutFrom(event);
    if (dialog === $('search') && combo && combo === data.shortcuts.search && data.shortcutsEnabled) {
      event.preventDefault();
      dialog.close();
      return;
    }
    if (!data.shortcutsEnabled || typing || (dialog && dialog !== $('focus'))) return;
    const key = Object.keys(data.shortcuts).find(action => data.shortcuts[action] === combo);
    if (!key) return;
    if (dialog && !['focus','language','theme'].includes(key)) return;
    event.preventDefault();
    if (key === 'search') openSearch();
    else if (key === 'language') cycle(M.languages, 'language');
    else if (key === 'theme') cycle(M.themes, 'theme');
    else if (key === 'focus') {
      if (focusId) $('focus').close();
      else openFocus(selected && find(selected) ? selected : cards()[0]?.id);
    } else {
      const target = cards().filter(item => item.level === 1)[Number(key.slice(-1)) - 1];
      if (target) locate(target.id);
    }
  });
  $('query').oninput = search;
  $('query').onkeydown = event => {
    if (event.isComposing || !results.length) return;
    if (['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault();
      resultIndex = (resultIndex + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
      paintResults();
      $('search-result-' + resultIndex)?.scrollIntoView({ block:'nearest' });
    } else if (event.key === 'Enter') { event.preventDefault(); chooseResult(resultIndex, event.shiftKey); }
  };
  for (const close of document.querySelectorAll('[data-close]')) close.onclick = () => close.closest('dialog').close();
  $('workspace').onchange = () => switchWorkspace($('workspace').value);
  $('layout').onchange = () => updateSetting('layout', $('layout').value);
  $('language').onchange = () => updateSetting('language', $('language').value);
  $('settings-open').onclick = settingsPanel;
  $('search-open').onclick = () => openSearch();
  $('import-open').onclick = importPanel;
  $('add').onclick = () => editCard();
  $('mode').onclick = () => { data.mode = editable() ? 'interview' : 'edit'; save(); render(); };
  $('page-top').onclick = () => window.scrollTo(0, 0);
  window.addEventListener('scroll', () => {
    if (focusId) return;
    active().page = window.scrollY;
    deferSave();
  }, { passive:true });
  window.addEventListener('pagehide', () => { active().page = focusReturn?.page ?? window.scrollY; save(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  render();
  save();
  requestAnimationFrame(() => window.scrollTo(0, active().page));
})();
