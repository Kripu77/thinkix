import { useCallback, useState, type ReactNode } from 'react';

export type Ask = <Answer>(createCard: (onAnswer: (answer: Answer) => void) => ReactNode) => Promise<Answer | undefined>;

export interface WaitingCard {
  toolCallId: string;
  show: (beforeAnswer: () => void) => ReactNode;
}

export function useWaitingCards() {
  const [waitingCards, setWaitingCards] = useState<WaitingCard[]>([]);

  const createAsk = useCallback(
    (toolCallId: string, signal: AbortSignal, onWait?: () => void): Ask =>
      (createCard) =>
        new Promise((resolve) => {
          if (signal.aborted) return resolve(undefined);
          const settle = (answer?: Parameters<typeof resolve>[0]) => {
            setWaitingCards((cards) => cards.filter((other) => other !== card));
            resolve(answer);
          };
          const card: WaitingCard = {
            toolCallId,
            show: (beforeAnswer) =>
              createCard((answer) => {
                beforeAnswer();
                settle(answer);
              }),
          };
          signal.addEventListener('abort', () => settle(), { once: true });
          setWaitingCards((cards) => [...cards, card]);
          onWait?.();
        }),
    [],
  );

  return { waitingCards, createAsk };
}
