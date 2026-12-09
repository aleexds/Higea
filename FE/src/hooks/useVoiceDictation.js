import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Hook reutilizable de dictado por voz en tiempo real (Web Speech API, español Costa Rica).
 * Funciona 100 % en el navegador sin enviar audio a servidores de terceros.
 */
export function useVoiceDictation({ lang = 'es-CR', onFinalTranscript } = {}) {
  const SpeechRecognitionAPI =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition || null
      : null;

  const isSupported = Boolean(SpeechRecognitionAPI);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);

  const recognitionRef = useRef(null);
  const keepAliveRef = useRef(false);
  const onFinalRef = useRef(onFinalTranscript);
  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  // Contador de segundos mientras dicta
  useEffect(() => {
    if (!isListening) return undefined;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isListening]);

  const stop = useCallback(() => {
    keepAliveRef.current = false;
    setIsListening(false);
    setInterimText('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // noop
      }
      recognitionRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    setError('');
    if (!SpeechRecognitionAPI) {
      setError('Tu navegador no soporta dictado por voz nativo (Web Speech API). Usa Chrome o Edge, o escribe el texto abajo.');
      return;
    }

    stop();
    setElapsedSec(0);
    keepAliveRef.current = true;

    const createAndStart = () => {
      const rec = new SpeechRecognitionAPI();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setIsListening(true);
      };

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) finalChunk += text;
          else interimChunk += text;
        }
        setInterimText(interimChunk.trim());
        if (finalChunk.trim()) {
          const clean = finalChunk.trim();
          setTranscript((prev) => (prev ? `${prev} ${clean}` : clean));
          if (typeof onFinalRef.current === 'function') {
            onFinalRef.current(clean);
          }
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'no-speech') {
          // Silencio momentáneo: permitir reinicio suave
          return;
        }
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setError('Permiso de micrófono denegado. Habilita el micrófono en la barra del navegador.');
          keepAliveRef.current = false;
          setIsListening(false);
          return;
        }
        if (ev.error === 'audio-capture') {
          setError('No se detectó un micrófono disponible en el equipo.');
          keepAliveRef.current = false;
          setIsListening(false);
          return;
        }
        setError(`Error de reconocimiento de voz: ${ev.error}.`);
      };

      rec.onend = () => {
        setInterimText('');
        if (keepAliveRef.current) {
          try {
            rec.start();
          } catch {
            keepAliveRef.current = false;
            setIsListening(false);
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch (err) {
        setError(err?.message || 'No se pudo iniciar el micrófono.');
        keepAliveRef.current = false;
        setIsListening(false);
      }
    };

    createAndStart();
  }, [SpeechRecognitionAPI, lang, stop]);

  const reset = useCallback(() => {
    setTranscript('');
    setInterimText('');
    setError('');
    setElapsedSec(0);
  }, []);

  useEffect(() => () => stop(), [stop]);

  return {
    isSupported,
    isListening,
    transcript,
    setTranscript,
    interimText,
    error,
    elapsedSec,
    start,
    stop,
    reset,
  };
}
