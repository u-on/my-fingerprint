import { HookType } from '@/types/enum'
import { existParentDomain } from '@/utils/base'

const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** 是否为安全的规则域名键(非空且非原型链保留键) */
export const isValidRuleDomain = (domain: string): boolean => {
  return typeof domain === 'string' && domain.length > 0 && !RESERVED_KEYS.has(domain)
}

/**
 * 查找 host 命中的规则域名: 精确匹配或最近的父域(最长后缀优先)
 */
export const matchSiteDomain = (sites: Record<string, SiteConfig> | undefined, host: string): string | undefined => {
  if (!sites || !host) return undefined;
  if (Object.prototype.hasOwnProperty.call(sites, host) && sites[host]) return host;
  let best: string | undefined;
  for (const domain of Object.keys(sites)) {
    if (!isValidRuleDomain(domain)) continue;
    if (('.' + host).endsWith('.' + domain)) {
      if (!best || domain.length > best.length) best = domain;
    }
  }
  return best;
}

/** HookMode 对象含 type 字段时整体替换; follow(跟随全局) 跳过 */
export const mergeSiteFp = (target: any, source: any): any => {
  if (typeof source !== 'object' || source === null) return target;
  if (typeof target !== 'object' || target === null) return target;
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (RESERVED_KEYS.has(key)) continue;
    const sv = source[key];
    if (typeof sv !== 'object' || sv === null) continue;
    if ('type' in sv) {
      if (sv.type === HookType.follow) continue;
      result[key] = sv;
    } else {
      result[key] = mergeSiteFp(
        typeof target[key] === 'object' && target[key] !== null ? target[key] : {},
        sv,
      );
    }
  }
  return result;
}

/**
 * 递归剔除 follow(跟随全局) 项与空对象, 只保留有效覆盖
 * default(系统值) 是显式覆盖, 保留
 */
export const stripSiteFollow = (fp: any): any => {
  const res: any = {}
  if (!fp || typeof fp !== 'object') return res;
  for (const key of Object.keys(fp)) {
    if (RESERVED_KEYS.has(key)) continue;
    const v = fp[key];
    if (!v || typeof v !== 'object') continue;
    if ('type' in v) {
      if (v.type !== HookType.follow) res[key] = v;
    } else {
      const sub = stripSiteFollow(v);
      if (Object.keys(sub).length > 0) res[key] = sub;
    }
  }
  return res;
}

/**
 * 自定义规则是否对目标 host 生效:
 * - 需存在已启用的非空 fp 覆盖
 * - 黑名单模式: 一直生效
 * - 白名单模式: 目标 host 自身不在排除列表(或其子域规则不被排除)才生效
 */
export const isSiteOverride = (policies: LocalStoragePolicies, host: string): boolean => {
  const matched = matchSiteDomain(policies?.sites, host);
  const site = matched ? policies.sites[matched] : undefined;
  if (!site?.fp || site.enable === false || Object.keys(stripSiteFollow(site.fp)).length === 0) return false;
  if (policies.isBlacklistMode) return true;
  return !existParentDomain(policies.whitelist, host);
}

/** 该 frame 自身 host 是否应注入 hook(名单模式 + 自定义规则, 不借顶层域名规则) */
export const shouldHookHost = (policies: LocalStoragePolicies, host: string): boolean => {
  if (!host) return false;
  if (isSiteOverride(policies, host)) return true;
  if (policies.isBlacklistMode) return existParentDomain(policies.blacklist, host);
  return !existParentDomain(policies.whitelist, host);
}

/** 清理域名级配置: 移除非法域名、非对象 fp 与原型键 */
export const sanitizeSites = (sites: Record<string, DeepPartial<SiteConfig> | undefined> | undefined): Record<string, SiteConfig> => {
  const res: Record<string, SiteConfig> = {}
  if (!sites || typeof sites !== 'object') return res;
  for (const [domain, site] of Object.entries(sites)) {
    if (!isValidRuleDomain(domain) || !site || typeof site !== 'object') continue;
    if (site.fp != null && (typeof site.fp !== 'object' || Array.isArray(site.fp))) continue;
    res[domain] = { enable: site.enable !== false, fp: site.fp ? stripSiteFollow(site.fp) : undefined };
  }
  return res;
}

/**
 * 合并全局与站点指纹配置(返回完整 LocalStorageConfig 副本)
 */
export const mergeSiteConfig = (config: LocalStorageConfig, siteFp?: DeepPartial<HookFingerprint>): LocalStorageConfig => {
  if (!siteFp) return config;
  return { ...config, fp: mergeSiteFp(config.fp, siteFp) };
}
