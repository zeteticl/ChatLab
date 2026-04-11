/**
 * 口头禅分析模块
 */

import { openDatabase, buildTimeFilter, type TimeFilter } from '../../core'

const MIN_CONTENT_LENGTH = 2
const MIN_CATCHPHRASE_COUNT = 2
const MAX_CATCHPHRASES_PER_MEMBER = 100
const MAX_REPEAT_UNIT_LENGTH = 4
const MAX_REPEAT_TEXT_LENGTH = 24

interface RepeatPattern {
  unit: string
  repeatCount: number
}

interface PhraseAggregate {
  content: string
  count: number
  repeatPattern: RepeatPattern | null
  hasTrailingEmoji: boolean
  variants: Map<string, number>
}

function normalizeCatchphrase(content: string): string {
  // Normalize full-width/half-width characters first.
  let normalized = content.normalize('NFKC').trim()

  // Collapse all whitespace to avoid treating spacing variants as different phrases.
  normalized = normalized.replace(/\s+/g, ' ')

  // Remove trailing punctuation/noise such as "??!!..." while preserving meaningful body text.
  normalized = normalized.replace(/[!！?？,，.。~～…]+$/g, '')

  return normalized.trim()
}

function getEmojiMergeBase(text: string): { base: string; hasTrailingEmoji: boolean } {
  const trimmed = text.trim()
  const match = trimmed.match(/^(.*?)(?:\s*[\p{Extended_Pictographic}\uFE0F\u200D]+)\s*$/u)
  if (!match) {
    return { base: trimmed, hasTrailingEmoji: false }
  }

  const base = match[1].trim()
  if (base.length < MIN_CONTENT_LENGTH) {
    return { base: trimmed, hasTrailingEmoji: false }
  }

  return { base, hasTrailingEmoji: true }
}

function detectRepeatPattern(text: string): RepeatPattern | null {
  if (!text || text.includes(' ') || text.length < MIN_CONTENT_LENGTH || text.length > MAX_REPEAT_TEXT_LENGTH) {
    return null
  }

  const maxUnitLength = Math.min(MAX_REPEAT_UNIT_LENGTH, Math.floor(text.length / 2))
  for (let unitLength = 1; unitLength <= maxUnitLength; unitLength++) {
    if (text.length % unitLength !== 0) continue
    const unit = text.slice(0, unitLength)
    const repeatCount = text.length / unitLength
    if (repeatCount < 2) continue
    if (unit.repeat(repeatCount) === text) {
      return { unit, repeatCount }
    }
  }

  return null
}

function buildPhraseGroupKey(content: string, repeatPattern: RepeatPattern | null): string {
  if (!repeatPattern) return `text:${content}`
  return `repeat:${repeatPattern.unit}`
}

function shouldReplaceRepresentative(
  candidate: { content: string; count: number; repeatPattern: RepeatPattern | null; hasTrailingEmoji: boolean },
  current: PhraseAggregate
): boolean {
  // Prefer emoji-suffixed representative when plain/emoji variants are merged together.
  if (candidate.hasTrailingEmoji !== current.hasTrailingEmoji) {
    return candidate.hasTrailingEmoji
  }

  if (candidate.repeatPattern && current.repeatPattern) {
    if (candidate.repeatPattern.repeatCount !== current.repeatPattern.repeatCount) {
      return candidate.repeatPattern.repeatCount > current.repeatPattern.repeatCount
    }
  } else if (candidate.repeatPattern && !current.repeatPattern) {
    return true
  } else if (!candidate.repeatPattern && current.repeatPattern) {
    return false
  }

  if (candidate.content.length !== current.content.length) {
    return candidate.content.length > current.content.length
  }

  if (candidate.count !== current.count) {
    return candidate.count > current.count
  }

  return candidate.content.localeCompare(current.content, 'zh-Hant') < 0
}

function isValidCatchphrase(content: string): boolean {
  if (content.length < MIN_CONTENT_LENGTH) return false

  // Exclude pure links and pure symbol/emoji content; these are usually noisy for catchphrases.
  if (/^https?:\/\/\S+$/i.test(content)) return false
  if (/^[\p{P}\p{S}\d\s]+$/u.test(content)) return false

  return true
}

