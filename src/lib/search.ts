/** Finding songs online. YouTube plays in its own player; Audius gives the audio itself. */
export interface Find { id: string; from: 'youtube' | 'audius'; title: string; artist: string; art: string; secs: number; /** Page of the song on Audius. */ page: string }

const KEY: string = import.meta.env.VITE_YOUTUBE_KEY ?? ''
/** Without a key YouTube lets apps play videos, but not search for them. */
export const canSearchYouTube = KEY !== ''
const API = 'https://api.audius.co/v1', APP = 'app_name=KLEVO'

/** The video in a YouTube link, or null when the text is not one. */
export function youtubeId(text: string): string | null {
  const link = text.match(/https?:\/\/\S+/)?.[0] ?? (/^\s*(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(text) ? `https://${text.trim()}` : null)
  if (!link) return null
  try {
    const u = new URL(link), host = u.hostname.replace(/^(www|m|music)\./, '')
    const id = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0]
      : host === 'youtube.com' || host === 'youtube-nocookie.com' ? u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/]+)/)?.[1] ?? '' : ''
    return /^[\w-]{11}$/.test(id) ? id : null
  } catch { return null }
}
/** Chord charts other people wrote, found on the web. KLÉVO opens the search and copies nothing. */
export const chordResults = (song: string) => `https://www.google.com/search?q=${encodeURIComponent(`${song} chords`)}`
export const youtubeResults = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`

const plain = (s: unknown) => String(s ?? '').replace(/&(#39|quot|amp|lt|gt);/g, (_, c) => ({ '#39': "'", quot: '"', amp: '&', lt: '<', gt: '>' })[c as string]!).trim().slice(0, 120)
const https = (s: unknown) => (typeof s === 'string' && s.startsWith('https://') ? s : '')

export function fromYouTube(json: any): Find[] {
  return (Array.isArray(json?.items) ? json.items : []).filter((x: any) => /^[\w-]{11}$/.test(x?.id?.videoId ?? ''))
    .map((x: any) => ({ id: x.id.videoId, from: 'youtube', title: plain(x.snippet?.title), artist: plain(x.snippet?.channelTitle), art: https(x.snippet?.thumbnails?.default?.url), secs: 0, page: '' }))
}
export function fromAudius(json: any): Find[] {
  return (Array.isArray(json?.data) ? json.data : [])
    .filter((x: any) => typeof x?.id === 'string' && x.access?.stream !== false && x.is_streamable !== false && x.duration > 20 && x.duration < 900)
    .map((x: any) => ({ id: x.id, from: 'audius', title: plain(x.title), artist: plain(x.user?.name), art: https(x.artwork?.['150x150']), secs: Math.round(x.duration), page: typeof x.permalink === 'string' && x.permalink.startsWith('/') ? `https://audius.co${x.permalink}` : 'https://audius.co' }))
}

async function json(url: string, signal?: AbortSignal) {
  const r = await fetch(url, { signal })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}
export const searchAudius = async (q: string, signal: AbortSignal) => fromAudius(await json(`${API}/tracks/search?query=${encodeURIComponent(q)}&limit=12&${APP}`, signal)).slice(0, 8)
export const searchYouTube = async (q: string, signal: AbortSignal) => fromYouTube(await json(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q=${encodeURIComponent(q)}&key=${KEY}`, signal))

export const popularAudius = async (signal: AbortSignal) => fromAudius(await json(`${API}/tracks/trending?${APP}`, signal)).slice(0, 5)

/** Loads a whole song so every practice tool works on it. It is held in memory only. */
export async function fetchSong(f: Find, step: (p: number) => void, signal: AbortSignal): Promise<Blob> {
  // Stream addresses expire, so ask for a fresh one each time.
  const t = (await json(`${API}/tracks/${encodeURIComponent(f.id)}?${APP}`, signal))?.data
  const urls = [https(t?.stream?.url), `${API}/tracks/${encodeURIComponent(f.id)}/stream?${APP}`].filter(Boolean)
  for (const url of urls) {
    try {
      const r = await fetch(url, { signal })
      if (!r.ok || !r.body) continue
      const all = Number(r.headers.get('content-length')) || 0, parts: BlobPart[] = [], read = r.body.getReader()
      for (let got = 0; ;) { const { done, value } = await read.read(); if (done) break; parts.push(value as BlobPart); got += value.length; if (all) step(Math.min(1, got / all)) }
      return new Blob(parts, { type: r.headers.get('content-type')?.startsWith('audio/') ? r.headers.get('content-type')! : 'audio/mpeg' })
    } catch (e) { if (signal.aborted) throw e }
  }
  throw new Error('no audio')
}
