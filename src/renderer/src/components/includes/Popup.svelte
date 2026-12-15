<script>
  import { fade } from 'svelte/transition';
  import { popupStore, togglePopup } from '../../stores/interface.js';
  import { shortcuts } from '../../utils/shortcuts.js';
  import { formatCardRules, getCardRules } from '../../utils/card-rules.js';
  import { user_cards, user_decks, featured, toggleFeatured } from '../../stores/user_data.js';
  import { art_suffix, alternatives, user_alternatives, sets } from '../../stores/cards.js';
  import { getMemorialRelease } from '../../utils/memorial-releases.js';
  import { byId, cardMovement, cardHealth, isMemorial, memorialDeckCover } from '../../stores/cards.js';

  // @ts-ignore
  import banURL from '../../img/banned.png?asset';
  // @ts-ignore
  const resoucesPath = window.api.resoucesPath;

  export let type = 'collection'
  export let proMode = false
  export let toggleProMode = () => {}
  let open = false
  let card = null
  let deck = null
  let card_list = []
  let effect = null
  $: rules = effect === null ? getCardRules(card) : null
  $: rulesParts = rules ? formatCardRules(rules.text, card?.class) : []
  $: release = card ? getMemorialRelease(sets, card.set_id) : null
  $: releaseCode = card?.release_code ?? release?.code
  $: releaseYear = card?.release_year ?? card?.year ?? release?.year
  $: cardImage = card
    ? `${resoucesPath}/cards/${card.set_id}/${card.number}${art_suffix[card.alt] ?? card.alt}.${card.fmt || 'jpg'}`
    : ''
  let landscape = null
  $: landscapeAspect = landscape?.src === cardImage ? landscape.aspect : null

  function measureCardImage(event) {
    const { naturalWidth, naturalHeight } = event.currentTarget
    landscape = naturalWidth > naturalHeight ? { src: cardImage, aspect: naturalWidth / naturalHeight } : null
  }
  let copyStatus = ''
  $: if (rules) copyStatus = ''

  async function copyRules() {
    const currentRules = rules
    if (!currentRules) return
    try {
      await navigator.clipboard.writeText(currentRules.text)
      if (rules === currentRules) copyStatus = 'Описание скопировано.'
    } catch {
      if (rules === currentRules) copyStatus = 'Выделите текст и нажмите ⌘C или Ctrl+C.'
    }
  }

  let count
  $: count = $user_cards[card?.id]?.count || {"": 0}

  let costs
  $: costs = $user_cards[card?.id]?.costs || {"": 0}

  popupStore.subscribe(($store) => {
    open = $store.isOpen;
    card = $store.card;
    deck = $store.deck;
    card_list = $store.card_list || [];
    effect = $store.effect || null;
  })

  function changeCount(e, alt = ""){
    const { value } = e.target;
    user_cards.update(currentCards => {
      if(!currentCards[card.id]) currentCards[card.id] = {"count":{"":0}};
      currentCards[card.id]["count"][alt] = parseInt(value) || 0;
      if(alt !== "") currentCards[card.id]["count"][""] = Object.entries(currentCards[card.id]["count"]).reduce((sum, [key, value]) =>  key !== "" ? sum + value : sum, 0);
      return currentCards;
    });
  }

  function changeCost(e, alt = ""){
    const { value } = e.target;
    user_cards.update(currentCards => {
      if(!currentCards[card.id]) currentCards[card.id] = {"count":{"":0},"costs":{"":0}};
      if(!currentCards[card.id]["costs"]) currentCards[card.id]["costs"] = {"":0};
      currentCards[card.id]["costs"][alt] = parseInt(value) || 0;
      if(alt !== "") currentCards[card.id]["costs"][""] = Object.entries(currentCards[card.id]["costs"]).reduce((sum, [key, value]) => key !== '' ? (value < sum ? value : sum) : Infinity, Infinity);
      return currentCards;
    });
  }

  function handleAltChange(event) {
    const { value, checked } = event.target;
    user_cards.update(currentCards => {
      if(!currentCards[card.id]) currentCards[card.id] = {"count":{"":0}};
      if(checked) {
        currentCards[card.id]["count"][""] += 1;
        currentCards[card.id]["count"][value] = 1;
      } else {
        currentCards[card.id]["count"][""] -= currentCards[card.id]["count"][value] || 0;
        if(currentCards[card.id]["count"][""] < 0) currentCards[card.id]["count"][""] = 0
        delete currentCards[card.id]["count"][value];
      }
      return currentCards;
    });
  }

  function handleTagChange(event) {
    const { value, checked } = event.target
    user_decks.update($user_decks => {
      const new_deck = deck
      if(!new_deck.tags) new_deck.tags = []
      if(checked) new_deck.tags.push(value)
      else new_deck.tags = new_deck.tags.filter(tag => tag !== value)
      if(event.shiftKey){
        new_deck.tags = [value]
        event.target.checked = true;
      }
      let decks = $user_decks['decks'].map((adeck) => {
        if(adeck.id === new_deck.id) return new_deck;
        return adeck;
      })
      return {...$user_decks, decks: decks};
    });
  }

  function prevCard(){
    if(card_list.length === 0) return;
    let index = card_list.indexOf(card.id)
    if(index === -1) return
    if(index === 0) index = card_list.length;
    popupStore.update(($store) => {
      return {...$store, card: byId(card_list[index-1])}
    })
  }

  function nextCard(){
    if(card_list.length === 0) return;
    let index = card_list.lastIndexOf(card.id)
    if(index === -1) return
    if(index === card_list.length-1) index = -1;
    popupStore.update(($store) => {
      return {...$store, card: byId(card_list[index+1])}
    })
  }

  let click = false
