import { registerPlugin } from '@capacitor/core';
import { isCapacitorNative } from './updates';

interface SpeechPluginInterface {
  listen(opts?: { lang?: string; prompt?: string }): Promise<{ text: string; cancelled?: boolean }>;
}

const Speech = registerPlugin<SpeechPluginInterface>('Speech');

type WebSpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export interface VoiceSession {
  stop: () => void;
}

export async function startCroatianSpeech(callbacks: {
  onTranscript: (text: string) => void;
  onError: (msg: string) => void;
  onEnd: () => void;
}): Promise<VoiceSession | null> {
  // 1. Native Android Capacitor plugin (uses Android's built-in Google Speech Recognizer)
  if (isCapacitorNative()) {
    try {
      const res = await Speech.listen({
        lang: 'hr-HR',
        prompt: 'Reci što si jela ili kako ti je dan...',
      });
      if (res.text) {
        callbacks.onTranscript(res.text);
      } else if (!res.cancelled) {
        callbacks.onError('Nisam uspjela čuti. Pokušaj ponovno.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Glasovni unos nije uspio.';
      callbacks.onError(msg);
    } finally {
      callbacks.onEnd();
    }
    return null;
  }

  // 2. Web Speech API fallback (Chrome / Edge / Safari)
  const w = window as unknown as {
    SpeechRecognition?: new () => WebSpeechRec;
    webkitSpeechRecognition?: new () => WebSpeechRec;
  };
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) {
    callbacks.onError(
      'Glasovni unos u pregledniku radi na Chromeu (ili u Android aplikaciji). Možeš slobodno upisati tekst.'
    );
    callbacks.onEnd();
    return null;
  }

  try {
    const rec = new SR();
    rec.lang = 'hr-HR';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const t = event.results[i]?.[0]?.transcript?.trim();
        if (t) parts.push(t);
      }
      const transcript = parts.join(' ').trim();
      if (transcript) {
        callbacks.onTranscript(transcript);
      }
    };
    rec.onerror = (e) => {
      const code = e?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        callbacks.onError('Dozvola za mikrofon nije odobrena. Uključi mikrofon u postavkama.');
      } else if (code === 'no-speech') {
        callbacks.onError('Nisam čula govor. Pokušaj govoriti malo glasnije.');
      } else if (code === 'network') {
        callbacks.onError('Za glasovni unos potrebna je internetska veza.');
      } else if (code !== 'aborted') {
        callbacks.onError('Nisam uspjela čuti. Pokušaj ponovno.');
      }
    };
    rec.onend = () => {
      callbacks.onEnd();
    };
    rec.start();
    return {
      stop: () => {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      },
    };
  } catch {
    callbacks.onError('Nije moguće pokrenuti mikrofon. Provjeri dozvole uređaja.');
    callbacks.onEnd();
    return null;
  }
}
