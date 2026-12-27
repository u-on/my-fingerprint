/* storage.ts 的 chrome mock 驱动测试: 验证 sites 删除是否被保留 */
const saved = []
let store = {}
globalThis.chrome = {
  runtime: { getManifest: () => ({ version: '0.1' }) },
  storage: { local: {
    get: async () => store,
    set: async (s) => { saved.push(JSON.parse(JSON.stringify(s))) ; Object.assign(store, s) },
    remove: async () => {},
  }},
  alarms: { create: async()=>{}, get: async()=>undefined, clear: async()=>{}, onAlarm: { addListener: ()=>{} } },
  userScripts: {},
  scripting: {},
  declarativeNetRequest: { getSessionRules: async()=>[], updateSessionRules: async()=>{} },
  permissions: { onAdded: { addListener: ()=>{} } },
  tabs: { onUpdated: { addListener: ()=>{} }, onRemoved: { addListener: ()=>{} } },
}

const { updateContext, initLocalStorage } = await import('./_storage_bundle.mjs')

/* init */
await initLocalStorage()

/* 模拟添加一条规则 */
await updateContext({ policies: { sites: { 'a.com': { enable: true, fp: { navigator: { languages: { type: 1, value: ['en'] } } } } } } })
console.log('after add, store sites:', JSON.stringify(store.policies.sites))

/* 模拟删除: popup 发送不含 a.com 的完整 sites */
await updateContext({ policies: { sites: {} } })
console.log('after delete, store sites:', JSON.stringify(store.policies.sites))
console.log(store.policies.sites && Object.keys(store.policies.sites).length === 0 ? 'PASS delete' : 'FAIL delete')

/* 删除后 storage.local.set 是否真正写入 */
const last = saved[saved.length-1]
console.log('last saved policies.sites:', JSON.stringify(last?.policies?.sites))
