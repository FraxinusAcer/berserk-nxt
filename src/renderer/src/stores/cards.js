import memorialElements from '../utils/memorial-elements.json'

export const {sets, sets_rotated, rarities, colors, eliteness, alternatives, user_alternatives, creature_types, collection_counts, orders, art_suffix, icons, tag_colors = {}, tts_options } = window.electron.ipcRenderer.sendSync('get-consts');
export const isMemorial = colors[3] === 'Лес' && colors[7] === 'Нейтрал' && colors[8] === 'Мультистихия'
export const memorialDeckCover = 'back.jpg'
// Memorial IDs describe card data. The existing icon and background classes use NXT keys.
const memorialColorKeys = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 6: 64, 7: 32 }
const rowColors = { 1: '#756027', 2: '#375773', 4: '#425c33', 8: '#496043', 16: '#55446a', 64: '#8a4729' }
const chartColorKeys = isMemorial ? [1, 2, 4, 8, 16, 32, 64] : [1, 2, 4, 8, 16, 32]

const catalog = window.electron.ipcRenderer.sendSync('get-cards')
export const cardsStore = isMemorial ? catalog.map(card => {
  if (Number(card.color) !== 8 || card.elements) return card
  const elements = memorialElements[card.altto ?? card.id]
  return elements ? { ...card, elements } : card
}) : catalog

export function cardColorMatches(card, selected) {
  return selected.length === 0 || selected.includes(String(card.color)) ||
    (isMemorial && Number(card.color) === 8 &&
      (card.elements ?? []).some(element => selected.includes(String(element))))
}

function cardColorKeys(card) {
  if (!card || card.color == null) return []
  const color = Number(card.color)
  if (!isMemorial) return [color]
  const elements = color === 8 ? (card.elements ?? []) : [color]
  return [...new Set(elements.map(element => memorialColorKeys[element]).filter(Boolean))]
}

export function cardColorClass(card) {
  const keys = cardColorKeys(card)
  return keys.length > 1 ? 'bg-multicolor' : `bg-${keys[0] ?? 0}`
}

export function cardColorGradient(card) {
  const keys = cardColorKeys(card)
  return keys.length > 1 ? `linear-gradient(90deg, ${keys.map(key => rowColors[key]).join(', ')})` : undefined
}

export const cards = cardsStore.reduce((ret, card)=> {
  ret[card.id] = card;
  return ret;
}, {})

const classlessLabel = 'Без класса'
const isClassless = value => value === '' || value === classlessLabel

export const classes = Array.from(new Set(["Герой", ...cardsStore.flatMap(card => card.class || [])]))
  .filter(cls => !isClassless(cls))
  .sort()
  .reduce((acc, cls) => {
    acc[cls] = cls;
    return acc;
    }, {"": classlessLabel});

export function cardClassMatches(card, selected) {
  const cardClasses = card.class ?? []
  return selected.length === 0 || selected.some(value => {
    if (isClassless(value)) return cardClasses.every(isClassless)
    if (value === 'Герой') return cardClasses.some(cls => cls.startsWith('Герой'))
    return cardClasses.includes(value)
  })
}

export const costs = Array.from(new Set(cardsStore.map(card => card.cost)))
  .sort((a,b) => a - b)
  .reduce((acc, cost) => {
    acc[cost.toString()] = cost;
    return acc;
    }, {});

export function cardMovement(card) {
  return isMemorial && [1, 2, 3].includes(card.type) ? null : card.move
}

export function cardHealth(card) {
  return isMemorial && [5, 6].includes(card.type) ? null : card.life
}

export function isMemorialLimitedDeck(deck) {
  return isMemorial && (deck?.limited === true || (deck?.tags ?? []).some(tag => tag === 'Драфт' || tag === 'Силед'))
}

export function deckSizeInRange(size, useRange = isMemorial) {
  return size >= 30 && size <= (useRange ? 50 : 30)
}

export const moves = Array.from(new Set(cardsStore.map(card => isMemorial ? cardMovement(card) : card.move || 0).filter(value => value != null)))
  .sort((a,b) => a - b)
  .reduce((acc, move) => {
    acc[move.toString()] = move;
    return acc;
    }, {});

export const lifes = Array.from(new Set(cardsStore.map(card => isMemorial ? cardHealth(card) : card.life || 0).filter(value => value != null)))
  .sort((a,b) => a - b)
  .reduce((acc, life) => {
    acc[life.toString()] = life;
    return acc;
    }, {});

