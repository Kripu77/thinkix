import {
  DropdownMenuLabelItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  Kbd,
} from '@thinkix/ui';
import { COMMAND_KEYS } from '@/shared/constants';
import { chooseCursors, useCursorVisibility, type CursorVisibility } from '../cursor-store';

export const CURSOR_LABELS: Record<CursorVisibility, string> = {
  names: 'Names and pointers',
  pointers: 'Pointers only',
  hidden: 'Hidden',
};

const CHOICES: CursorVisibility[] = ['names', 'pointers', 'hidden'];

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
      <DropdownMenuLabelItem className="flex items-center pt-1 pb-1.5">
        Only on your screen
        <Kbd className="ml-auto pl-6" keys={COMMAND_KEYS.cursors} />
      </DropdownMenuLabelItem>
    </>
  );
}
