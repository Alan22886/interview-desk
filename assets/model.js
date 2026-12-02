(() => {
  'use strict';
  const KEY = 'interview-desk';
  const VERSION = 1;
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const languages = { bilingual: '英文优先 · 双语', paired: '逐段对照', en: '仅英文', cn: '仅中文', keywords: '关键词' };
  const layouts = { auto: '自动布局', two: '双列', featured: '主卡 + 辅卡', three: '三列均分', four: '2 × 2', single: '单列紧凑' };
  const themes = { light: 'Light 浅色', dark: 'Dark 深色', stealth: 'Stealth 超暗' };
  const shortcuts = { search: 'Mod+K', core1: 'Alt+1', core2: 'Alt+2', core3: 'Alt+3', core4: 'Alt+4', focus: 'Alt+F', language: 'Alt+L', theme: 'Alt+D' };
  const defaults = { language: 'bilingual', layout: 'auto', theme: 'light', zoom: 100, leading: 1.58, brightness: 100, height: 48, nav: true, navCollapsed: false, top: false, numbers: true };
  const fields = ['title', 'question', 'keywords', 'en', 'cn', 'notes'];
  const text = value => typeof value === 'string' ? value : '';
  const limit = (value, min, max, fallback) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const now = () => new Date().toISOString();
  function card(data = {}) {
    return {
      id: uid(), level: data.level === 1 ? 1 : 2,
      ...Object.fromEntries(fields.map(field => [field, text(data[field])])),
      collapsed: typeof data.collapsed === 'boolean' ? data.collapsed : data.level !== 1, width: limit(data.width, 40, 100, 100),
      height: data.height === 0 ? 0 : limit(data.height, 180, 1200, 0), scroll: positions(data.scroll), focusScroll: positions(data.focusScroll)
    };
  }
  function positions(data) {
    return Object.fromEntries(Object.keys(languages).map(key => [key, limit(data?.[key], 0, 10000000, 0)]));
  }
  function workspace(name = '新面试资料') {
    return { id: uid(), name, company: '', role: '', date: '', updated: now(), page: 0, settings: { ...defaults }, cards: [] };
  }
  function state(workspaces = [workspace()]) {
    return { version: VERSION, active: workspaces[0].id, mode: 'edit', shortcutsEnabled: true, shortcuts: { ...shortcuts }, workspaces };
  }
  function normalizeWorkspace(raw) {
    if (!raw || typeof raw.name !== 'string' || !raw.name.trim() || !Array.isArray(raw.cards)) throw Error('资料缺少名称或问题列表。');
    const result = { ...workspace(raw.name), ...Object.fromEntries(['company', 'role', 'date', 'updated'].map(key => [key, text(raw[key])])) };
    result.id = typeof raw.id === 'string' && raw.id ? raw.id : result.id;
    result.page = limit(raw.page, 0, 10000000, 0);
    const s = raw.settings || {};
    for (const [key, values] of Object.entries({ language: languages, layout: layouts, theme: themes })) {
      if (Object.hasOwn(values, s[key])) result.settings[key] = s[key];
    }
    for (const [key, min, max] of [['zoom', 75, 160], ['leading', 1.2, 2.2], ['brightness', 45, 100], ['height', 25, 80]]) {
      result.settings[key] = limit(s[key], min, max, defaults[key]);
    }
    for (const key of ['nav', 'navCollapsed', 'top', 'numbers']) if (typeof s[key] === 'boolean') result.settings[key] = s[key];
    const used = new Set();
    result.cards = raw.cards.map(item => {
      if (!item || typeof item.title !== 'string' || !item.title.trim() || ![1, 2].includes(item.level)) throw Error('问题需要有效标题和级别。');
      for (const field of fields) if (item[field] != null && typeof item[field] !== 'string') throw Error('问题内容必须为文字。');
      const parsed = card(item);
      if (typeof item.id === 'string' && item.id && !used.has(item.id)) parsed.id = item.id;
      used.add(parsed.id);
      return parsed;
    });
    return result;
  }
  function normalize(raw) {
    // Version zero used the same workspace structure before versioning was introduced.
    if (raw?.version !== VERSION && raw?.version !== 0) throw Error('无法读取此备份版本。');
    if (raw.type === 'workspace') return { type: 'workspace', workspace: normalizeWorkspace(raw.workspace) };
    if (!Array.isArray(raw.workspaces) || !raw.workspaces.length) throw Error('备份缺少面试资料。');
    const workspaces = raw.workspaces.map(normalizeWorkspace);
    const used = new Set();
    for (const item of workspaces) {
      if (used.has(item.id)) item.id = uid();
      used.add(item.id);
    }
    const result = state(workspaces);
    result.active = used.has(raw.active) ? raw.active : result.active;
    result.mode = raw.mode === 'interview' ? 'interview' : 'edit';
    result.shortcutsEnabled = raw.shortcutsEnabled !== false;
    for (const key of Object.keys(shortcuts)) {
      if (typeof raw.shortcuts?.[key] === 'string' && /^(?:(?:Mod|Alt|Shift)\+)+[A-Z0-9]$/.test(raw.shortcuts[key])) result.shortcuts[key] = raw.shortcuts[key];
    }
    if (new Set(Object.values(result.shortcuts)).size !== Object.keys(shortcuts).length) result.shortcuts = { ...shortcuts };
    return result;
  }
  const tags = { question: 'question', keywords: 'keywords', en: 'en', cn: 'cn', notes: 'notes' };
  function parse(source) {
    const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const cards = [], warnings = [], preamble = [];
    let current, section = 'en', fence;
    function flush() {
      if (!current) return;
      const parsed = { title: current.title, level: current.level };
      for (const field of Object.values(tags)) parsed[field] = (current[field] || []).join('\n').trim();
      cards.push(card(parsed));
    }
    for (const line of lines) {
      const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (fence) {
        (current ? (current[section] ||= []) : preamble).push(line);
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
        continue;
      }
      if (marker) fence = marker[1];
      const heading = line.match(/^ {0,3}(#{1,3})[ \t]+(.+?)\s*$/);
      if (heading && heading[1].length < 3 && heading[2].trim()) {
        flush();
        current = { title: heading[2].trim(), level: heading[1].length };
        section = 'en';
      } else if (heading && current && Object.hasOwn(tags, heading[2].toLowerCase())) {
        section = tags[heading[2].toLowerCase()];
        if (current[section]?.some(line => line.trim())) current[section].push('');
      } else {
        if (heading && heading[1].length === 3 && current) warnings.push('未识别的标签已保留：' + heading[2]);
        (current ? (current[section] ||= []) : preamble).push(line);
      }
    }
    flush();
    const loose = preamble.join('\n').trim();
    if (loose) {
      warnings.unshift(cards.length ? '首个问题之前的文字已保留为一张普通问题卡。' : '未找到问题标题标记，原文已保留为一张普通问题卡。');
      cards.unshift(card({ title: cards.length ? '导入前言' : '导入文本', level: 2, en: loose }));
    }
    return { cards, warnings };
  }
  function importCards(existing, incoming, mode, policy) {
    const output = mode === 'replace' || mode === 'new' ? [] : existing.slice();
    const key = title => title.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    for (const item of incoming) {
      const index = output.findIndex(other => key(other.title) === key(item.title));
      if (index < 0 || policy === 'copy') { output.push(item); continue; }
      if (policy === 'skip') continue;
      const original = output[index];
      const result = { ...original };
      for (const field of fields.slice(1)) {
        if (mode === 'update' && !item[field]) continue;
        if (policy === 'merge') {
          if (item[field] && item[field] !== original[field]) {
            result[field] = [original[field], item[field]].filter(Boolean).join(field === 'keywords' ? ' · ' : '\n\n');
          }
        } else result[field] = item[field];
      }
      if (policy === 'replace') result.level = item.level;
      output[index] = result;
    }
    return output;
  }
  function markdown(ws) {
    const titles = { question: 'Question', keywords: 'Keywords', en: 'EN', cn: 'CN', notes: 'Notes' };
    return ws.cards.map(item => [
      '#'.repeat(item.level) + ' ' + item.title.replace(/\r?\n/g, ' '),
      ...Object.entries(titles).filter(([key]) => item[key]).map(([key, title]) => '### ' + title + '\n' + item[key])
    ].join('\n\n')).join('\n\n\n') + '\n';
  }
  globalThis.DeskModel = { KEY, VERSION, uid, languages, layouts, themes, shortcuts, fields, defaults, card, workspace, state, normalize, parse, importCards, markdown, now };
})();
