import { getLocalStorage } from "./storage"
import { HookType } from '@/types/enum'
import { isDefaultMode } from "@/utils/storage"
import { logManager } from '@/utils/log';
import { getBrowserInfo } from "@/utils/browser";
import { getSiteDomains, isSiteRuleEffective, mergeSiteConfig } from "@/utils/site-config";

const logger = logManager.createLogger(__LOG_PREFIX_FILE_PATH__);

type RuleHeader = chrome.declarativeNetRequest.ModifyHeaderInfo
type UpdateRule = chrome.declarativeNetRequest.Rule

const UA_NET_RULE_ID = 1
const UA_NAV_RULE_ID = 2
const SITE_RULE_ID_BASE = 100

const NAV_RESOURCE_TYPES = ["main_frame", "sub_frame"] as chrome.declarativeNetRequest.ResourceType[]

const UA_HEADERS = [
  "User-Agent", "Sec-Ch-Ua-Arch", "Sec-Ch-Ua-Bitness", "Sec-Ch-Ua-Platform",
  "Sec-Ch-Ua-Platform-Version", "Sec-Ch-Ua-Mobile", "Sec-Ch-Ua-Model",
  "Sec-Ch-Ua-Form-Factors", "Sec-Ch-Ua-Full-Version", "Sec-Ch-Ua", "Sec-Ch-Ua-Full-Version-List",
  "Sec-Ch-Ua-WoW64",
]

// 高熵 UA Client Hints 仅在服务器发送 Accept-CH 后才应下发; 直接 set 到所有请求既不符合协议又容易泄漏/冲突
const HIGH_ENTROPY_CH_HEADERS = [
  "Sec-Ch-Ua-Arch", "Sec-Ch-Ua-Bitness", "Sec-Ch-Ua-Platform-Version", "Sec-Ch-Ua-Model",
  "Sec-Ch-Ua-Form-Factors", "Sec-Ch-Ua-Full-Version", "Sec-Ch-Ua-Full-Version-List", "Sec-Ch-Ua-WoW64",
]
const LANG_HEADERS = ["Accept-Language"]  // 域名级规则 id 从此开始

const MEMORY = {
  browser: getBrowserInfo(),
}

const isHookNetRequest = (config: LocalStorageConfig) => {
  const fp = config.fp
  return !isDefaultMode([
    fp.navigator.clientHints,
    fp.navigator.languages,
  ])
}

const genUaRules = (config: LocalStorageConfig): readonly RuleHeader[] => {
  const uaMode = config.fp.navigator.clientHints
  if (uaMode.type !== HookType.value) return [];

  const { ua, uaData } = uaMode.value || {} as any;
  if (ua == null && uaData == null) return [];

  const fullVersionList: { brand: string; version: string }[] = uaData?.versions ?? [];
  const brands = fullVersionList.map(v => ({
    brand: v.brand,
    version: v.version?.split('.')[0] ?? ''
  }))

  const res: RuleHeader[] = [];
  if (ua?.userAgent != null) {
    res.push({ header: "User-Agent", operation: "set" as chrome.declarativeNetRequest.HeaderOperation, value: ua.userAgent });
  }
  if (uaData != null) {
    res.push(
      { header: "Sec-Ch-Ua-Platform", operation: "set" as chrome.declarativeNetRequest.HeaderOperation, value: `"${uaData.platform ?? ''}"` },
      { header: "Sec-Ch-Ua-Mobile", operation: "set" as chrome.declarativeNetRequest.HeaderOperation, value: uaData.mobile ? "?1" : "?0" },
    );
  }
  if (brands.length > 0) {
    res.push({
      header: "Sec-Ch-Ua",
      operation: "set" as chrome.declarativeNetRequest.HeaderOperation,
      value: brands.map((brand) => `"${brand.brand}";v="${brand.version}"`).join(", "),
    });
  }
  // 高熵头统一 remove, 不主动塞入所有请求
  res.push(...removeHeaders(HIGH_ENTROPY_CH_HEADERS));

  logger.debug('genUaRules:', res)

  return res;
}

