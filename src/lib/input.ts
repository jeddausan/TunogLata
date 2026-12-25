/** Which microphone, cable or audio interface the app listens to. */
let chosen = ''
export const setInput = (id: string) => { chosen = id }

export async function inputStream(): Promise<MediaStream> {
  // Voice processing would filter out low bass notes, so ask for the raw signal.
  // `ideal` asks for the best the device has without failing when it has less.
  const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, voiceIsolation: false, sampleRate: { ideal: 48000 }, sampleSize: { ideal: 24 } } as MediaTrackConstraints
  if (chosen) {
    try { return await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: { exact: chosen } } }) }
    catch (e) { if (!['OverconstrainedError', 'NotFoundError'].includes((e as DOMException).name)) throw e }
  }
  return navigator.mediaDevices.getUserMedia({ audio })
}

/** Browsers give names only after the microphone has been allowed once. */
export async function listInputs(): Promise<{ id: string; name: string }[]> {
  const all = (await navigator.mediaDevices?.enumerateDevices?.()) ?? []
  return all.filter(d => d.kind === 'audioinput' && d.label && d.deviceId && d.deviceId !== 'default').map(d => ({ id: d.deviceId, name: d.label }))
}

export async function listOutputs(): Promise<{ id: string; name: string }[]> {
  const all = (await navigator.mediaDevices?.enumerateDevices?.()) ?? []
  return all.filter(d => d.kind === 'audiooutput' && d.label && d.deviceId && d.deviceId !== 'default').map(d => ({ id: d.deviceId, name: d.label }))
}
/** Only some browsers, mostly on computers, let a web app choose where its sound goes. */
export const canPickOutput = () => typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype

/** True when the phone has stopped or silenced the microphone. */
export const inputLost = (s: MediaStream) => !!s.getAudioTracks?.().some(t => t.readyState === 'ended' || t.muted)

/** Everything that listens shares one stream: phones silence the first one when a second is opened. */
let held: { key: string; stream: Promise<MediaStream>; live?: MediaStream; users: number } | null = null
export async function borrowInput(): Promise<{ stream: MediaStream; giveBack: () => boolean }> {
  if (!held || held.key !== chosen || (held.live && inputLost(held.live))) held = { key: chosen, stream: inputStream(), users: 0 }
  const mine = held
  mine.users++
  try { mine.live = await mine.stream } catch (e) { if (held === mine) held = null; throw e }
  let back = false
  return {
    stream: mine.live,
    /** True when nothing is listening any more. */
    giveBack: () => {
      if (!back) { back = true; if (--mine.users === 0) { mine.live!.getTracks().forEach(t => t.stop()); if (held === mine) held = null } }
      return !held
    },
  }
}