</script>

{#if open}
<dialog open class="main-popup" transition:fade={{ duration: effect ? 700 : 100 }}
    use:shortcuts={{keyboard: true}}
    on:action:primary={(event) => {
      if (event.detail?.event?.target?.closest?.('.rules-panel')) return
      if (click) click = false
      else togglePopup()
    }}
    on:action:preview={(event) => {
      if (!event.detail?.event?.target?.closest?.('.rules-panel')) togglePopup()
    }}
    on:action:select={()=> { toggleFeatured(card) }}
    on:action:close|stopImmediatePropagation={togglePopup}
    on:action:prev={prevCard}
    on:action:next={nextCard}
  >
  {#if effect === 'sparcles'}
    <div class="ag-sparks"></div>
  {/if}
  {#if effect === 'particles'}
    {#each Array.from({length: 100}, (_, i) => i) as _i }
      <div class="ag-particle"></div>
    {/each}
  {/if}
  {#if card_list.length}
  <button class="a left" on:click|preventDefault|stopPropagation={prevCard} style="color: #3d475c; position: absolute; left: .5em; text-decoration: none; font-size: 400%">&laquo;</button>
  <button class="a right" on:click|preventDefault|stopPropagation={nextCard} style="color: #3d475c; position: absolute; right: .5em; text-decoration: none; font-size: 400%">&raquo;</button>
  {/if}
  <article class:card-description={card && effect === null} class:noside={type !== 'collection' || effect !== null}>
    {#if card}
    <div class="card-wrapper" class:landscape={landscapeAspect !== null} style:--card-aspect={landscapeAspect}>
      <div class="card alt-{card.alt}" class:featured={$featured[""].includes(card?.id)}>
        {#if !effect}
        <button class="a feature" class:collection={type === 'collection'} style={`color: ${$featured[""].includes(card?.id) ?  '#7540bf' : '#fff'}`}
          use:shortcuts on:action:primary={() => { click=true; toggleFeatured(card); }}>✓</button>
        {/if}
        {#if card.ban}<img class="ban" class:small={type !== 'count'} src={banURL} alt="" />{/if}
        <span class="card__rotator">
          {#key cardImage}
            <img src={cardImage} alt={card.name} width="992" height="1400" on:load={measureCardImage} />
          {/key}
          </span>
      </div>
    </div>
    {#if effect === null}
      <section class="rules-panel" aria-label="Описание">
        <h3>Описание</h3>
        <h4>{card.name}</h4>
        <p class="rules-source">
          {sets[card.set_id] ?? 'Выпуск'}
          {#if releaseCode != null && releaseCode !== ''}
            · выпуск №{releaseCode}
          {:else if card.set_id != null}
            · ID выпуска {card.set_id}
          {/if}
          {#if releaseYear} · {releaseYear}{/if}
          {#if card.number != null} · карта №{card.printed_number ?? card.number}{/if}
        </p>
        <div class="card-rules">
          <dl>
            {#if card.cost != null}
              <dt>Стоимость</dt>
              <dd>
                {#if card.cost_erratum}
                  {card.cost} {card.elite ? 'золота' : 'серебра'} (эррата)
                {:else}
                  {card.cost} {card.elite ? 'зол.' : 'сер.'}
                {/if}
              </dd>
            {/if}
            {#if cardHealth(card) != null}<dt>Здоровье</dt><dd>{cardHealth(card)}</dd>{/if}
            {#if card.type === 1}
              <dt>Движение</dt><dd>Полёт</dd>
            {:else if cardMovement(card) != null}
              <dt>Движение</dt><dd>{cardMovement(card)}</dd>
            {/if}
            {#if card.hit?.length}<dt>Простой удар</dt><dd>{card.hit.join('–')}</dd>{/if}
          </dl>
          {#if rules}
            <p class="rules-text">{#each rulesParts as part}{#if part.italic}<em>{part.text}</em>{:else}{part.text}{/if}{/each}</p>
            <button type="button" class="outline rules-copy" on:click={copyRules}>Скопировать описание</button>
            {#if copyStatus}<p class="rules-source" role="status">{copyStatus}</p>{/if}
            {#if rules.errata}<p class="rules-source">Эррата ГРП от {rules.errata}</p>{/if}
          {:else}
            <p>Текст описания пока отсутствует.</p>
          {/if}
        </div>
      </section>
    {/if}
    {#if type === 'collection' && effect === null }
    <aside>
      <section role="none" on:click|stopPropagation={() => {}}>
        <h3>{card.name}</h3>
        <p style="margin-top: -20px"><em>{card.alt && alternatives[card.alt]}&nbsp;</em></p>
        {#if proMode}
          <table>
            <thead>
              <tr>
                <th>Тип</th>
                <th>Кол-во</th>
                <th>Цена</th>
              </tr>
            </thead>
            <tbody>
              {#each [...(Object.keys(Object.keys(card.prints).length ? card.prints : {"t0": ""}).sort()), ...user_alternatives, ""] as alt}
                {#if alt == ""}
                  <tr><td style="height: 3px"></td></tr>
                  <tr style="border-top: 3px solid rgb(42, 49, 64)"><td style="height: 3px"></td></tr>
                {/if}
                <tr>
                  <td><span data-tooltip="{card.prints[alt]}">{alternatives[alt]}&nbsp;</span></td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      value={count[alt] || null}
                      on:input={(e) => changeCount(e, alt)}
                      readonly={proMode && alt == ""}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      value={costs[alt] || null}
                      on:input={(e) => changeCost(e, alt)}
                      readonly={proMode && alt == ""}
                    />
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
          <button class="a" use:shortcuts on:action:primary={toggleProMode}><em>Простой режим</em></button>
        {:else}
        <label>
          Количество:
          <input type="number" name="number" id="number" min="0" value={count[""]} on:input={changeCount} />
        </label>
        <fieldset on:change="{handleAltChange}">
        {#if Object.keys(card.prints || {}).length > 0}
          <p style="margin: 0 0 .5em">Тиражные:</p>
          {#each Object.entries(card.prints || {}).sort((a, b) => a[0].localeCompare(b[0])) as [alt, title]}
            <label>
              <input type="checkbox" name="color" value="{alt}" checked={count[alt] > 0} /> <span data-tooltip="{title}">{alt.slice(1)} тираж</span>
            </label>
          {/each}
        {/if}
        <p style="margin: 1.3em 0 .5em">Пользовательские:</p>
        {#each user_alternatives as alt}
          <label>
            <input type="checkbox" name="color" value="{alt}" checked={count[alt] > 0} /> {alternatives[alt]}
          </label>
        {/each}
        </fieldset>
        <label>
          Цена:
          <input type="number" name="cost" id="cost" min="0" value={costs[""] || null} on:input={changeCost} />
        </label>
        <button class="a" use:shortcuts on:action:primary={toggleProMode}><em>Подробный режим</em></button>
        {/if}
        <br />
      </section>
    </aside>
    {/if}
    {:else if deck}
    <div class="card-wrapper">
      <div class="card">
        <span class="card__rotator">
          <img
              src={`${resoucesPath}/cards/${isMemorial ? memorialDeckCover : 'back.webp'}`}
              alt="&nbsp;"
              loading="lazy"
              width="992"
              height="1400"
            />
          </span>
      </div>
    </div>
    <aside>
      <section role="none" on:click|stopPropagation={() => {}}>
        <h3>{deck.name}</h3>
        <p style="margin: 1.3em 0 .5em">Теги:</p>
        <fieldset on:change="{handleTagChange}" on:click="{handleTagChange}">
        {#each $user_decks['tags'] as tag}
          <label>
            <input type="checkbox" name="color" value="{tag}" checked={(deck.tags || []).includes(tag)} /> {tag}
          </label>
        {/each}
        </fieldset>
      </section>
    </aside>
    {/if}
  </article>
</dialog>
{/if}

<style>
  dialog.main-popup > article.card-description {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: 1rem;
    align-items: start;
    height: auto;
    max-height: calc(100dvh - 2rem);
    width: min(94vw, 75rem);
    min-width: 0;
    max-width: none !important;
    overflow-y: auto;
  }

  .card-description > .card-wrapper {
    grid-row: span 2;
    width: min(100%, calc(80dvh * var(--card-aspect, 0.71)));
    justify-self: center;
  }

  .card-wrapper.landscape .card__rotator img {
    aspect-ratio: auto;
    height: auto;
  }

  .rules-panel {
    min-width: 0;
    padding: 0.8rem;
    border: 1px solid var(--pico-muted-border-color, #40506a);
    border-radius: 0.65rem;
    background: var(--pico-card-background-color, #202632);
    overflow-wrap: anywhere;
    cursor: auto;
  }

  @media (min-width: 1450px) {
    dialog.main-popup > article.card-description:not(.noside) {
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr) minmax(0, 2fr);
      width: min(94vw, 90rem);
    }

    .card-description > .card-wrapper {
      grid-row: auto;
    }
  }

  @media (max-width: 650px) {
    dialog.main-popup > article.card-description {
      grid-template-columns: minmax(0, 1fr);
    }

    .card-description > .card-wrapper {
      grid-row: auto;
      width: min(100%, calc(54dvh * var(--card-aspect, 0.71)));
    }
  }

  .card-rules {
    margin-top: 0.75rem;
  }

  .card-rules dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content;
    gap: 0.2rem 0.75rem;
  }

  .card-rules dd {
    margin: 0;
  }

  .rules-text {
    white-space: pre-wrap;
    -webkit-user-select: text;
    user-select: text;
    cursor: text;
  }

  .rules-copy {
    width: auto;
    margin: 0 0 0.6rem;
    padding: 0.35rem 0.65rem;
    font-size: 0.9em;
  }

  .rules-source {
    margin: 0.15rem 0;
    color: var(--pico-muted-color, #acb3c1);
    font-size: 0.85em;
  }
</style>
