import releases from './memorial-release-details.json'

export function getMemorialRelease(sets, id) {
  const release = releases[id]
  return release?.name === sets[id] ? release : undefined
}

export function orderMemorialReleases(sets) {
  return Object.entries(sets).reverse().sort(([a], [b]) =>
    (getMemorialRelease(sets, a)?.order ?? Infinity) -
    (getMemorialRelease(sets, b)?.order ?? Infinity)
  )
}
