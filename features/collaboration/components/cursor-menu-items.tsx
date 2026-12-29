import {
  DropdownMenuLabelItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuShortcut,
} from '@thinkix/ui';
import { chooseCursors, useCursorVisibility, type CursorVisibility } from '../cursor-store';

export const CURSOR_LABELS: Record<CursorVisibility, string> = {
  names: 'Names and pointers',
  pointers: 'Pointers only',
  hidden: 'Hidden',
};

const CHOICES: CursorVisibility[] = ['names', 'pointers', 'hidden'];

/** The cursor choices, for inside a dropdown menu. */
export function CursorMenuItems() {
  return (
    <>
      <DropdownMenuLabelItem>Other people’s cursors</DropdownMenuLabelItem>
      <DropdownMenuRadioGroup value={useCursorVisibility()}>
        {CHOICES.map((choice) => (
          <DropdownMenuRadioItem key={choice} onSelect={() => chooseCursors(choice)} value={choice}>
            {CURSOR_LABELS[choice]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuLabelItem className="flex pt-1 pb-1.5">
        Only on your screen
        <DropdownMenuShortcut>⇧V</DropdownMenuShortcut>
      </DropdownMenuLabelItem>
    </>
  );
}
