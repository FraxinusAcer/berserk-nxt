export const namedFeatures = {
  vanguard: 'Авангард', accuracy: 'Точность', wrath: 'Гнев', superiority: 'Превосходство',
  clumsy: 'Неповоротливость', blessing: 'Благословление', curse: 'Проклятие',
  vulnerability: 'Уязвимость', shelter: 'Схрон', camouflage: 'Маскировка',
  stealth: 'Скрытность', incorporeal: 'Бестелесность', thickSkin: 'Толстокожесть',
  scales: 'Чешуя', fear: 'Страх', arhaal: 'Щит Архааля', jump: 'Прыжок',
  teleport: 'Телепортация', maneuver: 'Манёвр', formation: 'Строй', ambush: 'Засада',
  agility: 'Ловкость', vampirism: 'Вампиризм', thirst: 'Жажда', carrion: 'Трупоедство',
  lifeGift: 'Дар жизни', deathGift: 'Дар смерти', poison: 'Отравление',
  appliesPoison: 'Накладывает отравление', plague: 'Чума',
  fading: 'Угасание', decay: 'Распад', incarnation: 'Инкарнация', finish: 'Добивание',
  bloodMagic: 'Магия крови', concentration: 'Концентрация', soulcatcher: 'Душелов',
  rage: 'Ярость', charge: 'Заряд', meditation: 'Медитация', unity: 'Единение',
  loyalty: 'Преданность', horde: 'Орда'
}

export const protectionGroups = {
  'Виды атак': {
    simpleGuard: 'Простых ударов', specialGuard: 'Особых ударов', magicGuard: 'Магических ударов',
    rowGuard: 'Ударов через ряд', zov: 'Выстрелов', zot: 'Метаний', zor: 'Разрядов',
    directGuard: 'Направленных ударов', noAnswerGuard: 'Безответных ударов'
  },
  'Группы атак': {
    allGuard: 'Всех атак', closeGuard: 'Ближних атак', zoda: 'Дальних атак',
    mundaneGuard: 'Немагических атак', closeMundaneGuard: 'Ближних немагических атак',
    rangedMundaneGuard: 'Дальних немагических атак', shelter: 'Атак летающих существ (Схрон)'
  },
  'Способности и состояния': {
    zom: 'Магии', zoz: 'Заклинаний', zv: 'Внезапных действий', zoo: 'Отравления',
    plagueGuard: 'Чумы', curseGuard: 'Проклятия', vulnerabilityGuard: 'Уязвимости',
    vanguardGuard: 'Авангарда'
  }
}

export const paymentOptions = {
  spellTurn: 'Заклинание за поворот',
  effectTurn: 'Воздействие за поворот',
  chip: 'Способность за фишку',
  instantTurn: 'Внезапное действие за поворот'
}

const normalize = text => text.toLowerCase().replace(/ё/g, 'е')
const standalone = pattern => new RegExp('(?<![а-я])(?:' + pattern + ')(?![а-я])', 'gu')
const aliases = {
  blessing: 'благословл?ение',
  incorporeal: 'бестелесност[ьи]|бестелесн(?:ый|ая|ые|ое)',
  thickSkin: 'толстокожест[ьи]|толстокож(?:ий|ая|ие|ее)',
  arhaal: 'щит архаал[а-я]*'
}
const featurePatterns = Object.entries(namedFeatures)
  .filter(([id]) => id !== 'appliesPoison')
  .map(([id, label]) => [id, standalone(aliases[id] ?? normalize(label))])
