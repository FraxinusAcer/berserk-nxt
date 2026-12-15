const fenke = new Set(['18052', '33040'])
const soultrad = new Set(['5079', '37120', '41076'])
// Only these Memorial sources can revise purchases made before their recruitment.
const retroactiveDiscounts = new Set([
  ...soultrad, '26188', '18049', '26127', '4115', '7151', '12142', '4138',
  '4121', '10001', '32152'
])
const cancelsElementSurcharge = new Set(['24109', '32152'])
const pledged = new Set(['9007', '19002', '33003'])
const youngOrc = new Set(['9014', '37010'])
const marauder = new Set(['1100', '38136'])
const lagomorph = new Set(['22245', '39115'])
const devotion = {
  33012: 1, 33037: 1, 33042: 1, 33059: 2, 33068: 2, 33103: 2, 33111: 1,
  33139: 3, 33141: 2, 33148: 3, 34019: 1, 34039: 1, 34053: 2, 34059: 1,
  34067: 2, 34070: 2, 34093: 1, 34095: 2, 34112: 2, 34114: 2, 34119: 3,
  34126: 3, 34131: 3, 33161: 2, 34159: 3, 41041: 1
}
const namedDiscounts = {
  4115: ['щитоносец', 2],
  4121: ['синий дракон', 4],
  4138: ['гидра', 1],
  4156: ['левиафан', 3],
  7151: ['снежный барс', 1],
  12142: ['врата ихвэ', 2]
}

const manualEffects = new Set([
  '3010', '4147', '6114', '7178', '9059', '9154', '9157', '9171',
  '10083', '10090', '12172', '13072', '15001', '15005', '15009', '15013', '15018', '16048',
  '16070', '16095', '19108', '24089', '26172', '26178', '26181',
  '28081', '28099', '28100', '30004', '30013', '30022', '32067', '32124', '32148', '32152',
  '32161', '32168', '33070', '33110', '34152', '37107', '37144', '38001', '38090', '38149',
  '39096', '39114', '40131', '45026', '47001', '55115'
])

const cardId = card => String(card.altto || card.id)
const nameOf = card => card.name.trim().toLowerCase().replaceAll('ё', 'е')
const hasClass = (card, label) => card.class?.includes(label)

const neutralizesAtRecruitment = {
  '16085': card => hasClass(card, 'Гарпия'),
  '5094': card => ['Герой', 'Герой-маг', 'Герой-воин'].some(label => hasClass(card, label)),
  '20094': card => hasClass(card, 'Возрожденный') || hasClass(card, 'Возрождённый')
}
const isCreature = card => card.type >= 0 && card.type <= 3

// Keep old saved deals usable. Only slots without a matching journal entry
// fall back to their current field order.
export function squadEntries(field, saved = []) {
  const valid = []
  const seen = new Set()
  for (const entry of saved || []) {
    if (entry?.id && field[entry.slot] === entry.id && !seen.has(entry.slot)) {
      valid.push(entry)
      seen.add(entry.slot)
    }
  }
  field.forEach((id, slot) => {
    if (id && !seen.has(slot)) valid.push({ id, slot, zone: 'deal' })
  })
  return valid
}

function sourceDiscount(source, target, warnings) {
  const id = cardId(source)
  const named = namedDiscounts[id]
  if (named && nameOf(target) === named[0]) return named[1]
  if (soultrad.has(id)) {
    if (nameOf(target) === 'чернокнижник') return 3
    if (hasClass(target, 'Ковен')) return 1
  }
  if (id === '26188' && hasClass(target, 'Пират')) return 1
  if (id === '18049' && target.type === 6) return 1
  if (id === '26127' && isCreature(target) && nameOf(target).includes('вайл')) return 1
  if (id === '32166' && hasClass(target, 'Дракон')) return Infinity
  if (id === '10001' && target.type === 5 && hasClass(target, 'Город')) return 1
  if (id === '32152' && isCreature(target) &&
    (!target.class?.length || target.class.every(label => label === 'Без класса'))) return 1
  if (id === '6109' && target.type === 5) return 1
  if (id === '9029' && !target.elite && target.color === 1 && isCreature(target)) {
    warnings.add('Лорд Войны: подходящее существо начинает бой закрытым.')
    return 1
  }
  return 0
}

