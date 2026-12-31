import { useState } from 'react';
import type { PlaitTheme } from '@plait/core';
import { getBoardThemeMode } from '@thinkix/shared';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@thinkix/ui';
import { useMermaidElements } from '@/features/board/hooks/use-mermaid-elements';
import { MERMAID_EXAMPLES, type MermaidExample } from './mermaid-examples';

const TYPING_PAUSE_MS = 250;

export function useMermaidImport(theme: PlaitTheme, isOpen = true) {
  const [example, setExample] = useState<MermaidExample>('flowchart');
  const [source, setSource] = useState<string>(MERMAID_EXAMPLES.flowchart.source);
  const { elements, warnings, error, isPending } = useMermaidElements(
    isOpen ? source : '',
    getBoardThemeMode(theme),
    TYPING_PAUSE_MS,
  );

  const handleExampleChange = (value: MermaidExample) => {
    setExample(value);
    setSource(MERMAID_EXAMPLES[value].source);
  };

  const toolbar = (
    <Select value={example} onValueChange={handleExampleChange}>
      <SelectTrigger className="h-7 w-auto gap-1 border-none text-xs shadow-none" aria-label="Example diagram">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(MERMAID_EXAMPLES).map(([key, { label }]) => (
          <SelectItem key={key} value={key}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return {
    sourceLabel: 'Mermaid',
    source,
    onSourceChange: setSource,
    toolbar,
    elements,
    theme,
    status: warnings.join(' '),
    error,
    isPending,
  };
}
