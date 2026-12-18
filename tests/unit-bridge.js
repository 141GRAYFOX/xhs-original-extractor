/* eslint-disable no-console */
/**
 * state-bridge.js 纯逻辑单测：验证 PC/移动端状态结构、Vue ref 解包与场景优先级。
 * 运行：node tests/unit-bridge.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const NOTES = {
  ID1: '69e50ae5000000002200faaf',
  ID2: '69e50ae5000000002200fab2',
};
const TOKENS = {
  A: '1040g00830t2hgqelk4005o49b2u097vri7c1ij8',
  B: '1040g2sg31gu854jejo8g4a0bgmqnfotclna6u6g',
};

function wb(token, kind) {
  return `http://sns-webpic-qc.xhscdn.com/2026/${kind === 'prv' ? 'p' : 'd'}/${token}!nd_${kind === 'prv' ? 'prv' : 'dft'}_wlteh_webp_3`;
}

function makeNote(id, title) {
  return {
    noteId: id,
    title,
    desc: '正文第一行\n正文第二行',
    user: { nickname: '测试作者' },
    imageList: [
      {
        width: 1080,
        height: 1440,
        urlDefault: wb(TOKENS.A, 'dft'),
        urlPre: wb(TOKENS.A, 'prv'),
        infoList: [
          { imageScene: 'WB_PRV', url: wb(TOKENS.A, 'prv') },
          { imageScene: 'WB_DFT', url: wb(TOKENS.A, 'dft') },
        ],
        traceId: undefined,
      },
      {
        width: 720,
        height: 960,
        urlDefault: undefined,
        url: undefined,
        infoList: [{ imageScene: 'WB_DFT', url: `https://sns-webpic-qc.xhscdn.com/2026/d/${TOKENS.B}!nd_dft_wlteh_webp_3` }],
        livePhoto: false,
      },
    ],
  };
}

function runBridge({ state, pathname = '/explore/' + NOTES.ID1, search = '?xsec_token=abc' }) {
  const listeners = [];
  const posted = [];
  const sandbox = {
    console,
    Map,
    Set,
    URLSearchParams,
    location: { pathname, search, href: `https://www.xiaohongshu.com${pathname}${search}` },
    addEventListener(type, fn) {
      if (type === 'message') listeners.push(fn);
    },
    postMessage(data) {
      posted.push(data);
    },
    __INITIAL_STATE__: state,
  };
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(__dirname, '..', 'content', 'state-bridge.js'), 'utf8');
  vm.runInContext(code, context, { filename: 'state-bridge.js' });
  assert.strictEqual(typeof listeners[0], 'function');
  const windowRef = vm.runInContext('window', context);

  listeners.forEach((listener) => listener.call(windowRef, {
    source: windowRef,
    data: { source: 'XHS_ORIGIN_EXTRACTOR', type: 'REQ', reqId: 'req-1' },
  }));
  const response = posted.find((m) => m && m.type === 'RES' && m.reqId === 'req-1');
  assert.ok(response, 'bridge must respond');
  return JSON.parse(JSON.stringify(response.payload));
}

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

test('PC 端 noteDetailMap + Vue ref 包装', () => {
  const note = makeNote(NOTES.ID1, '第一篇笔记');
  const state = {
    note: {
      currentNoteId: NOTES.ID1,
      noteDetailMap: {
        [NOTES.ID1]: { note: { __v_isRef: true, _rawValue: note } },
      },
    },
  };
  const p = runBridge({ state });
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.noteFound, true);
  assert.strictEqual(p.noteId, NOTES.ID1);
  assert.strictEqual(p.title, '第一篇笔记');
  assert.strictEqual(p.author, '测试作者');
  assert.strictEqual(p.images.length, 2);
  assert.strictEqual(p.images[0].urlDefault, `https://sns-webpic-qc.xhscdn.com/2026/d/${TOKENS.A}!nd_dft_wlteh_webp_3`);
  assert.strictEqual(p.images[0].urlPre, `https://sns-webpic-qc.xhscdn.com/2026/p/${TOKENS.A}!nd_prv_wlteh_webp_3`);
  assert.strictEqual(p.images[0].infoList[0].scene, 'WB_PRV');
  assert.strictEqual(p.images[1].urlDefault, '');
  assert.strictEqual(p.images[1].infoList[0].scene, 'WB_DFT');
  assert.ok(p.images[1].infoList[0].url.includes(TOKENS.B));
});

test('noteDetailMap 条目为 value 包装 / 直接笔记对象', () => {
  const note = makeNote(NOTES.ID1, '直接对象');
  const p1 = runBridge({ state: { note: { noteDetailMap: { [NOTES.ID1]: { value: note } } } } });
  assert.strictEqual(p1.noteFound, true);
  assert.strictEqual(p1.images.length, 2);
  const p2 = runBridge({ state: { note: { noteDetailMap: { [NOTES.ID1]: note } } } });
  assert.strictEqual(p2.noteFound, true);
  assert.strictEqual(p2.title, '直接对象');
  assert.strictEqual(p2.images.length, 2);
});

test('URL 指向的笔记未加载时不误用其他笔记', () => {
  const other = makeNote(NOTES.ID2, '其他笔记');
  const state = { note: { noteDetailMap: { [NOTES.ID2]: { note: other } } } };
  const p = runBridge({ state });
  assert.strictEqual(p.noteFound, false);
  assert.strictEqual(p.images.length, 0);
  assert.strictEqual(p.noteId, NOTES.ID1);
});

test('首页弹窗模式依赖 currentNoteId 定位当前笔记', () => {
  const other = makeNote(NOTES.ID2, '第二篇笔记');
  const state = {
    note: {
      currentNoteId: NOTES.ID2,
      noteDetailMap: {
        [NOTES.ID1]: { note: makeNote(NOTES.ID1, '旧笔记') },
        [NOTES.ID2]: { note: other },
      },
    },
  };
  const p = runBridge({ state, pathname: '/explore', search: '' });
  assert.strictEqual(p.noteFound, true);
  assert.strictEqual(p.noteId, NOTES.ID2);
  assert.strictEqual(p.title, '第二篇笔记');
});

test('用户主页弹窗路径 /user/profile/{uid}/{noteId}', () => {
  const note = makeNote(NOTES.ID1, '主页笔记');
  const state = { note: { noteDetailMap: { [NOTES.ID1]: { note } } } };
  const p = runBridge({ state, pathname: `/user/profile/5f0000000000000000000001/${NOTES.ID1}`, search: '' });
  assert.strictEqual(p.noteFound, true);
  assert.strictEqual(p.title, '主页笔记');
});

test('移动端 H5 noteData 结构', () => {
  const note = makeNote(NOTES.ID1, '移动端笔记');
  const state = { noteData: { data: { noteData: note } } };
  const p = runBridge({ state, pathname: '/discovery/item/' + NOTES.ID1, search: '' });
  assert.strictEqual(p.noteFound, true);
  assert.strictEqual(p.title, '移动端笔记');
  assert.strictEqual(p.images.length, 2);
});

test('标题为空时用正文首行兜底', () => {
  const note = makeNote(NOTES.ID1, '');
  const p = runBridge({ state: { note: { noteDetailMap: { [NOTES.ID1]: { note } } } } });
  assert.strictEqual(p.title, '正文第一行');
});

test('同一请求 ID 只响应并返回 undefined 安全', () => {
  const state = { note: { noteDetailMap: { [NOTES.ID1]: { note: { noteId: NOTES.ID1, title: 'x', undo: undefined } } } } };
  const p = runBridge({ state });
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.images.length, 0);
});

console.log(`\n==== state-bridge 单测：${passed} / ${passed} 通过 ====`);
