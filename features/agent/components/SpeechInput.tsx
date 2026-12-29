import { MicrophoneIcon } from '@phosphor-icons/react';
import { Button, Hint } from '@thinkix/ui';
import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';
import { useAgentStore } from '../agent-store';
import { usePromptInputContext } from './ai-elements/prompt-input';

const PROBLEMS: Partial<Record<SpeechRecognitionErrorCode, string>> = {
  'audio-capture': 'No microphone was found. Connect one, then try again.',
  'language-not-supported': 'Your browser cannot turn speech into text in its current language.',
  network: 'Your browser could not reach its speech service. Check your connection, then try again.',
  'not-allowed': 'Thinkix cannot use the microphone. Allow it for this site in your browser, then try again.',
  'service-not-allowed': 'Speech recognition is turned off in this browser. Turn it on in the settings, then try again.',
};

const ENDS_WITHOUT_NEEDING_A_SPACE = /(^|[\s\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}])$/u;

function appendWords(prompt: HTMLTextAreaElement, words: string) {
  const { value, selectionEnd } = prompt;
  const isCaretAtEnd = selectionEnd === value.length;
  const gap = ENDS_WITHOUT_NEEDING_A_SPACE.test(value) ? '' : ' ';
  prompt.setRangeText(gap + words, value.length, value.length, isCaretAtEnd ? 'end' : 'preserve');
  if (isCaretAtEnd) prompt.scrollTop = prompt.scrollHeight;
}

interface SpeechInputProps {
  promptRef: RefObject<HTMLTextAreaElement | null>;
  onProblem: (problem: string | null) => void;
}

export function SpeechInput({ promptRef, onProblem }: SpeechInputProps) {
  const { setText } = usePromptInputContext();
  const isListening = useAgentStore(({ speech }) => speech === 'listening');
  const recognitionRef = useRef<SpeechRecognition>(null);
  const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

  const handleResult = useEffectEvent(({ results, resultIndex }: SpeechRecognitionEvent) => {
    const prompt = promptRef.current;
    if (!prompt) return;
    for (const result of Array.from(results).slice(resultIndex)) {
      const words = result[0].transcript.trim();
      if (result.isFinal && words) appendWords(prompt, words);
    }
    setText(prompt.value);
  });

  const handleError = useEffectEvent(({ error }: SpeechRecognitionErrorEvent) => {
    useAgentStore.setState({ speech: error === 'no-speech' ? 'unheard' : 'off' });
    onProblem(PROBLEMS[error] ?? null);
  });

  useEffect(() => {
    if (!isListening) return;
    const recognition = new Recognition();
    const session = new AbortController();
    const { signal } = session;
    recognition.continuous = true;
    recognition.lang = navigator.language;
    recognition.addEventListener('result', (event) => handleResult(event), { signal });
    recognition.addEventListener('error', (event) => handleError(event), { signal });
    recognition.addEventListener('end', () => useAgentStore.setState({ speech: 'off' }), { signal });
    recognition.start();
    recognitionRef.current = recognition;
    return () => {
      session.abort();
      recognition.abort();
    };
  }, [isListening, Recognition]);

  if (!Recognition) return null;

  const toggleListening = () => {
    if (isListening) return recognitionRef.current?.stop();
    onProblem(null);
    useAgentStore.setState({ speech: 'listening' });
  };

  const label = isListening ? 'Stop listening' : 'Dictate';
  return (
    <Hint label={label}>
      <Button
        aria-label={label}
        onClick={toggleListening}
        size="icon-sm"
        type="button"
        variant={isListening ? 'secondary' : 'ghost'}
      >
        <MicrophoneIcon className={isListening ? 'text-spark' : undefined} weight={isListening ? 'fill' : 'regular'} />
      </Button>
    </Hint>
  );
}
