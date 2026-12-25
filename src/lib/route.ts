/** Each screen has an address, so Back, Refresh and bookmarks work: nothing for Home, then #tuner or #songs/book. */
export interface Tool { id: string; name: string; subs?: { id: string; name: string }[] }

export const toHash = (page: string, sub = '') => (page === 'home' ? '' : `#${page}${sub ? `/${sub}` : ''}`)

/** The screen for an address. One that is unknown or half right opens the closest screen there is. */
export function fromHash(hash: string, tools: Tool[]) {
  const [a, b] = hash.replace(/^#/, '').split('/'), tool = tools.find(t => t.id === a)
  if (!tool) return { page: 'home', sub: '' }
  return { page: tool.id, sub: tool.subs ? (tool.subs.find(s => s.id === b) ?? tool.subs[0]).id : '' }
}

/** What the browser's tab and history say. */
export function titleOf(page: string, sub: string, tools: Tool[]) {
  const tool = tools.find(t => t.id === page)
  return !tool || page === 'home' ? 'KLÉVO' : `${tool.subs?.find(s => s.id === sub)?.name ?? tool.name} | KLÉVO`
}
