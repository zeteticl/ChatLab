import { ElectronAPI } from '@electron-toolkit/preload'

export interface DesensitizeRule {
  id: string
  label: string
  pattern: string
  replacement: string
  enabled: boolean
  builtin: boolean
  locales: string[]
}

export interface PreprocessConfig {
  dataCleaning: boolean
  mergeConsecutive: boolean
  mergeWindowSeconds?: number
  blacklistKeywords: string[]
  denoise: boolean
  desensitize: boolean
  desensitizeRules: DesensitizeRule[]
  anonymizeNames: boolean
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: any
    chatApi: any
    mergeApi: any
    cacheApi: any
    sessionApi: any
    nlpApi: any
  }
}

export type { ElectronAPI }
