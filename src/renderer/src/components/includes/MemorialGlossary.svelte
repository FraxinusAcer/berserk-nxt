<script>
  import { onMount } from 'svelte'
  import entries from '../../utils/memorial-glossary.json'

  const rules = 'https://www.bgames.com.ua/rules/berserk_full.pdf#page=27'
  const alphabet = new Intl.Collator('ru', { sensitivity: 'base' })
  const normalize = value => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').trim()
  const indexed = entries.map(entry => ({
    ...entry,
    letter: /[А-ЯЁ]/u.test(entry.term[0]) ? entry.term[0] : '±',
    search: normalize([entry.term, entry.aliases, entry.definition].filter(Boolean).join(' '))
  })).sort((a, b) => alphabet.compare(a.term, b.term))
  const letters = [...new Set(indexed.map(entry => entry.letter))].sort(alphabet.compare)
  let dialog
  let searchInput
  let query = ''
  let letter = ''
  $: tokens = normalize(query).split(/\s+/u).filter(Boolean)
  $: results = indexed.filter(entry =>
    (!letter || entry.letter === letter) && tokens.every(token => entry.search.includes(token)))

  onMount(() => {
    dialog.showModal()
    searchInput.focus()
  })
</script>

<dialog bind:this={dialog} aria-labelledby="memorial-glossary-title" on:close>
  <article>
    <header>
      <h2 id="memorial-glossary-title">Глоссарий</h2>
      <form method="dialog"><button class="outline" aria-label="Закрыть глоссарий">Закрыть</button></form>
    </header>
    <p>Термины и краткие определения по <a href={rules} target="_blank" rel="noreferrer">расширенным правилам 19.2 от 19 августа 2014 г.</a></p>
    <input type="search" bind:this={searchInput} bind:value={query} aria-label="Поиск по глоссарию"
      placeholder="Термин или сокращение" on:input={() => letter = ''} />
    <nav aria-label="Алфавит глоссария">
      <button type="button" class="outline" aria-pressed={!letter} on:click={() => letter = ''}>Все</button>
      {#each letters as key}
        <button type="button" class="outline" aria-pressed={letter === key}
          on:click={() => letter = letter === key ? '' : key}>{key}</button>
      {/each}
    </nav>
    <!-- svelte-ignore a11y-no-noninteractive-tabindex -->
    <div class="entries" tabindex="0" role="region" aria-label="Термины глоссария">
      {#if results.length}
        <dl>
          {#each results as entry (entry.term)}
            <dt>{entry.term}</dt>
            <dd>{entry.definition}</dd>
          {/each}
        </dl>
      {:else}
        <p>Совпадений нет.</p>
      {/if}
    </div>
  </article>
</dialog>

<style>
  article { width: min(52rem, 94vw); max-width: none; max-height: 88vh; display: flex; flex-direction: column; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  h2, form, header button { margin: 0; }
  nav { display: flex; flex-wrap: wrap; gap: .25rem; justify-content: flex-start; margin-bottom: .75rem; }
  nav button { margin: 0; padding: .2rem .48rem; }
  nav button[aria-pressed='true'] { background: var(--pico-primary-background); color: var(--pico-primary-inverse); }
  .entries { overflow: auto; min-height: 5rem; overscroll-behavior: contain; }
  dt { font-weight: 700; }
  dd { margin: .2rem 0 .85rem; }
</style>
