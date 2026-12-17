import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getStoredToken } from '../../services/api';
import { patientApi } from '../../services/patientApi';
import TelesJarvisOrbCanvas from './TelesJarvisOrbCanvas';

// Muletillas humanas SOLO cuando Teles realmente tiene que consultar la base de datos / expediente
const THINKING_FILLERS_DB = [
  'Hmm, a ver, déjame revisar eso un segundo.',
  'Ehh, dame un momentito, ya te confirmo.',
  'Mmm, a ver en tu expediente.',
  'Hmm, ya mismo me fijo.',
];

/**
 * Filtro estricto (lista blanca): devuelve true UNICAMENTE cuando el paciente pide datos
 * que Teles debe ir a consultar a la base de datos / expediente.
 */
function requiresExternalLookup(utterance = '') {
  const txt = String(utterance || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,]/g, ' ')
    .trim();

  // Nunca disparar muletilla de consulta en despedidas, saludos o agradecimientos
  const isFarewellOrGreeting =
    /\b(hasta\s+luego|adios|chao|nos\s+vemos|buenas\s+noches|buenos\s+dias|buenas\s+tardes|muchas\s+gracias|gracias|que\s+descanses|cuidate)\b/.test(txt);
  const hasExplicitQuestion = /\b(tengo|cual|cuales|cuando|cuanto|cuantos|dime|revisa|consulta|muestra)\b/.test(txt);
  if (isFarewellOrGreeting && !hasExplicitQuestion) return false;

  return /\b(area|areas|especialidad|especialidades|asignado|asignada|asignadas|cita|citas|manana|agenda|proxima|proximo|horario|medicamento|medicamentos|receta|recetas|pastilla|pastillas|reporte|reportes|examen|examenes|resultado|resultados|radiografia|ultrasonido|tac|rayos|signos|presion|pulso|glucosa|glucemia|peso|estatura|imc|nutricion|dieta|comida|plato|calorias|agua|hidratacion|ejercicio|ejercicios|fisio|fisioterapia|rehab|rehabilitacion|sesiones|diente|dientes|sonrisa|odonto|expediente|historial|alergias?\s+registradas?)\b/.test(
    txt
  );
}

function pickThinkingFiller(utterance = '') {
  if (!requiresExternalLookup(utterance)) return null;
  return THINKING_FILLERS_DB[Math.floor(Math.random() * THINKING_FILLERS_DB.length)];
}

function scoreSpanishVoice(v) {
  const name = (v.name || '').toLowerCase();
  const lang = (v.lang || '').toLowerCase();
  if (!lang.startsWith('es')) return -1;
  let score = 10;
  if (/natural|neural|online|wavenet|studio/.test(name)) score += 60;
  if (/google\s+espa[nñ]ol/.test(name)) score += 50;
  if (/dalia|paloma|sabina|paulina|monica|laura|elena|helena|lucia|sofia|camila|mia/.test(name)) score += 35;
  if (/es-cr|es-mx|es-us|es-419|es-co/.test(lang)) score += 18;
  if (/espeak|festival|mbrola|compact/.test(name)) score -= 40;
  return score;
}

function getRankedSpanishVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  const all = window.speechSynthesis.getVoices() || [];
  return all
    .map((v) => ({ v, score: scoreSpanishVoice(v) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.v);
}

function splitIntoSpeechChunks(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const parts = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  return parts.map((p) => p.trim()).filter(Boolean);
}

function normalizeWords(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

/**
 * Detecta si una transcripción proviene del eco de la propia voz de Teles
 */
function isEchoOfTeles(heardText, telesSpokenText) {
  const heardWords = normalizeWords(heardText);
  if (heardWords.length === 0) return true;
  const spokenSet = new Set(normalizeWords(telesSpokenText));
  if (spokenSet.size === 0) return false;
  const matched = heardWords.filter((w) => spokenSet.has(w)).length;
  return matched / heardWords.length >= 0.35;
}

function getNativeAndroidSpeech() {
  if (typeof window === 'undefined') return null;
  return window.HigeaNativeSpeech || null;
}

export default function PatientMobileAssistant({ user, onDataMutated }) {
  const firstName = String(user?.full_name || '').trim().split(/\s+/)[0] || '';

  const [mode, setMode] = useState('voice'); // 'voice' | 'chat'
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceState, setVoiceState] = useState('idle'); // 'idle' | 'listening' | 'thinking' | 'speaking'
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceError, setVoiceError] = useState(null);
  const [muted, setMuted] = useState(false);
  const [activeVoiceEngine, setActiveVoiceEngine] = useState('cartesia');

  const memoryKey = `higea_teles_memory_v1_${user?.id || 'patient'}`;
  const defaultWelcome = firstName
    ? `Hola ${firstName}, soy Teles, tu médico asistente en Higea. Puedes hablar conmigo libremente sobre cualquier consulta médica, síntomas, medicamentos o tu expediente personal.`
    : 'Hola, soy Teles, tu médico asistente en Higea. Puedes hablar conmigo libremente sobre cualquier consulta médica, síntomas, medicamentos o tu expediente personal.';

  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(memoryKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [{ id: 'welcome', role: 'assistant', text: defaultWelcome }];
  });

  // Persistir memoria conversacional de Teles en localStorage (últimos 24 mensajes)
  useEffect(() => {
    try {
      localStorage.setItem(memoryKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // ignore
    }
  }, [messages, memoryKey]);

  const handleClearMemory = () => {
    const fresh = [{ id: `welcome-${Date.now()}`, role: 'assistant', text: defaultWelcome }];
    setMessages(fresh);
    try {
      localStorage.setItem(memoryKey, JSON.stringify(fresh));
    } catch {
      // ignore
    }
  };

  // Refs para conversación continua, terminación garantizada de respuestas/muletillas y cero auto-cortes
  const voiceActiveRef = useRef(false);
  const voiceStateRef = useRef('idle');
  const mutedRef = useRef(false);
  const recognitionRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const meterRafRef = useRef(0);
  const silenceTimerRef = useRef(null);
  const nativeRestartTimerRef = useRef(null);
  const speechKeepAliveRef = useRef(null);
  const pendingTranscriptRef = useRef('');
  const activeAudioRef = useRef(null);
  const activeAudioUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const speechTokenRef = useRef(0);
  const lastSpokenTextRef = useRef('');
  const prevSpokenTextRef = useRef('');
  const speakingStartedAtRef = useRef(0);
  const audioActuallyPlayingRef = useRef(false);
  const selfSpeakerLevelRef = useRef(24);
  const noiseFloorRef = useRef(12);
  const bargeInFramesRef = useRef(0);
  const fillerDonePromiseRef = useRef(Promise.resolve());
  const messagesRef = useRef(messages);
  const chatScrollRef = useRef(null);

  messagesRef.current = messages;
  mutedRef.current = muted;

  const setVoiceStateSynced = useCallback((next) => {
    voiceStateRef.current = next;
    setVoiceState(next);
  }, []);

  const stopNativeListening = useCallback(() => {
    if (nativeRestartTimerRef.current) {
      clearTimeout(nativeRestartTimerRef.current);
      nativeRestartTimerRef.current = null;
    }
    try {
      getNativeAndroidSpeech()?.stopListening?.();
    } catch {
      // ignore
    }
  }, []);

  const scheduleNativeListening = useCallback((delayMs = 280) => {
    const nativeSpeech = getNativeAndroidSpeech();
    if (!nativeSpeech) return;
    if (nativeRestartTimerRef.current) {
      clearTimeout(nativeRestartTimerRef.current);
    }
    nativeRestartTimerRef.current = setTimeout(() => {
      nativeRestartTimerRef.current = null;
      if (voiceActiveRef.current && voiceStateRef.current === 'listening') {
        try {
          nativeSpeech.startListening('es-CR');
        } catch {
          // ignore
        }
      }
    }, delayMs);
  }, []);

  useEffect(() => {
    if (mode === 'chat' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, sendingChat, mode]);

  const getActiveVoice = useCallback(() => {
    const ranked = getRankedSpanishVoices();
    return ranked[0] || null;
  }, []);

  const stopKeepAlive = useCallback(() => {
    if (speechKeepAliveRef.current) {
      clearInterval(speechKeepAliveRef.current);
      speechKeepAliveRef.current = null;
    }
  }, []);

  const cancelSpeechNow = useCallback(() => {
    speechTokenRef.current += 1;
    audioActuallyPlayingRef.current = false;
    stopKeepAlive();
    ttsAbortRef.current?.abort?.();
    ttsAbortRef.current = null;
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
      } catch {
        // ignore
      }
      activeAudioRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, [stopKeepAlive]);

  /**
   * Solicita audio MP3 humano al backend (Cartesia Sonic -> fallback automático Edge TTS masculino).
   * Si falla la red, usa speechSynthesis del navegador como último respaldo.
   */
  const playCloudTtsAudio = useCallback(async (text, myToken) => {
    const controller = new AbortController();
    ttsAbortRef.current = controller;
    const token = getStoredToken() || '';
    const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

    const res = await fetch(`${apiBase}/agents/teles-tts`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ text }),
    });

    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const provider = res.headers.get('X-Teles-TTS-Provider');
    if (provider) setActiveVoiceEngine(provider);
    const blob = await res.blob();
    if (!voiceActiveRef.current || speechTokenRef.current !== myToken) return;

    const url = URL.createObjectURL(blob);
    activeAudioUrlRef.current = url;
    const audio = new Audio(url);
    activeAudioRef.current = audio;

    await new Promise((resolve, reject) => {
      audio.onplaying = () => {
        audioActuallyPlayingRef.current = true;
        speakingStartedAtRef.current = performance.now();
        selfSpeakerLevelRef.current = Math.max(24, noiseFloorRef.current * 1.6);
        bargeInFramesRef.current = 0;
      };
      audio.onended = () => {
        audioActuallyPlayingRef.current = false;
        resolve();
      };
      audio.onerror = () => {
        audioActuallyPlayingRef.current = false;
        reject(new Error('Audio playback error'));
      };
      audio.play().catch((err) => {
        audioActuallyPlayingRef.current = false;
        reject(err);
      });
    });
  }, []);

  /**
   * Habla la muletilla mientras piensa y devuelve una Promesa que SIEMPRE espera a que
   * la expresión termine por completo antes de iniciar la respuesta final (sin cortarla).
   */
  const speakThinkingFillerComplete = useCallback(
    async (fillerText) => {
      if (!voiceActiveRef.current || mutedRef.current) return;
      stopNativeListening();
      cancelSpeechNow();
      const myToken = speechTokenRef.current;
      prevSpokenTextRef.current = lastSpokenTextRef.current;
      lastSpokenTextRef.current = fillerText;
      speakingStartedAtRef.current = performance.now();

      try {
        await playCloudTtsAudio(fillerText, myToken);
        return;
      } catch {
        if (speechTokenRef.current !== myToken || !voiceActiveRef.current) return;
      }

      if (typeof window === 'undefined' || !window.speechSynthesis) return;
      await new Promise((resolve) => {
        const voice = getActiveVoice();
        const utter = new SpeechSynthesisUtterance(fillerText);
        utter.lang = voice?.lang || 'es-CR';
        if (voice) utter.voice = voice;
        utter.rate = 0.97;
        utter.pitch = 1.02;
        utter.volume = 0.95;

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        utter.onend = finish;
        utter.onerror = finish;
        setTimeout(finish, 4800);

        if (speechTokenRef.current === myToken) {
          window.speechSynthesis.speak(utter);
        } else {
          finish();
        }
      });
    },
    [cancelSpeechNow, getActiveVoice, playCloudTtsAudio, stopNativeListening]
  );

  /**
   * Habla TODA la respuesta completa con Cartesia Sonic (o Edge TTS masculino automático).
   * Permite interrupción instantánea manos libres en cualquier momento.
   */
  const speakResponse = useCallback(
    async (text) => {
      if (!voiceActiveRef.current) return;
      if (mutedRef.current) {
        setVoiceStateSynced('listening');
        scheduleNativeListening(240);
        return;
      }

      stopNativeListening();
      cancelSpeechNow();
      const myToken = speechTokenRef.current;
      prevSpokenTextRef.current = lastSpokenTextRef.current;
      lastSpokenTextRef.current = text;
      audioActuallyPlayingRef.current = false;
      speakingStartedAtRef.current = performance.now();
      selfSpeakerLevelRef.current = Math.max(24, noiseFloorRef.current * 1.6);
      bargeInFramesRef.current = 0;
      setVoiceStateSynced('speaking');

      try {
        await playCloudTtsAudio(text, myToken);
        if (voiceActiveRef.current && speechTokenRef.current === myToken) {
          setVoiceStateSynced('listening');
          scheduleNativeListening(260);
        }
        return;
      } catch (err) {
        if (err?.name === 'AbortError' || speechTokenRef.current !== myToken) return;
      }

      // Último respaldo local del navegador si el backend TTS no estuviera disponible
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        if (voiceActiveRef.current && speechTokenRef.current === myToken) {
          setVoiceStateSynced('listening');
          scheduleNativeListening(260);
        }
        return;
      }
      const chunks = splitIntoSpeechChunks(text);
      if (!chunks.length) {
        setVoiceStateSynced('listening');
        scheduleNativeListening(260);
        return;
      }
      const voice = getActiveVoice();
      stopKeepAlive();
      speechKeepAliveRef.current = setInterval(() => {
        if (window.speechSynthesis?.speaking && !window.speechSynthesis?.paused) {
          window.speechSynthesis.resume();
        }
      }, 4000);

      let idx = 0;
      const speakNext = () => {
        if (!voiceActiveRef.current || speechTokenRef.current !== myToken) {
          stopKeepAlive();
          return;
        }
        if (idx >= chunks.length) {
          stopKeepAlive();
          setVoiceStateSynced('listening');
          scheduleNativeListening(260);
          return;
        }
        const utter = new SpeechSynthesisUtterance(chunks[idx]);
        utter.lang = voice?.lang || 'es-CR';
        if (voice) utter.voice = voice;
        utter.rate = 0.96;
        utter.pitch = 1.02;
        utter.onend = () => {
          if (speechTokenRef.current !== myToken) return;
          idx += 1;
          setTimeout(speakNext, 95);
        };
        utter.onerror = (ev) => {
          if (ev?.error === 'interrupted' || ev?.error === 'canceled') return;
          if (voiceActiveRef.current && speechTokenRef.current === myToken) {
            idx += 1;
            setTimeout(speakNext, 80);
          }
        };
        window.speechSynthesis.speak(utter);
      };

      speakNext();
    },
    [cancelSpeechNow, getActiveVoice, playCloudTtsAudio, scheduleNativeListening, setVoiceStateSynced, stopKeepAlive, stopNativeListening]
  );

  const interruptAssistant = useCallback(() => {
    if (!voiceActiveRef.current) return;
    if (voiceStateRef.current === 'speaking') {
      cancelSpeechNow();
      setVoiceStateSynced('listening');
      scheduleNativeListening(160);
    }
  }, [cancelSpeechNow, scheduleNativeListening, setVoiceStateSynced]);

  const handleVoiceTurn = useCallback(
    async (utterance) => {
      if (!utterance || !voiceActiveRef.current) return;
      const needsLookup = requiresExternalLookup(utterance);

      // Solo entra en estado "Consultando..." y dice muletilla cuando REALMENTE debe consultar el expediente/BD
      const filler = needsLookup ? pickThinkingFiller(utterance) : null;
      setVoiceStateSynced(needsLookup ? 'thinking' : 'responding');
      const fillerPromise = filler ? speakThinkingFillerComplete(filler) : Promise.resolve();
      fillerDonePromiseRef.current = fillerPromise;

      const recentHistory = messagesRef.current
        .filter((m) => !String(m.id || '').startsWith('welcome'))
        .slice(-14)
        .map((m) => ({ role: m.role, text: m.text }));
      setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: utterance }]);

      try {
        const [res] = await Promise.all([
          patientApi.askAssistant({
            message: utterance,
            channel: 'voice',
            history: recentHistory,
          }),
          fillerPromise,
        ]);

        if (!voiceActiveRef.current || (voiceStateRef.current !== 'thinking' && voiceStateRef.current !== 'responding')) return;
        const envelope = res?.data || {};
        const payload = envelope?.data || envelope;
        const reply =
          payload?.voice_friendly_text ||
          payload?.reply ||
          'Disculpa, no pude completar tu consulta en este momento. Me lo puedes repetir por favor.';

        setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', text: reply }]);
        if (payload?.action_executed?.type === 'appointment_booked') {
          onDataMutated?.();
        }
        speakResponse(reply);
      } catch (err) {
        await fillerPromise;
        if (!voiceActiveRef.current) return;
        const errMsg = err?.message || 'Hubo un pequeño inconveniente al consultar tu expediente. Intenta de nuevo.';
        setMessages((prev) => [...prev, { id: `e-${Date.now()}`, role: 'assistant', text: errMsg }]);
        speakResponse(errMsg);
      }
    },
    [onDataMutated, setVoiceStateSynced, speakResponse, speakThinkingFillerComplete]
  );

  const handleVoiceTurnRef = useRef(handleVoiceTurn);
  handleVoiceTurnRef.current = handleVoiceTurn;

  // Escucha continua con filtro estricto anti-eco para que Teles NUNCA se auto-interrumpa
  const startContinuousRecognition = useCallback(() => {
    if (!voiceActiveRef.current) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Tu navegador no soporta reconocimiento de voz continuo. Puedes usar el modo Chat.');
      return;
    }

    try {
      recognitionRef.current?.stop?.();
    } catch {
      // ignore
    }

    const rec = new SpeechRec();
    rec.lang = 'es-419';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    recognitionRef.current = rec;
    pendingTranscriptRef.current = '';
    let consumedResultCount = 0;

    rec.onstart = () => {
      consumedResultCount = 0;
      pendingTranscriptRef.current = '';
    };

    rec.onresult = (event) => {
      if (!voiceActiveRef.current) return;
      const startIdx = Math.max(0, consumedResultCount);
      let finalChunk = '';
      let interimChunk = '';
      let hasFinalInBatch = false;

      for (let i = startIdx; i < event.results.length; i += 1) {
        const resultItem = event.results[i];
        // Elegir la alternativa con mayor confianza o texto más claro
        let bestTranscript = resultItem[0]?.transcript || '';
        let bestConf = Number(resultItem[0]?.confidence) || 0;
        for (let a = 1; a < resultItem.length; a += 1) {
          const cand = resultItem[a]?.transcript || '';
          const conf = Number(resultItem[a]?.confidence) || 0;
          if (cand.trim().length > bestTranscript.trim().length && conf >= bestConf * 0.92) {
            bestTranscript = cand;
            bestConf = conf;
          }
        }

        if (resultItem.isFinal) {
          hasFinalInBatch = true;
          finalChunk += `${bestTranscript} `;
        } else {
          interimChunk += `${bestTranscript} `;
        }
      }

      const clean = `${finalChunk} ${interimChunk}`.replace(/\s+/g, ' ').trim();
      if (!clean || clean.length < 2) return;

      // Mientras Teles está diciendo su muletilla de consulta o preparando respuesta rápida, no interrumpirlo por ruido
      if (voiceStateRef.current === 'thinking' || voiceStateRef.current === 'responding') {
        consumedResultCount = event.results.length;
        return;
      }

      // Si Teles está hablando, solo interrumpir si ya empezó a reproducirse audio y son palabras REALMENTE distintas
      if (voiceStateRef.current === 'speaking') {
        if (!audioActuallyPlayingRef.current) {
          consumedResultCount = event.results.length;
          return;
        }
        if (performance.now() - speakingStartedAtRef.current < 900) {
          consumedResultCount = event.results.length;
          return;
        }
        const combinedSpoken = `${prevSpokenTextRef.current} ${lastSpokenTextRef.current}`;
        if (isEchoOfTeles(clean, combinedSpoken)) {
          consumedResultCount = event.results.length;
          return;
        }
        if (clean.length < 5) return;

        cancelSpeechNow();
        setVoiceStateSynced('listening');
      }

      pendingTranscriptRef.current = clean;

      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      const snapshotCount = event.results.length;
      const waitMs = hasFinalInBatch ? 850 : 1650;
      silenceTimerRef.current = setTimeout(() => {
        const finalUtterance = pendingTranscriptRef.current.trim();
        if (finalUtterance.length >= 2 && voiceActiveRef.current && voiceStateRef.current === 'listening') {
          pendingTranscriptRef.current = '';
          consumedResultCount = snapshotCount;
          handleVoiceTurnRef.current?.(finalUtterance);
        }
      }, waitMs);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setVoiceError('Permiso de micrófono denegado. Activa el micrófono para hablar con Teles.');
        stopVoiceSessionRef.current?.();
      }
    };

    rec.onend = () => {
      if (voiceActiveRef.current) {
        setTimeout(() => {
          if (voiceActiveRef.current) {
            startContinuousRecognition();
          }
        }, 180);
      }
    };

    try {
      rec.start();
    } catch {
      // ignore
    }
  }, [cancelSpeechNow, setVoiceStateSynced]);

  const stopVoiceSession = useCallback(() => {
    voiceActiveRef.current = false;
    setVoiceActive(false);
    setVoiceStateSynced('idle');
    setAudioLevel(0);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (meterRafRef.current) cancelAnimationFrame(meterRafRef.current);
    stopNativeListening();
    if (typeof window !== 'undefined') {
      window.__higeaNativeSpeechEvent = null;
    }
    cancelSpeechNow();
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close?.().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, [cancelSpeechNow, setVoiceStateSynced, stopNativeListening]);

  const stopVoiceSessionRef = useRef(stopVoiceSession);
  stopVoiceSessionRef.current = stopVoiceSession;

  useEffect(() => () => stopVoiceSession(), [stopVoiceSession]);

  const startVoiceSession = useCallback(async () => {
    setVoiceError(null);

    // En la App Android (Capacitor), usar el motor nativo Android SpeechRecognizer
    const nativeSpeech = getNativeAndroidSpeech();
    if (nativeSpeech) {
      if (!nativeSpeech.hasAudioPermission()) {
        nativeSpeech.requestAudioPermission();
        setVoiceError('Acepta el permiso de micrófono en Android y toca nuevamente la esfera para hablar con Teles.');
        return;
      }

      pendingTranscriptRef.current = '';
      window.__higeaNativeSpeechEvent = (ev) => {
        if (!ev || !voiceActiveRef.current) return;
        if (ev.type === 'rms') {
          if (voiceStateRef.current === 'listening') {
            setAudioLevel(Math.max(0, Math.min(1, Number(ev.level) || 0)));
          }
          return;
        }
        if (ev.type === 'partial') {
          if (voiceStateRef.current === 'listening' && ev.text) {
            pendingTranscriptRef.current = String(ev.text).trim();
          }
          return;
        }
        if (ev.type === 'final') {
          const finalText = String(ev.text || pendingTranscriptRef.current || '').trim();
          pendingTranscriptRef.current = '';
          setAudioLevel(0);
          if (finalText.length >= 2 && voiceStateRef.current === 'listening') {
            stopNativeListening();
            handleVoiceTurnRef.current?.(finalText);
          } else if (voiceActiveRef.current && voiceStateRef.current === 'listening') {
            scheduleNativeListening(320);
          }
          return;
        }
        if (ev.type === 'error') {
          const code = Number(ev.code);
          if (code === 9) {
            setVoiceError('Permiso de micrófono denegado. Actívalo en los ajustes de Android para hablar con Teles.');
            stopVoiceSessionRef.current?.();
            return;
          }
          const pending = pendingTranscriptRef.current.trim();
          pendingTranscriptRef.current = '';
          setAudioLevel(0);
          if (pending.length >= 2 && voiceStateRef.current === 'listening') {
            stopNativeListening();
            handleVoiceTurnRef.current?.(pending);
            return;
          }
          if (voiceActiveRef.current && voiceStateRef.current === 'listening') {
            scheduleNativeListening(code === 8 ? 650 : 380);
          }
        }
      };

      voiceActiveRef.current = true;
      setVoiceActive(true);
      setVoiceStateSynced('listening');
      try {
        nativeSpeech.startListening('es-CR');
      } catch {
        setVoiceError('No se pudo iniciar el reconocimiento de voz de Android. Puedes usar el modo Chat.');
        stopVoiceSession();
      }
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Tu navegador no soporta reconocimiento de voz en tiempo real. Puedes usar el modo Chat.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const binHz = ctx.sampleRate / analyser.fftSize;
        const vocalStartBin = Math.max(1, Math.floor(300 / binHz));
        const vocalEndBin = Math.min(freqData.length - 1, Math.ceil(3400 / binHz));

        const tickAudio = () => {
          meterRafRef.current = requestAnimationFrame(tickAudio);
          if (!analyserRef.current || !voiceActiveRef.current) return;
          analyserRef.current.getByteFrequencyData(freqData);

          let vocalSum = 0;
          let vocalCount = 0;
          let nonVocalSum = 0;
          let nonVocalCount = 0;

          for (let i = 1; i < freqData.length; i += 1) {
            if (i >= vocalStartBin && i <= vocalEndBin) {
              vocalSum += freqData[i];
              vocalCount += 1;
            } else {
              nonVocalSum += freqData[i];
              nonVocalCount += 1;
            }
          }

          const vocalAvg = vocalCount ? vocalSum / vocalCount : 0;
          const nonVocalAvg = nonVocalCount ? nonVocalSum / nonVocalCount : 1;
          const vocalRatio = vocalAvg / Math.max(6, nonVocalAvg);

          if (voiceStateRef.current === 'listening' && vocalAvg < noiseFloorRef.current * 1.8) {
            noiseFloorRef.current = noiseFloorRef.current * 0.96 + vocalAvg * 0.04;
          }

          const aboveFloor = Math.max(0, vocalAvg - noiseFloorRef.current);
          setAudioLevel(Math.min(1, aboveFloor / 55));

          // Calibrar el nivel del propio altavoz durante los primeros 900ms DESDE QUE EMPIEZA EL AUDIO REAL
          if (voiceStateRef.current === 'speaking' && audioActuallyPlayingRef.current) {
            const elapsed = performance.now() - speakingStartedAtRef.current;
            if (elapsed < 900) {
              selfSpeakerLevelRef.current = Math.max(selfSpeakerLevelRef.current, vocalAvg);
              bargeInFramesRef.current = 0;
            } else {
              // Solo interrumpir por energía acústica si la voz humana supera claramente al altavoz propio y ruido ambiental
              const threshold = Math.max(58, selfSpeakerLevelRef.current * 2.0, noiseFloorRef.current * 3.5);
              const isClearHumanOverride = vocalAvg > threshold && vocalRatio > 1.5;
              if (isClearHumanOverride) {
                bargeInFramesRef.current += 1;
                if (bargeInFramesRef.current >= 20) {
                  bargeInFramesRef.current = 0;
                  interruptAssistant();
                }
              } else {
                bargeInFramesRef.current = Math.max(0, bargeInFramesRef.current - 1);
              }
            }
          } else {
            bargeInFramesRef.current = 0;
          }
        };
        tickAudio();
      }

      voiceActiveRef.current = true;
      setVoiceActive(true);
      setVoiceStateSynced('listening');
      startContinuousRecognition();
    } catch {
      setVoiceError('No se pudo acceder al micrófono. Verifica los permisos del navegador.');
      stopVoiceSession();
    }
  }, [interruptAssistant, scheduleNativeListening, setVoiceStateSynced, startContinuousRecognition, stopNativeListening, stopVoiceSession]);

  const handleSendChat = async (customText) => {
    const text = String(customText ?? chatInput).trim();
    if (text.length < 2 || sendingChat) return;
    const recentHistory = messagesRef.current
      .filter((m) => !String(m.id || '').startsWith('welcome'))
      .slice(-14)
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
    setChatInput('');
    setSendingChat(true);
    try {
      const res = await patientApi.askAssistant({ message: text, channel: 'text', history: recentHistory });
      const envelope = res?.data || {};
      const payload = envelope?.data || envelope;
      const reply = payload?.reply || 'No pude generar una respuesta en este momento. Intenta nuevamente.';
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', text: reply }]);
      if (payload?.action_executed?.type === 'appointment_booked') {
        onDataMutated?.();
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: err?.message || 'Error al consultar tu expediente.' },
      ]);
    } finally {
      setSendingChat(false);
    }
  };

  const stateLabel =
    voiceState === 'listening'
      ? 'Te escucho...'
      : voiceState === 'thinking'
        ? 'Consultando tu expediente...'
        : voiceState === 'responding'
          ? 'Te escucho...'
          : voiceState === 'speaking'
            ? 'Teles hablando'
            : 'Toca la esfera para conversar con Teles';

  return (
    <div style={{ padding: '1rem 1.1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
      {/* Cabecera */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
        <div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            <Sparkles size={12} /> Médico Especialista IA
          </span>
          <h1 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 700, color: '#0F172A' }}>
            Teles
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.66rem', fontWeight: 700, padding: '0.24rem 0.62rem', borderRadius: '999px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.22)', color: '#0F766E' }}>
            <ShieldCheck size={12} /> Solo medicina
          </span>
          <button
            type="button"
            onClick={handleClearMemory}
            title="Reiniciar memoria de conversación"
            aria-label="Reiniciar memoria de conversación"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              border: '1px solid rgba(13, 148, 136, 0.18)',
              backgroundColor: '#FFFFFF',
              color: '#0F766E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </header>

      {/* Alternador Voz en Vivo vs. Chat */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.35rem',
          padding: '0.28rem',
          borderRadius: '15px',
          backgroundColor: 'rgba(15, 23, 42, 0.05)',
        }}
      >
        {[
          { id: 'voice', label: 'Voz en Vivo', icon: AudioLines },
          { id: 'chat', label: 'Chat Médico', icon: MessageSquare },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'chat' && voiceActive) stopVoiceSession();
                setMode(tab.id);
              }}
              style={{
                border: 'none',
                borderRadius: '12px',
                padding: '0.5rem 0.4rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                backgroundColor: active ? '#FFFFFF' : 'transparent',
                color: active ? '#0F766E' : '#64748B',
                boxShadow: active ? '0 4px 12px -6px rgba(15, 23, 42, 0.22)' : 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
                cursor: 'pointer',
              }}
            >
              <Icon size={14} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* ================== MODO 1: TELES SPEECH-TO-SPEECH SOBRE BLANCO LIMPIO (SIN SUBTÍTULOS) ================== */}
      {mode === 'voice' && (
        <section
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '28px',
            padding: '1.45rem 1.15rem 1.3rem',
            border: '1px solid rgba(13, 148, 136, 0.16)',
            boxShadow: '0 18px 42px -22px rgba(15, 23, 42, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.05rem',
            minHeight: '465px',
            justifyContent: 'space-between',
          }}
        >
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '0.26rem 0.78rem',
              borderRadius: '999px',
              backgroundColor: voiceActive ? '#F0FDFA' : '#F8FAFC',
              border: voiceActive ? '1px solid rgba(13, 148, 136, 0.28)' : '1px solid rgba(15, 23, 42, 0.08)',
              color: voiceActive ? '#0F766E' : '#475569',
            }}
          >
            {stateLabel}
          </span>

          {/* Esfera Holográfica Jarvis flotando limpia sobre blanco */}
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <TelesJarvisOrbCanvas
              state={voiceState}
              audioLevel={audioLevel}
              size={258}
              onClick={() => {
                if (!voiceActive) startVoiceSession();
              }}
            />
          </div>

          {voiceError && (
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#B91C1C', fontWeight: 600, textAlign: 'center' }}>
              {voiceError}
            </p>
          )}

          {/* Indicador discreto del motor de voz neuronal activo */}
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 600,
              color: '#64748B',
              letterSpacing: '0.02em',
            }}
          >
            {activeVoiceEngine === 'edge-tts'
              ? 'Voz neuronal de respaldo activa'
              : 'Voz neuronal de Teles activa'}
          </span>

          {/* Controles inferiores */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', width: '100%' }}>
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                if (next) cancelSpeechNow();
              }}
              aria-label={muted ? 'Activar voz de Teles' : 'Silenciar voz de Teles'}
              className="btn-ghost-light"
              style={{ width: '44px', height: '44px', padding: 0, borderRadius: '14px' }}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>

            <button
              type="button"
              onClick={voiceActive ? stopVoiceSession : startVoiceSession}
              className={voiceActive ? '' : 'btn-primary'}
              style={
                voiceActive
                  ? {
                      flex: 1,
                      height: '44px',
                      borderRadius: '14px',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      backgroundColor: '#FEF2F2',
                      color: '#B91C1C',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer',
                    }
                  : { flex: 1, height: '44px', borderRadius: '14px', fontSize: '0.82rem' }
              }
            >
              <AudioLines size={16} />
              {voiceActive ? 'Finalizar llamada con Teles' : 'Hablar con Teles en vivo'}
            </button>
          </div>
        </section>
      )}

      {/* ================== MODO 2: CHAT MÉDICO EN TEXTO PLANO ================== */}
      {mode === 'chat' && (
        <section
          data-no-tab-swipe="true"
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '22px',
            padding: '0.95rem',
            border: '1px solid rgba(13, 148, 136, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.7rem',
            minHeight: '470px',
          }}
        >
          <div style={{ display: 'flex', gap: '0.36rem', overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: '0.1rem' }}>
            {[
              '¿Qué signos de alarma debo vigilar si tengo fiebre?',
              'Tengo alguna cita para manana?',
              'Cuales son mis medicamentos activos?',
              'Resumen de mis reportes firmados',
            ].map((q) => (
              <button
                key={q}
                type="button"
                disabled={sendingChat}
                onClick={() => handleSendChat(q)}
                style={{
                  flexShrink: 0,
                  border: '1px solid rgba(13, 148, 136, 0.22)',
                  backgroundColor: '#F8FAFC',
                  color: '#0F766E',
                  borderRadius: '999px',
                  padding: '0.3rem 0.68rem',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {q}
              </button>
            ))}
          </div>

          <div
            ref={chatScrollRef}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.52rem',
              maxHeight: '345px',
              overflowY: 'auto',
              paddingRight: '0.15rem',
            }}
          >
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  padding: '0.64rem 0.84rem',
                  borderRadius: m.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  backgroundColor: m.role === 'user' ? '#0D9488' : '#F1F5F9',
                  color: m.role === 'user' ? '#FFFFFF' : '#1E293B',
                  fontSize: '0.8rem',
                  lineHeight: 1.5,
                  whiteSpace: 'pre-line',
                }}
              >
                {m.text}
              </div>
            ))}
            {sendingChat && (
              <div style={{ alignSelf: 'flex-start', padding: '0.55rem 0.8rem', borderRadius: '14px', backgroundColor: '#F0FDFA', color: '#0F766E', fontSize: '0.75rem', fontWeight: 600 }}>
                Teles está analizando tu consulta...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}
          >
            <input
              type="text"
              className="higea-input"
              style={{ flex: 1, padding: '0.56rem 0.8rem', fontSize: '0.8rem' }}
              placeholder="Pregúntale a Teles sobre tu salud..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button
              type="submit"
              disabled={sendingChat || !chatInput.trim()}
              className="btn-primary"
              style={{ width: '40px', height: '40px', padding: 0, borderRadius: '13px', flexShrink: 0 }}
              aria-label="Enviar mensaje a Teles"
            >
              <Send size={16} />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
