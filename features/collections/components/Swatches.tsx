import { COLLECTION_COLORS, type CollectionColor } from '@thinkix/collections';
import { RadioGroup, RadioGroupItem } from '@thinkix/ui/components/ui/radio-group';
import { toTint } from './Glyph';

export function Swatches({ color, onPick }: { color: CollectionColor; onPick: (color: CollectionColor) => void }) {
  return (
    <RadioGroup aria-label="Colour" className="flex justify-between px-2.5 pt-2.5 pb-3" onValueChange={onPick} value={color}>
      {COLLECTION_COLORS.map((name) => (
        <RadioGroupItem
          aria-label={name}
          className="size-6 rounded-full bg-(--tint) ring-(--tint) ring-offset-popover transition-[scale,box-shadow] outline-none hover-soft hover:scale-112 focus-visible:scale-112 data-[state=checked]:ring-2 data-[state=checked]:ring-offset-2 compact:size-8"
          key={name}
          style={toTint(name)}
          value={name}
        />
      ))}
    </RadioGroup>
  );
}
