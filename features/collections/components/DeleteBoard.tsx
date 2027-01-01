import { TrashIcon } from '@phosphor-icons/react';
import { useSyncing } from '@/features/sync/use-syncing';
import { describeDeletion } from '@/features/sync/words';
import { Button } from '@thinkix/ui';
import { Panel } from '@thinkix/ui/components/ui/panel';
import { deleteBoard, findBoardName } from '../actions';
import { closePanel, type PanelPlace } from '../store';

export function DeleteBoard({ boardId, ...place }: PanelPlace & { boardId: string }) {
  const { local, marks } = useSyncing();
  const mark = marks.find((entry) => entry.boardId === boardId);
  const remove = () => {
    closePanel();
    void deleteBoard(boardId);
  };
  return (
    <Panel className="w-68 text-sm" label="Delete board" role="alertdialog" {...place}>
      <div className="p-3">
        <b className="font-semibold wrap-anywhere">Delete “{findBoardName(boardId)}”?</b>
        <p className="mt-1 mb-3 text-muted-foreground">{describeDeletion(mark, local?.accountId)}</p>
        <div className="flex justify-end gap-1.5">
          <Button autoFocus onClick={closePanel} variant="ghost">Cancel</Button>
          <Button onClick={remove} variant="destructive">
            <TrashIcon />
            Delete board
          </Button>
        </div>
      </div>
    </Panel>
  );
}
