import { getLocalStorage } from "./storage"
import { HookType } from '@/types/enum'
import { isDefaultMode } from "@/utils/storage"
import { logManager } from '@/utils/log';
import { getBrowserInfo } from "@/utils/browser";
import { isSiteOverride, mergeSiteConfig } from "@/utils/site-config";

const logger = logManager.createLogger(__LOG_PREFIX_FILE_PATH__);

type RuleHeader = chrome.declarativeNetRequest.ModifyHeaderInfo
type UpdateRule = chrome.declarativeNetRequest.Rule

const UA_NET_RULE_ID = 1
const SITE_RULE_ID_BASE = 100

const UA_HEADERS = [
  "User-Agent", "Sec-Ch-Ua-Arch", "Sec-Ch-Ua-Bitness", "Sec-Ch-Ua-Platform",
  "Sec-Ch-Ua-Platform-Version", "Sec-Ch-Ua-Mobile", "Sec-Ch-Ua-Model",
  "Sec-Ch-Ua-Form-Factors", "Sec-Ch-Ua-Full-Version", "Sec-Ch-Ua", "Sec-Ch-Ua-Full-Version-List",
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

  const { ua, uaData } = uaMode.value;
  if (ua == null && uaData == null) return [];

  const fullVersionList = uaData.versions;
  const brands = fullVersionList?.map(v => ({
    ...v,
    version: v.version?.split('.')[0] ?? ''
  }))

  const makeRule = (header: string, value: string) => {
    return value == null ? undefined : {
      header,
      operation: "set",
      value,
    }
  }

  const res = [
    makeRule("User-Agent", ua.userAgent),
    makeRule("Sec-Ch-Ua-Arch", `"${uaData.arch}"`),
    makeRule("Sec-Ch-Ua-Bitness", `"${uaData.bitness}"`),
    makeRule("Sec-Ch-Ua-Platform", `"${uaData.platform}"`),
    makeRule("Sec-Ch-Ua-Platform-Version", `"${uaData.platformVersion}"`),
    makeRule("Sec-Ch-Ua-Mobile", uaData.mobile ? "?1" : "?0"),
    makeRule("Sec-Ch-Ua-Model", `"${uaData.model}"`),
    makeRule("Sec-Ch-Ua-Form-Factors", uaData.formFactors.map(v => `"${v}"`).join(", ")),
    makeRule("Sec-Ch-Ua-Full-Version", `"${uaData.uaFullVersion}"`),
    makeRule("Sec-Ch-Ua", brands.map((brand) => `"${brand.brand}";v="${brand.version}"`).join(", ")),
    makeRule("Sec-Ch-Ua-Full-Version-List", fullVersionList.map((brand) => `"${brand.brand}";v="${brand.version}"`).join(", ")),
  ].filter(Boolean) as RuleHeader[]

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

  /* 有请求头级覆盖的域名(覆盖了 UA/语言且自定义规则生效) */
  const siteEntries = config.enable
    ? Object.entries(policies.sites ?? {}).filter(([domain, site]) =>
      site?.fp && site.enable !== false && isSiteHookNetRequest(site.fp) && isSiteOverride(policies, domain))
    : []

  const globalHeaders = globalHook ? genHeaderRules(config) : []
  const hasGlobal = globalHook && globalHeaders.length > 0

  /* 没有任何规则需要时, 清空全部 */
  if (!hasGlobal && siteEntries.length === 0) {
    return await removeRules([UA_NET_RULE_ID, ...prevSiteIds])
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

  /* ---- 全局规则 ---- */
  let globalRule: UpdateRule | undefined
  if (hasGlobal) {
    if (policies.isBlacklistMode) {
      /* 黑名单模式 */
      if (policies.blacklist.length > 0 || tabIds != null) {
        globalRule = {
          id: UA_NET_RULE_ID,
          condition: {
            resourceTypes,
            initiatorDomains: policies.blacklist.length > 0 ? [...policies.blacklist] : undefined,
            tabIds,
          },
          action: {
            type: 'modifyHeaders' as any,
            requestHeaders: globalHeaders as any,
          },
        }
      }
    } else {
      /* 白名单模式: 排除名单和覆盖域名 */
      globalRule = {
        id: UA_NET_RULE_ID,
        condition: {
          resourceTypes,
          excludedInitiatorDomains: [
            ...policies.whitelist,
            ...siteEntries.map(([domain]) => domain),
          ],
          excludedTabIds,
        },
        action: {
          type: 'modifyHeaders' as any,
          requestHeaders: globalHeaders as any,
        },
      }
    }
  }

  /* ---- 域名级规则: 每域名一条, 优先级高于全局 ---- */
  const siteRules: UpdateRule[] = siteEntries.flatMap(([domain, site], i) => {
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
    if (headers.length === 0) return [];
    return [{
      id: SITE_RULE_ID_BASE + i,
      priority: 2,
      condition: {
        resourceTypes,
        initiatorDomains: [domain],
        excludedTabIds,
      },
      action: {
        type: 'modifyHeaders' as any,
        requestHeaders: headers as any,
      },
    }]
  })

  logger.debug('reRequestHeader', 'globalRule:', globalRule, '\nsiteRules:', siteRules)

  /* 更新 SessionRules */
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [
      UA_NET_RULE_ID,
      ...prevSiteIds,
    ],
    addRules: globalRule ? [globalRule, ...siteRules] : siteRules,
  }).catch(e => {
    logger.error('reRequestHeader updateSessionRules error:', e)
  })
}
