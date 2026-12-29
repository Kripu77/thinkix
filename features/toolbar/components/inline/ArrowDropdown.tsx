'use client';

import { Button, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import { ArrowRightIcon } from '@phosphor-icons/react';
import { ArrowLineMarkerType, ArrowLineShape } from '@plait/draw';
import { LINE_SHAPE_OPTIONS } from '@/shared/constants/inline-toolbar';
import { StartArrowIcon } from '@/shared/constants/icons';
import { InlinePopover } from './InlinePopover';

interface ArrowDropdownProps {
  lineShape?: ArrowLineShape;
  onLineShapeChange: (shape: ArrowLineShape) => void;
  sourceMarker?: ArrowLineMarkerType;
  targetMarker?: ArrowLineMarkerType;
  onMarkerChange: (end: 'source' | 'target', marker: ArrowLineMarkerType) => void;
}

export function ArrowDropdown({
  lineShape = ArrowLineShape.straight,
  onLineShapeChange,
  sourceMarker,
  targetMarker,
  onMarkerChange,
}: ArrowDropdownProps) {
  const currentShape = LINE_SHAPE_OPTIONS.find(o => o.value === lineShape) || LINE_SHAPE_OPTIONS[0];
  const CurrentIcon = currentShape.icon;

  const toggleMarker = (end: 'source' | 'target') => {
    const currentMarker = end === 'source' ? sourceMarker : targetMarker;
    const newMarker = currentMarker === ArrowLineMarkerType.arrow
      ? ArrowLineMarkerType.none
      : ArrowLineMarkerType.arrow;
    onMarkerChange(end, newMarker);
  };

  const markers = [
    { end: 'source', label: 'Start', Icon: StartArrowIcon, marker: sourceMarker },
    { end: 'target', label: 'End', Icon: ArrowRightIcon, marker: targetMarker },
  ] as const;

  return (
    <InlinePopover
      label="Line"
      testId="arrow-button"
      className="w-48"
      trigger={<CurrentIcon className="size-4.5" />}
    >
      <div className="text-xs text-muted-foreground mb-2">Line type</div>
      <ToggleGroup
        aria-label="Line type"
        className="flex items-center gap-1 mb-3"
        data-testid="line-shape-options"
        onValueChange={onLineShapeChange}
        value={lineShape}
      >
        {LINE_SHAPE_OPTIONS.map((option) => (
          <ToggleGroupItem
            key={option.value}
            aria-label={option.label}
            data-testid={`line-shape-${option.value}`}
            title={option.label}
            value={option.value}
          >
            <option.icon className="size-4.5" />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="h-px bg-border my-2" />

      <div className="text-xs text-muted-foreground mb-2">Arrowheads</div>
      <div className="flex items-center gap-2">
        {markers.map(({ end, label, Icon, marker }) => (
          <Button
            key={end}
            aria-pressed={marker === ArrowLineMarkerType.arrow}
            className="px-3 aria-pressed:bg-accent"
            data-testid={`arrow-${end}-marker`}
            onClick={() => toggleMarker(end)}
            size="sm"
            variant="ghost"
          >
            <Icon className="size-4.5" />
            {label}
          </Button>
        ))}
      </div>
    </InlinePopover>
  );
}
