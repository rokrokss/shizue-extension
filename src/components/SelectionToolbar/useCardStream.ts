import { PORT_SELECTION_CARD } from '@/config/constants';
import type { CardRequest } from '@/lib/selectionCard';
import { errorLog } from '@/logs';
import { useCallback, useEffect, useRef, useState } from 'react';

export type CardAnswer = {
  text: string;
  // The model is thinking before it writes.
  thinking: boolean;
  // Chrome downloads its translation model, once for a language.
  preparing: boolean;
  // Under a word Chrome translated: its sentence, translated too.
  sentence?: string;
  done: boolean;
  error?: string;
  errorCode?: string;
  // A local model read only the start of a long text.
  truncated: boolean;
};

const EMPTY: CardAnswer = {
  text: '',
  thinking: false,
  preparing: false,
  done: false,
  truncated: false,
};

// A card's answer, streamed from the background (services/background/selectionCard.ts). A new
// request, or the card closing, stops the one before.
export const useCardStream = () => {
  const [answer, setAnswer] = useState<CardAnswer | null>(null);
  const portRef = useRef<chrome.runtime.Port | null>(null);

  const stop = useCallback(() => {
    portRef.current?.disconnect();
    portRef.current = null;
  }, []);

  const start = useCallback(
    (request: CardRequest) => {
      stop();
      setAnswer(EMPTY);
      let port: chrome.runtime.Port;
      try {
        port = chrome.runtime.connect({ name: PORT_SELECTION_CARD });
      } catch (error) {
        // The extension was updated or reloaded, and this page's script is cut off from it.
        errorLog('Selection card: connect failed', error);
        setAnswer({ ...EMPTY, done: true, error: (error as Error).message });
        return;
      }
      portRef.current = port;
      const update = (change: (prev: CardAnswer) => CardAnswer) => {
        if (portRef.current === port) setAnswer((prev) => change(prev ?? EMPTY));
      };
      port.onMessage.addListener((message) => {
        if (message.delta)
          update((prev) => ({ ...prev, thinking: false, text: prev.text + message.delta }));
        else if (message.thinking) update((prev) => ({ ...prev, thinking: true }));
        else if (message.preparing) update((prev) => ({ ...prev, preparing: true }));
        else if (message.sentence) update((prev) => ({ ...prev, sentence: message.sentence }));
        else if (message.contextTruncated) update((prev) => ({ ...prev, truncated: true }));
        else if (message.done) {
          update((prev) => ({ ...prev, thinking: false, done: true }));
          stop();
        } else if (message.error) {
          update((prev) => ({
            ...prev,
            thinking: false,
            done: true,
            error: message.error,
            errorCode: message.code,
          }));
          stop();
        }
      });
      port.onDisconnect.addListener(() => {
        // The worker went away mid-answer.
        update((prev) =>
          prev.done ? prev : { ...prev, done: true, error: prev.error ?? 'disconnected' }
        );
        if (portRef.current === port) portRef.current = null;
      });
      port.postMessage(request);
    },
    [stop]
  );

  const reset = useCallback(() => {
    stop();
    setAnswer(null);
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { answer, start, reset };
};
