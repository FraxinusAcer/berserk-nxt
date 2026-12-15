import { normalizeRulePunctuation } from './card-rule-filters.mjs'
import memorialRules from './memorial-rules-pilot.json'

function normalizeName(name) {
  return typeof name === 'string' ? name.trim().toLowerCase().replace(/ё/g, 'е') : ''
}

export function getCardRules(card) {
  if (!card) return null

  if (typeof card.rules_text === 'string' && card.rules_text.trim()) {
    return { text: normalizeRulePunctuation(card.rules_text), source: card.rules_source, errata: card.rules_errata }
  }

  const entry = memorialRules[card.altto ?? card.id]
  if (entry?.set_id !== card.set_id || normalizeName(entry?.name) !== normalizeName(card.name)) {
    return null
  }
  return entry ? { ...entry, text: normalizeRulePunctuation(entry.text) } : null
}

const actionNames = /(?<![\p{L}\p{N}-])(?:магический удар|особый удар|простой удар|удар через ряд|заклинание|воздействие|разряд|выстрел|метание|добивание|излечение|отравление)(?![\p{L}\p{N}-])/giu

export function formatCardRules(text, cardClasses = []) {
  const spans = []
  const quotes = [...text.matchAll(/"[^"]*"|«[^»]*»|“[^”]*”|„[^“]*“/g)]
  const addSpan = (start, name) => {
    if (!quotes.some(quote => start >= quote.index && start < quote.index + quote[0].length)) {
      spans.push({ start, end: start + name.length })
    }
  }

  const classNames = (cardClasses ?? [])
    .filter(name => name && name !== 'Без класса')
    .map(name => name.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&'))
    .join('|')
  if (classNames) {
    const name = '(?:' + classNames + ')'
    const classList = new RegExp(
      '(?:^|[.\\n\\]])[\\s,]*(' + name + '(?:\\s*[,;]\\s*' + name + ')*)(?=\\s*(?:[.\\n\\[]|$))',
      'giu'
    )
    for (const match of text.matchAll(classList)) {
      addSpan(match.index + match[0].length - match[1].length, match[1])
    }
  }

  for (const match of text.matchAll(actionNames)) {
    const start = match.index
    const after = text.slice(start + match[0].length)
    if (/:\s*$/.test(text.slice(0, start)) || /^\s*(?:на\s|[«"„“:–—]|-\s|,\s*дальность(?=[\s:,.]|$))/iu.test(after)) {
      addSpan(start, match[0])
    }
  }

  const parts = []
  let end = 0
  for (const span of spans.sort((a, b) => a.start - b.start)) {
    if (span.start < end) continue
    if (span.start > end) parts.push({ text: text.slice(end, span.start), italic: false })
    parts.push({ text: text.slice(span.start, span.end), italic: true })
    end = span.end
  }
  if (end < text.length) parts.push({ text: text.slice(end), italic: false })
  return parts
}
