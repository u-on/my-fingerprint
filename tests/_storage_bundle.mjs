// src/utils/base.ts
var seededRandom = function(seed, max = 1, min = 0) {
  return makeSeededRandom(seed, max, min)();
};
function makeSeededRandom(_seed, max = 1, min = 0) {
  let seed = typeof _seed === "string" ? hashNumberFromString(_seed) : _seed;
  return () => {
    seed |= 0;
    seed = seed + 1831565813 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    const rnd = ((t ^ t >>> 14) >>> 0) / 4294967296;
    return min + rnd * (max - min);
  };
}
var genRandomSeed = function() {
  return Math.floor(seededRandom(Math.random() * 1e6, Number.MAX_SAFE_INTEGER, 1));
};
var hashNumberFromString = (input) => {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    let char = input.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash % Number.MAX_SAFE_INTEGER);
};
var existParentDomain = (domains, src) => {
  if (!src) return false;
  if (!domains?.length) return false;
  src = "." + src;
  return domains.some((v) => src.endsWith("." + v));
};

// src/utils/timer.ts
var debounce = function(func, wait) {
  wait = wait || 300;
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};
function sharedAsync(func) {
  let promise;
  return (...args) => {
    if (promise) {
      return promise;
    }
    promise = func(...args).finally(() => {
      promise = void 0;
    });
    return promise;
  };
}

// src/utils/storage.ts
var isDefaultMode = (mode) => {
  if (!mode) return true;
  const isDefaultOne = (m) => m.type === 0 /* default */ || m.type === 8 /* follow */;
  if (Array.isArray(mode)) {
    return mode.every(isDefaultOne);
  } else {
    return isDefaultOne(mode);
  }
};

// src/utils/log.ts
var log = console.log;
var warn = console.warn;
var error = console.error;
var LogLevel = /* @__PURE__ */ ((LogLevel2) => {
  LogLevel2[LogLevel2["DEBUG"] = 0] = "DEBUG";
  LogLevel2[LogLevel2["INFO"] = 1] = "INFO";
  LogLevel2[LogLevel2["WARN"] = 2] = "WARN";
  LogLevel2[LogLevel2["ERROR"] = 3] = "ERROR";
  LogLevel2[LogLevel2["NONE"] = 4] = "NONE";
  return LogLevel2;
})(LogLevel || {});
var LogStyle = {
  [0 /* DEBUG */]: "color: #bc64a4",
  // 若紫
  [1 /* INFO */]: "color: #ff8936",
  // 橘黄
  [2 /* WARN */]: "color: #f2be45",
  // 赤金
  [3 /* ERROR */]: "color: #cb3a56",
  // 茜色
  [4 /* NONE */]: ""
  // 不输出日志时不需要样式
};
var ScopeMap = {
  Window: "Window",
  DedicatedWorkerGlobalScope: "Worker",
  SharedWorkerGlobalScope: "SharedWorker",
  ServiceWorkerGlobalScope: "ServiceWorker"
};
function getScriptScope(global = globalThis) {
  const name = Reflect.get(global, Symbol.toStringTag);
  if (!name) {
    return "Window";
  }
  let scope = ScopeMap[name];
  if (scope === "Window" && global !== global.top) {
    scope = "IFrame";
  }
  return scope;
}
var Logger = class _Logger {
  /** 当前日志等级 */
  level;
  /** 日志前缀，用于区分不同功能 */
  prefix;
  static extensionName = "my-fingerprint";
  /** 输出插件名称、prefix 的样式，青碧色 */
  static prefixStyle = "color: #48c0a3";
  /** 输出时间戳时的样式 */
  static timestampStyle = "color: #aaa";
  /** 输出脚本所在作用域的样式，竹青色 */
  static scopeStyle = "color: #789262";
  /** 当前脚本所在的作用域 */
  scope = getScriptScope();
  /** 不同日志等级使用对应的日志输出方法 */
  static LogMethodMap = {
    [0 /* DEBUG */]: log,
    [1 /* INFO */]: log,
    [2 /* WARN */]: warn,
    [3 /* ERROR */]: error,
    [4 /* NONE */]: () => {
    }
  };
  constructor(level, prefix) {
    this.level = level;
    this.prefix = prefix;
  }
  setLevel(level) {
    this.level = level;
  }
  getLevel() {
    return this.level;
  }
  setScope(global) {
    this.scope = getScriptScope(global);
  }
  /** 输出特定等级的日志 */
  logLevel(level, args) {
    if (level < this.level || this.level === 4 /* NONE */) return;
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    const levelName = LogLevel[level];
    const log2 = _Logger.LogMethodMap[level];
    log2(
      `%c${timestamp} %c[${_Logger.extensionName}] %c@${this.scope} - %c${levelName} %c[${this.prefix}]`,
      _Logger.timestampStyle,
      _Logger.prefixStyle,
      _Logger.scopeStyle,
      LogStyle[level],
      _Logger.prefixStyle,
      ...args
    );
  }
  /** 输出 debug 级别日志 */
  debug(...args) {
    this.logLevel(0 /* DEBUG */, args);
  }
  /** 输出 info 级别日志 */
  info(...args) {
    this.logLevel(1 /* INFO */, args);
  }
  /** 输出 warn 级别日志 */
  warn(...args) {
    this.logLevel(2 /* WARN */, args);
  }
  /** 输出 error 级别日志 */
  error(...args) {
    this.logLevel(3 /* ERROR */, args);
  }
};
var LogManager = class {
  loggers = [];
  /** 当前插件设置的日志等级 */
  current_level = 1 /* INFO */;
  /** 创建一个新的 Logger 实例，默认输出 INFO 日志，并添加到管理器中。
   *
   * @param prefix 通常是文件路径，或者模块、功能的名称
   */
  createLogger(prefix, level = 1 /* INFO */) {
    level = Math.max(level, this.current_level);
    const logger5 = new Logger(level, prefix);
    this.loggers.push(logger5);
    return logger5;
  }
  /** 清空所有日志实例 */
  clear() {
    this.setLevel(4 /* NONE */);
    this.loggers = [];
  }
  /** 设置所有 Logger 实例的日志等级 */
  setLevel(level) {
    const v = typeof level === "string" ? LogLevel[level] : level;
    if (v === this.current_level) return;
    this.current_level = v;
    this.loggers.forEach((logger5) => logger5.setLevel(v));
  }
  getLevel() {
    return this.current_level;
  }
  getLevelString() {
    return LogLevel[this.current_level];
  }
};
var logManager = new LogManager();

// src/utils/browser.ts
var getBrowserInfo = (ua) => {
  if (!ua) ua = navigator.userAgent;
  if (ua.includes("Firefox")) {
    return { name: "firefox", version: ua.match(/Firefox\/(\d+)/)?.[1] };
  } else if (ua.includes("Edg")) {
    return { name: "edge", version: ua.match(/Edg\/(\d+)/)?.[1] };
  } else if (ua.includes("Chrome")) {
    return { name: "chrome", version: ua.match(/Chrome\/(\d+)/)?.[1] };
  }
  return {};
};

// src/background/request.ts
var logger = logManager.createLogger("test");
var UA_NET_RULE_ID = 1;
var SITE_RULE_ID_BASE = 100;
var MEMORY = {
  browser: getBrowserInfo()
};
var isHookNetRequest = (config) => {
  const fp = config.fp;
  return !isDefaultMode([
    fp.navigator.clientHints,
    fp.navigator.languages
  ]);
};
var genUaRules = (config) => {
  const uaMode = config.fp.navigator.clientHints;
  if (uaMode.type !== 1 /* value */) return [];
  const { ua, uaData } = uaMode.value;
  if (ua == null && uaData == null) return [];
  const fullVersionList = uaData.versions;
  const brands = fullVersionList?.map((v) => ({
    ...v,
    version: v.version?.split(".")[0] ?? ""
  }));
  const makeRule = (header, value) => {
    return value == null ? void 0 : {
      header,
      operation: "set",
      value
    };
  };
  const res = [
    makeRule("User-Agent", ua.userAgent),
    makeRule("Sec-Ch-Ua-Arch", `"${uaData.arch}"`),
    makeRule("Sec-Ch-Ua-Bitness", `"${uaData.bitness}"`),
    makeRule("Sec-Ch-Ua-Platform", `"${uaData.platform}"`),
    makeRule("Sec-Ch-Ua-Platform-Version", `"${uaData.platformVersion}"`),
    makeRule("Sec-Ch-Ua-Mobile", uaData.mobile ? "?1" : "?0"),
    makeRule("Sec-Ch-Ua-Model", `"${uaData.model}"`),
    makeRule("Sec-Ch-Ua-Form-Factors", uaData.formFactors.map((v) => `"${v}"`).join(", ")),
    makeRule("Sec-Ch-Ua-Full-Version", `"${uaData.uaFullVersion}"`),
    makeRule("Sec-Ch-Ua", brands.map((brand) => `"${brand.brand}";v="${brand.version}"`).join(", ")),
    makeRule("Sec-Ch-Ua-Full-Version-List", fullVersionList.map((brand) => `"${brand.brand}";v="${brand.version}"`).join(", "))
  ].filter(Boolean);
  logger.debug("genUaRules:", res);
  return res;
};
var genLanguageRules = (config) => {
  const langsMode = config.fp.navigator.languages;
  if (langsMode.type !== 1 /* value */) return [];
  const res = [];
  const langs = langsMode.value;
  if (langs?.length) {
    const [first, ...rest] = langs;
    let qFactor = 1;
    for (let i = 0; i < rest.length && qFactor > 0.1; i++) {
      qFactor -= 0.1;
      rest[i] = `${rest[i]};q=${qFactor.toFixed(1)}`;
    }
    res.push({
      header: "Accept-Language",
      operation: "set",
      value: [first, ...rest].join(",")
    });
  }
  logger.debug("genLanguageRules:", res);
  return res;
};
var genHeaderRules = (config) => {
  const uaRules = MEMORY.browser.name === "firefox" ? [] : genUaRules(config);
  return [...uaRules, ...genLanguageRules(config)];
};
var isSiteHookNetRequest = (siteFp) => {
  return [siteFp.navigator?.clientHints, siteFp.navigator?.languages].some((m) => m != null && m.type !== 0 /* default */ && m.type !== 8 /* follow */);
};
var removeRules = async (ruleIds) => {
  return await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: ruleIds
  }).catch(() => {
  });
};
var reRequestHeader = async ({
  exclude,
  include,
  remove
}) => {
  const { storage } = await getLocalStorage();
  const { policies, config } = storage;
  const resourceTypes = Object.values(chrome.declarativeNetRequest.ResourceType);
  const srs = await chrome.declarativeNetRequest.getSessionRules().catch(() => []);
  const prevSiteIds = srs.map((r) => r.id).filter((id) => id >= SITE_RULE_ID_BASE);
  const globalHook = config.enable && isHookNetRequest(config);
  const siteEntries = config.enable ? Object.entries(policies.sites ?? {}).filter(([domain, site]) => site?.fp && site.enable !== false && isSiteHookNetRequest(site.fp) && isSiteOverride(policies, domain)) : [];
  const globalHeaders = globalHook ? genHeaderRules(config) : [];
  const hasGlobal = globalHook && globalHeaders.length > 0;
  if (!hasGlobal && siteEntries.length === 0) {
    return await removeRules([UA_NET_RULE_ID, ...prevSiteIds]);
  }
  const prevGlobal = srs.find((r) => r.id === UA_NET_RULE_ID);
  const includeSet = new Set(prevGlobal?.condition?.tabIds);
  const excludeSet = new Set(prevGlobal?.condition?.excludedTabIds);
  if (remove != null) {
    includeSet.delete(remove);
    excludeSet.delete(remove);
  }
  if (include != null) {
    includeSet.add(include);
    excludeSet.delete(include);
  }
  if (exclude != null) {
    excludeSet.add(exclude);
    includeSet.delete(exclude);
  }
  const tabIds = includeSet.size > 0 ? [...includeSet] : void 0;
  const excludedTabIds = excludeSet.size > 0 ? [...excludeSet] : void 0;
  let globalRule;
  if (hasGlobal) {
    if (policies.isBlacklistMode) {
      if (policies.blacklist.length > 0 || tabIds != null) {
        globalRule = {
          id: UA_NET_RULE_ID,
          condition: {
            resourceTypes,
            initiatorDomains: policies.blacklist.length > 0 ? [...policies.blacklist] : void 0,
            tabIds
          },
          action: {
            type: "modifyHeaders",
            requestHeaders: globalHeaders
          }
        };
      }
    } else {
      globalRule = {
        id: UA_NET_RULE_ID,
        condition: {
          resourceTypes,
          excludedInitiatorDomains: [
            ...policies.whitelist,
            ...siteEntries.map(([domain]) => domain)
          ],
          excludedTabIds
        },
        action: {
          type: "modifyHeaders",
          requestHeaders: globalHeaders
        }
      };
    }
  }
  const siteRules = siteEntries.flatMap(([domain, site], i) => {
    const siteConfig = {
      ...config,
      fp: {
        ...config.fp,
        navigator: {
          ...config.fp.navigator,
          clientHints: site.fp.navigator?.clientHints ?? config.fp.navigator.clientHints,
          languages: site.fp.navigator?.languages ?? config.fp.navigator.languages
        }
      }
    };
    const headers = genHeaderRules(siteConfig);
    if (headers.length === 0) return [];
    return [{
      id: SITE_RULE_ID_BASE + i,
      priority: 2,
      condition: {
        resourceTypes,
        initiatorDomains: [domain]
      },
      action: {
        type: "modifyHeaders",
        requestHeaders: headers
      }
    }];
  });
  logger.debug("reRequestHeader", "globalRule:", globalRule, "\nsiteRules:", siteRules);
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [
      UA_NET_RULE_ID,
      ...prevSiteIds
    ],
    addRules: globalRule ? [globalRule, ...siteRules] : siteRules
  }).catch((e) => {
    logger.error("reRequestHeader updateSessionRules error:", e);
  });
};
var isSiteOverride = (policies, domain) => {
  if (policies.isBlacklistMode) return true;
  return !policies.whitelist.includes(domain) && !policies.whitelist.some((w) => ("." + domain).endsWith("." + w));
};