const genLanguageRules = (config: LocalStorageConfig): readonly RuleHeader[] => {
  const langsMode = config.fp.navigator.languages

  if (langsMode.type !== HookType.value) return [];

  const res: RuleHeader[] = []
  const langs = langsMode.value;

  if (langs?.length) {
    const [first, ...rest] = langs
    let qFactor = 1
    for (let i = 0; i < rest.length && qFactor > 0.1; i++) {
      qFactor -= 0.1
      rest[i] = `${rest[i]};q=${qFactor.toFixed(1)}`
    }
    res.push({
      header: "Accept-Language",
      operation: "set" as any,
      value: [first, ...rest].join(","),
    })
  }

  logger.debug('genLanguageRules:', res)

  return res;
}

/** config 的请求头规则(UA + 语言) */
const genHeaderRules = (config: LocalStorageConfig): readonly RuleHeader[] => {
  const uaRules = MEMORY.browser.name === 'firefox' ? [] : genUaRules(config)
  return [...uaRules, ...genLanguageRules(config)]
}

/** 域名覆盖配置是否包含请求头相关项(UA/语言); follow(跟随全局)视为未覆盖 */
const isSiteHookNetRequest = (siteFp: NonNullable<SiteConfig['fp']>) => {
  return [siteFp.navigator?.clientHints, siteFp.navigator?.languages]
    .some(m => m != null && (m.type as number) !== HookType.follow)
}

/** 为 default(强制系统值) 生成 remove 规则, 覆盖全局可能存在的自定义 set 规则, 防止泄漏或串用 */
const removeHeaders = (names: string[]): RuleHeader[] =>
  names.map(header => ({ header, operation: "remove" as chrome.declarativeNetRequest.HeaderOperation }))

/**
 * 删除请求头规则
 */
const removeRules = async (ruleIds: number[]) => {
  return await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: ruleIds,
  }).catch(() => { })
}

/**
 * 刷新请求头
 */