/**
 * 获取口头禅分析数据
 */
export function getCatchphraseAnalysis(sessionId: string, filter?: TimeFilter): any {
  const db = openDatabase(sessionId)
  if (!db) return { members: [] }

  const { clause, params } = buildTimeFilter(filter)

  let whereClause = clause
  if (whereClause.includes('WHERE')) {
    whereClause +=
      " AND COALESCE(m.account_name, '') != '系统消息' AND msg.type = 0 AND msg.content IS NOT NULL AND LENGTH(TRIM(msg.content)) >= 2"
  } else {
    whereClause =
      " WHERE COALESCE(m.account_name, '') != '系统消息' AND msg.type = 0 AND msg.content IS NOT NULL AND LENGTH(TRIM(msg.content)) >= 2"
  }

  const rows = db
    .prepare(
      `
        SELECT
          m.id as memberId,
          m.platform_id as platformId,
          COALESCE(m.group_nickname, m.account_name, m.platform_id) as name,
          TRIM(msg.content) as content,
          COUNT(*) as count
        FROM message msg
        JOIN member m ON msg.sender_id = m.id
        ${whereClause}
        GROUP BY m.id, TRIM(msg.content)
        ORDER BY m.id, count DESC
      `
    )
    .all(...params) as Array<{
    memberId: number
    platformId: string
    name: string
    content: string
    count: number
  }>

  const memberMap = new Map<
    number,
    {
      memberId: number
      platformId: string
      name: string
      phraseMap: Map<string, PhraseAggregate>
    }
  >()

  for (const row of rows) {
    if (!memberMap.has(row.memberId)) {
      memberMap.set(row.memberId, {
        memberId: row.memberId,
        platformId: row.platformId,
        name: row.name,
        phraseMap: new Map(),
      })
    }

    const normalizedContent = normalizeCatchphrase(row.content)
    if (!isValidCatchphrase(normalizedContent)) continue

    const { base: emojiMergeBase, hasTrailingEmoji } = getEmojiMergeBase(normalizedContent)
    if (!isValidCatchphrase(emojiMergeBase)) continue

    const repeatPattern = detectRepeatPattern(emojiMergeBase)
    const groupKey = buildPhraseGroupKey(emojiMergeBase, repeatPattern)

    const member = memberMap.get(row.memberId)!
    const existing = member.phraseMap.get(groupKey)
    if (existing) {
      existing.count += row.count
      existing.variants.set(normalizedContent, (existing.variants.get(normalizedContent) || 0) + row.count)

      const candidate = { content: normalizedContent, count: row.count, repeatPattern, hasTrailingEmoji }
      if (shouldReplaceRepresentative(candidate, existing)) {
        existing.content = normalizedContent
        existing.repeatPattern = repeatPattern
        existing.hasTrailingEmoji = hasTrailingEmoji
      }
    } else {
      member.phraseMap.set(groupKey, {
        content: normalizedContent,
        count: row.count,
        repeatPattern,
        hasTrailingEmoji,
        variants: new Map([[normalizedContent, row.count]]),
      })
    }
  }

  const members = Array.from(memberMap.values())
    .map((member) => {
      const catchphrases = Array.from(member.phraseMap.values())
        .filter((item) => item.count >= MIN_CATCHPHRASE_COUNT)
        .sort((a, b) => b.count - a.count || a.content.localeCompare(b.content, 'zh-Hant'))
        .map((item) => ({
          content: item.content,
          count: item.count,
          mergedVariants: Array.from(item.variants.entries())
            .map(([content, count]) => ({ content, count }))
            .sort((a, b) => b.count - a.count || a.content.localeCompare(b.content, 'zh-Hant')),
        }))
        .slice(0, MAX_CATCHPHRASES_PER_MEMBER)

      return {
        memberId: member.memberId,
        platformId: member.platformId,
        name: member.name,
        catchphrases,
      }
    })
    .filter((member) => member.catchphrases.length > 0)

  members.sort((a, b) => {
    const aTotal = a.catchphrases.reduce((sum, c) => sum + c.count, 0)
    const bTotal = b.catchphrases.reduce((sum, c) => sum + c.count, 0)
    return bTotal - aTotal
  })

  return { members }
}
