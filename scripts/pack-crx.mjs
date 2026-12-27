import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'

// ponytail: hardcode-free chrome lookup — override with CHROME_PATH if needed
const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].filter(Boolean)
const exeOf = (p) => statSync(p).isDirectory() ? join(p, 'chrome.exe') : p
const found = candidates.find((c) => existsSync(c))
if (!found) { console.error('找不到 chrome.exe，请设置 CHROME_PATH'); process.exit(1) }
const chrome = exeOf(found)

const dir = resolve('dist')
const pem = resolve('pem/my-fingerprint-chrome.pem')
execFileSync(chrome, [`--pack-extension=${dir}`, `--pack-extension-key=${pem}`], { stdio: 'inherit' })
console.log('已生成:', dir + '.crx')