// src/core/output.js
function coreInject(_args) {
  var HookType2;
  (function(HookType3) {
    HookType3[HookType3["default"] = 0] = "default";
    HookType3[HookType3["value"] = 1] = "value";
    HookType3[HookType3["page"] = 2] = "page";
    HookType3[HookType3["browser"] = 3] = "browser";
    HookType3[HookType3["domain"] = 4] = "domain";
    HookType3[HookType3["global"] = 5] = "global";
    HookType3[HookType3["enabled"] = 6] = "enabled";
    HookType3[HookType3["disabled"] = 7] = "disabled";
    HookType3[HookType3["follow"] = 8] = "follow";
  })(HookType2 || (HookType2 = {}));
  const seededRandom2 = function(seed, max = 1, min = 0) {
    return makeSeededRandom2(seed, max, min)();
  };
  function makeSeededRandom2(_seed, max = 1, min = 0) {
    let seed = typeof _seed === "string" ? hashNumberFromString2(_seed) : _seed;
    return () => {
      seed |= 0;
      seed = seed + 1831565813 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      const rnd = ((t ^ t >>> 14) >>> 0) / 4294967296;
      return min + rnd * (max - min);
    };
  }
  const genRandomSeed2 = function() {
    return Math.floor(seededRandom2(Math.random() * 1e6, Number.MAX_SAFE_INTEGER, 1));
  };
  const hashNumberFromString2 = (input) => {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      let char = input.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return Math.abs(hash % Number.MAX_SAFE_INTEGER);
  };
  const existParentDomain2 = (domains, src) => {
    if (!src)
      return false;
    if (!domains?.length)
      return false;
    src = "." + src;
    return domains.some((v) => src.endsWith("." + v));
  };
  const sendToWindow = (gthis, message, origin) => {
    const msg = { __myfp__: message };
    if (typeof window !== "undefined") {
      if (origin === "null")
        origin = "*";
      gthis.postMessage(msg, origin ?? "*");
    } else if (typeof self !== "undefined") {
      gthis.postMessage(msg);
    }
  };
  const debounce2 = function(func, wait) {
    wait = wait || 300;
    let timeout;
    return function(...args2) {
      clearTimeout(timeout);
      timeout = setTimeout(() => func(...args2), wait);
    };
  };
  let fpNoticePool = {};
  let iframeNoticePool = {};
  const notify = (key) => {
    if (typeof window === "undefined")
      return;
    fpNoticePool[key] = (fpNoticePool[key] ?? 0) + 1;
    sendFpRecord();
  };
  const sendFpRecord = debounce2(() => {
    sendToWindow(globalThis.top ?? globalThis, {
      type: "notice.push.fp",
      data: fpNoticePool
    });
    fpNoticePool = {};
  });
  const notifyIframeOrigin = (key) => {
    if (!key || key === "null")
      key = "about:blank";
    iframeNoticePool[key] = (iframeNoticePool[key] ?? 0) + 1;
    sendIframeRecord();
  };
  const sendIframeRecord = debounce2(() => {
    sendToWindow(window.top ?? window, {
      type: "notice.push.iframe",
      data: iframeNoticePool
    });
    iframeNoticePool = {};
  });
  const randomCanvasNoise = (seed) => {
    const rand = makeSeededRandom2(seed, 255, 0);
    const noise = [];
    for (let i = 0; i < 10; i++) {
      noise.push(Math.floor(rand()));
    }
    return noise;
  };
  const randomScreenSize = (screen, seed) => {
    const offset = Math.round(seededRandom2(seed, 100, -100));
    const ratio = screen.width / screen.height;
    let width;
    let height;
    if (screen.width >= screen.height) {
      width = screen.width + offset;
      height = Math.round(width / ratio);
    } else {
      height = screen.height + offset;
      width = Math.round(height * ratio);
    }
    return { width, height };
  };
  const isPixelEqual = (p1, p2) => {
    return p1[0] === p2[0] && p1[1] === p2[1] && p1[2] === p2[2] && p1[3] === p2[3];
  };
  const pixelCopy = (src, dst, index) => {
    dst[0] = src[index];
    dst[1] = src[index + 1];
    dst[2] = src[index + 2];
    dst[3] = src[index + 3];
  };
  const drawNoiseTo2d = ({ useRaw }, noise, target, sx, sy, sw, sh, settings) => {
    const imageData = useRaw(target.getImageData).call(target, sx, sy, sw, sh, settings);
    let noiseIndex = 0;
    let isChanged = false;
    const Arr = Uint8ClampedArray;
    const center = new Arr(4);
    const up = new Arr(4);
    const down = new Arr(4);
    const left = new Arr(4);
    const right = new Arr(4);
    const pixelData = imageData.data;
    outer: for (let row = 1; row < sh - 2; row += 2) {
      for (let col = 1; col < sw - 2; col += 2) {
        if (noise.length === noiseIndex) {
          break outer;
        }
        const index = (row * sw + col) * 4;
        pixelCopy(pixelData, center, index);
        pixelCopy(pixelData, up, ((row - 1) * sw + col) * 4);
        if (isPixelEqual(center, up))
          continue;
        pixelCopy(pixelData, down, ((row + 1) * sw + col) * 4);
        if (isPixelEqual(center, down))
          continue;
        pixelCopy(pixelData, left, (row * sw + (col - 1)) * 4);
        if (isPixelEqual(center, left))
          continue;
        pixelCopy(pixelData, right, (row * sw + (col + 1)) * 4);
        if (isPixelEqual(center, right))
          continue;
        pixelData[index + 3] = noise[noiseIndex++] % 256;
        isChanged = true;
      }
    }
    if (isChanged) {
      target.putImageData(imageData, sx, sy);
    }
    return imageData;
  };
  const proxyUserAgentData = (ctx, rawValue, proxyValue) => {
    if (!rawValue || !proxyValue)
      return rawValue;
    const uaData = proxyValue.uaData;
    if (!uaData)
      return rawValue;
    const fullVersionList = uaData.versions;
    const brands = fullVersionList?.map((v) => ({
      ...v,
      version: v.version.split(".")[0]
    }));
    return ctx.newProxy(rawValue, {
      get: (target, key) => {
        const raw = target[key];
        switch (key) {
          case "brands":
            return brands;
          case "mobile":
            return uaData.mobile;
          case "platform":
            return uaData.platform;
          case "toJSON": {
            if (!raw)
              return raw;
            return ctx.newProxy(raw.bind(target), {
              apply: (target2, thisArg, args2) => {
                const res = target2.apply(thisArg, args2);
                res.brands = brands;
                res.mobile = uaData.mobile;
                res.platform = uaData.platform;
                return res;
              }
            });
          }
          case "getHighEntropyValues": {
            if (!raw)
              return raw;
            return ctx.newProxy(raw.bind(target), {
              apply: (target2, thisArg, args2) => {
                return target2.apply(thisArg, args2)?.then((v) => {
                  if (!v)
                    return v;
                  if (v.architecture != null)
                    v.architecture = uaData.arch;
                  if (v.bitness != null)
                    v.bitness = uaData.bitness;
                  if (v.model != null)
                    v.model = uaData.model;
                  if (v.mobile != null)
                    v.mobile = uaData.mobile;
                  if (v.platform != null)
                    v.platform = uaData.platform;
                  if (v.platformVersion != null)
                    v.platformVersion = uaData.platformVersion;
                  if (v.formFactors != null)
                    v.formFactors = uaData.formFactors;
                  if (v.uaFullVersion != null)
                    v.uaFullVersion = uaData.uaFullVersion;
                  if (v.brands != null)
                    v.brands = brands;
                  if (v.fullVersionList != null)
                    v.fullVersionList = fullVersionList;
                  return v;
                });
              }
            });
          }
        }
        return typeof raw === "function" ? raw.bind(target) : raw;
      }
    });
  };
  const _Date = Date;
  const _DateTimeFormat = Intl.DateTimeFormat;
  const createLongOffsetFormatter = (timeZone) => {
    try {
      const formatter = new _DateTimeFormat("en-US", {
        timeZone,
        timeZoneName: "longOffset"
      });
      return (d) => {
        const parts = formatter.formatToParts(d ?? new _Date());
        return parts.find((p) => p.type === "timeZoneName")?.value;
      };
    } catch (e) {
    }
  };
  function longOffsetToMs(offsetStr) {
    const sign = offsetStr[3] === "+" ? 1 : -1;
    const [hours, minutes = 0, seconds = 0] = offsetStr.slice(4).split(":").map(Number);
    return sign * (hours * 60 * 60 + minutes * 60 + seconds) * 1e3;
  }
  function base64ToUint8Array(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  const hookTasks = [
    /**
     * iframe html hook
     * 静态iframe注入
     */
    {
      onEnable: ({ win, hookTarget }) => {
        if (!win)
          return;
        const observer = new MutationObserver((mutations) => {
          for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
              if (node.nodeName === "IFRAME") {
                hookTarget(node);
              }
            }
          }
        });
        observer.observe(win.document.documentElement, { childList: true, subtree: true });
        const closeObserver = () => {
          observer.disconnect();
          win.removeEventListener("DOMContentLoaded", closeObserver, { capture: true });
          win.removeEventListener("load", closeObserver, { capture: true });
        };
        win.addEventListener("DOMContentLoaded", closeObserver, { capture: true });
        win.addEventListener("load", closeObserver, { capture: true });
      }
    },
    /**
     * iframe script hook
     * 动态iframe注入
     */
    {
      onEnable: ({ win, hookTarget, useProxy, useSetterProxy }) => {
        if (!win)
          return;
        const mem = /* @__PURE__ */ new WeakSet();
        const handler = {
          apply(target, thisArg, args2) {
            const res = Reflect.apply(target, thisArg, args2);
            const fs = thisArg.getElementsByTagName ? thisArg.getElementsByTagName("iframe") : thisArg.querySelectorAll?.("iframe");
            if (fs?.length) {
              for (const f of fs) {
                !mem.has(f) && hookTarget(f) && mem.add(f);
              }
            }
            return res;
          }
        };
        const pnKeys = ["append", "prepend", "replaceChildren"];
        useProxy(win.Node.prototype, [
          "appendChild",
          "insertBefore",
          "replaceChild"
        ], handler);
        useProxy(win.Element.prototype, [
          ...pnKeys,
          "insertAdjacentElement",
          "insertAdjacentHTML",
          "before",
          "after",
          "replaceWith",
          "setHTMLUnsafe"
        ], handler);
        useProxy(win.Document.prototype, [
          ...pnKeys
        ], handler);
        useProxy(win.ShadowRoot.prototype, [
          ...pnKeys,
          "setHTMLUnsafe"
        ], handler);
        useSetterProxy(win.Element.prototype, ["innerHTML", "outerHTML"], handler);
        useSetterProxy(win.ShadowRoot.prototype, ["innerHTML"], handler);
      }
    },
    /**
     * Worker
     */
    {
      onEnable: ({ win, conf, useProxy, makeScript }) => {
        if (!win)
          return;
        const blobMap = /* @__PURE__ */ new Map();
        useProxy(win.URL, "createObjectURL", {
          apply(target, thisArg, args2) {
            const blob = args2[0];
            if (blob instanceof Blob) {
              const url = Reflect.apply(target, thisArg, args2);
              blobMap.set(url, blob);
              return url;
            }
            return Reflect.apply(target, thisArg, args2);
          }
        });
        useProxy(win.URL, "revokeObjectURL", {
          apply(target, thisArg, args2) {
            const url = args2[0];
            blobMap.delete(url);
            return Reflect.apply(target, thisArg, args2);
          }
        });
        let tsURLLookup;
        if (win.TrustedTypePolicy) {
          tsURLLookup = /* @__PURE__ */ new WeakMap();
          useProxy(win.TrustedTypePolicy.prototype, "createScriptURL", {
            apply(target, thisArg, args2) {
              const res = Reflect.apply(target, thisArg, args2);
              tsURLLookup.set(res, thisArg);
              return res;
            }
          });
        }
        function createScriptUrl(url) {
          if (url.toString().startsWith("blob:")) {
            const injected = makeScript();
            if (injected == null)
              return url;
            const blobScript = blobMap.get(url.toString());
            if (blobScript) {
              const blob = new Blob([
                `(function(){${injected}})();`,
                blobScript
              ], { type: "application/javascript" });
              return URL.createObjectURL(blob);
            }
          }
          return url;
        }
        {
          const makeHandler = (name) => ({
            construct(target, args2, newTarget) {
              notify("other.worker." + name);
              const url = args2[0];
              if (win.TrustedScriptURL && url instanceof win.TrustedScriptURL && tsURLLookup) {
                const ttp = tsURLLookup.get(url);
                if (ttp) {
                  args2[0] = ttp.createScriptURL(createScriptUrl(url.toString()));
                }
              } else if (typeof url === "string" || url instanceof URL) {
                args2[0] = createScriptUrl(url.toString());
              }
              return Reflect.construct(target, args2, newTarget);
            }
          });
          useProxy(win, "Worker", makeHandler("web"));
          useProxy(win, "SharedWorker", makeHandler("shared"));
        }
        {
          const isDisabled = conf.fp.other.serviceWorker.type === HookType2.disabled;
          useProxy(win.ServiceWorkerContainer.prototype, "register", {
            apply(target, thisArg, args2) {
              notify("other.worker.service");
              if (isDisabled) {
                return Promise.reject(new DOMException("Service workers are disabled", "SecurityError"));
              }
              return Reflect.apply(target, thisArg, args2);
            }
          });
        }
      }
    },
    /**
     * Navigator
     */
    {
      condition: ({ conf, isDefault }) => !isDefault(Object.values(conf.fp.navigator)),
      onEnable: (ctx) => {
        const { gthis, conf, useDisownKeys, useHookMode, useGetterProxy } = ctx;
        const fps = conf.fp.navigator;
        useDisownKeys(gthis.navigator, [
          "userAgent",
          "appVersion",
          "platform",
          "userAgentData",
          "language",
          "languages",
          "hardwareConcurrency",
          "deviceMemory"
        ]);
        const prototype = (gthis.Navigator ?? gthis.WorkerNavigator).prototype;
        const uaInfo = useHookMode(fps.clientHints).value;
        if (uaInfo != null) {
          if (uaInfo.ua != null) {
            useGetterProxy([prototype, gthis.navigator], [
              "userAgent",
              "appVersion",
              "platform"
            ], (key, getter) => {
              const value = uaInfo.ua[key];
              if (value == null)
                return;
              return {
                apply(target, thisArg, args2) {
                  notify("weak." + key);
                  return value;
                }
              };
            });
          }
          if (uaInfo.uaData != null) {
            useGetterProxy([prototype, gthis.navigator], "userAgentData", (_, getter) => ({
              apply(target, thisArg, args2) {
                notify("weak.userAgentData");
                const result = getter.call(thisArg);
                return proxyUserAgentData(ctx, result, uaInfo);
              }
            }));
          }
        }
        useGetterProxy([prototype, gthis.navigator], [
          "languages",
          "hardwareConcurrency",
          "deviceMemory"
        ], (key, getter) => {
          const value = useHookMode(fps[key]).value;
          if (value == null)
            return;
          return {
            apply(target, thisArg, args2) {
              notify("weak." + key);
              return value;
            }
          };
        });
        {
          const value = useHookMode(fps.languages).value?.[0];
          value != null && useGetterProxy([prototype, gthis.navigator], "language", {
            apply(target, thisArg, args2) {
              notify("weak.languages");
              return value;
            }
          });
        }
      }
    },
    /**
     * Screen
     */
    {
      condition: ({ conf, isDefault }) => !isDefault(Object.values(conf.fp.screen)),
      onEnable: ({ win, conf, useDisownKeys, useHookMode, useGetterProxy }) => {
        if (!win)
          return;
        const fps = conf.fp.screen;
        const ws = win.screen;
        useDisownKeys(win.screen, [
          "colorDepth",
          "pixelDepth",
          "width",
          "height",
          "availWidth",
          "availHeight"
        ]);
        const depth = useHookMode(fps.depth).value;
        if (depth) {
          const tasks = {
            "colorDepth": depth?.color,
            "pixelDepth": depth?.pixel
          };
          useGetterProxy([win.Screen.prototype, win.screen], Object.keys(tasks), (key, getter) => {
            const num = tasks[key];
            if (num == null)
              return;
            return {
              apply(target, thisArg, args2) {
                notify("weak." + key);
                return num;
              }
            };
          });
        }
        {
          const { value, seed } = useHookMode(fps.size);
          const size = seed != null ? randomScreenSize(ws, seed) : value != null ? value : null;
          if (size) {
            if (size.width != null)
              size.availWidth = size.width - (ws.width - ws.availWidth);
            if (size.height != null)
              size.availHeight = size.height - (ws.height - ws.availHeight);
            useGetterProxy([win.Screen.prototype, ws], [
              "width",
              "height",
              "availWidth",
              "availHeight"
            ], (key, getter) => {
              const num = size[key];
              if (num == null)
                return;
              return {
                apply(target, thisArg, args2) {
                  notify("weak." + key);
                  return num;
                }
              };
            });
          }
        }
      }
    },
    /**
     * Canvas 2d
     */
    {
      condition: ({ conf }) => conf.fp.other.canvas.type !== HookType2.default,
      onEnable: (ctx) => {
        const { win, conf, useSeed, useProxy } = ctx;
        if (!win)
          return;
        useProxy(win.HTMLCanvasElement.prototype, "getContext", {
          apply: (target, thisArg, args2) => {
            if (args2[0] === "2d") {
              const option = args2[1] ?? {};
              option.willReadFrequently = true;
              args2[1] = option;
            }
            return target.apply(thisArg, args2);
          }
        });
        {
          const seed = useSeed(conf.fp.other.canvas);
          if (seed != null) {
            const noise = randomCanvasNoise(seed);
            useProxy(win.CanvasRenderingContext2D.prototype, "getImageData", {
              apply: (target, thisArg, args2) => {
                notify("strong.canvas");
                return drawNoiseTo2d(ctx, noise, thisArg, ...args2);
              }
            });
          }
        }
      }
    },
    /**
     * Canvas WebGL
     */
    {
      condition: ({ conf }) => conf.fp.other.webgl.type !== HookType2.default,
      onEnable: ({ gthis, conf, useSeed, useProxy }) => {
        const seed = useSeed(conf.fp.other.webgl);
        if (seed != null) {
          const fragColorRegex = /gl_FragColor\s*=\s*([\s\S]+?);/;
          const paramRegex = /[,+\-*/()]/;
          const randGen = makeSeededRandom2(seed, 0.01, 1e-5);
          const randFn = () => randGen().toFixed(5);
          const vecOffset = `vec4(${randFn()},${randFn()},${randFn()},0)`;
          const handler = {
            apply: (target, thisArg, args2) => {
              notify("strong.webgl");
              const source = args2[1];
              if (source && typeof source === "string") {
                args2[1] = source.replace(fragColorRegex, (match, expr) => {
                  const tokens = expr.split(paramRegex).map((v) => v.trim());
                  const constantCount = tokens.filter((v) => !isNaN(parseFloat(v))).length;
                  if (constantCount >= 3) {
                    return match;
                  } else {
                    return `gl_FragColor = ${vecOffset} + (${expr});`;
                  }
                });
              }
              return Reflect.apply(target, thisArg, args2);
            }
          };
          useProxy(gthis.WebGLRenderingContext.prototype, "shaderSource", handler);
          useProxy(gthis.WebGL2RenderingContext.prototype, "shaderSource", handler);
        }
      }
    },
    /**
     * WebGL GPU 参数信息
     */
    {
      condition: ({ conf, isDefault }) => !isDefault(conf.fp.normal.gpuInfo),
      onEnable: ({ gthis, conf, useHookMode, useProxy }) => {
        const fps = conf.fp.normal;
        let ex;
        const info = useHookMode(fps.gpuInfo).value;
        if (info) {
          const handler = {
            apply: (target, thisArg, args2) => {
              if (!ex)
                ex = thisArg.getExtension("WEBGL_debug_renderer_info");
              if (ex) {
                if (args2[0] === ex.UNMASKED_VENDOR_WEBGL) {
                  notify("weak.gpuInfo");
                  if (info.vendor && target.apply(thisArg, args2)) {
                    return info.vendor;
                  }
                } else if (args2[0] === ex.UNMASKED_RENDERER_WEBGL) {
                  notify("weak.gpuInfo");
                  if (info.renderer && target.apply(thisArg, args2)) {
                    return info.renderer;
                  }
                }
              }
              return target.apply(thisArg, args2);
            }
          };
          useProxy(gthis.WebGLRenderingContext.prototype, "getParameter", handler);
          useProxy(gthis.WebGL2RenderingContext.prototype, "getParameter", handler);
        }
      }
    },
    /**
     * Canvas Base
     */
    {
      condition: ({ conf }) => conf.fp.other.canvas.type !== HookType2.default,
      onEnable: (ctx) => {
        const { gthis, win, conf, useSeed, useProxy } = ctx;
        const seedCanvas = useSeed(conf.fp.other.canvas);
        const noiseCanvas = seedCanvas == null ? null : randomCanvasNoise(seedCanvas);
        const handler = {
          apply: (target, thisArg, args2) => {
            if (noiseCanvas) {
              const c2d = thisArg.getContext("2d");
              if (c2d) {
                notify("strong.canvas");
                drawNoiseTo2d(ctx, noiseCanvas, c2d, 0, 0, thisArg.width, thisArg.height);
                return Reflect.apply(target, thisArg, args2);
              }
            }
            return Reflect.apply(target, thisArg, args2);
          }
        };
        useProxy(gthis.OffscreenCanvas.prototype, "convertToBlob", handler);
        if (win) {
          useProxy(win.HTMLCanvasElement.prototype, ["toDataURL", "toBlob"], handler);
        }
      }
    },
    /**
     * Audio
     * 音频指纹
     */
    {
      condition: ({ conf }) => conf.fp.other.audio.type !== HookType2.default,
      onEnable: ({ win, conf, useSeed, useProxy, useGetterProxy }) => {
        if (!win)
          return;
        const seed = useSeed(conf.fp.other.audio);
        if (seed == null)
          return;
        const mem = /* @__PURE__ */ new WeakSet();
        useProxy(win.AudioBuffer.prototype, "getChannelData", {
          apply: (target, thisArg, args2) => {
            notify("strong.audio");
            const data = target.apply(thisArg, args2);
            if (mem.has(data))
              return data;
            const step = data.length > 2e3 ? 100 : 20;
            for (let i = 0; i < data.length; i += step) {
              const v = data[i];
              if (v !== 0 && Math.abs(v) > 1e-7) {
                data[i] += seededRandom2(seed + i) * 1e-7;
              }
            }
            mem.add(data);
            return data;
          }
        });
        useProxy(win.AudioBuffer.prototype, [
          "copyFromChannel",
          "copyToChannel"
        ], {
          apply: (target, thisArg, args2) => {
            const channel = args2[1];
            if (channel != null) {
              thisArg.getChannelData(channel);
            }
            return target.apply(thisArg, args2);
          }
        });
        const dcNoise = seededRandom2(seed) * 1e-7;
        useGetterProxy(win.DynamicsCompressorNode.prototype, "reduction", (_, getter) => ({
          apply(target, thisArg, args2) {
            notify("strong.audio");
            const res = getter.call(thisArg);
            return typeof res === "number" && res !== 0 ? res + dcNoise : res;
          }
        }));
      }
    },
    /**
     * Timezone
     * 时区
     */
    {
      condition: ({ conf }) => conf.fp.other.timezone.type !== HookType2.default,
      onEnable: ({ gthis, conf, logger: logger6, useHookMode, useProxy }) => {
        const tzValue = useHookMode(conf.fp.other.timezone).value;
        if (!tzValue)
          return;
        if (tzValue.zone == null) {
          logger6.warn("timezone zone is null");
          return;
        }
        if (tzValue.locales == null) {
          logger6.warn("timezone locales is null");
          tzValue.locales = [];
        }
        const systemFmt = createLongOffsetFormatter();
        const customFmt = createLongOffsetFormatter(tzValue.zone);
        const systemOffsetStr = systemFmt?.();
        const customOffsetStr = customFmt?.();
        if (systemFmt == null || customFmt == null || systemOffsetStr == null || customOffsetStr == null) {
          logger6.warn("timezone customOffsetStr is null");
          return;
        }
        const systemOffsetMs = longOffsetToMs(systemOffsetStr);
        const customOffsetMs = longOffsetToMs(customOffsetStr);
        const getDiffMs = (date) => {
          const c = customFmt(date);
          const s = systemFmt(date);
          const cMs = c ? longOffsetToMs(c) : customOffsetMs;
          const sMs = s ? longOffsetToMs(s) : systemOffsetMs;
          return cMs - sMs;
        };
        const _Date2 = gthis.Date;
        const _DateTimeFormat2 = gthis.Intl.DateTimeFormat;
        const dtFormatter = new _DateTimeFormat2("en-US", {
          timeZone: tzValue.zone ?? "Asia/Shanghai",
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "numeric",
          second: "numeric",
          fractionalSecondDigits: 3,
          hour12: false,
          timeZoneName: "longOffset"
        });
        const weekdayShortToNumeric = {
          Sun: 0,
          Mon: 1,
          Tue: 2,
          Wed: 3,
          Thu: 4,
          Fri: 5,
          Sat: 6
        };
        const monthShortToNumeric = {
          Jan: 0,
          Feb: 1,
          Mar: 2,
          Apr: 3,
          May: 4,
          Jun: 5,
          Jul: 6,
          Aug: 7,
          Sep: 8,
          Oct: 9,
          Nov: 10,
          Dec: 11
        };
        const getParts = (date) => {
          try {
            const plist = dtFormatter.formatToParts(date);
            return plist.reduce((acc, cur) => {
              acc[cur.type] = cur.value;
              return acc;
            }, {});
          } catch (e) {
          }
        };
        function isNumeric(v) {
          return !isNaN(v) && !isNaN(parseFloat(v));
        }
        const useCustomLocales = (locales) => {
          if (!locales)
            return tzValue.locales;
          if (typeof locales === "string")
            return [locales, ...tzValue.locales];
          if (Array.isArray(locales))
            return [...locales, ...tzValue.locales];
        };
        useProxy(gthis.Intl, "DateTimeFormat", {
          construct: (target, args2, newTarget) => {
            notify("weak.timezone");
            args2[0] = useCustomLocales(args2[0]);
            args2[1] = Object.assign({ timeZone: tzValue.zone }, args2[1]);
            return new target(...args2);
          },
          apply: (target, thisArg, args2) => {
            notify("weak.timezone");
            args2[0] = useCustomLocales(args2[0]);
            args2[1] = Object.assign({ timeZone: tzValue.zone }, args2[1]);
            return target.apply(thisArg, args2);
          }
        });
        useProxy(gthis, "Date", {
          construct: (target, args2, newTarget) => {
            notify("weak.timezone");
            const raw = Reflect.construct(target, args2, newTarget);
            if (typeof args2[0] === "string" && args2[0].includes("/")) {
              return Reflect.construct(target, [raw.getTime() - getDiffMs(raw)], newTarget);
            }
            if (args2[1] != null && isNumeric(args2[1])) {
              return Reflect.construct(target, [raw.getTime() - getDiffMs(raw)], newTarget);
            }
            return raw;
          },
          apply: (target, thisArg, args2) => {
            return Reflect.construct(target, args2).toString();
          }
        });
        {
          const tasks = {
            "getTimezoneOffset": (_, d) => {
              const c = customFmt(d);
              const cMs = c ? longOffsetToMs(c) : customOffsetMs;
              return -Math.trunc(cMs / 6e4);
            },
            "toString": (p) => `${p.weekday} ${p.month} ${p.day?.padStart(2, "0")} ${p.year} ${p.hour?.padStart(2, "0")}:${p.minute?.padStart(2, "0")}:${p.second?.padStart(2, "0")} ${p.timeZoneName?.replace(":", "")}`,
            "toDateString": (p) => `${p.weekday} ${p.month} ${p.day?.padStart(2, "0")} ${p.year}`,
            "toTimeString": (p) => `${p.hour?.padStart(2, "0")}:${p.minute?.padStart(2, "0")}:${p.second?.padStart(2, "0")} ${p.timeZoneName?.replace(":", "")}`,
            "getHours": (p) => parseInt(p.hour ?? "0"),
            "getMinutes": (p) => parseInt(p.minute ?? "0"),
            "getSeconds": (p) => parseInt(p.second ?? "0"),
            "getFullYear": (p) => parseInt(p.year ?? "0"),
            "getDate": (p) => parseInt(p.day ?? "0"),
            "getMonth": (p) => monthShortToNumeric[p.month ?? ""] ?? 0,
            "getDay": (p) => weekdayShortToNumeric[p.weekday ?? ""] ?? 0
          };
          useProxy(gthis.Date.prototype, Object.keys(tasks), (key) => {
            const task = tasks[key];
            return task && {
              apply: (target, thisArg, args2) => {
                notify("weak.timezone");
                const parts = getParts(thisArg);
                if (parts) {
                  const res = task(parts, thisArg);
                  if (res != null)
                    return res;
                }
                return Reflect.apply(target, thisArg, args2);
              }
            };
          });
        }
        useProxy(gthis.Date.prototype, ["setFullYear", "setMonth", "setDate", "setHours", "setMinutes", "setSeconds"], {
          apply(target, thisArg, args2) {
            notify("weak.timezone");
            const diffMs = getDiffMs(thisArg);
            const localDate = new _Date2(thisArg.getTime() + diffMs);
            target.apply(localDate, args2);
            const timeMs = localDate.getTime() - diffMs;
            thisArg.setTime(timeMs);
            return timeMs;
          }
        });
        useProxy(gthis.Date.prototype, [
          "toLocaleString",
          "toLocaleDateString",
          "toLocaleTimeString"
        ], {
          apply: (target, thisArg, args2) => {
            notify("weak.timezone");
            args2[0] = useCustomLocales(args2[0]);
            args2[1] = Object.assign({ timeZone: tzValue.zone }, args2[1]);
            return target.apply(thisArg, args2);
          }
        });
      }
    },
    /**
     * Webrtc
     */
    {
      condition: ({ conf }) => conf.fp.other.webrtc.type === HookType2.disabled,
      onEnable: ({ win, useDisownKeys, useDefine }) => {
        if (!win)
          return;
        {
          const keys = [
            "mediaDevices",
            "getUserMedia",
            "mozGetUserMedia",
            "webkitGetUserMedia"
          ];
          useDisownKeys(win.navigator, keys);
          useDisownKeys(win.Navigator.prototype, keys);
          useDefine([win.Navigator.prototype, win.navigator], keys, {
            value: void 0,
            enumerable: false
          });
          useDefine(win.Navigator.prototype, keys, {
            value: void 0,
            enumerable: false
          });
        }
        [
          "RTCDataChannel",
          "RTCIceCandidate",
          "RTCConfiguration",
          "MediaStreamTrack",
          "RTCPeerConnection",
          "RTCSessionDescription",
          "mozMediaStreamTrack",
          "mozRTCPeerConnection",
          "mozRTCSessionDescription",
          "webkitMediaStreamTrack",
          "webkitRTCPeerConnection",
          "webkitRTCSessionDescription"
        ].forEach((key) => {
          if (win[key])
            win[key] = void 0;
        });
      }
    },
    /**
     * Fonts
     * 字体策略
     */
    {
      onEnable: ({ win, worker, conf, useHookMode, useProxy, useSetterProxy, useGetterProxy }) => {
        const option = useHookMode(conf.fp.other.font);
        if (option.isDefault)
          return;
        const action = conf.action.fonts;
        if (action.supported.length === 0 || action.allowlist.length === 0)
          return;
        const quotesReg = /^['"]+|['"]+$/g;
        const allowSet = new Set(action.allowlist.map((v) => v.toLowerCase()));
        if (option.seed != null) {
          const randGen = makeSeededRandom2(option.seed, 1, 0);
          for (const v of action.supported) {
            if (randGen() >= 0.1) {
              allowSet.add(v.toLowerCase());
            }
          }
        }
        const blocklist = action.supported.filter((v) => !allowSet.has(v.toLowerCase()));
        if (win) {
          const emptyWoff2Base64 = "d09GMgABAAAAAAHIAAoAAAAABMgAAAF+AAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABmAAgjoKKD4LBAABNgIkAwQEIAWDLQckGyYEyJ4D7uwQQ3N4OR5Z/PGykGuzrywentba+zO7i5hUmqYrAa80ukkJJqFeDogm8lq16e084xHyQPVmeRwWBa6ldRerIkxchEkypz4kSxb69DdfG+djAr3zQFMcCzsPpA0453kCCS2u8+wv/kIfEP/ubBxLY3mlJZaWl5LjdUERJ7hWkl4SXPF6fFmKNpIqYy568aztyYm+dUioGeLH/RGQRxFmARkZkwCWCYFJilEkSVDX/g8IiIq7LUBCQivaAQVIRdFRdhU79Mj2+WZv80ezAALB323v1vhv7SjA6+XL4ZqOYjE10SqB4JBmnChQcwIAANHFgWpIz9/a6VGA0I4ASaVdgGyCCqDQbgFAaVoKoNJukxBFmzBorCDptA+yVW9QGPQBpYafXRmM/ALk+5P/XxmtROUSh17AFQ8jRblUkaY1T5vGCysmHNLi7ORhNtl6COam856OWg2TfoiFPAFWYXN6u92b3dxtnZ3SnBqvtwwvvd0EdYPCizhEBAAA";
          const emptyWoff2 = base64ToUint8Array(emptyWoff2Base64);
          for (const v of blocklist) {
            win.document.fonts.add(new FontFace(v, emptyWoff2, { unicodeRange: "U+0" }));
          }
          const ffs = /* @__PURE__ */ new Set();
          useProxy(win.FontFaceSet.prototype, "clear", {
            apply() {
              for (const f of ffs.values()) {
                win.document.fonts.delete(f);
              }
              return ffs.clear();
            }
          });
          useProxy(win.FontFaceSet.prototype, [
            "add",
            "delete",
            "has"
          ], (key) => ({
            apply(target, thisArg, args2) {
              const res = Reflect.apply(target, thisArg, args2);
              Reflect.apply(ffs[key], ffs, args2);
              return res;
            }
          }));
          useProxy(win.FontFaceSet.prototype, [
            Symbol.iterator,
            "forEach",
            "entries",
            "keys",
            "values"
          ], (key) => ({
            apply(target, thisArg, args2) {
              return Reflect.apply(ffs[key], ffs, args2);
            }
          }));
          useGetterProxy(win.FontFaceSet.prototype, "size", (key) => ({
            apply() {
              return Reflect.get(ffs, key);
            }
          }));
        }
        if (win) {
          useProxy(win, "FontFace", {
            construct: (target, args2, newTarget) => {
              const source = args2[1];
              if (typeof source === "string" && source.startsWith("local(")) {
                notify("strong.fonts");
                const name = source.substring(source.indexOf("(") + 1, source.indexOf(")"));
                if (name && !allowSet.has(name.replace(quotesReg, "").toLowerCase())) {
                  args2[1] = `local("")`;
                }
              }
              return Reflect.construct(target, args2, newTarget);
            }
          });
        }
        if (worker) {
          let parseFontString2 = function(fontStr) {
            const match = fontStr.match(/^(.*?\d+px(?:\/\d+)?\s+)(.+)$/);
            if (!match) {
              return { prefix: "", families: [] };
            }
            const prefix = match[1].trim();
            const familyPart = match[2];
            const families = familyPart.split(",").map((f) => f.trim().replace(quotesReg, ""));
            return { prefix, families };
          };
          var parseFontString = parseFontString2;
          const fontSymbol = Symbol("font");
          [
            worker.OffscreenCanvasRenderingContext2D
            // win?.CanvasRenderingContext2D,
          ].forEach((intf) => {
            if (!intf)
              return;
            useSetterProxy(intf.prototype, "font", (key, setter) => ({
              apply(target, thisArg, args2) {
                notify("strong.fonts");
                const font = args2[0];
                if (font) {
                  const { prefix, families } = parseFontString2(font);
                  const fs = families.filter((f) => allowSet.has(f.toLowerCase()));
                  if (fs.length === 0) {
                    fs.push("sans-serif");
                  }
                  args2[0] = `${prefix} ${fs.map((f) => `"${f}"`).join(",")}`;
                  thisArg[fontSymbol] = font;
                }
                return setter.call(thisArg, args2[0]);
              }
            }));
            useGetterProxy(intf.prototype, "font", (key, getter) => ({
              apply(target, thisArg, args2) {
                notify("strong.fonts");
                const font = thisArg[fontSymbol];
                if (font) {
                  return font;
                }
                return getter.call(thisArg);
              }
            }));
          });
        }
      }
    },
    /**
     * Webgpu
     */
    {
      condition: ({ conf }) => conf.fp.other.webgpu.type !== HookType2.default,
      onEnable: ({ win, conf, useSeed, useDefine, useProxy, newProxy }) => {
        if (!win)
          return;
        const seed = useSeed(conf.fp.other.webgpu);
        if (seed == null)
          return;
        {
          const makeNoise = (raw, offset) => {
            notify("strong.webgpu");
            const rn = seededRandom2(seed + offset * 7, 64, 1);
            return raw ? raw - Math.floor(rn) : raw;
          };
          const handler = (_, desc) => {
            const getter = desc.get;
            return getter && {
              get() {
                const limits = getter.call(this);
                return newProxy(limits, {
                  get(target, prop) {
                    const value = target[prop];
                    switch (prop) {
                      case "maxBufferSize":
                        return makeNoise(value, 0);
                      case "maxStorageBufferBindingSize":
                        return makeNoise(value, 1);
                    }
                    return typeof value === "function" ? value.bind(target) : value;
                  }
                });
              }
            };
          };
          win.GPUAdapter && useDefine(win.GPUAdapter.prototype, "limits", handler);
          win.GPUDevice && useDefine(win.GPUDevice.prototype, "limits", handler);
        }
        if (win.GPUCommandEncoder?.prototype?.beginRenderPass) {
          useProxy(win.GPUCommandEncoder.prototype, "beginRenderPass", {
            apply(target, self2, args2) {
              notify("strong.webgpu");
              if (args2?.[0]?.colorAttachments?.[0]?.clearValue) {
                try {
                  const _clearValue = args2[0].colorAttachments[0].clearValue;
                  let offset = 0;
                  for (let key in _clearValue) {
                    let value = _clearValue[key];
                    const noise = seededRandom2(seed + offset++ * 7, 0.01, 1e-3);
                    value += value * noise * -1;
                    _clearValue[key] = Math.abs(value);
                  }
                  args2[0].colorAttachments[0].clearValue = _clearValue;
                } catch (e) {
                }
              }
              return Reflect.apply(target, self2, args2);
            }
          });
        }
        if (win.GPUQueue?.prototype?.writeBuffer) {
          useProxy(win.GPUQueue.prototype, "writeBuffer", {
            apply(target, self2, args2) {
              notify("strong.webgpu");
              const _data = args2?.[2];
              if (_data && _data instanceof Float32Array) {
                try {
                  const count = Math.ceil(_data.length * 0.05);
                  let offset = 0;
                  const selected = Array(_data.length).map((_, i) => i).sort(() => seededRandom2(seed + offset++ * 7, 1, -1)).slice(0, count);
                  offset = 0;
                  for (let i = 0; i < selected.length; i++) {
                    const index = selected[i];
                    let value = _data[index];
                    const noise = seededRandom2(seed + offset++ * 7, 1e-4, -1e-4);
                    _data[index] += noise * value;
                  }
                } catch (e) {
                }
              }
              return Reflect.apply(target, self2, args2);
            }
          });
        }
      }
    },
    /**
     * DomRect
     */
    {
      condition: ({ conf }) => conf.fp.other.domRect.type !== HookType2.default,
      onEnable: ({ win, conf, useSeed, useProxy }) => {
        if (!win)
          return;
        const seed = useSeed(conf.fp.other.domRect);
        if (seed == null)
          return;
        const noise = seededRandom2(seed, 1e-6, -1e-6);
        {
          const handler = {
            apply(target, thisArg, args2) {
              notify("strong.domRect");
              const rect = Reflect.apply(target, thisArg, args2);
              if (rect) {
                if (rect.x !== 0)
                  rect.x += noise;
                if (rect.width !== 0)
                  rect.width += noise;
              }
              return rect;
            }
          };
          useProxy(win.Element.prototype, "getBoundingClientRect", handler);
          useProxy(win.Range.prototype, "getBoundingClientRect", handler);
        }
        {
          const handler = {
            apply(target, thisArg, args2) {
              notify("strong.domRect");
              const rlist = Reflect.apply(target, thisArg, args2);
              if (rlist) {
                for (let i = 0; i < rlist.length; i++) {
                  const rect = rlist[i];
                  if (rect.x !== 0)
                    rect.x += noise;
                  if (rect.width !== 0)
                    rect.width += noise;
                }
              }
              return rlist;
            }
          };
          useProxy(win.Element.prototype, "getClientRects", handler);
          useProxy(win.Range.prototype, "getClientRects", handler);
        }
      }
    },
    /**
     * .ownProperties
     */
    {
      onEnable: ({ gthis, symbol, useProxy }) => {
        const symbolSet = new Set(Object.values(symbol));
        {
          useProxy(gthis.Object, "getOwnPropertyNames", {
            apply(target, thisArg, args2) {
              const res = Reflect.apply(target, thisArg, args2);
              if (res) {
                const disown = args2[0]?.[symbol.disown];
                if (disown && disown instanceof Set) {
                  return res.filter((v) => !disown.has(v));
                }
              }
              return res;
            }
          });
          useProxy(gthis.Object, "getOwnPropertyDescriptors", {
            apply(target, thisArg, args2) {
              const res = Reflect.apply(target, thisArg, args2);
              if (res) {
                for (let v of symbolSet) {
                  delete res[v];
                }
                const disown = args2[0]?.[symbol.disown];
                if (disown && disown instanceof Set) {
                  for (let v of disown) {
                    delete res[v];
                  }
                }
              }
              return res;
            }
          });
          useProxy(gthis.Object, "getOwnPropertySymbols", {
            apply(target, thisArg, args2) {
              const res = Reflect.apply(target, thisArg, args2);
              return res?.filter((v) => !symbolSet.has(v));
            }
          });
          useProxy(gthis.Reflect, "ownKeys", {
            apply(target, thisArg, args2) {
              const res = Reflect.apply(target, thisArg, args2);
              if (res) {
                const disown = args2[0]?.[symbol.disown];
                if (disown && disown instanceof Set) {
                  return res.filter((v) => typeof v === "symbol" ? !symbolSet.has(v) : !disown.has(v));
                } else {
                  return res.filter((v) => !symbolSet.has(v));
                }
              }
              return res;
            }
          });
        }
        {
          const handler = {
            apply(target, thisArg, args2) {
              const obj = args2[0];
              const key = args2[1];
              if (key != null && typeof obj === "object") {
                if (symbolSet.has(key))
                  return void 0;
                const disown = obj[symbol.disown];
                if (disown && disown instanceof Set) {
                  if (disown.has(key))
                    return void 0;
                }
              }
              return Reflect.apply(target, thisArg, args2);
            }
          };
          useProxy(gthis.Object, "getOwnPropertyDescriptor", handler);
          useProxy(gthis.Reflect, "getOwnPropertyDescriptor", handler);
        }
      }
    },
    /**
     * .setPrototypeOf
     */
    {
      onEnable: ({ gthis, symbol, hasRaw, useProxy }) => {
        useProxy(gthis.Reflect, "setPrototypeOf", {
          apply(target, self2, args2) {
            const src = args2[0];
            const dst = args2[1];
            if (hasRaw(src) && dst != null) {
              dst[symbol.reflect] = true;
              const res = Reflect.apply(target, self2, args2);
              delete dst[symbol.reflect];
              return res;
            }
            return Reflect.apply(target, self2, args2);
          }
        });
      }
    },
    /**
     * .toString
     */
    {
      onEnable: ({ gthis, info, symbol, myProxy, otherProxy, useProxy }) => {
        function isRealFunction(obj) {
          const target = Function.prototype.toString;
          let proto = obj;
          while (proto = Object.getPrototypeOf(proto)) {
            if (proto.toString === target) {
              return !otherProxy.has(proto);
            }
          }
          return false;
        }
        useProxy(gthis.Function.prototype, "toString", {
          apply(target, self2, args2) {
            try {
              if (self2 != null && myProxy.has(self2)) {
                const raw = self2[symbol.raw];
                if (raw)
                  return Reflect.apply(target, raw, args2);
              }
              return Reflect.apply(target, self2, args2);
            } catch (e) {
              if (info.browser !== "firefox") {
                const es = e.stack.split("\n");
                if (isRealFunction(self2)) {
                  es[1] = es[1].replace("Object", "Function");
                }
                es.splice(2, 1);
                e.stack = es.join("\n");
              }
              throw e;
            }
          }
        });
      }
    },
    /**
     * Proxy
     */
    {
      onEnable: ({ gthis, otherProxy, useProxy }) => {
        useProxy(gthis, "Proxy", {
          construct(target, args2, newTarget) {
            const v = Reflect.construct(target, args2, newTarget);
            otherProxy.add(v);
            return v;
          }
        });
      }
    }
  ];
  const log2 = console.log;
  const warn2 = console.warn;
  const error2 = console.error;
  var LogLevel2;
  (function(LogLevel3) {
    LogLevel3[LogLevel3["DEBUG"] = 0] = "DEBUG";
    LogLevel3[LogLevel3["INFO"] = 1] = "INFO";
    LogLevel3[LogLevel3["WARN"] = 2] = "WARN";
    LogLevel3[LogLevel3["ERROR"] = 3] = "ERROR";
    LogLevel3[LogLevel3["NONE"] = 4] = "NONE";
  })(LogLevel2 || (LogLevel2 = {}));
  const LogStyle2 = {
    [LogLevel2.DEBUG]: "color: #bc64a4",
    // 若紫
    [LogLevel2.INFO]: "color: #ff8936",
    // 橘黄
    [LogLevel2.WARN]: "color: #f2be45",
    // 赤金
    [LogLevel2.ERROR]: "color: #cb3a56",
    // 茜色
    [LogLevel2.NONE]: ""
    // 不输出日志时不需要样式
  };
  const ScopeMap2 = {
    Window: "Window",
    DedicatedWorkerGlobalScope: "Worker",
    SharedWorkerGlobalScope: "SharedWorker",
    ServiceWorkerGlobalScope: "ServiceWorker"
  };
  function getScriptScope2(global = globalThis) {
    const name = Reflect.get(global, Symbol.toStringTag);
    if (!name) {
      return "Window";
    }
    let scope = ScopeMap2[name];
    if (scope === "Window" && global !== global.top) {
      scope = "IFrame";
    }
    return scope;
  }
  class Logger2 {
    /** 当前日志等级 */
    level;
    /** 日志前缀，用于区分不同功能 */
    prefix;
    static extensionName = "my-fingerprint";
    /** 输出插件名称、prefix 的样式，青碧色 */
    static prefixStyle = "color: #48c0a3";
    /** 输出时间戳时的样式 */
    static timestampStyle = "color: #aaa";
    /** 输出脚本所在作用域的样式，竹青色 */
    static scopeStyle = "color: #789262";
    /** 当前脚本所在的作用域 */
    scope = getScriptScope2();
    /** 不同日志等级使用对应的日志输出方法 */
    static LogMethodMap = {
      [LogLevel2.DEBUG]: log2,
      [LogLevel2.INFO]: log2,
      [LogLevel2.WARN]: warn2,
      [LogLevel2.ERROR]: error2,
      [LogLevel2.NONE]: () => {
      }
    };
    constructor(level, prefix) {
      this.level = level;
      this.prefix = prefix;
    }
    setLevel(level) {
      this.level = level;
    }
    getLevel() {
      return this.level;
    }
    setScope(global) {
      this.scope = getScriptScope2(global);
    }
    /** 输出特定等级的日志 */
    logLevel(level, args2) {
      if (level < this.level || this.level === LogLevel2.NONE)
        return;
      const timestamp = (/* @__PURE__ */ new Date()).toISOString();
      const levelName = LogLevel2[level];
      const log3 = Logger2.LogMethodMap[level];
      log3(`%c${timestamp} %c[${Logger2.extensionName}] %c@${this.scope} - %c${levelName} %c[${this.prefix}]`, Logger2.timestampStyle, Logger2.prefixStyle, Logger2.scopeStyle, LogStyle2[level], Logger2.prefixStyle, ...args2);
    }
    /** 输出 debug 级别日志 */
    debug(...args2) {
      this.logLevel(LogLevel2.DEBUG, args2);
    }
    /** 输出 info 级别日志 */
    info(...args2) {
      this.logLevel(LogLevel2.INFO, args2);
    }
    /** 输出 warn 级别日志 */
    warn(...args2) {
      this.logLevel(LogLevel2.WARN, args2);
    }
    /** 输出 error 级别日志 */
    error(...args2) {
      this.logLevel(LogLevel2.ERROR, args2);
    }
  }
  class LogManager2 {
    loggers = [];
    /** 当前插件设置的日志等级 */
    current_level = LogLevel2.INFO;
    /** 创建一个新的 Logger 实例，默认输出 INFO 日志，并添加到管理器中。
     *
     * @param prefix 通常是文件路径，或者模块、功能的名称
     */
    createLogger(prefix, level = LogLevel2.INFO) {
      level = Math.max(level, this.current_level);
      const logger6 = new Logger2(level, prefix);
      this.loggers.push(logger6);
      return logger6;
    }
    /** 清空所有日志实例 */
    clear() {
      this.setLevel(LogLevel2.NONE);
      this.loggers = [];
    }
    /** 设置所有 Logger 实例的日志等级 */
    setLevel(level) {
      const v = typeof level === "string" ? LogLevel2[level] : level;
      if (v === this.current_level)
        return;
      this.current_level = v;
      this.loggers.forEach((logger6) => logger6.setLevel(v));
    }
    getLevel() {
      return this.current_level;
    }
    getLevelString() {
      return LogLevel2[this.current_level];
    }
  }
  const logManager2 = new LogManager2();
  const WIN_KEY = "my_fingerprint";
  class FingerprintContext {
    /** 不同上下文有不同的日志 */
    logger = logManager2.createLogger("FingerprintContext");
    gthis;
    win;
    worker;
    info;
    seed;
    conf;
    /// hook存储
    myProxy;
    otherProxy;
    args;
    /// hook索引
    symbol;
    toProxyHandler = (handler) => {
      return {
        ...handler,
        get: (target, prop, receiver) => {
          if (prop === this.symbol.raw)
            return target;
          if (prop === "caller" || prop === "arguments")
            return target[prop];
          const getter = handler.get ?? Reflect.get;
          return getter(target, prop, receiver);
        },
        setPrototypeOf: (target, proto) => {
          const raw = this.useRaw(proto);
          if (target === raw && (this.isReg(proto) || this.isReg(proto.__proto__))) {
            if (proto[this.symbol.reflect]) {
              return Reflect.setPrototypeOf(target, raw);
            } else {
              try {
                return Object.setPrototypeOf(target, raw);
              } catch (e) {
                if (this.info.browser !== "firefox") {
                  const es = e.stack.split("\n");
                  es.splice(1, 2);
                  e.stack = es.join("\n");
                }
                throw e;
              }
            }
          }
          return Reflect.setPrototypeOf(target, proto);
        }
      };
    };
    /**
     * 判断对象是否注册代理
     */
    isReg = (target) => {
      return this.myProxy.has(target);
    };
    /**
     * 判断对象以及上游是否注册代理
     */
    hasRaw = (target) => {
      if (target == null)
        return false;
      return target[this.symbol.raw] != null;
    };
    /**
     * 获取原始值
     * @param target 目标
     */
    useRaw = (target) => {
      if (target == null)
        return target;
      const raw = target[this.symbol.raw];
      return raw ?? target;
    };
    /**
     * 创建代理
     */
    newProxy = (target, handler) => {
      const RawProxy = this.useRaw(Proxy);
      const proxy = new RawProxy(target, this.toProxyHandler(handler));
      this.myProxy.add(proxy);
      return proxy;
    };
    /**
     * 创建代理
     * @param target 目标对象
     * @param key 属性名
     * @param handler 处理对象 | (key) => 处理对象
     */
    useProxy = (target, key, handler) => {
      if (Array.isArray(key)) {
        for (const _k of key) {
          const _handler = typeof handler === "function" ? handler(_k) : handler;
          if (_handler) {
            target[_k] = this.newProxy(target[_k], _handler);
          }
        }
      } else {
        const raw = target[key];
        if (raw && (typeof raw === "object" || typeof raw === "function")) {
          const _handler = typeof handler === "function" ? handler(key) : handler;
          if (_handler) {
            target[key] = this.newProxy(raw, _handler);
          }
        }
      }
    };
    /**
     * 定义属性描述符
     * @param target 目标对象 | [获取描述符对象, 写入对象]
     * @param key 属性名
     * @param attributes 属性描述符
     * @returns void
     */
    useDefine = (target, key, attributes) => {
      let _read;
      let _write;
      if (Array.isArray(target)) {
        if (!target.length)
          return;
        _read = target[0];
        _write = target[1] ?? _read;
      } else {
        _read = target;
        _write = target;
      }
      if (Array.isArray(key)) {
        for (const _k of key) {
          const desc = Object.getOwnPropertyDescriptor(_read, _k);
          if (!desc)
            continue;
          const attr = typeof attributes === "function" ? attributes(_k, desc) : attributes;
          if (attr) {
            Object.defineProperty(_write, _k, attr);
          }
        }
      } else {
        const desc = Object.getOwnPropertyDescriptor(_read, key);
        if (!desc)
          return;
        const attr = typeof attributes === "function" ? attributes(key, desc) : attributes;
        if (attr) {
          Object.defineProperty(_write, key, attr);
        }
      }
    };
    /**
     * 代理getter属性描述符
     * @param target 目标对象 | [获取描述符对象, 写入对象]
     * @param key 属性名
     * @param attributes 属性描述符代理 | ((key, getter) => 属性描述符代理 | 不进行代理)
     * @returns void
     */
    useGetterProxy = (target, key, handler) => {
      this.useDefine(target, key, (_k, desc) => {
        const getter = desc.get;
        if (!getter)
          return;
        const _handler = typeof handler === "function" ? handler(_k, getter) : handler;
        if (!_handler)
          return;
        return {
          get: this.newProxy(getter, _handler)
        };
      });
    };
    useSetterProxy = (target, key, handler) => {
      this.useDefine(target, key, (_k, desc) => {
        const setter = desc.set;
        if (!setter)
          return;
        const _handler = typeof handler === "function" ? handler(_k, setter) : handler;
        if (!_handler)
          return;
        return {
          set: this.newProxy(setter, _handler)
        };
      });
    };
    /**
     * 隐藏拥有属性
     */
    useDisownKeys = (src, keys) => {
      if (src == null || typeof src !== "object")
        return;
      const s = src[this.symbol.disown];
      if (s && s instanceof Set) {
        for (const k of keys) {
          s.add(k);
        }
      } else {
        src[this.symbol.disown] = new Set(keys);
      }
    };
    /**
     * 获取指定项的种子
     */
    useSeed = (mode) => {
      switch (mode?.type) {
        case HookType2.page:
          return this.seed.page;
        case HookType2.domain:
          return this.seed.domain;
        case HookType2.browser:
          return this.seed.browser;
        case HookType2.global:
          return this.seed.global;
        default:
          return null;
      }
    };
    /**
     * 获取指定项的种子或自定义值
     */
    useHookMode = (mode) => {
      switch (mode?.type) {
        case HookType2.default:
          return { isDefault: true };
        case HookType2.value:
          return { isValue: true, value: mode.value };
        default:
          const seed = this.useSeed(mode);
          return seed == null ? {} : { isRandom: true, seed };
      }
    };
    /**
     * 所有参数是否是默认模式
     * @example !isDefault([...]) // 至少一个元素是非默认值
     */
    isDefault = (mode) => {
      if (!mode)
        return true;
      if (Array.isArray(mode)) {
        return mode.every((m) => m.type === HookType2.default);
      } else {
        return mode.type === HookType2.default;
      }
    };
    constructor(gthis, opt) {
      if (!gthis)
        throw new Error("gthis is required");
      const { info, conf } = opt;
      this.gthis = gthis;
      this.info = info;
      this.conf = conf;
      this.myProxy = opt.myProxy ?? /* @__PURE__ */ new WeakSet();
      this.otherProxy = opt.otherProxy ?? /* @__PURE__ */ new WeakSet();
      this.seed = opt.seed ?? {
        page: info.seed,
        domain: Math.floor(seededRandom2(info.host, Number.MAX_SAFE_INTEGER, 1)),
        browser: conf.seed.browser ?? genRandomSeed2(),
        global: conf.seed.global ?? genRandomSeed2()
      };
      this.symbol = opt.symbol ?? {
        disown: Symbol("DisownProperty"),
        raw: Symbol("RawValue"),
        reflect: Symbol("Reflect")
      };
      this.args = opt.args ?? {};
      if (typeof window !== "undefined") {
        this.win = gthis;
      } else if (typeof self !== "undefined") {
        this.worker = gthis;
      }
      this.logger.setScope(gthis);
      this.logger.debug("init with options", opt);
      this.runHook();
      this.logger.info("init done");
    }
    static hookWindow = (win, opt) => {
      if (!win)
        throw new Error("win is required");
      const { info } = opt;
      if (win === window.top) {
        if (info.hooked)
          throw new Error("win is already hooked");
        info.hooked = true;
      } else {
        let hooked = false;
        try {
          hooked = win[WIN_KEY];
        } catch (_) {
          throw new Error("unable to access cross source");
        }
        if (hooked)
          throw new Error("win is already hooked");
        win[WIN_KEY] = true;
      }
      const ctx = new FingerprintContext(win, opt);
      if (win !== window.top) {
        notify("other.iframe");
        notifyIframeOrigin(win.location.origin);
      }
      return ctx;
    };
    static hookWorker = (worker, opt) => {
      if (!worker)
        return;
      const ctx = new FingerprintContext(worker, opt);
      return ctx;
    };
    /**
     * 脚本是否启动
     */
    isEnable() {
      return !!this.conf.enable;
    }
    /**
     * hook内容
     */
    runHook() {
      if (!this.isEnable())
        return;
      for (const task of hookTasks) {
        if (!task.condition || task.condition(this) === true) {
          try {
            task.onEnable?.(this);
          } catch (e) {
            this.logger.error(`Hook task error: `, e);
          }
        }
      }
    }
    /**
     * hook target
     */
    hookTarget = (target) => {
      if (!target)
        return;
      try {
        const _t = target;
        if (_t === _t.window) {
          return FingerprintContext.hookWindow(_t, this);
        }
        const cw = _t.contentWindow;
        if (cw && cw === cw.window) {
          return FingerprintContext.hookWindow(cw, this);
        }
      } catch (_) {
      }
    };
    makeScript = () => {
      if (!this.args?.fun)
        return;
      const fun = this.args?.fun;
      if (!fun || typeof fun !== "function")
        return;
      const options = JSON.stringify({
        info: this.info,
        conf: this.conf,
        seed: this.seed
      });
      return `${fun.toString()};${fun.name}({options:${options}});`;
    };
  }
  const getBrowser = (ua) => {
    if (ua.includes("Edg/")) {
      return "chrome";
    }
    if (ua.includes("Chrome")) {
      return "chrome";
    } else if (ua.includes("Firefox")) {
      return "firefox";
    }
  };
  const logger5 = logManager2.createLogger("core/index");
  const matchSiteDomain = (sites, host) => {
    if (!sites || !host)
      return void 0;
    if (sites[host])
      return host;
    let best;
    for (const domain of Object.keys(sites)) {
      if (!domain)
        continue;
      if (("." + host).endsWith("." + domain)) {
        if (!best || domain.length > best.length)
          best = domain;
      }
    }
    return best;
  };
  const applySiteConfig = (storage, host) => {
    const matched = matchSiteDomain(storage.policies?.sites, host);
    const siteFp = matched ? storage.policies?.sites?.[matched]?.fp : void 0;
    if (!siteFp)
      return storage.config;
    try {
      return {
        ...storage.config,
        fp: mergeFp(storage.config.fp, siteFp)
      };
    } catch (e) {
      logger5.warn("applySiteConfig failed:", e);
      return storage.config;
    }
  };
  const mergeFp = (target, source) => {
    if (typeof source !== "object" || source === null)
      return target;
    if (typeof target !== "object" || target === null)
      return target;
    const result = { ...target };
    for (const key of Object.keys(source)) {
      const sv = source[key];
      if (typeof sv !== "object" || sv === null)
        continue;
      if ("type" in sv) {
        if (sv.type === 8)
          continue;
        result[key] = sv;
      } else {
        result[key] = mergeFp(target[key], sv);
      }
    }
    return result;
  };
  const args = _args;
  (() => {
    const storage = args.storage;
    let logLevel = storage?.config?.prefs?.logLevel;
    if (!logLevel) {
      logger5.warn("get logLevel from storage failed");
      logLevel = "INFO";
    }
    logManager2.setLevel(logLevel);
    logger5.debug("coreInject args", args);
    if (typeof window !== "undefined") {
      if (!args.fun && typeof coreInject === "function")
        args.fun = coreInject;
      if (!window || !storage)
        return;
      const hook = (win, data) => {
        if (!data)
          return;
        const ps = storage.policies;
        const matchHost = (host) => matchSiteDomain(ps.sites ?? {}, host);
        const isSiteOverride2 = (host) => {
          const matched = matchHost(host);
          const site = matched ? ps.sites?.[matched] : void 0;
          if (!site?.fp || site.enable === false)
            return false;
          if (ps.isBlacklistMode)
            return true;
          return !existParentDomain2(ps.whitelist, host);
        };
        const run = (host) => {
          try {
            FingerprintContext.hookWindow(win, {
              info: data,
              conf: isSiteOverride2(host) ? applySiteConfig(storage, host) : storage.config,
              args
            });
          } catch (_) {
          }
        };
        if (ps.isBlacklistMode) {
          if (existParentDomain2(ps.blacklist, data.host)) {
            if (win.location.hostname !== data.host && !existParentDomain2(ps.blacklist, win.location.hostname)) {
              if (!isSiteOverride2(win.location.hostname))
                return;
              run(win.location.hostname);
              return;
            }
            run(matchHost(win.location.hostname) ? win.location.hostname : data.host);
          } else if (isSiteOverride2(data.host)) {
            run(data.host);
          }
        } else {
          if (existParentDomain2(ps.whitelist, data.host)) {
            if (isSiteOverride2(data.host)) {
              run(data.host);
            }
            return;
          }
          if (win.location.hostname !== data.host && existParentDomain2(ps.whitelist, win.location.hostname)) {
            if (!isSiteOverride2(win.location.hostname))
              return;
            run(win.location.hostname);
            return;
          }
          run(matchHost(win.location.hostname) ? win.location.hostname : data.host);
        }
      };
      if (window.top === window) {
        const existing = window[WIN_KEY];
        if (existing?.hooked)
          return;
        const data = {
          url: location.href,
          host: location.hostname,
          seed: genRandomSeed2(),
          hooked: false,
          browser: getBrowser(navigator.userAgent)
        };
        window[WIN_KEY] = data;
        window.addEventListener("message", (ev) => {
          const msg = ev?.data?.__myfp__;
          if (!msg || !ev.source)
            return;
          if (msg.type === "core.get-info") {
            sendToWindow(ev.source, {
              type: "core.run",
              data
            }, ev.origin);
          }
        });
        hook(window, data);
        return;
      }
      try {
        const top = window.top ?? window;
        const data = top[WIN_KEY];
        hook(window, data);
      } catch (_) {
        window.addEventListener("message", (ev) => {
          const msg = ev?.data?.__myfp__;
          if (msg?.type === "core.run") {
            hook(window, msg.data);
          }
        });
        sendToWindow(window.top ?? window, { type: "core.get-info" });
      }
    } else if (typeof self !== "undefined") {
      const options = args.options;
      if (options) {
        FingerprintContext.hookWorker(self, options);
      }
    }
  })();
}

