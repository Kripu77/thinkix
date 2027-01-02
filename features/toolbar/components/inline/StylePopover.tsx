import type { StrokeStyle } from '@plait/common';
import { CaretDownIcon } from '@phosphor-icons/react';
import type { Look } from '@thinkix/board-tools/elements/last-look';
import type { ElementColors } from '@thinkix/shared';
import { isNoColor, Slider } from '@thinkix/ui';
import posthog from 'posthog-js';
import { FILL_STYLE_OPTIONS, STROKE_STYLE_OPTIONS } from '@/shared/constants/inline-toolbar';
import { ColorSwatches, getSwatchStyle } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';
import { OptionGroup } from './OptionGroup';

interface StylePopoverProps {
  colors: ElementColors;
  hasFill: boolean;
  onChange: (look: Look) => void;
}

export function StylePopover({ colors, hasFill, onChange }: StylePopoverProps) {
  const { fill, fillStyle, stroke, strokeStyle, strokeWidth } = colors;

  const changeFill = (color: string) => {
    const newFill = isNoColor(color) ? null : color;
    onChange({ fill: newFill });
    posthog.capture('fill_color_changed', { color: newFill });
  };
  const changeFillStyle = (newStyle: string) => {
    onChange({ fillStyle: newStyle });
    posthog.capture('fill_style_changed', { fillStyle: newStyle });
  };
  const changeStroke = (color: string) => {
    const strokeColor = isNoColor(color) ? null : color;
    onChange({ strokeColor });
    posthog.capture('stroke_color_changed', { color: strokeColor });
  };
  const changeStrokeWidth = (width: number) => {
    onChange({ strokeWidth: width });
    posthog.capture('stroke_width_changed', { width });
  };
  const changeStrokeStyle = (style: StrokeStyle) => {
    onChange({ strokeStyle: style });
    posthog.capture('stroke_style_changed', { style });
  };

  return (
    <InlinePopover
      label="Style"
      trigger={
        <>
          {hasFill ? (
            <span
              className="size-4.5 rounded-sm border-2 border-edge ring-1 ring-edge"
              style={{ ...(fill && getSwatchStyle(fill)), borderColor: stroke || undefined }}
            />
          ) : (
            <span className="h-1.5 w-4.5 rounded-full ring-1 ring-edge" style={getSwatchStyle(stroke)} />
          )}
          <CaretDownIcon className="size-3 text-muted-foreground" />
        </>
      }
    >
      {hasFill && (
        <>
          <ColorSwatches label="Fill" onChange={changeFill} value={fill} />
          <div className="my-2 border-b pb-2">
            <OptionGroup label="Fill pattern" onChange={changeFillStyle} options={FILL_STYLE_OPTIONS} value={fillStyle} />
          </div>
        </>
      )}
      <ColorSwatches label={hasFill ? 'Outline' : 'Line'} onChange={changeStroke} value={stroke} />
      <div className="mt-2 flex items-center gap-3">
        <OptionGroup label="Line style" onChange={changeStrokeStyle} options={STROKE_STYLE_OPTIONS} value={strokeStyle} />
        <Slider
          aria-label="Line width"
          className="flex-1"
          max={20}
          min={1}
          onValueChange={([width]) => changeStrokeWidth(width)}
          value={[strokeWidth || 2]}
        />
        <span className="w-7 text-right text-xs tabular-nums">{strokeWidth || 2}px</span>
      </div>
    </InlinePopover>
  );
}
