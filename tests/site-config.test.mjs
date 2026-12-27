import { test } from 'node:test';
import assert from 'node:assert';

/**
 * 按域名覆盖配置的核心合并逻辑自检
 * 镜像 src/core/index.ts 的 mergeFp / stripDefault 规则:
 * HookMode 对象(含 type 字段)整体替换, 普通对象递归合并
 */

const mergeFp = (target, source) => {
  if (typeof source !== 'object' || source === null) return target;
  if (typeof target !== 'object' || target === null) return target;
  const result = { ...target };
  for (const key of Object.keys(source)) {
    const sv = source[key];
    if (typeof sv !== 'object' || sv === null) continue;
    if ('type' in sv) {
      if (sv.type === 8) continue; // HookType.follow
      result[key] = sv;
    } else {
      result[key] = mergeFp(target[key], sv);
    }
  }
  return result;
};

const stripDefault = (fp) => {
  const res = {};
  if (!fp || typeof fp !== 'object') return res;
  for (const key of Object.keys(fp)) {
    const v = fp[key];
    if (!v || typeof v !== 'object') continue;
    if ('type' in v) {
      if (v.type !== 8) res[key] = v; // 8 = HookType.follow(跟随全局)
    } else {
      const sub = stripDefault(v);
      if (Object.keys(sub).length > 0) res[key] = sub;
    }
  }
  return res;
};

/** 镜像 src/core/index.ts 的 matchSiteDomain: 自身或最长父域匹配 */
const matchSiteDomain = (sites, host) => {
  if (!sites || !host) return undefined;
  if (sites[host]) return host;
  let best;
  for (const domain of Object.keys(sites)) {
    if (!domain) continue;
    if (('.' + host).endsWith('.' + domain)) {
      if (!best || domain.length > best.length) best = domain;
    }
  }
  return best;
};

test('matchSiteDomain: 精确匹配与子域名匹配', () => {
  const sites = { 'example.com': 1, 'a.example.com': 2, 'other.org': 3 };
  assert.equal(matchSiteDomain(sites, 'example.com'), 'example.com');       // 自身
  assert.equal(matchSiteDomain(sites, 'a.example.com'), 'a.example.com');   // 精确优先
  assert.equal(matchSiteDomain(sites, 'b.a.example.com'), 'a.example.com'); // 最长父域
  assert.equal(matchSiteDomain(sites, 'sub.example.com'), 'example.com');   // 父域
  assert.equal(matchSiteDomain(sites, 'notexample.com'), undefined);        // 非后缀不算子域
  assert.equal(matchSiteDomain(sites, 'example.org'), undefined);           // 不匹配
});

test('mergeFp: HookMode 整体替换, 未覆盖项保留全局', () => {
  const globalFp = {
    navigator: { languages: { type: 5 }, hardwareConcurrency: { type: 0 } },
    other: { timezone: { type: 1, value: { zone: 'UTC' } }, canvas: { type: 2 } },
  };
  const siteFp = {
    navigator: { languages: { type: 1, value: ['en-US'] } },
    other: {},
  };
  const merged = mergeFp(globalFp, siteFp);
  assert.deepEqual(merged.navigator.languages, { type: 1, value: ['en-US'] });
  assert.deepEqual(merged.navigator.hardwareConcurrency, { type: 0 }); // 保留全局
  assert.deepEqual(merged.other.timezone, { type: 1, value: { zone: 'UTC' } }); // 保留全局
  assert.deepEqual(merged.other.canvas, { type: 2 }); // 保留全局
  // 原对象不被修改
  assert.deepEqual(globalFp.navigator.languages, { type: 5 });
});

test('stripDefault: 剔除 follow(跟随全局), 保留 default(系统值覆盖)', () => {
  const draft = {
    navigator: { languages: { type: 1, value: ['ja-JP'] }, hardwareConcurrency: { type: 8 } },
    other: { timezone: { type: 0 }, canvas: { type: 4 } },
    screen: { size: { type: 8 }, depth: { type: 8 } }, // 整层 follow -> 被剔除
  };
  const cleaned = stripDefault(draft);
  assert.deepEqual(cleaned, {
    navigator: { languages: { type: 1, value: ['ja-JP'] } },
    other: { timezone: { type: 0 }, canvas: { type: 4 } }, // default 保留: 强制系统值
  });
  assert.equal(Object.keys(cleaned).includes('screen'), false);
});

test('stripDefault: 全 follow 返回空对象(保存时删除条目)', () => {
  const cleaned = stripDefault({ navigator: { languages: { type: 8 } }, other: { canvas: { type: 8 } } });
  assert.deepEqual(cleaned, {});
});

test('mergeFp: follow 项不覆盖全局配置', () => {
  const globalFp = {
    navigator: { languages: { type: 5 } },
    other: { timezone: { type: 8 } },
  };
  const siteFp = {
    navigator: { languages: { type: 8 } },
    other: { timezone: { type: 1, value: { zone: 'UTC' } } },
  };
  const merged = mergeFp(globalFp, siteFp);
  assert.deepEqual(merged.navigator.languages, { type: 5 }); // follow -> 保留全局
  assert.deepEqual(merged.other.timezone, { type: 1, value: { zone: 'UTC' } }); // value -> 覆盖
});
