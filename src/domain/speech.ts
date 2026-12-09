interface SpeechAlternative { transcript: string }
interface SpeechResult { isFinal: boolean; 0: SpeechAlternative }
interface SpeechResultList { length: number; [index: number]: SpeechResult }
interface SpeechEvent { resultIndex: number; results: SpeechResultList }

export interface Recogniser {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: SpeechEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start(): void
  stop(): void
}

type RecogniserCtor = new () => Recogniser

export function createRecogniser(onText: (finalText: string, interim: string) => void, onEnd: () => void): Recogniser | null {
  const w = window as unknown as { SpeechRecognition?: RecogniserCtor; webkitSpeechRecognition?: RecogniserCtor }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Ctor) return null
  const r = new Ctor()
  r.lang = 'en-GB'
  r.continuous = true
  r.interimResults = true
  r.onresult = (e) => {
    let finalText = ''
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      if (!res) continue
      if (res.isFinal) finalText += res[0].transcript
      else interim += res[0].transcript
    }
    onText(finalText, interim)
  }
  r.onend = onEnd
  r.onerror = onEnd
  return r
}
