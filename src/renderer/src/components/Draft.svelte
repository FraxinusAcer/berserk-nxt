<script>
  import { v4 } from 'uuid'
  import { onMount, onDestroy, tick } from 'svelte'
  import { navigate } from '@jamen/svelte-router'
  import { toast } from '@zerodevx/svelte-toast'
  import { sortable } from '../utils/sortable.js'
  import { takeScreenshot } from '../utils/ux.js'
  import { cardsStore } from '../stores/cards.js'
  import { slide } from 'svelte/transition';
  import { quintOut } from 'svelte/easing';


  import {
    popupStore,
    togglePopup,
    showStats,
    setSecondLevelMenu,
    setDeckId,
    loader,
    awaiter,
    changeCardSize
  } from '../stores/interface.js'
  import { shortcuts } from '../utils/shortcuts.js'
  import { draft_driver } from '../stores/help.js'
  import { option_set, settings, settings_loaded, user_decks } from '../stores/user_data.js'
  import {
    getBooster,
    getMemorialBooster,
    getLegacyMemorialBoosterPools,
    getMemorialLimitedReleases,
    getMemorialLimitedSetId,
    getMemorialLimitedPack,
    chooseRainbowDraftPacks,
    doPick,
    doAIPick,
    formatCurrentDate,
    validUserWeights,
    get_karapet_score,
    get_motd_order
  } from '../utils/draft.js'
  import { Random } from '../utils/mersenne'
  import { byId, sets, rarities, groupCards, countOfType, sortCards, collectColors, deckSizeInRange } from '../stores/cards.js'

  import Card from './includes/Card.svelte'
  import Filter from './includes/Filter.svelte'
  import Popup from './includes/Popup.svelte'
  import DeckCharts from './includes/DeckCharts.svelte'

  const options_name = 'draft_options'
  let draft = option_set[options_name]
  let other_options = option_set['other_options']
  const minPlayers = 2
  const maxPlayers = 16
  const playerCounts = Array.from({ length: maxPlayers - minPlayers + 1 }, (_, index) => minPlayers + index)

  const isWeb = window.electron.ipcRenderer.sendSync('get-isweb')
  const isTesting = window.electron.ipcRenderer.sendSync('get-is-testing')
  const isMemorial = rarities[2] === 'Редкая' && rarities[6] === 'Промо'
  const memorialReleases = isMemorial ? getMemorialLimitedReleases(cardsStore, sets) : new Map()
  let legacyMemorialPools
  let retiredMemorialReleases
  const draftSets = isMemorial
    ? [...memorialReleases].map(([id, { name, packs }]) => {
        const [pack] = packs
        const caption = packs.length === 1 && pack.label !== 'Бустер'
          ? ` · ${pack.label} · ${pack.size} карт`
          : ''
        return [id, name + caption]
      })
    : Object.entries(sets).filter(([id]) => Number(id) % 10 === 0)
  let startError = ''

  function validateStart(limit) {
    startError = ''
    if ($draft.variant === 'draft' && !playerCounts.includes($draft.players)) {
      startError = 'Для драфта укажите от 2 до 16 игроков.'
      return false
    }
    if (!isMemorial) return true
    if ($draft.variant === 'draft' && $draft.rainbow) {
      if (rainbowPlan(() => 0).length) return true
      startError = 'Выберите диапазон выпусков, в котором есть бустеры указанного формата.'
      return false
    }
    const selectedSlots = $draft.boosters_set.slice(0, limit)
    if (!selectedSlots.some(Boolean)) {
      startError = 'Выберите хотя бы один выпуск для бустера.'
      return false
    }
    const packSizes = new Set()
    for (const [index, id] of selectedSlots.entries()) {
      if (!id) continue
      const release = memorialReleases.get(id)
      const pack = getMemorialLimitedPack(release, $draft.boosters_sizes?.[index])
      if (!pack) {
        startError = `${release?.name ?? sets[id] ?? id}. В каталоге недостаточно карт для бустера.`
        return false
      }
      packSizes.add(pack.size)
    }
    if (packSizes.size > 1) {
      startError = 'Выберите один формат на весь турнир. Обычные и ПРО-бустеры нельзя смешивать.'
      return false
    }
    return true
  }

  function rainbowPlan(random = () => rng.nextNumber()) {
    return chooseRainbowDraftPacks(memorialReleases, $draft.rainbowFirst, $draft.rainbowLast,
      $draft.rainbowSize ?? 7, $draft.rainbowRounds ?? 5, random)
  }

  function buildBooster(options, index) {
    const planned = options.packPlan?.[index]
    const setId = planned?.id ?? options.boosters_set[index]
    const nextRandom = () => rng.nextNumber()
    if (isMemorial) {
      // Old in-progress drafts retain the same pool for any unopened rounds.
      if (!planned && !Array.isArray(options.boosters_sizes)) {
        legacyMemorialPools ??= getLegacyMemorialBoosterPools(cardsStore, sets)
        return getMemorialBooster(legacyMemorialPools.get(Number(setId)), nextRandom)
      }
      let release = memorialReleases.get(setId)
      if (!release && options.step > 0) {
        retiredMemorialReleases ??= getMemorialLimitedReleases(cardsStore, sets, true)
        release = retiredMemorialReleases.get(setId)
      }
      const pool = getMemorialLimitedPack(release, planned?.size ?? options.boosters_sizes?.[index])
      return getMemorialBooster(pool, nextRandom)
    }
    return getBooster(cardsStore, parseInt(setId), nextRandom, testing_mode)
  }
  const defaultDeckName = (variant) => `${variant === 'draft' ? 'Драфт' : 'Силед'} от ${formatCurrentDate()}`
  let lock_click = false
  let chart_total = true
  let testing_mode = false

  let userMethod = null
  let parsedUserMetod = {}
  $: parsedUserMetod = validUserWeights(userMethod) ? JSON.parse(userMethod) : {}

  let filterPanel = false
  let cardZone = 'all'
  let filteredCards = []
  let exporting = false
  let visible_deck = [], visible_own = true
  $: visible_own = $draft.look_at == null || !$draft.their_cards?.[$draft.look_at] || $draft.variant !== 'draft'
  $: deckCards = visible_own ? $draft.own_cards : $draft.their_cards[$draft.look_at]
  $: visible_deck = deckCards.filter(Boolean)
  $: if ($draft.step !== 5) {
    filterPanel = false
    cardZone = 'all'
  }
  $: draftFilterPool = [...deckCards, ...(visible_own ? $draft.side : [])]
  $: filteredIds = new Set(filteredCards.map(card => card.id))
  $: deckEntries = filterCardEntries(deckCards, $draft.step === 5 && !exporting ? filteredIds : null)
  $: sideEntries = filterCardEntries($draft.side, exporting ? null : filteredIds)
  $: deckPreviewIds = deckEntries.map(({ card }) => card.id)
  $: sidePreviewIds = sideEntries.map(({ card }) => card.id)

  function filterCardEntries(ids, allowed) {
    return byId(ids)
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => card && (!allowed || allowed.has(card.id)))
  }

  const hasPredict = window.electron.ipcRenderer.sendSync('get-haspredictor')

  let rng = new Random()

  onMount(() => {
    if ($draft.step > 0) {
      if(byId([...$draft.own_cards, ...$draft.side]).filter((x) => !x).length) {
        stopDraft()
      } else {
        setSecondLevelMenu(
          $draft.step === 5 ?
            ($draft.variant === 'draft' && $draft.last_boosters && $draft.draft_key === '' ?
              { 'Переиграть' : replayDraft, 'Новый турнир': stopDraft } : {'Новый турнир': stopDraft })
            : { 'Прервать турнир': stopDraft }
        )
      }
    } else {
      document.getElementById('app').classList.add('ellion');
      if (isMemorial) {
        setup({
          show_score: '',
          boosters_set: $draft.boosters_set.map(id => {
            const setId = getMemorialLimitedSetId(id)
            return memorialReleases.has(setId) ? setId : ''
          }),
          boosters_sizes: $draft.boosters_set.map((_, index) =>
            $draft.boosters_sizes?.[index] ?? null
          )
        })
      }
    }
    const startTour = (_event) => {
      draft_driver().drive()
    }
    window.electron.ipcRenderer.on('start-tour', startTour)
    window.electron.ipcRenderer.on('start-draft', (_, draft_data) => openTournament(draft_data))
    loader.set(false)
    awaiter.set({ awaiting: {} })
    return () => {
      loader.set(true)
      setSecondLevelMenu()
      document.getElementById('app').classList.remove('ellion')
      window.electron.ipcRenderer.removeAllListeners('start-tour')
      window.electron.ipcRenderer.removeAllListeners('start-draft')
    }
  })

  const unsubscribeDraft = draft.subscribe(($draft) => {
    if($draft.step === 0) document.getElementById('app').classList.add('ellion');
    else document.getElementById('app').classList.remove('ellion');
    if ($settings_loaded['settings'])
      settings.update(($settings) => {
        return { ...$settings, draft_options: $draft }
      })
    userMethod = $draft.user_method
  })

  onDestroy(unsubscribeDraft)

  function updateUserMethod() {
    draft.update(($draft) => {
      $draft.user_method = userMethod
      return $draft
    })
  }

  function setup(new_data) {
    draft.update((draft) => {
      return { ...draft, ...new_data }
    })
  }

  $: if ($draft.step === 0 && !playerCounts.includes($draft.players)) {
    const players = Number.isFinite($draft.players)
      ? Math.min(maxPlayers, Math.max(minPlayers, Math.round($draft.players)))
      : 8
    setup({ players })
  }

  function loadDraft() {
    openTournament(window.electron.ipcRenderer.sendSync('load-draft'))
  }

  function openTournament(file) {
    if (!file) return
    startError = ''
    if (Array.isArray(file)) {
      if (!replayDraft(null, file)) startError = 'В файле нет подходящих бустеров.'
      return
    }
    if (file.format !== 'memorial-limited-v1' || !restoreTournament(file)) {
      startError = 'Не удалось восстановить турнир из файла.'
    }
  }

  function validCards(ids) {
    return Array.isArray(ids) && ids.every(id => typeof id === 'string' && byId(id))
  }

  function validRound(round) {
    return Array.isArray(round) && playerCounts.includes(round.length) &&
      round.every(pack => validCards(pack) && pack.length > 0 && pack.length === round[0].length)
  }

  function tournamentFile() {
    const { variant, players, draft_id, name, own_cards, side, their_cards, last_boosters, last_full_draft } = $draft
    return { format: 'memorial-limited-v1', variant, players, draft_id, name,
      own_cards, side, their_cards, last_boosters, last_full_draft }
  }

  function restoreTournament(file) {
    const { variant, players, draft_id, name, own_cards, side, their_cards, last_boosters, last_full_draft } = file
    if (!['draft', 'siled'].includes(variant) || !playerCounts.includes(players) ||
        !validCards(own_cards) || !validCards(side) || !validCards(last_full_draft) ||
        !Array.isArray(their_cards) || !their_cards.every(validCards) ||
        (variant === 'draft' && (their_cards.length !== players - 1 ||
          !Array.isArray(last_boosters) || last_boosters.length > 6 || !last_boosters.some(validRound) ||
          last_boosters.some(round => round !== null && (!validRound(round) || round.length !== players))))) return false

    setup({
      variant, players, draft_id: typeof draft_id === 'string' && draft_id ? draft_id : v4(),
      name: typeof name === 'string' && name.trim() ? name : defaultDeckName(variant),
      own_cards, side, their_cards, last_full_draft,
      last_boosters: variant === 'draft' ? last_boosters : null, step: 5, look_at: null,
      current_booster: -1, boosters: [], draft_key: '', new_draft_key: '', packPlan: null, replay: false
    })
    setSecondLevelMenu(variant === 'draft' ? { 'Переиграть': replayDraft, 'Новый турнир': stopDraft }
      : { 'Новый турнир': stopDraft })
    return true
  }

  function replayDraft(_event, last_boosters = null) {
    const rounds = last_boosters ?? $draft.last_boosters
    if (!Array.isArray(rounds) || rounds.length > 6) return false
    const first = rounds.findIndex(validRound)
    if (first < 0 || rounds.some(round => round != null && (!validRound(round) || round.length !== rounds[first].length))) return false
    draft.update((draft) => {
      const boosters = JSON.parse(JSON.stringify(rounds[first]))
      const copiedRounds = JSON.parse(JSON.stringify(rounds))
      setSecondLevelMenu({ 'Прервать турнир': stopDraft })
      return {
        ...draft,
        ...(isMemorial ? { variant: 'draft' } : {}),
        players: draft.show_score === '3' ? 8 : boosters.length,
        method: draft.show_score === '3' ? 'motd2' : draft.method,
        draft_key: '',
        new_draft_key: '',
        last_draft_key: [draft.draft_key, ...draft.last_draft_key].slice(0,10),
        draft_id: v4(),
        step: 4,
        boosters,
        current_booster: first,
        name: defaultDeckName('draft'),
        own_cards: [],
        side: [],
        look_at: null,
        their_cards: Array.from({ length: boosters.length-1 }, () => []),
        last_boosters: copiedRounds,
        last_full_draft: null,
        replay: true
      }
    })
    doIAMagic()
    return true
  }

  function beginDraft() {
    if (!validateStart($draft.variant === 'draft' ? 4 : $draft.boosters_set.length)) return
    setSecondLevelMenu({ 'Прервать турнир': stopDraft })
    awaiter.set({ awaiting: {} })
    const name = defaultDeckName($draft.variant)
    draft.update((draft) => {
      draft = { ...draft, name, packPlan: isMemorial && draft.variant === 'draft' && draft.rainbow ? rainbowPlan() : null }
      draft.current_booster = -1
      draft.last_draft_key = [draft.draft_key, ...draft.last_draft_key].slice(0,10)
      if(draft.show_score === '3' && !isWeb) {
        if(draft.variant === 'siled') setSecondLevelMenu({ 'Начать новый': breakDraft })
        draft.players = 8
        draft.method = 'motd2'
        draft.draft_key = draft.new_draft_key.replaceAll('\n', '')
        rng = new Random(fnv1a(draft.draft_key || '0'))
      } else {
        draft.new_draft_key = ''
        draft.draft_key = ''
      }
      if (draft.variant === 'draft') {
        let [boosters, current_booster, last_boosters] = generateBoosters({...draft, replay: false}, [null,null,null,null])
        return {
          ...draft,
          draft_id: v4(),
          step: 4,
          boosters,
          current_booster,
          own_cards: [],
          side: [],
          last_full_draft: null,
          their_cards: Array.from({ length: boosters.length-1 }, () => []),
          look_at: null,
          last_boosters,
          replay: false
        }
      } else {
        if (isMemorial) setSecondLevelMenu({ 'Новый турнир': stopDraft })
        const boosters = draft.boosters_set.flatMap((set_id, index) =>
          set_id !== '' ? buildBooster(draft, index) : []
        )
        return {
          ...draft,
          draft_id: v4(),
          step: 5,
          boosters,
          current_booster: -1,
          own_cards: [],
          side: boosters.flat(),
          last_full_draft: boosters.flat(),
          their_cards: [],
          look_at: null,
          last_boosters: null,
          replay: false
        }
      }
    })
    doIAMagic()
  }

  function continueDraft() {
    if (!can_continue_draft) return
    setSecondLevelMenu({ 'Прервать турнир': stopDraft })
    if ($draft.current_booster > -1) setup({ step: 4 })
    else setup({ step: 5 })
  }

  function stopDraft() {
    toast.pop(0)
    setSecondLevelMenu()
    setup({
      step: 0,
      packPlan: null,
      ...(isMemorial ? {
        boosters_set: $draft.boosters_set.map(id => getMemorialLimitedSetId(id))
      } : {})
    })
    awaiter.set({ awaiting: {} })
  }

  async function breakDraft() {
    if(await window.electron.ipcRenderer.invoke('confirm-dialog', '', "Если не закончил и не сохранил колоду, повторить набор не получится. Уверен, что готов завершить?", ['Отмена', 'Да, завершить']) !== 1) return
    toast.pop(0)
    setSecondLevelMenu()
    setup({ step: 0, draft_key: '', new_draft_key: '', last_draft_key: [$draft.draft_key, ...$draft.last_draft_key].slice(0,10), boosters: [], last_boosters: [] })
    awaiter.set({ awaiting: {} })
  }

  function generateBoosters(draft, last_boosters) {
    if (isMemorial && draft.replay) {
      // Exported drafts carry the packs per round. They may outlive their setup.
      while (++draft.current_booster < draft.last_boosters?.length && !draft.last_boosters[draft.current_booster]) {}
    } else {
      while (
        ++draft.current_booster < (draft.packPlan?.length ?? draft.boosters_set.length) &&
        !draft.packPlan && draft.boosters_set[draft.current_booster] == ''
      ) {}
    }
    const limit = isMemorial && draft.replay ? draft.last_boosters?.length ?? 0 : draft.packPlan?.length ?? draft.boosters_set.length
    let boosters = []
    const manualDraft = !draft.packPlan && !(isMemorial && draft.replay)
    if (draft.current_booster >= limit || (manualDraft && draft.variant === 'draft' && draft.current_booster > 3)) {
      setSecondLevelMenu(
        (draft.last_boosters && draft.draft_key === '') ? { 'Переиграть' : replayDraft, 'Новый турнир': stopDraft } : {'Новый турнир': breakDraft }
        )
      return [boosters, -1, last_boosters]
    }

    if(draft.replay) {
      if(draft.last_boosters && draft.last_boosters[draft.current_booster]){
        boosters = JSON.parse(JSON.stringify(draft.last_boosters[draft.current_booster]))
        last_boosters = draft.last_boosters
      } else
        return [boosters, -1, last_boosters]
    } else {
      for (let i = 0; i < draft.players; i++)
        boosters.push(buildBooster(draft, draft.current_booster))
      last_boosters[draft.current_booster] = JSON.parse(JSON.stringify(boosters))
    }

    return [boosters, draft.current_booster, last_boosters]
  }

  async function sendPickToServer(pickData) {
    if(isMemorial || $draft.variant !== 'draft') return
    try {
      const response = await fetch(`https://berserk-nxt.ru/api/draft${$draft.show_score === '2' ? '_good' : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pickData)
      })
      if (!response.ok) console.error('Ошибка при отправке пика:', response.statusText)
    } catch (err) {
      console.error('Ошибка сети или fetch:', err)
    }
  }

  async function doIAMagic(){
    if(isMemorial || $draft.variant !== 'draft' || $draft.show_score !== '1') return
    if(!$draft.boosters[0] || $draft.boosters[0].length < 1) return
    try {
      const booster = [...$draft.boosters[0]]
      toast.pop(0)
      let message = []
      if(hasPredict){
        const res = await window.electron.ipcRenderer.invoke('predict-pick', $draft.own_cards.filter((x) => x), booster)
        const variants = Object.entries(res.predictions).sort(([,a],[,b]) => b - a).slice(0, 3)
          .map(([opt, perc]) => `<b>${byId(opt)['name']}</b> <sup style="font-size: 70%">${Math.round(perc*100)}%</sup>`)
          .join(', ');
        message.push(`AI: ${variants}`)
      }
      message.push(`Статистика MotD: <b>${byId(booster[doPick(byId(booster), 'motd2')])['name']}</b>`)
      message.push(`Модель Карапета: <b>${byId(booster[doPick(byId(booster), 'karapet')])['name']}</b>`)
      toast.push(message.join('<br />'), {initial: 0})
    } catch (err) {
      console.error('Ошибка сети или fetch:', err)
    }
  }

  function createBotMap(size) {
    const map = {};
    for (let i = 0; i < size; i++) {
      map[i] = `Бот ${i + 1}`;
    }
    return map;
  }

  async function boosterCardClick(index) {
    if(lock_click) return
    lock_click = true

    let step = $draft.step
    let current_booster = $draft.current_booster
    let boosters = $draft.boosters
    const booster = [...boosters[0]]
    let [picked_card] = boosters[0].splice(index, 1)
    let own_cards = [...$draft.own_cards]
    let last_full_draft = $draft.last_full_draft
    let side = [...$draft.side]
    let last_boosters = $draft.last_boosters
    let their_cards = JSON.parse(JSON.stringify($draft.their_cards))

    awaiter.set({...awaiter, awaiting: createBotMap($draft.players-1)})
    sendPickToServer({
      draft_id: $draft.draft_id,
      context: own_cards,
      options: booster,
      choice: picked_card,
      user_uuid: $draft.user_uuid
    })

    await Promise.all(
      Array.from({ length: $draft.players - 1 }).map((_, idx) => {
        const i = idx + 1;
        return (async () => {
          let pick_index
          if (isMemorial) {
            pick_index = Math.floor(Math.random() * boosters[i].length)
          } else if ($draft.method === 'ai') {
            pick_index = await doAIPick(their_cards[i - 1], byId(boosters[i]))
          } else {
            pick_index = doPick(byId(boosters[i]), $draft.method, $draft.user_method)
          }
          const [pick_card] = boosters[i].splice(pick_index, 1)
          their_cards[i - 1].push(pick_card)
          awaiter.update((awaiter) => {
            delete awaiter.awaiting[i - 1]
            if (Object.keys(awaiter.awaiting).length === 0) lock_click = false
            return { ...awaiter, awaiting: { ...awaiter.awaiting } }
          })
        })()
      })
    )

    if (boosters[0].length == 0) {
      [boosters, current_booster, last_boosters] = generateBoosters($draft, $draft.last_boosters)
      if (current_booster == -1) {
        toast.pop(0)
        step = 5
        side = [...own_cards, picked_card]
        own_cards = []
        last_full_draft = JSON.parse(JSON.stringify(side))
        awaiter.set({ awaiting: {} })
      } else {
        own_cards.push(picked_card)
      }
    } else {
      boosters = [boosters.pop(), ...boosters]
      own_cards.push(picked_card)
    }

    draft.update((draft) => {
      return { ...draft, own_cards, side, their_cards, boosters, current_booster, last_boosters, last_full_draft, step }
    })

    doIAMagic()
  }

  function deckCardClick(index) {
    if ($draft.step === 5 && $draft.look_at === null) {
      draft.update((draft) => {
        let [picked_card] = draft.own_cards.splice(index, 1)
        return { ...draft, own_cards: draft.own_cards, side: [...draft.side, picked_card] }
      })
    }
  }

  function sideCardClick(index) {
    if ($draft.step === 5) {
      draft.update((draft) => {
        let [picked_card] = draft.side.splice(index, 1)
        return { ...draft, side: draft.side, own_cards: [...draft.own_cards, picked_card] }
      })
    }
  }

  function moveCards(toDeck) {
    draft.update((draft) => {
      const own_cards = toDeck ? [...draft.own_cards, ...draft.side] : []
      const side = toDeck ? [] : [...draft.side, ...draft.own_cards]
      return { ...draft, own_cards: own_cards, side: side }
    })
  }

  function saveDeck(name, cards, side, deal) {
    if (!$draft.draft_id) setup({ draft_id: v4() })
    const id = visible_own ? $draft.draft_id : `${$draft.draft_id}-bot-${$draft.look_at}`
    let index = 0
    user_decks.update(state => {
      const current = state.decks.findIndex(item => item.id === id)
      const previous = state.decks[current]
      const entry = {
        ...previous, id, name, cards: [...cards], side: [...side], date: Date.now(),
        ...(isMemorial && { limited: true }),
        tags: previous?.tags ?? [$draft.variant === 'draft' ? 'Драфт' : 'Силед']
      }
      if (current < 0) return { ...state, decks: [entry, ...state.decks] }
      index = current
      return { ...state, decks: state.decks.map((item, position) => position === index ? entry : item) }
    })
    setDeckId(index)

    if(deal) {
      option_set['deal_options'].update(($options) => {
        return {...$options, deck_id: null}
      })
    }

    navigate(deal ? '/app/deal/' : '/app/deckbuilder/')
  }

  function sortDraft(sortBy) {
    draft.update(($draft) => {
      return {
        ...$draft,
        own_cards: sortCards($draft.own_cards, sortBy),
        side: sortCards($draft.side, sortBy),
        their_cards: $draft.their_cards.map((deck) => sortCards(deck, sortBy))
      }
    })
  }

  function pickHint(card) {
    if(isMemorial || !card) return null
    if ($draft.show_score !== '1' || !$draft.boosters[0]?.length) return null
    if ($draft.variant == 'siled' || $draft.method == 'karapet')
      return get_karapet_score(card.set_id, card.number) || '—'
    if ($draft.method == 'motd' || $draft.method == 'motd2' || $draft.method == 'ai') {
      const index = get_motd_order(card.set_id, card.number)
      return index > -1 ? (10 - index / 25).toFixed(1) : '—'
    }
    if ($draft.method == 'user') {
      const index = parsedUserMetod[card.set_id].indexOf(card.number)
      return index > -1 ? (10 - index / 25).toFixed(1) : '—'
    }
    return null
  }

  function boosterCardDragUpdate(drag_index, index) {
    draft.update((draft) => {
      const [booster, ...other] = draft.boosters
      const new_booster = [...booster]
      const element = new_booster.splice(drag_index, 1)[0]
      new_booster.splice(index, 0, element)

      return { ...draft, boosters: [new_booster, ...other] }
    })
  }

  function reorderCards(cards, entries, from, to) {
    const reordered = entries.map(({ index }) => cards[index])
    const [card] = reordered.splice(from, 1)
    if (card === undefined) return cards
    reordered.splice(to, 0, card)
    const updated = [...cards]
    entries.forEach(({ index }, position) => { updated[index] = reordered[position] })
    return updated
  }

  function deckCardDragUpdate(from, to) {
    const reordered = reorderCards(deckCards, deckEntries, from, to)
    draft.update(draft => {
      if (visible_own) return { ...draft, own_cards: reordered }
      const their_cards = [...draft.their_cards]
      their_cards[draft.look_at] = reordered
      return { ...draft, their_cards }
    })
  }

  async function screenshotDeck(event) {
    exporting = true
    await tick()
    try {
      takeScreenshot('#own-cards', getDeckName(), groupCards(visible_deck, 'asis'),
        visible_own ? groupCards($draft.side, 'asis') : [], "", event.shiftKey, $other_options.screenshot_size)
    } finally {
      exporting = false
    }
  }

  function getDeckName(){
    return visible_own ?
      ($draft.name || defaultDeckName($draft.variant)) :
      `${$draft.variant === 'draft' ? 'Драфт' : 'Силед'} от ${formatCurrentDate()} (бот ${$draft.look_at + 1})`
  }

  async function createNewGame(){
    if (!validateStart(4)) return
    const last_boosters = []
    const packPlan = isMemorial && $draft.rainbow ? rainbowPlan() : null
    const options = { ...$draft, packPlan }
    for(let j = 0; j < (packPlan?.length ?? 4); j++) {
      if(!packPlan && !$draft.boosters_set[j]) continue;
      let boosters = []
      for (let i = 0; i < $draft.players; i++)
        boosters.push(buildBooster(options, j))
      last_boosters.push(JSON.parse(JSON.stringify(boosters)))
    }

    await window.electron.ipcRenderer.send(
        'save-draft',
        null,
        last_boosters,
        `Драфт от ${formatCurrentDate()}`
    )

    replayDraft(null, last_boosters)
  }

  function fnv1a(str) {
    let hash = 0x811c9dc5
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i)
      hash = (hash * 0x01000193) >>> 0
    }
    return hash
  }

  let valid_draft_key = false
  $: valid_draft_key = $draft.new_draft_key.length === 64 && /^[0-9a-fA-F]+$/.test($draft.new_draft_key) && !$draft.last_draft_key.includes($draft.new_draft_key)

  let can_start_draft = false
  $: can_start_draft = $draft.show_score !== '3' || valid_draft_key

  let can_continue_draft = false
  $: can_continue_draft = ($draft.last_boosters && $draft.last_boosters.length > 0)
      && $draft.step === 0
      && ($draft.show_score !== '3' || (valid_draft_key && $draft.new_draft_key === $draft.draft_key))

  let current_booster = $draft.boosters[0]
  $: current_booster = $draft.boosters && $draft.boosters.length > 0 ? $draft.boosters[0] : []
</script>

{#if $draft.step <= 3}
  <!-- a href="https://t.me/freemen_cup" target="_blank" id="ellion">&nbsp;</a>
  <a href="https://t.me/freemen_cup" target="_blank" id="ellion2">&nbsp;</a>
  <a href="https://t.me/freemen_cup" target="_blank" id="ellion-text1">&nbsp;</a>
  <a href="https://t.me/freemen_cup" target="_blank" id="ellion-text">&nbsp;</a>
  <a href="https://t.me/freemen_cup" target="_blank" id="ellion-text2">&nbsp;</a -->
  <section
    class="content draft_form"
    use:shortcuts={{ keyboard: true }}
    on:action:close={() => {
      if (!$popupStore.isOpen) continueDraft()
    }}
  >
    <!-- nav>
    <ul>
      <li class:current={$draft.step === 0}><span>Начало</span></li>
      <li class:current={$draft.step === 1}><span>Параметры</span></li>
      <li class:current={$draft.step === 2}><span>Подключение</span></li>
    </ul>
  </nav -->
    <article style="margin: 1em 0 -1.5em 0">
      {#if $draft.step === 0}
        <fieldset>
          <label>
            <div style="display: flex; grid-gap: 1vw; margin-top: .5em">
              <select bind:value={$draft.variant} class="driver-tournir-type" style="width: 12em">
                <option value="draft">Драфт</option>
                <option value="siled">Силед</option>
              </select>
              {#if !isMemorial}
                <select bind:value={$draft.show_score} class="driver-train-mode">
                  <option value="1">Обучение с ботами</option>
                  <option value="">Тренировка с ботами</option>
                  <option value="2">Турнир с ботами</option>
                  {#if !isWeb}<option value="3">Турнир через Шарля де Лорма</option>{/if}
                  <!-- option value="2">Он-лайн турнир</!option -->
                </select>
              {/if}
            </div>
          </label>
          {#if $draft.show_score === '3'}
          <label>
            Ключ подтверждения турнира:
            <input type="text" {...($draft.new_draft_key === '' ? {} : { 'aria-invalid': valid_draft_key ? "false" : "true" })} bind:value={$draft.new_draft_key} style="font-size: 80%" />
            {#if $draft.new_draft_key !== '' && !valid_draft_key}
              <div style="margin-top: -1em; font-size: 80%; font-style: italic; color: rgb(150, 74, 80)">Ключ недействителен или уже использовался</div>
            {/if}
          </label>
          <p style="font-family: Georgia, Times New Roman, serif; font-style: italic; font-size: 90%; line-height: 1.2em;">
            Этот режим используется для проведения рейтинговых турниров через <a href="https://t.me/charles_de_lorme_bot" target="_blank">бот Шарль де Лорм</a>.
          </p>
          {/if}
          {#if $draft.variant === 'draft' && $draft.show_score !== '3'}
            <label>
              Укажи число игроков, {$draft.players - 1} мест{#if $draft.players == 2}о{:else if $draft.players <= 5}а{/if}
              {#if $draft.players == 2}займёт бездушный робот{:else}займут бездушные роботы{/if}:
              <div style="display: flex; grid-gap: 1vw; margin-top: .5em">
                <select aria-label="Число игроков" bind:value={$draft.players} style="width: 13em">
                  {#each playerCounts as players}
                    <option value={players}>{players}</option>
                  {/each}
                </select>
                {#if !isMemorial}
                  <select bind:value={$draft.method} class="driver-tournir-model">
                    {#if $settings['other_options']?.ai}<option value="ai">Кровавый оракул AI (альфа)</option>{/if}
                    <option value="motd">Статистика MotD.ru (хаотичный)</option>
                    <option value="motd2">Статистика MotD.ru (фиксированный)</option>
                    <option value="karapet">Модель Карапета</option>
                    <option value="user">Модель пользователя</option>
                  </select>
                {/if}
              </div>
              {#if !isMemorial && $draft.method == 'user'}
                <textarea
                  bind:value={userMethod}
                  on:input={updateUserMethod}
                  aria-invalid={!validUserWeights(userMethod)}
                ></textarea>
              {/if}
            </label>
          {/if}
        </fieldset>
        <fieldset>
          <legend>
            {isMemorial ? 'Выберите выпуски для раздачи' : 'Выбери количество и тип бустеров:'}
          </legend>
          {#if isMemorial && $draft.variant === 'draft'}
            <label><input type="checkbox" bind:checked={$draft.rainbow} /> Радужный драфт</label>
          {/if}
          {#if isMemorial && $draft.variant === 'draft' && $draft.rainbow}
            <label>От выпуска
              <select aria-label="Первый выпуск диапазона" bind:value={$draft.rainbowFirst}>
                <option value="">Первый доступный</option>
                {#each draftSets as [id, label]}<option value={id}>{label}</option>{/each}
              </select>
            </label>
            <label>До выпуска
              <select aria-label="Последний выпуск диапазона" bind:value={$draft.rainbowLast}>
                <option value="">Последний доступный</option>
                {#each draftSets as [id, label]}<option value={id}>{label}</option>{/each}
              </select>
            </label>
            <label>Формат
              <select aria-label="Формат радужного драфта" bind:value={$draft.rainbowSize}>
                <option value={7}>Обычные бустеры</option>
                <option value={12}>ПРО-бустеры</option>
              </select>
            </label>
            <label>Туры
              <select aria-label="Число туров" bind:value={$draft.rainbowRounds}>
                {#each [1, 2, 3, 4, 5, 6] as count}<option value={count}>{count}</option>{/each}
              </select>
            </label>
          {:else}
          {#each $draft.variant == 'draft' ? $draft.boosters_set.slice(0, 4) : $draft.boosters_set as value, index (index)}
              {@const packs = isMemorial ? memorialReleases.get(value)?.packs ?? [] : []}
              <div class:memorial-booster-slot={isMemorial}>
                <select
                  name={`booster-${index}`}
                  aria-label={`Выпуск для бустера ${index + 1}`}
                  bind:value={$draft.boosters_set[index]}
                  style={isMemorial ? undefined : "margin-bottom: .3em"}
                >
                  {#if index || isMemorial}<option value="">{index ? '' : 'Выберите выпуск'}</option>{/if}
                  {#each draftSets as [key, set_name]}
                    <option value={key}>{set_name}</option>
                  {/each}
                </select>
                {#if packs.length > 1}
                  <select
                    aria-label={`Формат бустера ${index + 1}`}
                    value={getMemorialLimitedPack(memorialReleases.get(value), $draft.boosters_sizes?.[index])?.size}
                    on:change={(event) => {
                      const boosters_sizes = [...($draft.boosters_sizes ?? [])]
                      boosters_sizes[index] = Number(event.currentTarget.value)
                      setup({ boosters_sizes })
                    }}
                  >
                    {#each packs as pack}
                      <option value={pack.size}>{pack.label} · {pack.size} карт</option>
                    {/each}
                  </select>
                {/if}
              </div>
            {/each}
          {/if}
        </fieldset>
        {#if startError}<p role="alert">{startError}</p>{/if}
        {#if isTesting && !isMemorial}
          <div style="margin: -1em 0 1em">
            <label>
              <input type="checkbox" bind:checked={testing_mode} /> Тестовый режим (повышенный шанс на ультры)
            </label>
          </div>
        {/if}
        <div class="button-container" style="display: flex; justify-content: space-between; text-align: right">
          {#if $draft.show_score !== '3'}
          <span>
            <button class="secondary" on:click={continueDraft} style:visibility={can_continue_draft ? "visible" : "hidden"}
                >Продолжить прошлый</button>
          </span>
          <span>
            <button class="secondary" on:click={loadDraft}>Загрузить драфт</button>
          </span>
          <span><button on:click={(e) => { e.shiftKey ? createNewGame() : beginDraft() } }>Начать турнир</button></span>
          {:else}
            {#if can_continue_draft}
              <span><button class="secondary" on:click={() => { breakDraft() } }>Отменить турнир</button></span>
              <span><button on:click={() => { continueDraft() } }>Продолжить турнир</button></span>
            {:else}
              <span></span>
              <span><button disabled={!can_start_draft} on:click={() => { beginDraft() } }>Начать турнир</button></span>
            {/if}
          {/if}
        </div>
      {:else if $draft.step === 1}
        <label>
          Ключ подключения ({#if $draft.type === 'host'}передай его всем участникам турнира{:else}возьми
            его у организатора{/if}):
          <input
            type="text"
            name="text"
            placeholder="Ключ подключения..."
            aria-label="Text"
            bind:value={$draft.key}
          />
        </label>
        <div class="button-container">
          <button class="secondary" on:click={stopDraft}>Назад</button>
          <button
            class="right"
            on:click={() => {
              setup({ step: 2 })
            }}>Дальше</button
          >
        </div>
      {:else if $draft.step === 2}
        {#if $draft.type == 'host'}
          <div>
            <p>Дождитесь подключения всех участников</p>
            <ul style="margin-bottom: 2em">
              <li>{$draft.name} (это ты)</li>
              {#each $draft.boosters.slice(1) as user}
                <li>
                  {#if user == null}ИИ Бот <em>(или ждем участника)</em>{:else}{user.name}{/if}
                </li>
              {/each}
            </ul>
          </div>
          <div class="button-container">
            <button
              class="secondary"
              on:click={() => {
                setup({ step: 1 })
              }}>Назад</button
            >
            <button
              class="right"
              on:click={() => {
                setup({ step: 4 })
              }}>Старт</button
            >
          </div>
        {:else}
          <div>
            <p>Дождитесь начала от организатора</p>
          </div>
          <div class="button-container">
            <button
              class="secondary"
              on:click={() => {
                setup({ step: 1 })
              }}>Назад</button
            >
          </div>
        {/if}
      {/if}
    </article>
  </section>
{:else}
{#if $showStats.isOpen}
    <aside class="stats" transition:slide={{ duration: 150, easing: quintOut }} class:has_left={false} class:has_right={$draft.step === 5} class:no_columns={true}>
      {#if $draft.show_score !== '2' && $draft.show_score !== '3'}
        {#key visible_deck}
          <DeckCharts deck={visible_deck} bind:chart_total />
        {/key}
      {/if}
    </aside>
{/if}
{#if $draft.step === 5}
  <Filter options_name="limited_filters" pool={draftFilterPool} bind:matches={filteredCards} bind:showPanel={filterPanel} />
  <aside class="right">
    <section>
      <details class="dropdown driver-actions" id="select-cards-action">
        <summary>{#if $draft.look_at === null}Моя колода{:else}Колода бота #{$draft.look_at + 1}{/if}</summary>
        <ul>
          <li><button class="a" on:click|preventDefault={() => { draft.set({...$draft, look_at: null}); document.getElementById('select-cards-action').removeAttribute('open') }}>Моя колода</button></li>
          {#if $draft.variant == 'draft'}
          {#each Array($draft.players-1) as _, i}
            <li><button class="a" on:click|preventDefault={() => { draft.set({...$draft, look_at: i}); cardZone = 'all'; document.getElementById('select-cards-action').removeAttribute('open') }}>Колода бота #{i + 1}</button></li>
          {/each}
          {/if}
        </ul>
      </details>

      <input type="text" style={`display: ${$draft.look_at === null ? '': 'none'}`} bind:value={$draft.name} class="diver-deck-name" />

      {#if $draft.look_at === null}
      <div style="margin: 0 0 1em">
        {#if $draft.own_cards.length == 0}
          <p class="actions">
            <button
              class="outline"
              on:click={() => {
                moveCards(true)
              }}>Всё в колоду</button
            >
          </p>
        {:else if $draft.side.length == 0}
          <p class="actions">
            <button
              class="outline"
              on:click={() => {
                moveCards(false)
              }}>Всё в сайд</button
            >
          </p>
        {/if}
      </div>
      {/if}

      <details class="dropdown driver-actions" id="own-cards-action">
        <summary>Отсортировать</summary>
        <ul>
          <li>
            <button class="a"
              use:shortcuts
              on:action:primary={() => {
                document.getElementById('own-cards-action').removeAttribute('open')
                sortDraft('color')
              }}>Стихия</button
            >
          </li>
          <li>
            <button class="a"
              use:shortcuts
              on:action:primary={() => {
                document.getElementById('own-cards-action').removeAttribute('open')
                sortDraft('cost')
              }}>Стоимость</button
            >
          </li>
          <li>
            <button class="a"
              use:shortcuts
              on:action:primary={() => {
                document.getElementById('own-cards-action').removeAttribute('open')
                sortDraft('rarity')
              }}>Редкость</button
            >
          </li>
        </ul>
      </details>

      <button class="outline" aria-expanded={filterPanel} on:click={() => filterPanel = !filterPanel}>Фильтры</button>
      {#if visible_own}
        <label>Показывать
          <select aria-label="Часть колоды" bind:value={cardZone}>
            <option value="all">Все карты</option>
            <option value="deck">Основная колода ({$draft.own_cards.length})</option>
            <option value="side">Сайд ({$draft.side.length})</option>
          </select>
        </label>
      {/if}

      <div class="deck_stats draft-deck-stats">
        <span class="draft-deck-colors"
          >{#each collectColors(visible_deck) as color}<span class={`color color-${color}`}
            ></span>{/each}</span
        >
        <span class="elite">
          <span class="elite-gold">{countOfType(visible_deck, 'elite', true)}</span>
          <span class="elite-silver">{countOfType(visible_deck, 'elite', false)}</span>
        </span>
        <h4 class="draft-deck-count">
          <span class:out-of-range={!deckSizeInRange(visible_deck.length, isMemorial)}
            >{visible_deck.length}</span
          > / {isMemorial ? '30–50' : '30'}
        </h4>
      </div>

      <div class="diver-deck-edit" style="margin-top: 1em">
        <p class="actions">
          <button
            class="outline"
            disabled={visible_deck.length === 0}
            on:click={(_e) => {
              saveDeck(getDeckName(), visible_deck, visible_own ? $draft.side: [], true)
            }}>Раздать колоду</button
          >
        </p>
        <div
          style="display: flex; justify-content: space-between; width: 100%; margin-top: 10px;"
        >
          {#if $draft.show_score !== '3'}
          <button
            style="width: 100%;"
            disabled={visible_deck.length === 0}
            on:click={(_e) => {
              saveDeck(getDeckName(), visible_deck, visible_own ? $draft.side: [], false)
            }}>Сохранить</button
          >
          <button
            class="outline"
            aria-label="Сохранить в TTS"
            title="Сохранить в TTS"
            style="padding: 5px; height: 45px;  margin-left: 10px;"
            disabled={visible_deck.length === 0}
            on:click={() => {
              window.electron.ipcRenderer.send(
                'save-deck',
                byId(visible_deck),
                getDeckName(),
                'tts',
                $draft.variant === 'draft' ? 'Драфт' : 'Силед',
                byId($draft.last_full_draft),
                $draft.draft_key,
                visible_own ? byId($draft.side) : []
              )
            }}
          >
            <svg
              width="32"
              height="32"
              viewBox="0 0 50.8 50.8"
              style="fill: none;"
              xml:space="preserve"
              ><path
                d="M5.821 24.871h39.158v20.108H5.821z"
                style="fill:none;stroke:#ffffff;stroke-width:3.175;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:none;stroke-opacity:1"
              /><path
                d="M14.949 5.82h20.902M8.864 18.52h33.072m-30.03-6.35h26.988"
                style="fill:#000000;stroke:#ffffff;stroke-width:3.175;stroke-linecap:round;stroke-dasharray:none;stroke-opacity:1"
              /></svg
            >
          </button>
          {:else}
          <button
            style="width: 100%;"
            disabled={visible_deck.length === 0}
            on:click={() => {
              window.electron.ipcRenderer.send(
                'save-deck',
                byId(visible_deck),
                getDeckName(),
                'tts',
                $draft.variant === 'draft' ? 'Драфт' : 'Силед',
                byId($draft.last_full_draft),
                $draft.draft_key,
                visible_own ? byId($draft.side) : []
              )
            }}>Сохранить в TTS</button>
          {/if}
          <button
            class="outline"
            aria-label="Сохранить в JPG"
            title="Сохранить в JPG"
            style="padding: 5px; height: 45px;  margin-left: 10px;"
            disabled={visible_deck.length === 0}
            on:click={(e) => {
              screenshotDeck(e)
            }}
          >
            <svg width="32" height="32" viewBox="0 0 192 192" fill="none"
              ><path
                fill="#ffffff"
                d="M60 50v6a6 6 0 0 0 4.8-2.4L60 50Zm12-16v-6a6 6 0 0 0-4.8 2.4L72 34Zm60 16-4.8 3.6A6 6 0 0 0 132 56v-6Zm-12-16 4.8-3.6A6 6 0 0 0 120 28v6Zm44 32v76h12V66h-12Zm-10 86H38v12h116v-12ZM28 142V66H16v76h12Zm10-86h22V44H38v12Zm26.8-2.4 12-16-9.6-7.2-12 16 9.6 7.2ZM132 56h22V44h-22v12Zm4.8-9.6-12-16-9.6 7.2 12 16 9.6-7.2ZM120 28H72v12h48V28ZM38 152c-5.523 0-10-4.477-10-10H16c0 12.15 9.85 22 22 22v-12Zm126-10c0 5.523-4.477 10-10 10v12c12.15 0 22-9.85 22-22h-12Zm12-76c0-12.15-9.85-22-22-22v12c5.523 0 10 4.477 10 10h12ZM28 66c0-5.523 4.477-10 10-10V44c-12.15 0-22 9.85-22 22h12Z"
              /><circle cx="96" cy="102" r="28" stroke="#ffffff" stroke-width="12" /></svg
            >
          </button>
        </div>
      </div>

      {#if isMemorial || ($draft.variant === 'draft' && $draft.last_boosters)}
      <p class="actions" style="margin-top: 15px;">
          <button
              class="secondary"
              style="width: 100%;"
              on:click={(_e) => {
                  window.electron.ipcRenderer.send(
                      'save-draft',
                      null,
                      isMemorial ? tournamentFile() : $draft.last_boosters,
                      getDeckName()
                  )
              }}>Сохранить турнир</button
          >
      </p>
      {/if}

      {#if $draft.draft_key}
      <p style="margin-top: 1em; font-family: monospace; line-height: 1.2em; color: rgb(95, 100, 108); text-shadow: 1px 1px rgb(28, 33, 44);">
        Ключ турнира:<br>
        {#each $draft.draft_key.match(/.{32}/g) as part}
          {part}<br>
        {/each}
      </p>
      {/if}

    </section>
  </aside>
{/if}

<section
  class="content"
  use:shortcuts={{ keyboard: true }}
  on:action:close={() => {
    if (!$popupStore.isOpen) {
      if (filterPanel) filterPanel = false
      else if ($draft.step === 4) stopDraft()
    }
  }}
>
  {#if $draft.step === 4}
    <section
      class={`card-grid ${$draft.show_score !== '1' ? '' : 'top-text-visible'}`}
      style={`--card-min-size: ${$draft.cardSize.booster}px;`}
      use:shortcuts
      on:action:zoomin={() => changeCardSize(draft, 'booster')}
      on:action:zoomout={() => changeCardSize(draft, 'booster', -10)}
    >
      {#key current_booster}
      {#each byId(current_booster) as card, index (index)}
      <div use:sortable={{ update: boosterCardDragUpdate }}>
        <Card
          {card}
          showTopText={pickHint(card)}
          onpreview={togglePopup}
          onprimary={() => boosterCardClick(index)}
          showCount={false}
          showAlts={false}
          dimAbsent={false}
          showBan={false}
          card_list={current_booster}
        />
      </div>
      {/each}
      {/key}
    </section>
    <hr />
  {/if}

  {#if $draft.step === 4 || !visible_own || cardZone !== 'side' || exporting}
  {#if $draft.step === 5 && !exporting}<h3>Основная колода</h3>{/if}
  {#key deckEntries}
    <section
      id="own-cards"
      class={`card-grid ${$draft.show_score !== '1' ? '' : 'top-text-visible'}`}
      style={`--card-min-size: ${$draft.step === 4 ? $draft.cardSize.draftdeck : $draft.cardSize.deck}px`}
      use:shortcuts
      on:action:zoomin={() => changeCardSize(draft, $draft.step === 4 ? 'draftdeck' : 'deck')}
      on:action:zoomout={() => changeCardSize(draft, $draft.step === 4 ? 'draftdeck' : 'deck', -10)}
    >
      {#each deckEntries as { card, index } (index)}
        <div use:sortable={{ update: deckCardDragUpdate }}>
          <Card
            showTopText={pickHint(card)}
            card={($draft.step === 4 && ($draft.show_score === '2' || $draft.show_score === '3') && $draft.boosters[0].length !== 1) ? {number: "../back", alt: ""} : card}
            onpreview={togglePopup}
            onprimary={() => deckCardClick(index)}
            showCount={false}
            showAlts={false}
            dimAbsent={false}
            showBan={false}
            noTap={true}
            card_list={deckPreviewIds}
          />
          {#if $draft.step === 5 && visible_own && !exporting}
            <button type="button" class="outline draft-transfer" on:click={() => deckCardClick(index)}>В сайд</button>
          {/if}
        </div>
      {/each}
    </section>
  {/key}

  {/if}

  {#if $draft.step === 5 && visible_own && cardZone !== 'deck' && !exporting}
    <section class="draft-zone" aria-label="Сайд">
      <h3>Сайд · {$draft.side.length}</h3>
      {#if sideEntries.length}
        <ul class="draft-side-list">
          {#each sideEntries as { card, index } (index)}
            <li data-cardid={card.id}>
              <button type="button" class="a" on:click={() => togglePopup(card, sidePreviewIds)}>{card.name}</button>
              <span>{card.cost} {card.elite ? 'зол.' : 'сер.'}</span>
              <button type="button" class="outline" on:click={() => sideCardClick(index)}>В колоду</button>
            </li>
          {/each}
        </ul>
      {:else}
        <p>{$draft.side.length ? 'По этим фильтрам карт нет.' : 'Сайд пуст.'}</p>
      {/if}
    </section>
  {/if}
</section>
{/if}

<Popup type="deck" />


<style>
  .draft-zone { margin-top: 1.25rem; }
  .draft-side-list { padding: 0; }
  .draft-side-list li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: .6rem;
    padding: .3rem 0;
    border-bottom: 1px solid var(--pico-muted-border-color);
    list-style: none;
  }
  .draft-side-list button, .draft-transfer { margin: 0; }
  .draft-side-list .a { text-align: left; }
  .draft-transfer { width: 100%; margin-top: .3rem; }

  .draft-deck-stats {
    flex-wrap: wrap;
    column-gap: .4rem;
  }

  .draft-deck-stats .draft-deck-colors {
    display: inline-flex;
    align-items: center;
    flex: none;
    margin-top: 0;
  }

  .draft-deck-colors .color {
    flex: none;
    margin-top: 0;
  }

  .draft-deck-stats .draft-deck-count {
    width: auto;
    white-space: nowrap;
  }

  .out-of-range {
    color: #D93526;
  }

  .memorial-booster-slot {
    display: grid;
    gap: .4rem;
    margin-bottom: .75rem;
  }

  .memorial-booster-slot select {
    margin: 0;
  }
</style>
