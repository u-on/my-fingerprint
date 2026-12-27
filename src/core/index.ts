import { FingerprintContext, WIN_KEY } from "./core";
import { genRandomSeed, existParentDomain } from "@/utils/base";
import { getBrowser } from "@/utils/equipment";
import { sendToWindow } from "@/utils/message";
import { logManager } from '@/utils/log';

const logger = logManager.createLogger(__LOG_PREFIX_FILE_PATH__);

/**
 * 查找 host 命中的规则域名: 精确匹配或最近的父域(最长后缀优先)
 */
const matchSiteDomain = (sites: Record<string, any>, host: string): string | undefined => {
  if (!sites || !host) return undefined;
  if (sites[host]) return host;
  /* 找最长匹配的父域 */
  let best: string | undefined;
  for (const domain of Object.keys(sites)) {
    if (!domain) continue;
    if (('.' + host).endsWith('.' + domain)) {
      if (!best || domain.length > best.length) best = domain;
    }
  }
  return best;
}

/**
 * 应用域名级配置覆盖: 匹配规则域名(自身或父域), fp 合并到全局 config.fp 的副本
 * 与 background/storage.ts 的 deepMerge 同规则: HookMode 对象(含 type 字段)整体替换
 */
const applySiteConfig = (storage: LocalStorage, host: string): LocalStorageConfig => {
  const matched = matchSiteDomain(storage.policies?.sites, host);
  const siteFp = matched ? storage.policies?.sites?.[matched]?.fp : undefined;
  if (!siteFp) return storage.config;
  try {
    return {
      ...storage.config,
      fp: mergeFp(storage.config.fp, siteFp),
    };
  } catch (e) {
    logger.warn('applySiteConfig failed:', e);
    return storage.config;
  }
}

/** HookMode 对象含 type 字段时整体替换; follow(跟随全局) 跳过 */
const mergeFp = (target: any, source: any): any => {
  if (typeof source !== 'object' || source === null) return target;
  if (typeof target !== 'object' || target === null) return target;
  const result = { ...target };
  for (const key of Object.keys(source)) {
    const sv = source[key];
    if (typeof sv !== 'object' || sv === null) continue;
    if ('type' in sv) {
      if (sv.type === 8 /* HookType.follow */) continue;
      result[key] = sv;
    } else {
      result[key] = mergeFp(target[key], sv);
    }
  }
  return result;
}

// @ts-ignore
const args = _args;

// ------------
// script entry
// ------------
(() => {
  const storage: LocalStorage | undefined = args.storage;

  let logLevel = storage?.config?.prefs?.logLevel as LogLevelString | undefined;

  if (!logLevel) {
    logger.warn("get logLevel from storage failed");
    logLevel = "INFO";
  }
  logManager.setLevel(logLevel);

  logger.debug("coreInject args", args);

  if (typeof window !== "undefined") {
    // @ts-ignore
    if (!args.fun && typeof coreInject === 'function') args.fun = coreInject;
    if (!window || !storage) return;

    const hook = (win: Window & typeof globalThis, data: WindowStorage | undefined) => {
      if (!data) return;

      const ps = storage.policies;

      /* 规则域名匹配: 自身或父域(含子域名) */
      const matchHost = (host: string) => matchSiteDomain(ps.sites ?? {}, host)

      /* 自定义规则是否对该 host 生效:
         注入网站列表模式(黑名单): 一直生效
         排除网站列表模式(白名单): 不在排除列表才生效 */
      const isSiteOverride = (host: string) => {
        const matched = matchHost(host);
        const site = matched ? ps.sites?.[matched] : undefined;
        if (!site?.fp || site.enable === false) return false;
        if (ps.isBlacklistMode) return true;
        return !existParentDomain(ps.whitelist, host);
      }

      const run = (host: string) => {
        try {
          FingerprintContext.hookWindow(win, {
            info: data,
            conf: isSiteOverride(host) ? applySiteConfig(storage, host) : storage.config,
            args,
          });
        } catch (_) { }
      }

      if (ps.isBlacklistMode) {
        /* 黑名单(注入列表)模式: 名单内正常注入; 名单外若有生效的自定义规则也注入 */
        if (existParentDomain(ps.blacklist, data.host)) {
          if (win.location.hostname !== data.host && !existParentDomain(ps.blacklist, win.location.hostname)) {
            /* iframe 域名不在黑名单: 只有自定义规则生效时才注入 */
            if (!isSiteOverride(win.location.hostname)) return;
            run(win.location.hostname)
            return;
          }
          run(matchHost(win.location.hostname) ? win.location.hostname : data.host)
        } else if (isSiteOverride(data.host)) {
          run(data.host)
        }
      } else {
        /* 白名单(排除列表)模式: 名单内不注入(但生效的自定义规则覆盖此行为); 名单外注入 */
        if (existParentDomain(ps.whitelist, data.host)) {
          if (isSiteOverride(data.host)) {
            run(data.host)
          }
          return;
        }
        if (win.location.hostname !== data.host && existParentDomain(ps.whitelist, win.location.hostname)) {
          if (!isSiteOverride(win.location.hostname)) return;
          run(win.location.hostname)
          return;
        }
        run(matchHost(win.location.hostname) ? win.location.hostname : data.host)
      }
    }

    if (window.top === window) {
      // A repeated injection must not replace the existing state or reinstall hooks.
      const existing = (window as any)[WIN_KEY] as WindowStorage | undefined;
      if (existing?.hooked) return;

      const data: WindowStorage = {
        url: location.href,
        host: location.hostname,
        seed: genRandomSeed(),
        hooked: false,
        browser: getBrowser(navigator.userAgent),
      }
      // @ts-ignore
      window[WIN_KEY] = data;
      window.addEventListener('message', ((ev) => {
        const msg = ev?.data?.__myfp__;
        if (!msg || !ev.source) return;
        if (msg.type === 'core.get-info') {
          sendToWindow(ev.source, {
            type: 'core.run',
            data,
          }, ev.origin)
        }
      }) as WindowMessage.Listener)
      hook(window, data)
      return;
    }

    try {
      /* 同源 */
      const top: any = window.top ?? window
      const data = top[WIN_KEY]
      hook(window, data)
    } catch (_) {
      /* 跨源 */
      window.addEventListener('message', ((ev) => {
        const msg = ev?.data?.__myfp__;
        if (msg?.type === 'core.run') {
          hook(window, msg.data)
        }
      }) as WindowMessage.Listener)
      sendToWindow(window.top ?? window, { type: 'core.get-info' })
    }
  }
  else if (typeof self !== "undefined") {
    const options = args.options;
    if (options) {
      FingerprintContext.hookWorker(self, options)
    }
  }
})()