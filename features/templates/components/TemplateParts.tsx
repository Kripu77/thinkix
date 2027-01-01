import type { MouseEvent, Ref } from 'react';
import { ArrowClockwiseIcon, ArrowUUpLeftIcon, FolderIcon, TrashIcon, type Icon } from '@phosphor-icons/react';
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
import { getBoardFile, TEMPLATES, type Template } from '../list';
import { loadBoard } from '../load-board';
import type { Version } from '../template-store';
import type { TemplateChoice } from '../use-template-choice';

const GROUPS = [...new Set(TEMPLATES.map(({ group }) => group))];

const keepSearchFocused = (event: MouseEvent) => event.preventDefault();

interface TemplateItemProps {
  icon: Icon;
  template: Template;
  onPointerEnter?: () => void;
  onSelect?: () => void;
}

function TemplateItem({ icon: Icon, template, ...events }: TemplateItemProps) {
  const { id, name, group, keywords, about, full = '' } = template;
  return (
    <CommandItem keywords={[name, group, keywords, about, full]} value={id} {...events}>
      <Icon />
      <span className="truncate">{name}</span>
    </CommandItem>
  );
}

interface TemplateListProps {
  own?: Template[];
  version: Version;
  onSelect?: () => void;
  ref?: Ref<HTMLDivElement>;
}

export function TemplateList({ own, version, onSelect, ref }: TemplateListProps) {
  return (
    <CommandList
      className="max-h-none min-h-0 flex-1 overscroll-contain"
      onMouseDown={keepSearchFocused}
      ref={ref}
    >
      <CommandEmpty>Nothing found.</CommandEmpty>
      {GROUPS.map((group) => (
        <CommandGroup heading={group} key={group}>
          {TEMPLATES.filter((template) => template.group === group).map((template) => (
            <TemplateItem
              icon={TEMPLATE_ICONS[template.id]}
              key={template.id}
              onPointerEnter={() => void loadBoard(getBoardFile(template, version))}
              onSelect={onSelect}
              template={template}
            />
          ))}
        </CommandGroup>
      ))}
      {own && (
        <CommandGroup heading="Yours">
          {own.map((template) => (
            <TemplateItem icon={FolderIcon} key={template.id} onSelect={onSelect} template={template} />
          ))}
          {own.length === 0 && (
            <p className="px-2 pb-2 text-xs text-muted-foreground">
              None yet. Open a board you like, then choose Save as a template in its menu.
            </p>
          )}
        </CommandGroup>
      )}
    </CommandList>
  );
}

export function TemplatePreview({ elements, isPending, previewRef, retry, template, theme }: TemplateChoice) {
  if (elements) {
    return (
      <div className="relative h-full" onMouseDown={(event) => event.preventDefault()}>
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

export function TemplateOptions({ deleteChosen, undoDelete, setVersion, template, version }: TemplateChoice) {
  if (undoDelete) {
    return (
      <Button className="max-sm:h-12" key="undo" onClick={undoDelete} size="sm" variant="outline">
        <ArrowUUpLeftIcon />
        Undo
      </Button>
    );
  }
  if (deleteChosen) {
    return (
      <Button className="max-sm:h-12" key="delete" onClick={deleteChosen} size="sm" variant="ghost">
        <TrashIcon />
        Delete
      </Button>
    );
  }
  if (!template?.full) return null;
  return (
    <ToggleGroup
      aria-label="Version"
      className="flex gap-0.5"
      onMouseDown={(event) => event.preventDefault()}
      onValueChange={setVersion}
      value={version}
    >
      <ToggleGroupItem className="h-7 w-auto px-2.5 text-xs pointer-coarse:text-sm" value="simple">
        Simple
      </ToggleGroupItem>
      <ToggleGroupItem className="h-7 w-auto px-2.5 text-xs pointer-coarse:text-sm" value="full">
        Full
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