export const min_hits = Array.from(new Set(cardsStore.map(card => card.hit ? card.hit[0] || 0 : 0)))
  .sort((a,b) => a - b)
  .reduce((acc, min_hit) => {
    acc[min_hit.toString()] = min_hit;
    return acc;
    }, {});

export const mid_hits = Array.from(new Set(cardsStore.map(card => card.hit ? card.hit[1] || 0 : 0)))
  .sort((a,b) => a - b)
  .reduce((acc, mid_hit) => {
    acc[mid_hit.toString()] = mid_hit;
    return acc;
    }, {});

export const max_hits = Array.from(new Set(cardsStore.map(card => card.hit ? card.hit[2] || 0 : 0)))
  .sort((a,b) => a - b)
  .reduce((acc, max_hit) => {
    acc[max_hit.toString()] = max_hit;
    return acc;
    }, {});

export const offitial_alternatives = Array.from(new Set(cardsStore.map(card => card.alt)))
  .reduce((acc, alt) => {
    if (alt.startsWith("alt_")) return acc;
    acc[alt] = alt == "" ? "Обычная" : alternatives[alt];
    return acc;
    }, {});

export function byId(card_ids) {
    if (typeof card_ids === 'string')
      return cards[card_ids]
    if (Array.isArray(card_ids))
      return card_ids.map((card_id) => {
        return (typeof card_id === 'string') ? cards[card_id] : card_id
      })
    return card_ids
}


function sortDiff(a, b, sortBy, orderMap = null){
  if (!a) return 1;
  if (!b) return -1;
  if (sortBy === 'asis')
    return orderMap ? orderMap[a.id] - orderMap[b.id] : 0;
  if (sortBy === 'color')
    return (100 * (b.elite ? 1 : 0) + b.cost - 1000 * b.color) - (100 * (a.elite ? 1 : 0) + a.cost - 1000 * a.color);
  if (sortBy === 'rarity')
    return ((b.elite ? 1 : 0) + 100 * b.cost + 1000 * b.rarity) - ((a.elite ? 1 : 0) + 100 * a.cost + 1000 * a.rarity);
  if (sortBy === 'number')
    return (a.set_id * 1000 + a.number) - (b.set_id * 1000 + b.number);
  if (sortBy === 'cost')
    return (1000 * (b.elite ? 1 : 0) + 100 * b.cost + b.color - (1000 * (a.elite ? 1 : 0) + 100 * a.cost + a.color))
  return (1000 * (b.elite ? 1 : 0) + 100 * b.cost + b.color) - (1000 * (a.elite ? 1 : 0) + 100 * a.cost + a.color);
}

export function sortCards(deck, sortBy){
  return deck.map(byId)
    .sort((a, b) => sortDiff(a, b, sortBy))
    .map((card) => card.id)
}

export function groupCards(deck_cards, sortBy = 'cost') {
  const cardCountMap = {};
  const orderMap = {};
  let order = 0;

  deck_cards.forEach(card_id => {
    if (!(card_id in cardCountMap)) {
      cardCountMap[card_id] = 1;
      orderMap[card_id] = order++;
    } else {
      cardCountMap[card_id] += 1;
    }
  });

  return Object.entries(cardCountMap)
      .map(([card_id, count]) => byId(card_id) ? [byId(card_id), count] : [null, card_id])
      .sort((a, b) => sortDiff(a[0], b[0], sortBy, orderMap));
}

// The constructed limit applies to a printed title across issues and alternate artwork.
export function deckCopyKey(card) {
  return isMemorial ? card.name.trim().toLocaleLowerCase('ru') : String(card.id)
}

const memorialCopyLimits = new Map()
if (isMemorial) {
  for (const card of cardsStore) {
    const key = deckCopyKey(card)
    const rules = card.rules_text ?? ''
    const hasSingleCopyRule = /(?:^|[.!?]\s*)не более (?:одного|одной|1)(?: копии)? в колоде/i.test(rules)
    const hasHorde = card.horde || /(?:^|[.!?]\s*)орда(?=\s*[.!?]|$)/i.test(rules)
    const previous = memorialCopyLimits.get(key) ?? 3
    const limit = hasSingleCopyRule || card.copy_limit === 1 ? 1 :
      card.copy_limit === 'unlimited' ? Infinity : hasHorde ? 5 : 3
    memorialCopyLimits.set(key, previous === 1 || limit === 1 ? 1 : Math.max(previous, limit))
  }
}

