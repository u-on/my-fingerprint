import { useEffect, useState } from "react"
import { Button, Modal } from "antd"
import { SettingOutlined } from '@ant-design/icons'
import { useTranslation } from "react-i18next"
import { HookType } from '@/types/enum'
import { useStorageStore } from "../stores/storage"
import { useShallow } from "zustand/shallow"
import SiteFpConfigGroup from "./site-fp"
import { genDefaultFp } from "./site-fp-default"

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
    policies.sites = policies.sites ?? {}
    const cleaned = stripDefault(draft)
    if (Object.keys(cleaned).length === 0) {
      delete policies.sites[domain]
    } else {
      const prev = policies.sites[domain]
      policies.sites[domain] = { enable: prev?.enable !== false, fp: cleaned }
    }
    savePolicies()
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

/**
 * 递归剔除 follow(跟随全局) 项与空对象, 只保留有效覆盖
 * default(系统值) 是显式覆盖, 保留
 */
const stripDefault = (fp: any): any => {
  const res: any = {}
  if (!fp || typeof fp !== 'object') return res;
  for (const key of Object.keys(fp)) {
    const v = fp[key];
    if (!v || typeof v !== 'object') continue;
    if ('type' in v) {
      if (v.type !== HookType.follow) res[key] = v;
    } else {
      const sub = stripDefault(v);
      if (Object.keys(sub).length > 0) res[key] = sub;
    }
  }
  return res;
}

export default SiteConfigModal
