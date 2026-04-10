/**
 * 应用分析模块
 * 使用 Aptabase 进行匿名使用统计
 */

import { app, ipcMain } from 'electron'
import * as fs from 'fs'
import * as path from 'path'

// AppKey
const ANALYTICS_APP_KEY = ''

// 分析数据存储路径
function getAnalyticsPath(): string {
  return path.join(app.getPath('userData'), 'analytics.json')
}

// 分析数据结构
interface AnalyticsData {
  lastReportDate: string | null
  firstReportDate: string | null // 用于判断新老用户
  enabled: boolean // 是否启用统计
}

// 默认配置
const defaultAnalyticsData: AnalyticsData = {
  lastReportDate: null,
  firstReportDate: null,
  enabled: false, // local-only mode: disabled by default
}

// 读取分析数据
function loadAnalyticsData(): AnalyticsData {
  try {
    const filePath = getAnalyticsPath()
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf-8')
      return { ...defaultAnalyticsData, ...JSON.parse(data) }
    }
  } catch (error) {
    console.error('[Analytics] Failed to read analytics data:', error)
  }
  return { ...defaultAnalyticsData }
}

// 保存分析数据
function saveAnalyticsData(data: AnalyticsData): void {
  try {
    const filePath = getAnalyticsPath()
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
  } catch (error) {
    console.error('[Analytics] Failed to save analytics data:', error)
  }
}

// 获取今天的日期字符串 (YYYY-MM-DD)
function getTodayString(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/**
 * 初始化分析模块
 * 必须在 app.whenReady() 之前调用
 */
export function initAnalytics(): void {
  // Local-only mode: analytics is fully disabled.
}

/**
 * 注册 Analytics IPC 处理器
 */
export function registerAnalyticsHandlers(): void {
  // 获取统计启用状态
  ipcMain.handle('analytics:getEnabled', () => {
    return false
  })

  // 设置统计启用状态
  ipcMain.handle('analytics:setEnabled', (_, enabled: boolean) => {
    const data = loadAnalyticsData()
    // Local-only mode: persist false regardless of requested value.
    data.enabled = false
    saveAnalyticsData(data)
    return { success: true }
  })
}

/**
 * 上报每日活跃事件
 */
export function trackDailyActive(): void {
  // Local-only mode: analytics is fully disabled.
}

/**
 * 事件上报
 */
export function trackAppEvent(eventName: string, properties?: Record<string, string | number>): void {
  void eventName
  void properties
  // Local-only mode: analytics is fully disabled.
}
