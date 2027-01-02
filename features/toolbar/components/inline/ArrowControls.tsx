import { ArrowRightIcon } from '@phosphor-icons/react';
import { ArrowLineMarkerType } from '@plait/draw';
import type { Look } from '@thinkix/board-tools/elements/last-look';
import type { ElementColors } from '@thinkix/shared';
import { Button } from '@thinkix/ui';
import { StartArrowIcon } from '@/shared/constants/icons';
import { LINE_SHAPE_OPTIONS } from '@/shared/constants/inline-toolbar';
import { InlinePopover } from './InlinePopover';
import { OptionGroup } from './OptionGroup';

interface ArrowControlsProps {
  colors: ElementColors;
  onChange: (look: Look) => void;
}

export function LineShapes({ colors, onChange }: ArrowControlsProps) {
  return (
    <OptionGroup
      label="Line type"
      onChange={(shape) => onChange({ shape })}
      options={LINE_SHAPE_OPTIONS}
      value={colors.arrowLineShape}
    />
  );
}

export function Arrowheads({ colors: { sourceMarker, targetMarker }, onChange }: ArrowControlsProps) {
  const heads = [
    { end: 'source', label: 'Arrowhead at the start', Icon: StartArrowIcon, marker: sourceMarker },
    { end: 'target', label: 'Arrowhead at the end', Icon: ArrowRightIcon, marker: targetMarker },
  ] as const;
  const { arrow, none } = ArrowLineMarkerType;

  return (
    <div aria-label="Arrowheads" className="flex gap-1" role="group">
      {heads.map(({ end, label, Icon, marker }) => (
        <Button
          aria-label={label}
          aria-pressed={marker === arrow}
          className="aria-pressed:bg-accent"
          key={end}
          onClick={() => onChange({ [end]: marker === arrow ? none : arrow })}
          size="icon-sm"
          title={label}
          variant="ghost"
        >
          <Icon className="size-4.5" />
        </Button>
      ))}
    </div>
  );
}

export function ArrowPopover(props: ArrowControlsProps) {
  const { icon: CurrentIcon } =
    LINE_SHAPE_OPTIONS.find(({ value }) => value === props.colors.arrowLineShape) ?? LINE_SHAPE_OPTIONS[0];

  return (
    <InlinePopover className="w-48" label="Line" trigger={<CurrentIcon className="size-4.5" />}>
      <div className="mb-2 text-xs text-muted-foreground">Line type</div>
      <LineShapes {...props} />
      <div className="my-2 h-px bg-border" />
      <div className="mb-2 text-xs text-muted-foreground">Arrowheads</div>
      <Arrowheads {...props} />
    </InlinePopover>
  );
}
