import { useEffect, useEffectEvent, useState } from 'react';
import { isTextUIPart, type UIMessage } from 'ai';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useAgentStore } from '../agent-store';
import { citeSources } from '../sources';

interface HandedLine {
  canSend: boolean;
  isWaiting: boolean;
  isOver: boolean;
  messages: UIMessage[];
  problem: string | null;
  send: (text: string) => Promise<boolean>;
  stop: () => void;
}

const DONE = 'Here it is. What should change?';

function readLastWords(messages: UIMessage[]): string | undefined {
  const reply = messages.at(-1);
  if (reply?.role !== 'assistant') return undefined;
  const words = reply.parts.filter(isTextUIPart).at(-1)?.text.trim();
  return words && citeSources(words, messages);
}

export function useHandedLine({ canSend, isWaiting, isOver, messages, problem, send, stop }: HandedLine) {
  const { handedLine, work } = useAgentStore();
  const { board } = useBoardState();
  const [isSent, setIsSent] = useState<boolean>();
  const isAnswering = work !== undefined && !work.isExample && !handedLine;

  const take = useEffectEvent(async (line: string) => {
    useAgentStore.setState({ handedLine: undefined, work: { stop } });
    setIsSent(undefined);
    setIsSent(await send(line));
  });

  useEffect(() => {
    if (handedLine && canSend) void take(handedLine);
  }, [handedLine, canSend]);

  const settle = useEffectEvent(() => {
    const { isOpen } = useAgentStore.getState();
    const hasDrawn = Boolean(board?.children.length);
    const sayQuietly = (quietReply: string) => useAgentStore.setState({ work: undefined, quietReply: isOpen ? undefined : quietReply });

    if (isWaiting) return useAgentStore.setState({ work: undefined, isOpen: true });
    if (isSent === false) {
      useAgentStore.setState({ work: undefined, refusal: { reason: problem } });
      if (hasDrawn && problem) sayQuietly(problem);
      return;
    }
    if (!isSent || !isOver) return;
    if (!hasDrawn) return useAgentStore.setState({ work: undefined, isOpen: true });
    sayQuietly(problem ?? readLastWords(messages) ?? DONE);
  });

  useEffect(() => {
    if (isAnswering) settle();
  }, [isAnswering, isWaiting, isSent, isOver]);
}
