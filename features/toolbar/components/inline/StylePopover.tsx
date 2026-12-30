import type { PlaitElement } from '@plait/core';
import { PropertyTransforms, type StrokeStyle } from '@plait/common';
import { getMemorizeKey } from '@plait/draw';
import { useBoard } from '@plait-board/react-board';
import type { ElementColors } from '@thinkix/shared';
import { isNoColor, Slider, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import posthog from 'posthog-js';
import { FILL_STYLE_OPTIONS, STROKE_STYLE_OPTIONS } from '@/shared/constants/inline-toolbar';
import { ColorSwatches, getSwatchStyle } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';
import { hasClosedShape, hasStrokeProperty } from './utils';

interface StylePopoverProps {
  colors: ElementColors;
  hasFill: boolean;
}

export function StylePopover({ colors, hasFill }: StylePopoverProps) {
  const board = useBoard();
  const { fill, fillStyle, stroke, strokeStyle, strokeWidth } = colors;
  const filled = { match: (element: PlaitElement) => hasClosedShape(board, [element]) };
  const outlined = { match: (element: PlaitElement) => hasStrokeProperty(board, [element]) };

  const changeFill = (color: string) => {
    const newFill = isNoColor(color) ? null : color;
    PropertyTransforms.setFillColor(board, newFill, filled);
    posthog.capture('fill_color_changed', { color: newFill });
  };
  const changeFillStyle = (newStyle: string) => {
    PropertyTransforms.setProperty(board, { fillStyle: newStyle }, filled);
    posthog.capture('fill_style_changed', { fillStyle: newStyle });
  };
  const changeStroke = (color: string) => {
    const strokeColor = isNoColor(color) ? null : color;
    PropertyTransforms.setStrokeColor(board, strokeColor, outlined);
    posthog.capture('stroke_color_changed', { color: strokeColor });
  };
  const changeStrokeWidth = (width: number) => {
    PropertyTransforms.setStrokeWidth(board, width, { ...outlined, getMemorizeKey });
    posthog.capture('stroke_width_changed', { width });
  };
  const changeStrokeStyle = (style: string) => {
    PropertyTransforms.setStrokeStyle(board, style as StrokeStyle, { ...outlined, getMemorizeKey });
    posthog.capture('stroke_style_changed', { style });
  };

  return (
    <InlinePopover
      label="Style"
      trigger={
        hasFill ? (
          <span
            className="size-4.5 rounded-sm border-2 border-edge ring-1 ring-edge"
            style={{ ...getSwatchStyle(fill), borderColor: stroke || undefined }}
          />
        ) : (
          <span className="h-1.5 w-4.5 rounded-full ring-1 ring-edge" style={getSwatchStyle(stroke)} />
        )
      }
    >
      {hasFill && (
        <>
          <ColorSwatches label="Fill" onChange={changeFill} value={fill} />
          <div className="my-2 border-b pb-2">
            <StyleOptions label="Fill pattern" onChange={changeFillStyle} options={FILL_STYLE_OPTIONS} value={fillStyle} />
          </div>
        </>
      )}
      <ColorSwatches label={hasFill ? 'Outline' : 'Line'} onChange={changeStroke} value={stroke} />
      <div className="mt-2 flex items-center gap-3">
        <StyleOptions label="Line style" onChange={changeStrokeStyle} options={STROKE_STYLE_OPTIONS} value={strokeStyle} />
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

interface StyleOptionsProps {
  label: string;
  options: typeof FILL_STYLE_OPTIONS | typeof STROKE_STYLE_OPTIONS;
  value: string;
  onChange: (value: string) => void;
}

function StyleOptions({ label, options, value, onChange }: StyleOptionsProps) {
  return (
    <ToggleGroup aria-label={label} className="flex gap-1" onValueChange={onChange} value={value}>
      {options.map(({ value: option, label: name, icon: Icon }) => (
        <ToggleGroupItem aria-label={name} key={option} title={name} value={option}>
          <Icon className="size-4.5" />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
