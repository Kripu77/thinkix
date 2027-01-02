import { useEffect, useEffectEvent, useState } from 'react';
import { isTextUIPart, type UIMessage } from 'ai';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { isField } from '@/features/board/utils/keyboard';
import { endLine, FIRST_LINE_ID, useAgentStore } from '../agent-store';
import { citeSources } from '../sources';

interface HandedLine {
  canSend: boolean;
  hasCard: boolean;
  hasQuestion: boolean;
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

export function useHandedLine({ canSend, hasCard, hasQuestion, isOver, messages, problem, send, stop }: HandedLine) {
  const { handedLine, work } = useAgentStore();
  const { board } = useBoardState();
  const [isSent, setIsSent] = useState<boolean>();
  const [hasLeftover] = useState(() => {
    const { handedLine: waiting, work: started } = useAgentStore.getState();
    return Boolean(started && !waiting);
  });
  const isAnswering = work !== undefined && !work.isExample && !handedLine;

  const take = useEffectEvent(async (line: string) => {
    if (useAgentStore.getState().handedLine !== line) return;
    const ownWork = { stop };
    useAgentStore.setState({ handedLine: undefined, work: ownWork });
    setIsSent(undefined);
    const answer = await send(line);
    if (useAgentStore.getState().work === ownWork) setIsSent(answer);
  });

  useEffect(() => {
    if (hasLeftover) endLine();
  }, [hasLeftover]);

  useEffect(() => {
    if (handedLine && canSend) void take(handedLine);
  }, [handedLine, canSend]);

  const settle = useEffectEvent(() => {
    const hasDrawn = Boolean(board?.children.length);
    const end = (outcome: Partial<ReturnType<typeof useAgentStore.getState>>) => useAgentStore.setState({ work: undefined, ...outcome });

    const openChat = () => {
      if (useAgentStore.getState().isOpen) return end({});
      const { activeElement } = document;
      end({ isOpen: true, isTypingElsewhere: isField(activeElement) && activeElement?.id !== FIRST_LINE_ID });
    };

    if (hasCard || (hasQuestion && isSent)) return openChat();
    if (isSent === false) return end({ refusal: { reason: problem }, quietReply: (hasDrawn && problem) || undefined });
    if (!isSent || !isOver) return;
    if (!hasDrawn) return openChat();
    end({ quietReply: problem ?? readLastWords(messages) ?? DONE });
  });

  useEffect(() => {
    if (isAnswering) settle();
  }, [isAnswering, hasCard, hasQuestion, isSent, isOver]);
}
