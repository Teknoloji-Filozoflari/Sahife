export function fitSahifeCatalog(options: { locale: string; english: object; translation: object; upstream?: object }): {
  messages: object
  outdated: string[]
}
export function findBrokenMessages(options: { locale: string; translation: object }): string[]