export const reRequestHeader = async ({
  exclude,
  include,
  remove,
}: {
  exclude?: number
  include?: number
  remove?: number
}) => {
  const { storage } = await getLocalStorage()
  const { policies, config } = storage

  const resourceTypes = Object.values(chrome.declarativeNetRequest.ResourceType)

  /* 现存域名级规则(用于清理陈旧规则) */
  const srs = await chrome.declarativeNetRequest.getSessionRules().catch(() => [] as chrome.declarativeNetRequest.Rule[])
  const prevSiteIds = srs.map(r => r.id).filter(id => id >= SITE_RULE_ID_BASE)

  /* 全局是否 hook 请求头 */
  const globalHook = config.enable && isHookNetRequest(config)

  /* 有请求头级覆盖的规则(每条规则可绑定多个域名, 覆盖了 UA/语言且规则启用) */
  const siteEntries = config.enable
    ? Object.entries(policies.sites ?? {}).filter(([key, site]) =>
      site?.fp && isSiteRuleEffective(policies, key) && isSiteHookNetRequest(site.fp))
    : []

  const globalHeaders = globalHook ? genHeaderRules(config) : []
  const hasGlobal = globalHook && globalHeaders.length > 0

  /* 没有任何规则需要时, 清空全部 */
  if (!hasGlobal && siteEntries.length === 0) {
    return await removeRules([UA_NET_RULE_ID, UA_NAV_RULE_ID, ...prevSiteIds])
  }

  /* Tab 条件集合 */
  const prevGlobal = srs.find(r => r.id === UA_NET_RULE_ID)
  const includeSet = new Set(prevGlobal?.condition?.tabIds)
  const excludeSet = new Set(prevGlobal?.condition?.excludedTabIds)

  if (remove != null) {
    includeSet.delete(remove)
    excludeSet.delete(remove)
  }
  if (include != null) {
    includeSet.add(include)
    excludeSet.delete(include)
  }
  if (exclude != null) {
    excludeSet.add(exclude)
    includeSet.delete(exclude)
  }

  const tabIds = includeSet.size > 0 ? [...includeSet] : undefined
  const excludedTabIds = excludeSet.size > 0 ? [...excludeSet] : undefined

  /* ---- 全局规则: 子资源按发起方(initiatorDomains)匹配, 导航按目标域(requestDomains)匹配 ---- */
  const globalRules: UpdateRule[] = []
  const globalAction = {
    type: 'modifyHeaders' as any,
    requestHeaders: globalHeaders as any,
  }
  if (hasGlobal) {
    if (policies.isBlacklistMode) {
      /* 黑名单/仅注入模式 */
      if (policies.blacklist.length > 0) {
        globalRules.push({
          id: UA_NET_RULE_ID,
          condition: {
            excludedResourceTypes: NAV_RESOURCE_TYPES,
            initiatorDomains: [...policies.blacklist],
          },
          action: globalAction,
        }, {
          id: UA_NAV_RULE_ID,
          condition: {
            resourceTypes: NAV_RESOURCE_TYPES,
            requestDomains: [...policies.blacklist],
          },
          action: globalAction,
        })
      } else if (tabIds != null) {
        globalRules.push({
          id: UA_NET_RULE_ID,
          condition: {
            excludedResourceTypes: NAV_RESOURCE_TYPES,
            tabIds,
          },
          action: globalAction,
        })
      }
    } else {
      /* 白名单/仅排除模式: 排除名单和覆盖域名 */
      const excludedInitiatorDomains = [
        ...policies.whitelist,
        ...siteEntries.flatMap(([key, site]) => getSiteDomains(site, key)),
      ]
      globalRules.push({
        id: UA_NET_RULE_ID,
        condition: {
          excludedResourceTypes: NAV_RESOURCE_TYPES,
          excludedInitiatorDomains,
          excludedTabIds,
        },
        action: globalAction,
      }, {
        id: UA_NAV_RULE_ID,
        condition: {
          resourceTypes: NAV_RESOURCE_TYPES,
          excludedRequestDomains: excludedInitiatorDomains,
        },
        action: globalAction,
      })
    }
  }

  /* ---- 域名级规则: 每域名按子资源/导航各一条, 优先级高于全局 ---- */
  const siteRules: UpdateRule[] = []
  let nextSiteId = SITE_RULE_ID_BASE
  for (const [key, site] of siteEntries) {
    const domains = getSiteDomains(site, key);
    const siteConfig = mergeSiteConfig(config, site.fp)
    const mergedHeaders = genHeaderRules(siteConfig)
    const siteCh = site.fp?.navigator?.clientHints
    const siteLang = site.fp?.navigator?.languages
    // 显式设为 default(系统值) 且合并后不再产出对应头时, 需要 remove 全局 set 规则
    const extraRemove: RuleHeader[] = [
      ...(siteCh?.type === HookType.default && !mergedHeaders.some(h => h.header === "User-Agent") ? removeHeaders(UA_HEADERS) : []),
      ...(siteLang?.type === HookType.default && !mergedHeaders.some(h => h.header === "Accept-Language") ? removeHeaders(LANG_HEADERS) : []),
    ]
    const headers = [...mergedHeaders, ...extraRemove]
    if (headers.length === 0) continue;
    const action = {
      type: 'modifyHeaders' as any,
      requestHeaders: headers as any,
    }
    siteRules.push({
      id: nextSiteId++,
      priority: 2,
      condition: {
        excludedResourceTypes: NAV_RESOURCE_TYPES,
        initiatorDomains: domains,
        excludedTabIds,
      },
      action,
    }, {
      id: nextSiteId++,
      priority: 2,
      condition: {
        resourceTypes: NAV_RESOURCE_TYPES,
        requestDomains: domains,
      },
      action,
    })
  }

  logger.debug('reRequestHeader', 'globalRules:', globalRules, '\nsiteRules:', siteRules)

  /* 更新 SessionRules */
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [
      UA_NET_RULE_ID,
      UA_NAV_RULE_ID,
      ...prevSiteIds,
    ],
    addRules: [...globalRules, ...siteRules],
  }).catch(e => {
    logger.error('reRequestHeader updateSessionRules error:', e)
  })
}
