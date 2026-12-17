import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, isAbsolute, join, resolve } from 'node:path'

export const memorialProfileName = 'bersency-memorial'
export const memorialDeckStoreName = 'user_decks_memorial'
export const memorialDeckFile = `${memorialDeckStoreName}.json`

export function memorialDataDirectory(directory: string): string {
  const path = resolve(directory)
  return basename(path).toLowerCase() === memorialProfileName ? path : join(path, memorialProfileName)
}

export function migrateMemorialDecks(destination: string, appData: string, previousProfile: string, customPath?: string): void {
  const target = join(destination, memorialDeckFile)
  if (existsSync(target)) return

  const profiles = new Set([
    previousProfile,
    ...[memorialProfileName, 'bersency-next', 'bersency-nxt', 'ККИ Берсерк Memorial', 'ККИ Берсерк Nxt']
      .map(name => join(appData, name))
  ])
  for (const profile of [...profiles]) profiles.add(join(profile, basename(profile)))

  const stores = new Set(profiles)
  if (customPath) stores.add(customPath)
  for (const profile of profiles) {
    try {
      const { settings } = JSON.parse(readFileSync(join(profile, 'user_settings.json'), 'utf8'))
      if (typeof settings?.settings_path === 'string' && isAbsolute(settings.settings_path)) {
        stores.add(settings.settings_path)
        stores.add(memorialDataDirectory(settings.settings_path))
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('Cannot read legacy settings', error)
    }
  }

  let latest: { contents: Buffer; modified: number } | undefined
  for (const store of stores) {
    const source = join(store, memorialDeckFile)
    try {
      const { mtimeMs } = statSync(source)
      const contents = readFileSync(source)
      const { decks } = JSON.parse(contents.toString('utf8'))
      if (Array.isArray(decks?.decks) && decks.decks.length > 0 && (!latest || mtimeMs > latest.modified)) {
        latest = { contents, modified: mtimeMs }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('Cannot read legacy Memorial decks', error)
    }
  }

  if (latest) writeFileSync(target, latest.contents, { flag: 'wx', mode: 0o600 })
}
