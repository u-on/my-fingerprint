import { useEffect, useState } from "react"
import { Button, Modal } from "antd"
import { SettingOutlined } from '@ant-design/icons'
import { useTranslation } from "react-i18next"
import { useStorageStore } from "../stores/storage"
import { useShallow } from "zustand/shallow"
import SiteFpConfigGroup from "./site-fp"
import { genDefaultFp } from "./site-fp-default"
import { stripSiteFollow } from "@/utils/site-config"

export type SiteConfigModalProps = {
  domain?: string
  open: boolean
  onClose: () => void
}

/**
 * 域名级覆盖配置弹窗(受控)
 * draft 为完整 HookFingerprint(未覆盖项为 default), 保存时剔除 default 项
 */
export const SiteConfigModal = ({ domain, open, onClose }: SiteConfigModalProps) => {
  const [t] = useTranslation()

  const { policies, savePolicies } = useStorageStore(useShallow((s) => ({
    policies: s.policies,
    savePolicies: s.savePolicies,
  })))

  const savedFp = domain ? policies?.sites?.[domain]?.fp : undefined

  const [draft, setDraft] = useState<HookFingerprint | undefined>()

  /* 打开时初始化 draft */
  useEffect(() => {
    if (open && domain) {
      setDraft(genDefaultFp(structuredClone(savedFp ?? {}) as any))
    } else if (!open) {
      setDraft(undefined)
    }
  }, [open, domain])

  const onSave = () => {
    if (!policies || !domain || !draft) return;
    const cleaned = stripSiteFollow(draft)
    const hasFp = Object.keys(cleaned).length > 0
    const prev = policies.sites?.[domain]
    /* 新规则若未做任何覆盖则不落库; 已有规则保留占位与 enable 开关 */
    if (prev || hasFp) {
      const next = { ...(policies.sites ?? {}), [domain]: { enable: prev?.enable !== false, fp: hasFp ? cleaned : undefined } }
      policies.sites = next
      savePolicies()
    }
    onClose()
  }

  return <Modal
    title={<span className="font-mono">{domain}</span>}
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