const protections = {
  simpleGuard: 'простых ударов|простого удара', specialGuard: 'особых ударов|особого удара',
  magicGuard: 'магических ударов|магического удара', rowGuard: 'удар(?:а|ов)? через ряд|учр',
  zov: 'выстрел(?:а|ов)?', zot: 'метани[йя]', zor: 'разряд(?:а|ов)?|рязрядов',
  directGuard: 'направленных(?: ударов)?|направленного удара',
  noAnswerGuard: 'безответных(?: ударов)?|безответного удара',
  allGuard: '(?:всех )?атак', closeGuard: 'ближних (?:атак|ударов)',
  zoda: 'дальних атак', mundaneGuard: '(?:всех )?немагических атак',
  closeMundaneGuard: '(?:всех )?ближних немагических атак',
  rangedMundaneGuard: 'дальних немагических атак', shelter: 'атак летающих существ',
  zom: 'магии', zoz: 'заклинаний', zv: 'внезапных (?:действий|атак|особенностей)',
  zoo: 'отравления|яда', plagueGuard: 'чумы', curseGuard: 'проклятия',
  vulnerabilityGuard: 'уязвимости', vanguardGuard: 'авангарда'
}
const groups = {
  closeGuard: ['simpleGuard', 'specialGuard', 'magicGuard'],
  zoda: ['zov', 'zot', 'zor', 'rowGuard'],
  closeMundaneGuard: ['simpleGuard', 'specialGuard'],
  rangedMundaneGuard: ['zov', 'zot', 'rowGuard'],
  mundaneGuard: ['closeMundaneGuard', 'rangedMundaneGuard'],
  allGuard: ['closeGuard', 'zoda'],
  zom: ['zoz', 'magicGuard', 'zor']
}
const abbreviations = {
  зом: 'zom', зов: 'zov', зор: 'zor', зомет: 'zot', зоз: 'zoz',
  зоя: 'zoo', зоо: 'zoo', зовд: 'zv', зода: 'zoda', здна: 'rangedMundaneGuard'
}
const guardPatterns = Object.entries(protections).map(([id, pattern]) => [id, standalone(pattern)])
const cache = new WeakMap()

