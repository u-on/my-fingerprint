import { useEffect, useState } from "react"
import { Button, Modal } from "antd"
import { SettingOutlined } from '@ant-design/icons'
import { useTranslation } from "react-i18next"
import { useStorageStore } from "../stores/storage"
import { useShallow } from "zustand/shallow"
import SiteFpConfigGroup from "./site-fp"
import { genDefaultFp } from "./site-fp-default"
import { getSiteDomains, stripSiteFollow } from "@/utils/site-config"

export type SiteConfigModalProps = {
  domain?: string        // 展示/查找域名(未传 ruleKey 时的兼容入口)
  ruleKey?: string       // sites 中的规则 key(编辑已有规则时传)
  domains?: string[]     // 保存时绑定的域名列表(一条规则可含多个域名, 默认取 ruleKey/domain)
  open: boolean
  onClose: () => void
}

/**
 * 域名级覆盖配置弹窗(受控)
 * draft 为完整 HookFingerprint(未覆盖项为 default), 保存时剔除 follow 项
 * 一条规则可绑定 domains 多个域名, key 取 domains[0]
 */
export const SiteConfigModal = ({ domain, ruleKey, domains, open, onClose }: SiteConfigModalProps) => {
  const [t] = useTranslation()

  const { policies, savePolicies } = useStorageStore(useShallow((s) => ({
    policies: s.policies,
    savePolicies: s.savePolicies,
  })))

  const matchedKey = !ruleKey && domain
    ? Object.keys(policies?.sites ?? {}).find(k => getSiteDomains(policies!.sites[k], k).includes(domain))
    : undefined
  const activeKey = ruleKey && policies?.sites?.[ruleKey] ? ruleKey : matchedKey
  const savedFp = activeKey ? policies?.sites?.[activeKey]?.fp : (domain ? policies?.sites?.[domain]?.fp : undefined)
  const targetDomains = domains?.length
    ? domains
    : activeKey
      ? getSiteDomains(policies?.sites?.[activeKey], activeKey)
      : (domain ? [domain] : [])

  const [draft, setDraft] = useState<HookFingerprint | undefined>()

  /* 打开时初始化 draft */
  useEffect(() => {
    if (open && targetDomains.length > 0) {
      setDraft(genDefaultFp(structuredClone(savedFp ?? {}) as any))
    } else if (!open) {
      setDraft(undefined)
    }
  }, [open, ruleKey, domain])

  const onSave = () => {
    if (!policies || targetDomains.length === 0 || !draft) return;
    const cleaned = stripSiteFollow(draft)
    const hasFp = Object.keys(cleaned).length > 0
    const nextKey = targetDomains[0]
    /* 换 key 时目标 key 不能已被其他规则占用 */
    if (nextKey !== activeKey && policies.sites?.[nextKey]) return;
    const prev = activeKey ? policies.sites?.[activeKey] : undefined
    /* 新规则若未做任何覆盖则不落库; 已有规则保留占位与 enable 开关 */
    if (prev || hasFp) {
      const next = { ...(policies.sites ?? {}) }
      if (activeKey && activeKey !== nextKey) delete next[activeKey]
      next[nextKey] = {
        enable: prev?.enable !== false,
        domains: targetDomains.length > 1 ? targetDomains : undefined,
        fp: hasFp ? cleaned : undefined,
      }
      policies.sites = next
      savePolicies()
    }
    onClose()
  }

  return <Modal
    title={<span className="font-mono break-all">{targetDomains.join(', ')}</span>}
    open={open}
    width={360}
    okText={t('g.save')}
    cancelText={t('g.cancel')}
    onOk={onSave}
    onCancel={onClose}
    destroyOnHidden
    styles={{ body: { maxHeight: 420, overflowY: 'auto' } }}>
    <p className="mb-2 text-xs text-[--ant-color-text-tertiary]">{t('label.site-config.desc')}</p>
    {open && draft && (
      <SiteFpConfigGroup fp={draft} />
    )}
  </Modal>
}

/**
 * 域名行内的规则入口按钮(网站策略页): 有规则时高亮
 */
export const SiteConfigEntry = ({ domain }: { domain: string }) => {
  const [t] = useTranslation()
  const [open, setOpen] = useState(false)

  const savedFp = useStorageStore(useShallow((s) => s.policies?.sites?.[domain]?.fp))

  return <>
    <Button
      type='text'
      size='small'
      title={t('label.site-config.title')}
      icon={<SettingOutlined className={savedFp ? 'text-[--ant-color-primary]' : undefined} />}
      onClick={(e) => {
        e.stopPropagation()
        setOpen(true)
      }} />
    <SiteConfigModal domain={domain} open={open} onClose={() => setOpen(false)} />
  </>
}

export default SiteConfigModal
