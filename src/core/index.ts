import { FingerprintContext, WIN_KEY } from "./core";
import { genRandomSeed } from "@/utils/base";
import { isSiteOverride, matchSiteDomain, mergeSiteConfig, shouldHookHost } from "@/utils/site-config";
import { getBrowser } from "@/utils/equipment";
import { sendToWindow } from "@/utils/message";
import { logManager } from '@/utils/log';

const logger = logManager.createLogger(__LOG_PREFIX_FILE_PATH__);

const applySiteConfig = (storage: LocalStorage, host: string): LocalStorageConfig => {
  try {
    const matched = matchSiteDomain(storage.policies?.sites, host);
    const siteFp = matched ? storage.policies?.sites?.[matched]?.fp : undefined;
    return mergeSiteConfig(storage.config, siteFp);
  } catch (e) {
    logger.warn('applySiteConfig failed:', e);
    return storage.config;
  }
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
      const host = win.location.hostname;
      if (!host || !shouldHookHost(ps, host)) return;

      try {
        /* 每个 frame 使用自身 hostname 匹配规则与 domain 随机种子, 顶层 data 提供共享 seed/browser */
        FingerprintContext.hookWindow(win, {
          info: { ...data, host },
          conf: isSiteOverride(ps, host) ? applySiteConfig(storage, host) : storage.config,
          args,
        });
      } catch (_) { }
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