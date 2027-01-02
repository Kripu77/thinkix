import { useBoard } from '@plait-board/react-board';
import type { PlaitElement } from '@plait/core';
import { getStrokeColorByElement, PlaitDrawElement } from '@plait/draw';
import { isStickyNote } from '@thinkix/board-tools/elements/sticky-note';
import { cn, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import { getColorNames, getPaint, getSharedColorName, type ColorName } from './look';

interface NamedColorsProps {
  elements: PlaitElement[];
  onPick: (name: ColorName) => void;
}

const isShape = (element: PlaitElement) => !isStickyNote(element) && 'fill' in getPaint(element, 'plain');

export function NamedColors({ elements, onPick }: NamedColorsProps) {
  const board = useBoard();
  const sample = elements.find(isShape) ?? elements[0];
  const plainInk = PlaitDrawElement.isText(sample) ? undefined : getStrokeColorByElement(board, { ...sample, strokeColor: undefined });
  const current = getSharedColorName(elements);

  return (
    <ToggleGroup aria-label="Colour" className="flex" onValueChange={onPick} value={current}>
      {getColorNames(elements).map((name) => {
        const label = name[0].toUpperCase() + name.slice(1);
        return (
          <ToggleGroupItem
            aria-label={label}
            className="group w-7.5 hover:bg-transparent data-[state=on]:bg-transparent pointer-coarse:w-8 pointer-coarse:min-w-8"
            key={name}
            onClick={name === current ? () => onPick(name) : undefined}
            title={label}
            value={name}
          >
            <Swatch name={name} plainInk={plainInk} sample={sample} />
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

function Swatch({ sample, name, plainInk }: { sample: PlaitElement; name: ColorName; plainInk?: string }) {
  const { fill, strokeColor, text } = getPaint(sample, name);
  const lineColor = strokeColor ?? text?.color ?? plainInk;
  const ring =
    'ring-offset-card transition-transform duration-150 group-hover:scale-110 group-data-[state=on]:ring-2 group-data-[state=on]:ring-ring group-data-[state=on]:ring-offset-2';

  if (isStickyNote(sample)) {
    return <span className={cn('size-5 rounded-xs ring-1 ring-edge', ring)} style={{ backgroundColor: fill! }} />;
  }
  if (isShape(sample)) {
    return (
      <span
        className={cn('size-5 rounded-sm border-2 border-foreground', ring)}
        style={{ backgroundColor: fill ?? undefined, borderColor: lineColor }}
      />
    );
  }
  return <span className={cn('size-4.5 rounded-full bg-foreground', ring)} style={{ backgroundColor: lineColor }} />;
}
