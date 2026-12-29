import type { Ref } from 'react';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import {
  Button,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  ToggleGroup,
  ToggleGroupItem,
} from '@thinkix/ui';
import { BoardPreview } from '@/features/board/components/BoardPreview';
import { TEMPLATE_ICONS } from '../icons';
import { getBoardFile, TEMPLATES } from '../list';
import { loadBoard } from '../load-board';
import type { Version } from '../template-store';
import type { TemplateChoice } from '../use-template-choice';

const GROUPS = [...new Set(TEMPLATES.map(({ group }) => group))];

interface TemplateListProps {
  version: Version;
  onSelect?: () => void;
  ref?: Ref<HTMLDivElement>;
}

export function TemplateList({ version, onSelect, ref }: TemplateListProps) {
  return (
    <CommandList
      className="max-h-none min-h-0 flex-1 overscroll-contain"
      // Search would lose focus before the click, and the list would move away under the finger.
      onMouseDown={(event) => event.preventDefault()}
      ref={ref}
    >
      <CommandEmpty>Nothing found.</CommandEmpty>
      {GROUPS.map((group) => (
        <CommandGroup heading={group} key={group}>
          {TEMPLATES.filter((template) => template.group === group).map((template) => {
            const Icon = TEMPLATE_ICONS[template.icon];
            return (
              <CommandItem
                key={template.id}
                keywords={[template.name, group, template.keywords, template.about, template.full ?? '']}
                onSelect={onSelect}
                onPointerEnter={() => void loadBoard(getBoardFile(template, version))}
                value={template.id}
              >
                <Icon />
                <span className="truncate">{template.name}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>
      ))}
    </CommandList>
  );
}

export function TemplateAbout({ about, template }: TemplateChoice) {
  return (
    <>
      <span className="sr-only">{template?.name}. </span>
      {about}
    </>
  );
}

export function TemplatePreview({ elements, isPending, previewRef, retry, template, theme }: TemplateChoice) {
  if (elements) {
    return (
      <div className="h-full" inert>
        <BoardPreview elements={elements} ref={previewRef} theme={theme} />
      </div>
    );
  }
  if (template && !isPending) {
    return (
      <div className="grid h-full place-content-center justify-items-center gap-3 px-8 text-center text-sm" role="alert">
        This template did not load. Your board has not changed.
        <Button onClick={retry} size="sm" variant="outline">
          <ArrowClockwiseIcon />
          Try again
        </Button>
      </div>
    );
  }
  return (
    <p className="grid h-full place-items-center px-8 text-center text-sm text-muted-foreground">
      {template ? 'Drawing the preview' : 'The preview appears here'}
    </p>
  );
}

export function VersionToggle({ setVersion, template, version }: TemplateChoice) {
  if (!template?.full) return null;
  return (
    <ToggleGroup
      aria-label="Version"
      className="flex gap-0.5"
      // Search keeps the focus, so arrows and Enter go on working.
      onMouseDown={(event) => event.preventDefault()}
      onValueChange={setVersion}
      value={version}
    >
      <ToggleGroupItem className="h-7 w-auto px-2.5 text-xs max-sm:h-12 max-sm:text-sm" value="simple">
        Simple
      </ToggleGroupItem>
      <ToggleGroupItem className="h-7 w-auto px-2.5 text-xs max-sm:h-12 max-sm:text-sm" value="full">
        Full
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