function minimumRecruitmentPrice(source) {
  return cardId(source) === '10001' ? 1 : 0
}

function priceFor(card, zone, previous, first, mulligans, warnings) {
  const id = cardId(card)
  const price = Number(card.cost) || 0
  let total = price
  const discounts = []
  const reduce = (name, amount, minimum = 0) => {
    const next = Math.min(total, Math.max(minimum, total - amount))
    if (next < total) discounts.push({ source: name, amount: total - next })
    total = next
  }

  const nominalSupporter = previous.findIndex(({ card }) => isCreature(card) && card.cost >= 9)
  const supporter = previous.findIndex(({ card, price }) => isCreature(card) && card.cost >= 9 && price >= 9)
  const ownDevotion = id === '34131' && first ? 0 : (devotion[id] ?? 0)
  const marshal = zone === 'deal' && hasClass(card, 'Драконид')
    ? previous.findIndex(({ card }) => cardId(card) === '33113') : -1
  let devotionAt = supporter
  if (!ownDevotion) devotionAt = marshal < 0 || supporter < 0 ? -1 : Math.max(marshal, supporter)
  const devotionValue = ownDevotion || (marshal >= 0 ? 1 : 0)
  if (devotionValue && nominalSupporter >= 0 && nominalSupporter !== supporter) {
    warnings.add('Преданность: проверьте порог 9 для уже удешевлённого существа.')
  }

  for (let index = 0; index < previous.length; index += 1) {
    const source = previous[index].card
    const sourceId = cardId(source)
    if (fenke.has(sourceId) && isCreature(card) && total >= 9) {
      if (discounts.length) {
        warnings.add('Фенке: проверьте сочетание с более ранней скидкой, оставившей стоимость 9 или выше.')
      }
      reduce(source.name, 3)
      return { price: total, discounts, priceLocked: true }
    }
    if (index === devotionAt) {
      if (ownDevotion && marshal >= 0) {
        warnings.add('Преданность: сочетание собственной и полученной особенности требует проверки.')
      }
      reduce('Преданность', devotionValue)
    }

    if (sourceId === '6109' && previous.some(item => item.card.type === 5 && nameOf(item.card) !== nameOf(card))) {
      reduce(source.name, sourceDiscount(source, card, warnings))
    } else if (sourceId !== '6109') {
      reduce(source.name, sourceDiscount(source, card, warnings), minimumRecruitmentPrice(source))
    }
    if (sourceId === '13072' && !first && isCreature(card) && hasClass(card, 'Тролль') &&
        price <= 4 && total > 0) {
      warnings.add('Обрюзг: бесплатный набор одного тролля требует выбора игрока.')
    }
  }

  if (id === '12038' && previous.some(item => hasClass(item.card, 'Линунг'))) reduce(card.name, 1)
  if (pledged.has(id)) reduce(card.name, mulligans)
  if (id === '36161' && mulligans === 0) reduce(card.name, Infinity)
  if (id === '35022') reduce(card.name, previous.filter(item => cardId(item.card) === id).length)
  if (id === '3059') reduce(card.name, Math.min(2, previous.filter(item => cardId(item.card) === id).length))
  if (youngOrc.has(id)) {
    reduce(card.name, Math.min(4, previous.filter(item =>
      hasClass(item.card, 'Орк') && !youngOrc.has(cardId(item.card))).length))
  }
  if (id === '43039' && previous.some(item => hasClass(item.card, 'Орк') || hasClass(item.card, 'Тролль'))) {
    reduce(card.name, 4)
  }
  if (id === '7146' && previous.some(item => item.card.type === 5 && hasClass(item.card, 'Город'))) {
    reduce(card.name, 1)
  }
  return { price: total, discounts }
}

function applyRecruitmentRefunds(source, purchases, warnings) {
  const minimum = minimumRecruitmentPrice(source)
  const refunds = []
  for (const purchase of purchases) {
    if (purchase.priceLocked) continue
    const amount = Math.min(
      Math.max(0, purchase.price - minimum),
      sourceDiscount(source, purchase.card, warnings)
    )
    if (!amount) continue

    // Silver was spent first, so a lower price releases the gold portion first.
    const gold = Math.min(amount, purchase.paidGold - purchase.refundedGold)
    const silver = amount - gold
    purchase.refundedGold += gold
    purchase.refundedSilver += silver
    purchase.price -= amount
    refunds.push({ card: purchase.card, gold, silver })
  }
  return refunds
}

