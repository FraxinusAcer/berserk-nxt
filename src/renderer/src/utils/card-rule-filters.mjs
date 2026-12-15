import { matchesProtection, namedFeatures, readMemorialFilters } from './memorial-filter-options.mjs'

export const attackTypes = {
  simple: 'Простой удар',
  special: 'Особый удар',
  magic: 'Магический удар',
  shot: 'Выстрел',
  throw: 'Метание',
  row: 'Удар через ряд',
  discharge: 'Разряд'
}

export const memorialProperties = {
  uniq: 'Уникальность',
  direct: 'Направленный удар',
  noAnswer: 'Безответный удар',
  armor: 'Броня',
  magicArmor: 'Магическая броня',
  regen: 'Регенерация',
  stamina: 'Стойкость',
  ova: 'Опыт в атаке',
  ovz: 'Опыт в защите',
  ovs: 'Опыт в стрельбе',
  ovt: 'Опыт в метании',
  ovr: 'Опыт в разряде',
  ...namedFeatures
}

export function normalizeRulePunctuation(text) {
  return text
    // A weak/medium/strong triplet is a single game notation.
    .replace(/(?<![\p{L}\p{N}])([\dXYZNХУЗН]+)[–—-]([\dXYZNХУЗН]+)[–—-]([\dXYZNХУЗН]+)(?![\p{L}\p{N}])/giu, '$1-$2-$3')
    .replace(/(?<![\p{L}\p{N}-])([XХУY])-(\d+)(?![\p{L}\p{N}-])/gu, '$1−$2')
    .replace(/(?<![\p{L}\p{N}+−-])[-–](?=(?:\d|[XХ](?!\p{L})))/gu, '−')
    .replace(/[^\S\r\n]+(?:–|—|-)[^\S\r\n]*/gu, ' — ')
    .replace(/(?<=[^\s])-(?=[^\S\r\n]+\p{L})/gu, ' —')
    .replace(/–/gu, '—')
}

const aliases = {
  simple: 'прост(?:ой|ые) (?:направленн(?:ый|ые) |безответн(?:ый|ые) )?удар(?:а|ы)?',
  special: 'особ(?:ый|ые) (?:направленн(?:ый|ые) |безответн(?:ый|ые) )?удар(?:а|ы)?',
  magic: 'магическ(?:ий|ие) (?:направленн(?:ый|ые) |безответн(?:ый|ые) )?удар(?:а|ы)?',
  shot: 'выстрел(?:а|ы|ов)?',
  throw: 'метани[еяй]',
  row: 'удар через ряд|УЧР',
  discharge: 'разряд(?:а|ы|ов)?'
}

const abilityPatterns = Object.entries(aliases).map(([id, name]) =>
  ({ id, pattern: new RegExp('(?<![\\p{L}])(?:' + name + ')(?![\\p{L}])', 'giu') }))
const propertyAliases = {
  ovr: 'опыт в разряд[еа]',
  ovz: 'опыт в защите|опыт в атаке и защите'
}
const propertyPatterns = Object.entries(memorialProperties)
  .filter(([id]) => id !== 'uniq' && !Object.hasOwn(namedFeatures, id))
  .map(([id, label]) => ({
    id, pattern: new RegExp('(?<![\\p{L}])(?:' + (propertyAliases[id] ?? label) + ')(?![\\p{L}])', 'giu')
  }))

const cache = new WeakMap()

function surroundings(text, match) {
  const index = match.index
  const head = text.slice(0, index)
  const after = text.slice(index + match[0].length)
  const clause = head.slice(Math.max(head.lastIndexOf('.'), head.lastIndexOf(';'), head.lastIndexOf('\n')) + 1)
  const prefix = clause.split(/[:—]/u).at(-1)
  // Bracketed markers can follow other markers in a printed header.
  const bare = prefix.replace(/\[[^\]]+\]/gu, '').replace(/[\s\[\](){},]+/gu, '')
  return { clause, prefix, bare, after }
}

