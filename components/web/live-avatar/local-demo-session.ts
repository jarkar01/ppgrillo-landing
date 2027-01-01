'use client'

import { isCloudVoiceActive, startMicrophone, type MicrophoneHandle } from '@/components/web/live-avatar/live-media'
import type { LiveBackendBridge, LiveLanguage, LiveSessionHandle } from '@/components/web/live-avatar/types'

const REPLIES: Record<LiveLanguage, Record<'voice' | 'text' | 'image', string[]>> = {
  es: {
    voice: [
      'Buena pregunta. ¿Qué datos tienes y qué te piden encontrar?',
      'Vamos paso a paso. ¿Qué harías primero?',
      '¿Cómo podrías comprobar si tu respuesta tiene sentido?',
    ],
    text: [
      'Me gusta cómo lo planteas. ¿Qué parte ya entiendes y cuál te confunde?',
      'Antes de resolverlo, ¿a qué tema crees que pertenece este problema?',
      '¿Puedes explicarme con tus palabras qué significa eso?',
    ],
    image: [
      'Ya vi tu foto. ¿Qué parte del ejercicio se te complica más?',
      'Gracias por la foto. ¿Qué intentaste hasta ahora?',
    ],
  },
  en: {
    voice: [
      'Great question. What information do you have, and what are you asked to find?',
      "Let's go step by step. What would you do first?",
      'How could you check whether your answer makes sense?',
    ],
    text: [
      'I like how you put that. Which part do you get, and which part is confusing?',
      'Before solving it, what topic do you think this problem is about?',
      'Can you explain what that means in your own words?',
    ],
    image: ["I see your photo. Which part of the exercise is the hardest?", 'Thanks for the photo. What have you tried so far?'],
  },
}

const SPEECH_START_LEVEL = 0.12
const SILENCE_AFTER_SPEECH_MS = 1100
const THINKING_MS = 1200

/**
 * Local stand-in for the Cloud Run bridge: listens for voice activity on the microphone, accepts
 * photos and text, and answers with short Socratic prompts so the whole flow works offline.
 */
export async function startLocalDemoSession(bridge: LiveBackendBridge): Promise<LiveSessionHandle> {
  const replyIndex = { voice: 0, text: 0, image: 0 }
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let busy = false
  let heardSpeech = false
  let lastSpeechAt = 0
  let microphone: MicrophoneHandle | null = null
  let closed = false

  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      if (!closed) fn()
    }, ms)
    timers.add(timer)
  }

  const restingState = () => (microphone ? 'listening' : 'idle')

  function finishSpeaking() {
    busy = false
    bridge.setAvatarState(restingState())
  }

  function speak(text: string) {
    if (closed || bridge.signal.aborted || isCloudVoiceActive()) {
      busy = false
      return
    }
    bridge.setCaption(text)
    bridge.setAvatarState('speaking')
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = bridge.languageCode
      utterance.rate = 1.02
      utterance.onend = utterance.onerror = () => {
        if (!closed) finishSpeaking()
      }
      synth.cancel()
      synth.speak(utterance)
      // Some browsers never fire `onend` without voices installed.
      later(() => busy && finishSpeaking(), Math.max(3500, text.length * 90))
    } else {
      later(finishSpeaking, Math.max(2500, text.length * 60))
    }
  }

  function respond(kind: 'voice' | 'text' | 'image') {
    if (closed || isCloudVoiceActive()) return
    busy = true
    heardSpeech = false
    bridge.setAvatarState('thinking')
    const options = REPLIES[bridge.language][kind]
    const text = options[replyIndex[kind]++ % options.length]
    later(() => speak(text), THINKING_MS)
  }

  try {
    microphone = await startMicrophone({
      onLevel(level) {
        if (busy || closed) return
        const now = performance.now()
        if (level > SPEECH_START_LEVEL) {
          heardSpeech = true
          lastSpeechAt = now
        } else if (heardSpeech && now - lastSpeechAt > SILENCE_AFTER_SPEECH_MS) {
          respond('voice')
        }
      },
    })
  } catch (error) {
    console.warn('[live-avatar] Microphone unavailable in demo; text and photos still work.', error)
  }

  if (bridge.signal.aborted) {
    microphone?.stop()
    throw new Error('Live session ended while starting')
  }

  bridge.setAvatarState(restingState())

  return {
    microphone: microphone !== null,
    close() {
      closed = true
      timers.forEach(clearTimeout)
      timers.clear()
      microphone?.stop()
      if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
    },
    sendImage: () => respond('image'),
    sendText: () => respond('text'),
  }
}
