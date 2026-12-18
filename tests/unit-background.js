/* eslint-disable no-console */
/**
 * background.js 纯逻辑单测：用最小 chrome API 桩验证下载目录/命名、原图探测回退与失败重试。
 * 运行：node tests/unit-background.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

function createHarness({ probes, downloadResults }) {
  const calls = { downloads: [], messages: [] };
  let messageListener = null;
  const changeListeners = new Set();
  let probeIndex = 0;

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Promise,
    AbortController,
    URL,
    chrome: {
      runtime: {
        lastError: undefined,
        onMessage: { addListener(fn) { messageListener = fn; } },
        getManifest: () => ({ version: '1.0.0' }),
      },
      action: {
        onClicked: { addListener() {} },
        setBadgeText() {},
        setBadgeBackgroundColor() {},
      },
      tabs: {
        sendMessage(tabId, message, callback) {
          calls.messages.push({ tabId, message });
          if (callback) callback();
        },
      },
      scripting: { executeScript: async () => [] },
      downloads: {
        onChanged: {
          addListener(fn) { changeListeners.add(fn); },
          removeListener(fn) { changeListeners.delete(fn); },
        },
        download(options, callback) {
          const id = calls.downloads.length + 1;
          calls.downloads.push({ id, options });
          const outcome = downloadResults.shift() || 'complete';
          setTimeout(() => {
            for (const listener of Array.from(changeListeners)) {
              listener({ id, state: { current: outcome === 'interrupted' ? 'interrupted' : 'complete' } });
            }
          }, 5);
          callback(id);
        },
        search(query, callback) {
          callback([]);
        },
      },
    },
    fetch: async (url, options) => {
      const result = probes(probeIndex++, url, options);
      if (result === null) {
        const error = new Error('This operation was aborted');
        error.name = 'AbortError';
        throw error;
      }
      const resolved = result || { status: 404, type: 'text/plain' };
      return {
        ok: resolved.status >= 200 && resolved.status < 300,
        status: resolved.status,
        headers: {
          get(name) {
            const key = String(name).toLowerCase();
            if (key === 'content-type') return resolved.type || '';
            if (key === 'content-length') return resolved.length === undefined ? '200000' : String(resolved.length);
            return null;
          },
        },
        body: { cancel: async () => {} },
      };
    },
  };

  const code = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: 'background.js' });

  return {
    calls,
    send(message, sender = { tab: { id: 7 } }) {
      return new Promise((resolve) => {
        messageListener(message, sender, resolve);
      });
    },
  };
}

async function run() {
  let passed = 0;
  const test = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  };

  await test('原图可用时按 原图PNG + 预期目录/命名 下载', async () => {
    const harness = createHarness({
      probes: () => ({ status: 200, type: 'image/png', length: 120000 }),
      downloadResults: ['complete'],
    });
    const res = await harness.send({
      type: 'XHS_DOWNLOAD_BATCH',
      folder: '小红书原图',
      subfolder: '碧蓝航线埃塞克斯 × 领克10EMP_00faaf',
      items: [{
        position: 1,
        candidates: ['https://sns-img-hw.xhscdn.com/tokA?imageView2/2/w/format/png', 'https://sns-img-bd.xhscdn.com/tokA?imageView2/2/w/format/png'],
      }],
    });
    assert.strictEqual(res.completed, 1);
    assert.strictEqual(res.failed, 0);
    assert.strictEqual(harness.calls.downloads.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(harness.calls.downloads[0].options)), {
      url: 'https://sns-img-hw.xhscdn.com/tokA?imageView2/2/w/format/png',
      filename: '小红书原图/碧蓝航线埃塞克斯 × 领克10EMP_00faaf/01.png',
      conflictAction: 'uniquify',
      saveAs: false,
    });
  });

  await test('首个原图地址 404 时回退到下一个可用地址并修正扩展名', async () => {
    const harness = createHarness({
      probes: (index) => (index === 0
        ? { status: 404, type: 'text/plain', length: 78 }
        : { status: 200, type: 'image/webp', length: 50000 }),
      downloadResults: ['complete'],
    });
    const res = await harness.send({
      type: 'XHS_DOWNLOAD_BATCH',
      folder: '小红书原图',
      subfolder: '标题_abcdef',
      items: [{ position: 2, candidates: ['https://bad.example/a.png', 'https://good.example/a'] }],
    });
    assert.strictEqual(res.completed, 1);
    assert.strictEqual(harness.calls.downloads.length, 1);
    assert.strictEqual(harness.calls.downloads[0].options.url, 'https://good.example/a');
    assert.strictEqual(harness.calls.downloads[0].options.filename, '小红书原图/标题_abcdef/02.webp');
  });

  await test('下载中断后继续尝试后续候选地址', async () => {
    const harness = createHarness({
      probes: () => ({ status: 200, type: 'image/png', length: 80000 }),
      downloadResults: ['interrupted', 'complete'],
    });
    const res = await harness.send({
      type: 'XHS_DOWNLOAD_BATCH',
      folder: '小红书原图',
      subfolder: '标题_abcdef',
      items: [{ position: 1, candidates: ['https://first.example/a', 'https://second.example/a'] }],
    });
    assert.strictEqual(res.completed, 1);
    assert.strictEqual(harness.calls.downloads.length, 2);
    assert.strictEqual(harness.calls.downloads[0].options.url, 'https://first.example/a');
    assert.strictEqual(harness.calls.downloads[1].options.url, 'https://second.example/a');
    assert.ok(harness.calls.messages.some((m) => m.message.type === 'XHS_DOWNLOAD_PROGRESS'));
  });

  await test('全部地址不可用时如实返回失败数量', async () => {
    const harness = createHarness({
      probes: () => ({ status: 404, type: 'text/plain', length: 0 }),
      downloadResults: [],
    });
    const res = await harness.send({
      type: 'XHS_DOWNLOAD_BATCH',
      folder: '小红书原图',
      subfolder: '标题_abcdef',
      items: [{ position: 1, candidates: ['https://bad1.example/a', 'https://bad2.example/a'] }],
    });
    assert.strictEqual(res.completed, 0);
    assert.strictEqual(res.failed, 1);
    assert.strictEqual(harness.calls.downloads.length, 0);
  });

  await test('文件夹名中的非法字符被清理', async () => {
    const harness = createHarness({
      probes: () => ({ status: 200, type: 'image/png' }),
      downloadResults: ['complete'],
    });
    const res = await harness.send({
      type: 'XHS_DOWNLOAD_BATCH',
      folder: '小红书原图',
      subfolder: 'a/b:c*?"<>|d',
      items: [{ position: 3, candidates: ['https://good.example/a'] }],
    });
    assert.strictEqual(res.completed, 1);
    assert.strictEqual(harness.calls.downloads[0].options.filename, '小红书原图/a b c d/03.png');
  });

  await test('某节点探测超时后，后续图片优先跳过该节点', async () => {
    const probed = [];
    const harness = createHarness({
      probes: (index, url) => {
        probed.push(url);
        if (url.includes('hw.example')) return null; // 模拟节点连接超时
        return { status: 200, type: 'image/png' };
      },
      downloadResults: ['complete', 'complete'],
    });
    const res = await harness.send({
      type: 'XHS_DOWNLOAD_BATCH',
      folder: '小红书原图',
      subfolder: '标题_abcdef',
      items: [
        { position: 1, candidates: ['https://hw.example/1', 'https://bd.example/1'] },
        { position: 2, candidates: ['https://hw.example/2', 'https://bd.example/2'] },
      ],
    });
    assert.strictEqual(res.completed, 2);
    assert.strictEqual(harness.calls.downloads[0].options.url, 'https://bd.example/1');
    assert.strictEqual(harness.calls.downloads[1].options.url, 'https://bd.example/2');
    assert.deepStrictEqual(probed, ['https://hw.example/1', 'https://bd.example/1', 'https://bd.example/2']);
  });

  console.log(`\n==== background 单测：${passed} / ${passed} 通过 ====`);
}

run().catch((error) => {
  console.error('FAIL', error);
  process.exit(1);
});