function describesOwnAction({ clause, prefix, bare, after }, id) {
  if (/(?:не\s+(?:может|объявляет)|запрет|только\s+по\s+картам|защита\s+от|блокир|иммунитет|вместо|получа\p{L}*|облада\p{L}*)[^:—;]*$/iu.test(prefix)) return false
  if (/(?:существо|карта|хозяин|противник)[\p{L}\s]+(?:может\s+)?(?:объявить|объявляет|наносит|нанес[её]т|делает|использует)[\p{L}\s]*$/iu.test(prefix)) return false
  if (/^\s*\]?\s*\)\s*\.?/u.test(after) && /\([^)]*$/u.test(clause)) return false
  if (/(?:выбранн\p{L}* (?:существ|карт)\p{L}*|(?:ваш[аи]|другие) (?:существа|карты))[^.]*получа\p{L}*\s*[:«"]?\s*$/iu.test(clause)) return false
  if (!bare || /^(?:(?:внезапный|до|один|два|две|три|четыре|пять|или|менее|не\s+более|[0-9]+|[XХ])\s*)+$/iu.test(prefix.replace(/[\[\]]/gu, '').trim())) return true
  const hasNotation = /^(?:\s*\])?\s*(?:[:«"„“]|(?:на|с силой)\s|\d|[XХ])/iu.test(after)
  if (!hasNotation) return id === 'simple' && /(?:нападает|атакует)\s*$/iu.test(prefix)
  const actionEnding = /(?:(?:може[тм]|могут)\s+(?:(?:внезапно|немедленно)\s+)?|(?:^|(?:и|затем|при\s+этом|либо)\s+))(?:объявить|сделать|нанести|применить|использовать|наносит)(?:\s+(?:(?:по\s+)?(?:этому|этому\s+же|эти[мх]|нему|атаковавшему|каждой)(?!\p{L})[\p{L}\s-]*|по\s+[^,.;:—]+?))?\s*$/iu
  if (actionEnding.test(prefix.trimStart())) return true
  const listedAttack = /(?:удар|выстрел|метание|разряд)\s+(?:на\s+)?(?:\d|[XХ])[^.;]*(?:,|\sи)\s*$/iu
  if (listedAttack.test(prefix)) return true
  return id === 'simple' && /(?:нападает|атакует)\s*$/iu.test(prefix)
}

function damageAndRange(text, id, card) {
  const label = text.replace(/^\s*\]?\s*(?:["«„“][^"»“”]*["»“”])?\s*/u, '')
  const amount = /^(?::\s*)?(?:(?:на|с силой)\s+)?(\d+)(?:\s*[-—–]\s*(\d+)\s*[-—–]\s*(\d+))?(?![\p{L}\p{N}])(?=\s|[,.;)\]]|$)/u.exec(label)
  const values = amount ? amount.slice(1).filter(part => part != null).map(Number) : null
  const usesBasePower = (id === 'row' || id === 'simple') && !/^(?::\s*)?(?:на|с силой)\s+/iu.test(label)
  const power = values?.length === 1 ? [values[0], values[0], values[0]]
    : values ?? (usesBasePower ? card.hit ?? [] : [])
  const fragment = label.split(/(?<=[\p{L}\p{N}]|\])\.(?=\s|$)|[;\n]|\s+(?:затем|либо|и\s+(?:выстрел|метание|разряд|особый|магический))(?=\s|$)/iu)[0]
  const range = /дальност(?:ь|ью)\s*[:=]?\s*(\d+)(?![\p{L}\p{N}])/iu.exec(fragment)
  return { power, range: range ? Number(range[1]) : id === 'row' ? 2 : undefined }
}

function readRules(card) {
  const existing = cache.get(card)
  if (existing) return existing
  const text = normalizeRulePunctuation(card.rules_text ?? '')
    .replace(/((?:выбранн\p{L}* (?:существ|карт)\p{L}*|(?:ваш[аи]|другие) (?:существа|карты)|хозяин)[^.!?;]*?получа\p{L}*[^.!?;]*?:\s*)["«„“][^"»“”]*["»“”]/giu, '$1')
  const attacks = new Map()
  if (card.hit?.some(Number.isFinite)) attacks.set('simple', [{ power: card.hit }])
  for (const { id, pattern } of abilityPatterns) {
    for (const match of text.matchAll(pattern)) {
      const area = surroundings(text, match)
      if (!describesOwnAction(area, id)) continue
      const variant = damageAndRange(area.after, id, card)
      const list = attacks.get(id) ?? []
      list.push(variant)
      attacks.set(id, list)
    }
  }
  const properties = new Set()
  for (const { id, pattern } of propertyPatterns) {
    if (card.icons?.[id]) {
      properties.add(id)
      continue
    }
    for (const match of text.matchAll(pattern)) {
      const { bare, prefix, clause, after } = surroundings(text, match)
      if (/(?:от|кроме|против|теря\p{L}*|лиш\p{L}*|игнорир\p{L}*|не\s+име\p{L}*)[^:—]*$/iu.test(prefix) && bare) continue
      if (id === 'armor' && /магическая\s*$/iu.test(prefix)) continue
      if (!bare || /^\s*(?:\]|[±+−]?\d|[.,;:]|$)/u.test(after) &&
          !/(?:дать|наделить|получа\p{L}*|облада\p{L}*|(?:\+|−)\d+\s+к)[^:—]*$/iu.test(clause)) {
        properties.add(id)
        break
      }
    }
  }
  const parsed = { attacks, properties }
  cache.set(card, parsed)
  return parsed
}

export function matchesMemorialProperties(card, selected) {
  return !selected?.length || selected.some(id => {
    if (id === 'uniq') return Boolean(card.uniq)
    if (id === 'nuniq') return !card.uniq
    const [key, count] = id.split('=')
    if (count != null) return String(card.icons?.[key]) === count
    return Object.hasOwn(namedFeatures, key)
      ? readMemorialFilters(card).properties.has(key)
      : readRules(card).properties.has(key)
  })
}

export function matchesMemorialConditions(card, options) {
  const payments = options.paymentTypes ?? []
  if (!options.defenseTypes?.length && !payments.length) return true
  const parsed = readMemorialFilters(card)
  return matchesProtection(parsed.guards, options)
    && (!payments.length || parsed.payments.some(flags => payments.every(id => flags.has(id))))
}

export function activeAttackTypes(options) {
  return options.attackTypes ?? (options.attackType ? [options.attackType] : options.withDischarge ? ['discharge'] : [])
}

export function matchesCardAttacks(card, options) {
  const hasValue = value => value !== '' && value != null
  const threshold = options.hitAtLeast
  const range = options.attackRange
  const types = activeAttackTypes(options)
  if (!types.length && !hasValue(threshold) && !hasValue(range)) return true
  const { attacks } = readRules(card)
  const variants = types.length ? types.flatMap(type => attacks.get(type) ?? [])
    : hasValue(threshold) ? (attacks.get('simple') ?? []) : [...attacks.values()].flat()
  return variants.some(attack =>
    (!hasValue(threshold) || (attack.power[options.hitStrength ?? 0] ?? -Infinity) >= Number(threshold)) &&
    (!hasValue(range) || (attack.range ?? -Infinity) >= Number(range))
  )
}