// Entries are replayed in order for each of the two starting budgets.
export function evaluateMemorialSquad(entries, getCard, getSurcharge, first, mulligans = 0) {
  let gold = (first ? 24 : 25) - mulligans
  let silver = first ? 22 : 23
  let surcharge = 0
  let ignoreSurcharge = false
  let surchargeForDarkOnly = false
  let flyingCost = 0
  let flyingLimit = 15
  let firstLand = null
  let lands = 0
  let hasMirage = false
  let hasTreasureGuard = false
  const purchases = []
  const neutralizers = new Set()
  const bySlot = new Map()
  const warnings = new Set()

  for (const entry of entries) {
    const card = getCard(entry.id)
    if (!card) continue
    const id = cardId(card)
    if (manualEffects.has(id)) warnings.add(`${card.name}: дополнительная особенность требует ручного расчёта.`)

    const calc = priceFor(card, entry.zone, purchases, first, mulligans, warnings)
    ignoreSurcharge ||= cancelsElementSurcharge.has(id)
    surchargeForDarkOnly ||= id === '3097'
    const neutralizes = neutralizesAtRecruitment[id]
    if (neutralizes) neutralizers.add(neutralizes)
    const recruited = [...purchases.map(item => item.card), card]
    const elementalCards = recruited.filter(target => {
      for (const isNeutralized of neutralizers) {
        if (isNeutralized(target)) return false
      }
      return true
    })
    const nextSurcharge = ignoreSurcharge ? 0 : getSurcharge(elementalCards, surchargeForDarkOnly)
    const paidSilver = card.elite ? 0 : Math.min(Math.max(0, silver), calc.price)
    const paidGold = calc.price - paidSilver
    const refunds = retroactiveDiscounts.has(id) ? applyRecruitmentRefunds(card, purchases, warnings) : []
    for (const refund of refunds) {
      gold += refund.gold
      silver += refund.silver
      if (refund.card.type === 1) flyingCost -= refund.gold + refund.silver
    }
    const elementSurcharge = nextSurcharge - surcharge
    gold -= paidGold + elementSurcharge
    silver -= paidSilver
    surcharge = nextSurcharge
    if (card.type === 1) flyingCost += calc.price
    let overLand = false
    if (card.type === 5) {
      lands += 1
      if (lands === 1) firstLand = card
      const isAllowedSecond = lands === 2 && (id === '10029' ||
        (hasMirage && nameOf(firstLand) !== nameOf(card)))
      overLand = lands > 1 && !isAllowedSecond
    }
    const isTreasureGuard = id === '31010'
    const guardDragons = isTreasureGuard && !hasTreasureGuard
      ? purchases.filter(item => hasClass(item.card, 'Дракон')).map(item => item.card.name)
      : null
    const guardRecruitmentGold = !isTreasureGuard && hasTreasureGuard &&
      gold >= 0 && hasClass(card, 'Дракон') ? 1 : 0
    const gainedGold = (guardDragons?.length ?? 0) + guardRecruitmentGold + (marauder.has(id) ? 1 : 0)
    const gainedSilver = lagomorph.has(id) && !first ? 3 : 0
    const purchase = {
      card, price: calc.price, discounts: calc.discounts, paidGold, paidSilver,
      priceLocked: calc.priceLocked, refundedGold: 0, refundedSilver: 0, refunds,
      gainedGold, gainedSilver, elementSurcharge, guardDragons, guardRecruitmentGold,
      overBudget: gold < 0, overFlight: card.type === 1 && flyingCost > flyingLimit,
      overLand
    }
    purchases.push(purchase)
    bySlot.set(entry.slot, purchase)

    if (isTreasureGuard && !purchase.overBudget) hasTreasureGuard = true
    gold += gainedGold
    silver += gainedSilver
    if (id === '6117') flyingLimit = 30
    if (id === '26090') flyingLimit = Math.max(flyingLimit, 25)
    if (id === '6109') hasMirage = true
  }

  return { gold, silver, flyingCost, flyingLimit, bySlot, warnings: [...warnings] }
}