export function deckCopyLimit(card) {
  if (isMemorial) return memorialCopyLimits.get(deckCopyKey(card)) ?? 3
  return card.copy_limit === 'unlimited' ? Infinity : card.horde ? 6 : 3
}

export function exceedsDeckCopyLimit(card, count) {
  return count > deckCopyLimit(card)
}

export function deckCopyCounts(cardLists) {
  const counts = new Map()
  for (const list of cardLists) {
    for (const id of list) {
      const card = byId(id)
      if (!card) continue
      const key = deckCopyKey(card)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return counts
}

export function totalCardCount(card_lists) {
  const cardCountMap = {};
  card_lists.forEach(list => {
    list.forEach(card_id => {
      if (!(card_id in cardCountMap)) {
        cardCountMap[card_id] = 1
      } else {
        cardCountMap[card_id] += 1
      }
    })
  })
  return cardCountMap
}

export function ungroupCards(card_groups) {
  const flatList = card_groups.reduce((acc, [card, count]) => {
    const cardIds = Array(count).fill(card?.id);
    return acc.concat(cardIds);
    }, []);
  return flatList;
}

export function collectColors(deck_cards) {
  return [...new Set(deck_cards.flatMap(card => cardColorKeys(byId(card))))].sort((a, b) => a - b)
}

export function squadColorSurcharge(deck_cards, darkOnly = false) {
  const elements = collectColors(deck_cards).filter(color => color !== 32)
  if (darkOnly) return elements.length > 1 && elements.includes(memorialColorKeys[5]) ? 1 : 0
  return Math.max(0, elements.length - 1)
}

export function countColors(deck_cards) {
  const counts = Object.fromEntries(chartColorKeys.map(color => [color, 0]))
  for (const card of deck_cards) {
    for (const color of cardColorKeys(byId(card))) {
      if (color in counts) counts[color] += 1
    }
  }
  return counts
}

export function statistics(cards) {
let defs = {'tcount': 0, 'elite': 0, 'uniq': 0, 'lc': 0, 'life': 0, 'ac': 0, 'atk': [0,0,0,0], 'mc': 0, 'move': 0,
  'icons': {'':0,'ova':0,'ovz':0,'ovs':0,'regen':0,'armor':0,'direct':0,'stamina':0,
    'zoo':0,'zot':0,'zom':0,'zoz':0,'zor':0,'zov':0,'zoal':0}}

  return cards.reduce((acc, card) => {
    if(!card) return acc
    acc["tcount"] += 1
    Object.keys(card.icons || {}).forEach(i => acc['icons'][i] += 1)
    if(card.hit && card.hit.length === 3) {
      acc["ac"] += 1
      acc["atk"][0] += card.hit[0]
      acc["atk"][1] += card.hit[1]
      acc["atk"][2] += card.hit[2]
      let matklist = [card.hit[0],card.hit[0],card.hit[0],card.hit[1],card.hit[1],card.hit[2],card.hit[2],card.hit[2],card.hit[2],card.hit[2],card.hit[2]],
      ova = Math.min(card["icons"]["ova"] || 0, 5);
      acc["atk"][3] += matklist.slice(ova, ova+6).reduce((acc, x) => acc + x, 0) / 6;
    }
    if(card.life) {
      acc["lc"] += 1
      acc["life"] += card.life
    }
    if(card.move) {
      acc["mc"] += 1
      acc["move"] += card.move
    }
    acc["elite"] += card.elite == "1" ? 1 : 0;
    acc["uniq"] += card.uniq ? 1 : 0;
    return acc
  }, defs)
}

export function countOfType(deck_cards, key, value) {
  return deck_cards.reduce((acc, card_id) => {
    return acc + (byId(card_id) && byId(card_id)[key] === value ? 1 : 0)
  }, 0)
}

export function groupByCostAndElite(deck_cards) {
  return deck_cards.reduce((acc, card_id) => {
    const card = byId(card_id)
    if(!card) return acc
    if (!acc[card["cost"]]) acc[card["cost"]] = [0,0]
    if(card["elite"]) acc[card["cost"]][0] += 1
    else acc[card["cost"]][1] += 1
    return acc
  }, {})
}