// Keep quoted abilities together so punctuation inside a grant cannot introduce a new owner.
function clauses(text) {
  return text.replace(/\[\s*(?:грп(?![а-я])|эррат)[^\]]*\]/giu, '')
    .match(/(?:«[^»]*»|„[^“]*“|“[^”]*”|"[^"]*"|\[[^\]]*\]|[^\n.!?«„“"\[]|[«„“"\[])+/gu) ?? []
}

function otherRecipient(prefix, name) {
  if (/(?:не (?:имеет|получает)|теряет|лишает|игнорирует|уязвимость к|защита от)\s*$/u.test(prefix)) return true
  const head = prefix.replace(/[:\s«„“"\[]+$/u, '').split(/[:;—,]/u).at(-1)
  const subject = head.replace(/(?:получ[а-я]*|име[а-я]*|облада[а-я]*).*$/u, '').trim()
  if (name && subject.endsWith(name)) return false
  return /(?:хозяин|друг[а-я]+|выбран[а-я]+|кажд[а-я]+|соседн[а-я]+|рядом|союзн[а-я]+|существа|карты|ваш[аи]|противник)[^.!?]{0,80}(?:получ[а-я]*|име[а-я]*|облада[а-я]*)(?:\s+особенность)?\s*$/u.test(head)
    || /(?:дать|наделить)\s+\S/u.test(head)
}

function guardKinds(text) {
  const matches = guardPatterns.flatMap(([id, pattern]) =>
    Array.from(text.matchAll(pattern), match => ({ id, start: match.index, end: match.index + match[0].length })))
  return matches.filter(match => !matches.some(other => other !== match &&
    other.start <= match.start && other.end >= match.end &&
    (other.start !== match.start || other.end !== match.end))).map(match => match.id)
}

function powerRestriction(text) {
  const match = /сил(?:ой|ою)\s*(?:от\s+)?(\d+(?:\s*[-–—]\s*\d+|\s+и\s+\d+)*)\s*(?:или |и )?(менее|более|ниже|выше)?/u.exec(text)
  if (!match) return /сил(?:ой|ою)\s+[хx](?![а-я])/u.test(text) ? { variable: true } : null
  const values = match[1].match(/\d+/gu).map(Number)
  if (['менее','ниже'].includes(match[2])) return { maximum: values[0] - Number(match[2] === 'ниже') }
  if (['более','выше'].includes(match[2]) || /силой от/u.test(match[0])) {
    return { minimum: values[0] + Number(match[2] === 'выше') }
  }
  return { values }
}

function addGuard(result, id, entry, excluded = new Set()) {
  if (excluded.has(id)) return
  const children = groups[id] ?? []
  for (const child of children) addGuard(result, child, entry, excluded)
  const hasExcluded = key => excluded.has(key) || (groups[key] ?? []).some(hasExcluded)
  if (hasExcluded(id)) return
  const existing = result.get(id) ?? []
  if (!existing.includes(entry)) result.set(id, [...existing, entry])
}

function readGuards(text, name, result) {
  for (const match of text.matchAll(/(?<![а-я])защит[ау]\s+от\s+([^.;()]+)/gu)) {
    const prefix = text.slice(0, match.index)
    const quote = prefix.search(/[«„“"]/u)
    if (otherRecipient(quote === -1 ? prefix : prefix.slice(0, quote), name)
      || /(?:дает|дают|снимает|лишает|теряет|потерять|игнорирует|без)\s*$/u.test(prefix)) continue
    const target = match[1].replace(/\[(учр|удар через ряд)\]/gu, '$1').split(']')[0]
    const [covered, exceptions] = target.split(/\s+кроме\s+/u)
    const scope = covered.split(/\s+(?:пока|при|когда|если|до конца|на (?:\d|[хx]\s)|,)/u)[0]
      .replace(/(?<![а-я])(?:слабых|средних|сильных)\s+(?:и\s+)?/gu, '')
    const conditional = /строй|заряд|засада|если|пока|до конца|в перв|при |силой|слабых|средних|сильных|атак (?:с|первых|карт|существ)/u.test(text)
    const excluded = new Set(guardKinds(exceptions ?? ''))
    const entry = { conditional, power: powerRestriction(target) }
    for (const id of guardKinds(scope)) addGuard(result, id, entry, excluded)
  }
  const short = /^\s*\[?([а-я]+)(?:\]|\s*$)/u.exec(text)?.[1]
  if (short && Object.hasOwn(abbreviations, short)) addGuard(result, abbreviations[short], { conditional: false })
}

const paidAttackHead = /^(?:(?:внезапно|может|объявить|нанести|сделать|до|один|одно|одну|два|две|три|четыре|пять|или|менее|[0-9хx]+(?:-[0-9хx]+){0,2})(?![а-я])\s*|,\s*|\[\s*)*(?:(?:(?:прост|особ|магическ|направленн|безответн|дальн|ближн)(?:ой|ий|ый|ые|ых|ого)\s+)*(?:удар(?:а|ов|ы)?(?: через ряд)?|выстрел(?:а|ов|ы)?|метани[еяй]|разряд(?:а|ов|ы)?|учр)|атаковать|напасть)(?![а-я])/u
function describesAttack(text) {
  return text.split(/\s+[—–-]\s+|[,;]\s*(?=затем|при этом)/u).some(segment => paidAttackHead.test(segment.trim()
    .replace(/^(?:"[^"]+"|«[^»]+»)\s*[:—–-]\s*/u, '')
    .replace(/^(?:хозяин|эта карта) (?:может )?(?:наносит|объявляет|делает)\s+/u, '')
    .replace(/^(?:затем|при этом)\s+/u, '')))
}

function readPayment(text, name) {
  const payment = /((?:(?:[хx\d]+\s*)?\[(?:поворот|фишка|инстант|золото|серебро)\]\s*)+)(?:[^:]{0,140}:\s*)?(.+)/u.exec(text)
  const legacy = /^\s*за\s+(?:(?:[хx\d]+\s+)?фишк[аиуек]+(?:\s+и\s+поворот)?|поворот)(?![а-я])/u.exec(text)
  if (!payment && !legacy) return null
  const prefix = text.slice(0, payment?.index ?? legacy.index)
  const grant = /(?:получает|приобретает)\s*(?:особенность\s*)?[:\s]*[«„“"]/u.exec(prefix)
  const selfGrant = grant && !otherRecipient(prefix.slice(0, grant.index + grant[0].length - 1), name)
  if ((!selfGrant && /[«„“"]/u.test(prefix)) || otherRecipient(prefix, name)) return null
  // Markers used in the body (e.g. «получить [Фишка]») aren't prices.
  if (payment && !selfGrant && prefix.replace(/[\s,:]*\[[^\]]*\][\s,:]*/gu, '').trim()
    && !/(?:^|[:;])\s*$/u.test(prefix)) return null
  const cost = payment?.[1] ?? legacy[0]
  const body = (payment?.[2] ?? text.slice(legacy[0].length)).trim()
  const flags = new Set()
  if (cost.includes('фишк')) flags.add('chip')
  if (cost.includes('поворот')) {
    if (cost.includes('инстант') || /^внезапно(?![а-я])/u.test(body)) flags.add('instantTurn')
    const spell = /(?:^|\s[—–-]\s|\(\s*)(?:внезапно\s+)?заклинание(?![а-я])/u.test(body)
    if (spell) flags.add('spellTurn')
    if (/(?:^|\s[—–-]\s|\(\s*)(?:внезапно\s+)?воздействие(?![а-я])/u.test(body)
      || !spell && !describesAttack(body)) flags.add('effectTurn')
  }
  return flags.size ? flags : null
}

const poisonEffect = standalone(
  'отравить|отравляет|накладывает\\s+отравление|наложить\\s+отравление|получ(?:ает|ают|ить)\\s+(?:(?:проклятие|уязвимость|угасание|благословление)\\s+и\\s+)?отравление|отравление'
)

function appliesPoison(text, name) {
  for (const match of text.matchAll(poisonEffect)) {
    const prefix = text.slice(0, match.index)
    const head = prefix.split(/[:;—]/u).at(-1).trim()
    const rest = text.slice(match.index + match[0].length)
    if (/^(?:если|когда|при попытке)\s/u.test(head) ||
        /(?:попытк[аеу]|не может|нельзя|не|блокировать|отменить)\s*$/u.test(head)) continue
    if (/^\s+(?:себя|сам[ауо]?)(?![а-я])/u.test(rest)) continue
    if (match[0].startsWith('получ')) {
      const subject = head.replace(/(?:^|\s)может$/u, '').trim()
      if (!subject || /(?:сам[ауо]?|эта карта)\s*$/u.test(subject) ||
          (name && subject.startsWith(name))) continue
    }
    if (match[0] === 'отравление' && (!/[:;—]\s*$/u.test(prefix) ||
        !/^\s*(?:$|["»“),;]|(?:на\s+)?[хx\d]|\()/u.test(rest) ||
        /^\s+на\s+[^.]+(?:на себе|себя)/u.test(rest))) continue
    return true
  }
  return false
}

export function readMemorialFilters(card) {
  if (cache.has(card)) return cache.get(card)
  const properties = new Set()
  const guards = new Map()
  const payments = []
  const name = normalize(card.name ?? '')
  for (const id of Object.keys(protections)) if (card.icons?.[id]) addGuard(guards, id, { conditional: false })
  for (const clause of clauses(card.rules_text ?? '')) {
    const text = normalize(clause)
    readGuards(text, name, guards)
    if (!properties.has('appliesPoison') && appliesPoison(text, name)) properties.add('appliesPoison')
    const payment = readPayment(text, name)
    if (payment) payments.push(payment)
    for (const [id, pattern] of featurePatterns) {
      for (const match of text.matchAll(pattern)) {
        const prefix = text.slice(0, match.index)
        if (/["«„“]/u.test(prefix) || otherRecipient(prefix, name)) continue
        const head = prefix.replace(/[\s,:]*\[[^\]]*\][\s,:]*/gu, '').trim()
        const listed = !head || /^(?:строй|заряд\s+\d+|засада)\s*:\s*$/u.test(head)
        const finishing = id === 'finish' && /(?:\[(?:поворот|инстант|фишка)\]|может)[^:]*:?\s*$/u.test(prefix)
          && !/(?:защит|игнорир|отмен|блокир|против)/u.test(prefix)
        if (!listed && !finishing) continue
        properties.add(id)
        if (id === 'shelter') addGuard(guards, id, { conditional: Boolean(head) })
        break
      }
    }
  }
  if (card.horde) properties.add('horde')
  const result = { properties, guards, payments }
  cache.set(card, result)
  return result
}

export function matchesProtection(guards, options) {
  const selected = options.defenseTypes ?? []
  if (!selected.length) return true
  const { defenseApplicability, defensePower } = options
  const strength = defensePower == null || defensePower === '' ? null : Number(defensePower)
  return selected.some(id => (guards.get(id) ?? []).some(({ conditional, power }) => {
    if (defenseApplicability === 'conditional' && !conditional) return false
    if (defenseApplicability === 'unconditional' && conditional) return false
    if (strength == null || !power) return true
    if (power.variable) return false
    if (power.values) return power.values.includes(strength)
    return strength >= (power.minimum ?? -Infinity) && strength <= (power.maximum ?? Infinity)
  }))
}

export function migrateMemorialFilters(options) {
  const { icons = [], attackAbilities = [], ...rest } = options ?? {}
  const kept = icons.filter(key => !Object.hasOwn(protections, key))
  if (attackAbilities.includes('finish') && !kept.includes('finish')) kept.push('finish')
  const defenseTypes = [...new Set([...(rest.defenseTypes ?? []), ...icons.filter(key => Object.hasOwn(protections, key))])]
  return { ...rest, icons: kept, defenseTypes }
}
