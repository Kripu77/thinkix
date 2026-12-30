'use client';

import { Slider, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import { PaintBucketIcon, PencilSimpleIcon } from '@phosphor-icons/react';
import { StrokeStyle } from '@plait/common';
import { FILL_STYLE_OPTIONS, STROKE_STYLE_OPTIONS } from '@/shared/constants/inline-toolbar';
import { ColorSwatches, CurrentColor } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';

interface ColorDropdownProps {
  type: 'fill' | 'stroke';
  currentColor: string;
  onColorChange: (color: string) => void;
  showFillStyle?: boolean;
  fillStyle?: string;
  onFillStyleChange?: (style: string) => void;
  showStrokeStyle?: boolean;
  strokeStyle?: StrokeStyle | string;
  onStrokeStyleChange?: (style: StrokeStyle) => void;
  showStrokeWidth?: boolean;
  strokeWidth?: number;
  onStrokeWidthChange?: (width: number) => void;
}

export function ColorDropdown({
  type,
  currentColor,
  onColorChange,
  showFillStyle,
  fillStyle = 'solid',
  onFillStyleChange,
  showStrokeStyle,
  strokeStyle = StrokeStyle.solid,
  onStrokeStyleChange,
  showStrokeWidth,
  strokeWidth = 2,
  onStrokeWidthChange,
}: ColorDropdownProps) {
  const Icon = type === 'fill' ? PaintBucketIcon : PencilSimpleIcon;
  const label = type === 'fill' ? 'Fill' : 'Stroke';

  return (
    <InlinePopover
      label={label}
      testId={`${type}-button`}
      className="w-72 pointer-coarse:w-79"
      trigger={
        <>
          <Icon className="size-4.5" />
          <CurrentColor color={currentColor} />
        </>
      }
    >
      <ColorSwatches label={`${label} color`} onChange={onColorChange} value={currentColor} />

      {showStrokeWidth && onStrokeWidthChange && (
        <>
          <div className="h-px bg-border my-2" />
          <div className="text-xs text-muted-foreground mb-2">Stroke width</div>
          <div className="flex items-center gap-3" data-testid="stroke-width-control">
            <span className="text-xs text-muted-foreground w-6" data-testid="stroke-width-value">{strokeWidth}px</span>
            <Slider
              value={[strokeWidth]}
              onValueChange={([value]) => onStrokeWidthChange(value)}
              min={1}
              max={20}
              step={1}
              className="flex-1"
              data-testid="stroke-width-slider"
            />
          </div>
        </>
      )}

      {showStrokeStyle && onStrokeStyleChange && (
        <>
          <div className="h-px bg-border my-2" />
          <div className="text-xs text-muted-foreground mb-2">Stroke style</div>
          <ToggleGroup
            aria-label="Stroke style"
            className="flex items-center gap-1"
            data-testid="stroke-style-options"
            onValueChange={onStrokeStyleChange}
            value={strokeStyle as StrokeStyle}
          >
            {STROKE_STYLE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                aria-label={option.label}
                data-testid={`stroke-style-${option.value}`}
                title={option.label}
                value={option.value}
              >
                <option.icon className="size-4.5" />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </>
      )}

      {showFillStyle && onFillStyleChange && (
        <>
          <div className="h-px bg-border my-2" />
          <div className="text-xs text-muted-foreground mb-2">Fill pattern</div>
          <ToggleGroup
            aria-label="Fill pattern"
            className="grid grid-cols-6 gap-1"
            data-testid="fill-style-options"
            onValueChange={onFillStyleChange}
            value={fillStyle}
          >
            {FILL_STYLE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                aria-label={option.label}
                data-testid={`fill-style-${option.value}`}
                title={option.label}
                value={option.value}
              >
                <option.icon className="size-4.5" />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </>
      )}
    </InlinePopover>
  );
}