// src/background/script.ts
var logger2 = logManager.createLogger("test");
var REG_ID = "core";
var mScriptCode = void 0;
var hasUserScripts = () => {
  try {
    if (chrome.userScripts) {
      chrome.userScripts.getScripts();
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
};
var ensureFastInject = (storage) => {
  if (!hasUserScripts()) {
    if (storage.config.action.fastInject) {
      updateContext({ config: { action: { fastInject: false } } });
    }
    return false;
  }
  return storage.config.action.fastInject;
};
var getRegScriptCode = (storage) => {
  if (!mScriptCode) mScriptCode = coreInject.toString();
  return `(function(fun){fun({fun,storage:${JSON.stringify(storage)}});})(${mScriptCode});`;
};
var reRegisterScript = async () => {
  const { storage } = await getLocalStorage();
  if (!ensureFastInject(storage)) return;
  logger2.debug("update injectScript in fast mode:", storage);
  if (storage.config.enable) {
    const scripts = [{
      id: REG_ID,
      allFrames: true,
      runAt: "document_start",
      world: "MAIN",
      matches: ["*://*/*"],
      js: [{ code: getRegScriptCode(storage) }]
    }];
    try {
      await chrome.userScripts.update(scripts);
    } catch (_) {
      await chrome.userScripts.register(scripts);
    }
  } else {
    chrome.userScripts.unregister({ ids: [REG_ID] }).catch(() => {
    });
  }
};

// src/background/privacy.ts
var logger3 = logManager.createLogger("test");
var setWebRTCPolicy = async (details) => {
  const policy = chrome.privacy?.network?.webRTCIPHandlingPolicy;
  if (!policy) {
    const message = "webRTCIPHandlingPolicy not found";
    logger3.warn(message);
    throw new Error(message);
  }
  return new Promise((resolve, reject) => {
    const callback = () => {
      if (chrome.runtime.lastError) {
        const message = chrome.runtime.lastError.message;
        logger3.warn(message);
        reject(new Error(message));
      } else {
        resolve();
      }
    };
    if (details) {
      const { name } = getBrowserInfo();
      if (name === "firefox") {
        policy.set({ value: "proxy_only" }, callback);
      } else {
        policy.set({ value: "disable_non_proxied_udp" }, callback);
      }
    } else {
      policy.clear({}, callback);
    }
  });
};

// src/utils/url.ts
function domainDedup(list) {
  if (list.length === 0) {
    return [];
  }
  const sorted = [...list].sort((a, b) => a.length - b.length);
  const result = [];
  for (const v of sorted) {
    if (!existParentDomain(result, v)) {
      result.push(v);
    }
  }
  return result;
}
function domainMergeDedup(...list) {
  return domainDedup(list.filter((v) => !!v).flat());
}

// src/api/ip.ts
var IpApi = {
  getIp() {
    return fetch("http://ip-api.com/json/", { cache: "no-store" }).then((res) => {
      if (!res.ok) throw new Error(res.statusText);
      return res.json();
    });
  }
};

// src/data/country_languages.json
var country_languages_default = {
  CN: ["zh-CN", "zh"],
  HK: ["zh-HK", "zh", "en-HK", "en"],
  TW: ["zh-TW", "zh"],
  SG: ["zh-SG", "en-SG", "ms-SG", "ta-SG", "zh", "en", "ms", "ta"],
  US: ["en-US", "en"],
  GB: ["en-GB", "en"],
  CA: ["en-CA", "fr-CA", "en", "fr"],
  AU: ["en-AU", "en"],
  IN: ["hi-IN", "en-IN", "hi", "en"],
  PK: ["ur-PK", "ur"],
  IR: ["fa-IR", "fa"],
  BR: ["pt-BR", "pt"],
  MX: ["es-MX", "es"],
  ES: ["es-ES", "es"],
  FR: ["fr-FR", "fr"],
  DE: ["de-DE", "de"],
  IT: ["it-IT", "it"],
  PL: ["pl-PL", "pl"],
  RU: ["ru-RU", "ru"],
  TR: ["tr-TR", "tr"],
  JP: ["ja-JP", "ja"],
  KR: ["ko-KR", "ko"],
  ID: ["id-ID", "id"],
  MY: ["ms-MY", "ms"],
  VN: ["vi-VN", "vi"],
  TH: ["th-TH", "th"],
  EG: ["ar-EG", "ar"],
  SA: ["ar-SA", "ar"],
  KE: ["sw-KE", "sw"],
  NL: ["nl-NL", "nl"],
  BE: ["nl-BE", "fr-BE", "de-BE", "nl", "fr", "de"],
  CH: ["de-CH", "fr-CH", "it-CH", "de", "fr", "it"],
  SE: ["sv-SE", "sv"],
  NO: ["no-NO", "no"],
  DK: ["da-DK", "da"],
  FI: ["fi-FI", "fi"],
  PT: ["pt-PT", "pt"],
  AR: ["es-AR", "es"],
  CL: ["es-CL", "es"],
  CO: ["es-CO", "es"],
  ZA: ["en-ZA", "af-ZA", "zu-ZA", "en", "af", "zu"],
  NZ: ["en-NZ", "en"],
  PH: ["fil-PH", "en-PH", "fil", "en"]
};

// src/background/ip-info.ts
var logger4 = logManager.createLogger("test");
var alarmName = "ip-auto-config";
var fetchIntervalMs = 1e3;
var lastAt = 0;
var reIpInfoAlarm = async (prev, next) => {
  if (prev && next) {
    const nfp = next.config?.fp;
    if (nfp?.navigator?.languages?.tag === alarmName || nfp?.other?.timezone?.tag === alarmName) {
      return;
    }
    const pinfo = prev.config?.action?.ipInfo;
    const ninfo = next.config?.action?.ipInfo;
    if (!pinfo && !ninfo) {
      return;
    }
    if (!pinfo || !ninfo || pinfo.enable !== ninfo.enable || pinfo.intervalMin !== ninfo.intervalMin || pinfo.enableTimezone !== ninfo.enableTimezone || pinfo.enableLanguages !== ninfo.enableLanguages) {
      if (ninfo && ninfo.enable) {
        const interval = ninfo.intervalMin || 1;
        const alarm = await chrome.alarms.get(alarmName);
        if (!alarm || alarm.periodInMinutes !== interval) {
          await chrome.alarms.create(alarmName, {
            delayInMinutes: interval,
            periodInMinutes: interval
          });
        }
      } else {
        await chrome.alarms.clear(alarmName);
      }
    }
  }
  reIpInfo();
};
var makeNavigatorConfig = (storage, languages) => {
  const fp = storage.config.fp;
  const action = storage.config.action.ipInfo;
  if (action.enable && action.enableLanguages && languages) {
    return {
      navigator: {
        languages: {
          type: 1 /* value */,
          value: languages,
          tag: alarmName
        }
      }
    };
  }
  if ((!action.enable || !action.enableLanguages) && fp.navigator.languages.type === 1 /* value */ && fp.navigator.languages.tag === alarmName) {
    return {
      navigator: {
        languages: {
          type: 0 /* default */
        }
      }
    };
  }
};
var makeTimezoneConfig = (storage, timezone, languages) => {
  const fp = storage.config.fp;
  const action = storage.config.action.ipInfo;
  if (action.enable && action.enableTimezone && timezone && languages) {
    return {
      other: {
        timezone: {
          type: 1 /* value */,
          value: {
            zone: timezone,
            locales: languages
          },
          tag: alarmName
        }
      }
    };
  }
  if ((!action.enable || !action.enableTimezone) && fp.other.timezone.type === 1 /* value */ && fp.other.timezone.tag === alarmName) {
    return {
      other: {
        timezone: {
          type: 0 /* default */
        }
      }
    };
  }
};
var reIpInfo = sharedAsync(async () => {
  const { storage } = await getLocalStorage();
  const ipInfoAction = storage.config.action.ipInfo;
  const ipInfoInput = storage.config.input.ipInfo;
  if (ipInfoAction.enable) {
    const now = Date.now();
    if (now - lastAt <= fetchIntervalMs) {
      return ipInfoInput;
    }
    lastAt = now;
    const ipData = await IpApi.getIp();
    let languages = void 0;
    if (ipData.countryCode) {
      languages = country_languages_default[ipData.countryCode];
    }
    let timezone = void 0;
    if (ipData.timezone) {
      timezone = ipData.timezone;
    }
    const ipInfo = {
      ip: ipData.query,
      countryCode: ipData.countryCode,
      timezone: ipData.timezone,
      languages,
      createdAt: Date.now()
    };
    console.log({
      ...makeNavigatorConfig(storage, languages),
      ...makeTimezoneConfig(storage, timezone, languages)
    });
    updateContext({
      config: {
        fp: {
          ...makeNavigatorConfig(storage, languages),
          ...makeTimezoneConfig(storage, timezone, languages)
        },
        input: {
          ipInfo
        }
      }
    });
    logger4.info("ReIpInfo Enable");
    return ipInfo;
  } else {
    const nextFp = {
      ...makeNavigatorConfig(storage),
      ...makeTimezoneConfig(storage)
    };
    if (ipInfoInput || Object.keys(nextFp).length > 0) {
      updateContext({
        config: {
          fp: nextFp,
          input: {
            ipInfo: null
          }
        }
      });
    }
    logger4.info("ReIpInfo Disable");
    return void 0;
  }
});

// src/background/storage.ts
var mContent;
var randNonce = () => Math.floor(Math.random() * 1e9);
var genDefaultLocalStorage = () => {
  const manifest = chrome.runtime.getManifest();
  const sGlobal = genRandomSeed();
  return {
    version: manifest.version,
    config: {
      enable: true,
      seed: {
        browser: genRandomSeed(),
        global: sGlobal
      },
      fp: {
        navigator: {
          clientHints: { type: 0 /* default */ },
          languages: { type: 0 /* default */ },
          hardwareConcurrency: { type: 0 /* default */ },
          deviceMemory: { type: 0 /* default */ }
        },
        screen: {
          size: { type: 0 /* default */ },
          depth: { type: 0 /* default */ }
        },
        normal: {
          gpuInfo: { type: 0 /* default */ }
        },
        other: {
          timezone: { type: 0 /* default */ },
          canvas: { type: 2 /* page */ },
          audio: { type: 0 /* default */ },
          webgl: { type: 2 /* page */ },
          webrtc: { type: 0 /* default */ },
          font: { type: 0 /* default */ },
          webgpu: { type: 0 /* default */ },
          domRect: { type: 0 /* default */ },
          serviceWorker: { type: 0 /* default */ }
        }
      },
      action: {
        fastInject: hasUserScripts() ? true : false,
        ipInfo: {
          enable: false,
          intervalMin: 1,
          enableTimezone: true,
          enableLanguages: true
        },
        fonts: {
          supported: [],
          allowlist: []
        }
      },
      input: {
        globalSeed: String(sGlobal)
      },
      subscribe: {
        url: "config.json"
      },
      prefs: {
        language: navigator.language,
        theme: "system",
        logLevel: "NONE"
      }
    },
    policies: {
      whitelist: [],
      blacklist: [],
      isBlacklistMode: false,
      sites: {}
    }
  };
};
function deepMerge(target, source) {
  if (typeof target !== "object" || target === null) return source;
  if (typeof source !== "object" || source === null) return target;
  if ("type" in source) {
    return source;
  }
  const result = Array.isArray(target) ? [...target] : { ...target };
  for (const key of Object.keys(source)) {
    const srcVal = source[key];
    const tgtVal = target[key];
    if (typeof srcVal === "object" && srcVal !== null && !Array.isArray(srcVal)) {
      if ("type" in srcVal) {
        result[key] = srcVal;
      } else {
        result[key] = deepMerge(tgtVal, srcVal);
      }
    } else {
      result[key] = srcVal;
    }
  }
  return result;
}
function sanitizeSites(sites) {
  const res = {};
  if (!sites || typeof sites !== "object") return res;
  for (const [domain, site] of Object.entries(sites)) {
    if (!domain || !site || typeof site !== "object") continue;
    if (site.fp != null && typeof site.fp !== "object") continue;
    res[domain] = { enable: site.enable !== false, fp: site.fp };
  }
  return res;
}
var initLocalStorage = sharedAsync(async () => {
  const _curr = await chrome.storage.local.get();
  let _default = genDefaultLocalStorage();
  const rem = Object.keys(_curr).filter((key) => !(key in _default));
  if (rem.length) {
    chrome.storage.local.remove(rem);
  }
  const _storage = {
    version: _default.version,
    config: deepMerge(_default.config, _curr.config),
    policies: {
      whitelist: domainMergeDedup(
        _curr.policies?.whitelist,
        _curr.whitelist,
        _default.policies.whitelist
      ),
      blacklist: domainMergeDedup(
        _curr.policies?.blacklist,
        _curr.blacklist,
        _default.policies.blacklist
      ),
      isBlacklistMode: _curr.policies?.isBlacklistMode ?? _default.policies.isBlacklistMode,
      sites: sanitizeSites(_curr.policies?.sites)
    }
  };
  _storage.config.seed.browser = genRandomSeed();
  logManager.setLevel(_storage.config.prefs.logLevel);
  mContent = {
    storage: _storage,
    nonce: randNonce()
  };
  chrome.storage.local.set(_storage).then(() => {
    reRegisterScript();
    reRequestHeader({});
    applySubscribeStorage();
  });
  onAfterInit(mContent);
  return mContent;
});
var applySubscribeStorage = async () => {
  const { storage } = await getLocalStorage();
  let url = storage.config.subscribe.url.trim();
  if (url === "") return true;
  if (!url.includes("://")) url = chrome.runtime.getURL(url);
  const data = await fetch(url).then((data2) => data2.json()).catch((e) => console.warn("Pull config failed: " + e));
  if (!data) return false;
  await importContext(data);
  return true;
};
var getLocalStorage = async () => {
  if (mContent !== void 0) {
    return mContent;
  } else {
    return await initLocalStorage();
  }
};
var saveContextToLocalStorage = debounce(() => {
  if (!mContent) return;
  chrome.storage.local.set(mContent.storage);
}, 500);
var updateContext = async (v) => {
  const ctx = await getLocalStorage();
  const storage = ctx.storage;
  const prev = { ...storage };
  await onBeforeUpdateContext(ctx, v);
  if (v.config) {
    storage.config = deepMerge(storage.config, v.config);
  }
  if (v.policies) {
    storage.policies = {
      ...storage.policies,
      ...v.policies,
      /* sites 整体替换: popup 发来的是完整 sites 状态(支持删除域名) */
      sites: v.policies.sites ?? storage.policies.sites
    };
  }
  onUpdateContext(ctx, prev, storage);
  return {
    prev,
    next: storage
  };
};
var importContext = async (data) => {
  const ctx = await getLocalStorage();
  const { storage } = ctx;
  let isUpdate = false;
  await onBeforeUpdateContext(ctx, data);
  const conf = {};
  if (data.config) {
    isUpdate = true;
    delete data.config.prefs;
    delete data.config.action?.fastInject;
    conf.config = data.config;
  }
  if (data.policies?.whitelist?.length !== 0 || data?.whitelist?.length !== 0) {
    isUpdate = true;
    conf.policies = {
      ...conf.policies,
      whitelist: domainMergeDedup(
        storage.policies.whitelist,
        data.policies?.whitelist,
        data.whitelist
      )
    };
  }
  if (data.policies?.blacklist?.length !== 0 || data?.blacklist?.length !== 0) {
    isUpdate = true;
    conf.policies = {
      ...conf.policies,
      blacklist: domainMergeDedup(
        storage.policies.blacklist,
        data.policies?.blacklist,
        data.blacklist
      )
    };
  }
  if (data.policies?.isBlacklistMode != null && storage.policies.isBlacklistMode !== data.policies.isBlacklistMode) {
    isUpdate = true;
    conf.policies = {
      ...conf.policies,
      isBlacklistMode: data.policies.isBlacklistMode
    };
  }
  if (data.policies?.sites && Object.keys(data.policies.sites).length > 0) {
    isUpdate = true;
    conf.policies = {
      ...conf.policies,
      sites: {
        ...storage.policies.sites,
        ...data.policies.sites
      }
    };
  }
  if (isUpdate) {
    const { prev, next } = await updateContext(conf);
    onUpdateContext(ctx, prev, next);
  }
  return storage;
};
var onAfterInit = async ({ storage }) => {
  const webrtcMode = storage.config.fp.other.webrtc;
  if (webrtcMode.type === 6 /* enabled */) {
    await setWebRTCPolicy({});
  }
};
var onBeforeUpdateContext = async ({ storage }, obj) => {
  const logLevel = obj.config?.prefs?.logLevel;
  if (logLevel && logLevel !== storage.config.prefs.logLevel) {
    logManager.setLevel(logLevel);
  }
  const webrtcNext = obj.config?.fp?.other?.webrtc;
  if (webrtcNext && webrtcNext.type !== storage.config.fp.other.webrtc.type) {
    const fallbackFn = () => {
      if (webrtcNext.type !== 0 /* default */) {
        webrtcNext.type = 7 /* disabled */;
      }
    };
    if (webrtcNext.type === 6 /* enabled */) {
      await setWebRTCPolicy({}).catch(fallbackFn);
    } else {
      await setWebRTCPolicy().catch(fallbackFn);
    }
  }
};
var onUpdateContext = (_, prev, next) => {
  saveContextToLocalStorage();
  reRegisterScript();
  reRequestHeader({});
  reIpInfoAlarm(prev, next);
};
export {
  applySubscribeStorage,
  genDefaultLocalStorage,
  getLocalStorage,
  importContext,
  initLocalStorage,
  saveContextToLocalStorage,
  updateContext
};
