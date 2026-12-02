const test = require('node:test');
const assert = require('node:assert/strict');
require('../assets/model.js');
const M = globalThis.DeskModel;

test('CRLF imports preserve leading text, both levels, optional fields and code fences', () => {
  const input = ['前言', '# 核心', '### Question', 'An English title', '### EN', 'First.', '', 'Second.',
    '~~~md', '# Inside code', '### CN', '~~~', '### Unknown', 'Keep this', '## 普通', '### CN', '中文'].join('\r\n');
  const { cards, warnings } = M.parse(input);
  assert.deepEqual(cards.map(item => [item.title, item.level, item.collapsed]), [['导入前言', 2, true], ['核心', 1, false], ['普通', 2, true]]);
  assert.match(cards[1].en, /First\.\n\nSecond\./);
  assert.match(cards[1].en, /# Inside code\n### CN/);
  assert.match(cards[1].en, /### Unknown\nKeep this/);
  assert.equal(cards[2].cn, '中文');
  assert.equal(warnings.length, 2);
  assert.equal(M.parse('Unstructured\n\nRaw text').cards[0].en, 'Unstructured\n\nRaw text');
  assert.deepEqual(M.parse(' \n').cards, []);
});

test('append and update support all four duplicate policies', () => {
  const [old] = M.parse('# Fly\n### EN\nOld\n### CN\n旧').cards;
  const [incoming, second] = M.parse('## ＦＬＹ\n### EN\nNew\n## Additional\nAnother answer').cards;
  assert.deepEqual(M.importCards([old], [incoming, second], 'append', 'skip'), [old, second]);
  assert.deepEqual(M.importCards([old], [incoming], 'append', 'copy'), [old, incoming]);
  const [merged] = M.importCards([old], [incoming], 'append', 'merge');
  assert.equal(merged.en, 'Old\n\nNew');
  assert.equal(merged.cn, '旧');
  assert.equal(merged.level, 1);
  const [updated] = M.importCards([old], [incoming], 'update', 'replace');
  assert.equal(updated.id, old.id);
  assert.equal(updated.level, 2);
  assert.equal(updated.cn, '旧');
  assert.equal(updated.en, 'New');
  assert.equal(M.importCards([old], [incoming], 'replace', 'skip').length, 1);
});

test('markdown round trip retains structure, fields and five core cards', () => {
  const ws = M.workspace('Test');
  ws.cards = M.parse('# 一\n### EN\n**One**\n### Notes\nCheck\n# 二\n# 三\n# 四\n# 五\n## 普通\n### CN\n中文').cards;
  const parsed = M.parse(M.markdown(ws)).cards;
  assert.deepEqual(parsed.map(item => [item.level, ...M.fields.map(field => item[field])]),
    ws.cards.map(item => [item.level, ...M.fields.map(field => item[field])]));
});

test('JSON restores independent settings, positions and identifiers and rejects unsupported versions', () => {
  const ws = M.workspace('Test');
  const q = M.card({ title:'Question', level:1, width:64, height:392, scroll:{ en:100 }, focusScroll:{ en:52 } });
  ws.settings.theme = 'stealth';
  ws.cards.push(q, M.card({ title:'Automatic height' }));
  const backup = M.state([ws]);
  backup.mode = 'interview';
  assert.deepEqual(M.normalize(JSON.parse(JSON.stringify(backup))), backup);
  assert.equal(M.normalize({ ...backup, version:0 }).version, 1);
  assert.equal(M.normalize({ version:1, type:'workspace', workspace:ws }).workspace.cards[0].id, q.id);
  assert.throws(() => M.normalize({ ...backup, version:999 }), /版本/);
  assert.throws(() => M.normalize({ ...backup, workspaces:[] }), /缺少/);
  assert.throws(() => M.normalize({ ...backup, workspaces:[{ ...ws, cards:[{ title:'', level:1 }] }] }), /标题/);
});
