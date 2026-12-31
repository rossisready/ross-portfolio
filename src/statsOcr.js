const platformRules = [
  ['tiktok', /\b(?:tiktok|tik tok)\b/i],
  ['facebook', /\bfacebook\b|meta business suite/i],
  ['instagram', /\binstagram\b|\binsta\b/i],
  ['youtube', /\byoutube\b|\byoutube studio\b/i],
]

function parseCount(raw) {
  if (!raw) return 0
  const match = raw.toUpperCase().replace(/,/g, '').match(/([\d.]+)\s*([KMB]?)/)
  if (!match) return 0
  const value = Number.parseFloat(match[1])
  const multiplier = { K: 1_000, M: 1_000_000, B: 1_000_000_000 }[match[2]] ?? 1
  return Number.isFinite(value) ? Math.round(value * multiplier) : 0
}

function findMetric(lines, labelPattern) {
  const valuePattern = /(\d[\d,.]*(?:\s*[KMB])?)/i
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const labelMatch = labelPattern.exec(line)
    labelPattern.lastIndex = 0
    if (!labelMatch) continue
    const sameLine = line.slice(labelMatch.index + labelMatch[0].length).match(valuePattern)
    if (sameLine) return parseCount(sameLine[1])
    for (const nextLine of lines.slice(index + 1, index + 3)) {
      const nextValue = nextLine.match(valuePattern)
      if (nextValue) return parseCount(nextValue[1])
    }
  }
  return 0
}

export function extractStatsFromText(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const lowerText = text.toLowerCase()
  const platform = platformRules.find(([, pattern]) => pattern.test(lowerText))?.[0] ?? ''
  const followers = findMetric(lines, /followers?|subscribers?|ผู้ติดตาม/i)
  const views = findMetric(lines, /views?|reach|impressions|การดู|ยอดวิว/i)
  const likes = findMetric(lines, /likes?|ถูกใจ/i)
  const comments = findMetric(lines, /comments?|ความคิดเห็น/i)
  const shares = findMetric(lines, /shares?|แชร์/i)
  const engagement = findMetric(lines, /engagement|interactions?|การมีส่วนร่วม/i)
  const dateMatch = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/)
  let updatedAt = ''
  if (dateMatch) {
    const [, yearA, monthA, dayA, dayB, monthB, yearB] = dateMatch
    const year = yearA || yearB
    const month = (monthA || monthB).padStart(2, '0')
    const day = (dayA || dayB).padStart(2, '0')
    updatedAt = `${year}-${month}-${day}`
  }

  return {
    platform,
    followers,
    views,
    engagementCount: engagement || likes + comments + shares,
    extraMetrics: { likes, comments, shares },
    updatedAt,
    text,
  }
}
