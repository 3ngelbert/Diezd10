import { useCallback, useEffect, useRef, useState } from 'react';

export type AssistantVoiceStatus =
  | 'idle'
  | 'requesting-permission'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'denied'
  | 'error';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useVoiceAssistant(lang: string = 'es-MX') {
  const speechRecognitionSupported = Boolean(getSpeechRecognitionConstructor());
  const speechSynthesisSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voiceStatus, setVoiceStatus] = useState<AssistantVoiceStatus>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const releaseMicStream = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      micStreamRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (speechSynthesisSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setVoiceStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, [speechSynthesisSupported]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    releaseMicStream();
    setVoiceStatus((prev) =>
      prev === 'listening' || prev === 'requesting-permission' ? 'idle' : prev
    );
  }, [releaseMicStream]);

  const cleanupVoice = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    releaseMicStream();
    if (speechSynthesisSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setInterimTranscript('');
    setStatusMessage('');
    setVoiceStatus('idle');
  }, [releaseMicStream, speechSynthesisSupported]);

  useEffect(() => {
    return () => {
      cleanupVoice();
    };
  }, [cleanupVoice]);

  const startListening = useCallback(async () => {
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setVoiceStatus('error');
      setStatusMessage(
        'Este navegador no admite reconocimiento de voz web. Puedes escribir tu consulta o usar el dictado de tu teclado.'
      );
      return;
    }

    stopSpeaking();
    setInterimTranscript('');
    setFinalTranscript('');
    setStatusMessage('Solicitando acceso al micrófono…');
    setVoiceStatus('requesting-permission');

    // Solicitud explícita de permiso solo tras interacción autorizada del usuario
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
      } catch {
        setVoiceStatus('denied');
        setStatusMessage(
          'Permiso de micrófono denegado o no disponible. Puedes continuar escribiendo sin problemas.'
        );
        return;
      }
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setVoiceStatus('listening');
        setStatusMessage('Escuchando… habla cuando estés listo.');
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const chunk = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += chunk;
          } else {
            interim += chunk;
          }
        }
        if (interim) setInterimTranscript(interim.trim());
        if (finalText) {
          setFinalTranscript((prev) => `${prev} ${finalText}`.trim());
          setInterimTranscript('');
        }
      };

      recognition.onerror = (event) => {
        releaseMicStream();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceStatus('denied');
          setStatusMessage(
            'El acceso al micrófono está bloqueado. Habilítalo en tu navegador o escribe tu consulta.'
          );
        } else if (event.error === 'no-speech') {
          setVoiceStatus('error');
          setStatusMessage('No se detectó voz. Intenta hablar de nuevo o escribe tu pregunta.');
        } else {
          setVoiceStatus('error');
          setStatusMessage(
            'No fue posible completar el reconocimiento de voz. Puedes continuar por texto.'
          );
        }
      };

      recognition.onend = () => {
        releaseMicStream();
        setVoiceStatus((prev) =>
          prev === 'listening' || prev === 'requesting-permission' ? 'idle' : prev
        );
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      releaseMicStream();
      setVoiceStatus('error');
      setStatusMessage(
        'No se pudo iniciar el micrófono en este dispositivo. Usa el campo de texto para consultar.'
      );
    }
  }, [lang, releaseMicStream, stopSpeaking]);

  const speak = useCallback(
    (text: string) => {
      if (!speechSynthesisSupported || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        utterance.rate = 1.0;
        utterance.onstart = () => {
          setVoiceStatus('speaking');
          setStatusMessage('Reproduciendo respuesta hablada…');
        };
        utterance.onend = () => {
          setVoiceStatus('idle');
          setStatusMessage('');
        };
        utterance.onerror = () => {
          setVoiceStatus('idle');
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        setVoiceStatus('idle');
      }
    },
    [lang, speechSynthesisSupported]
  );

  return {
    speechRecognitionSupported,
    speechSynthesisSupported,
    voiceStatus,
    setVoiceStatus,
    interimTranscript,
    finalTranscript,
    setFinalTranscript,
    statusMessage,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    cleanupVoice,
  };
}
