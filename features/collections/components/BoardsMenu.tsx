import { CheckIcon, PlusIcon, SquaresFourIcon } from '@phosphor-icons/react';
import { useBoardStore } from '@thinkix/storage';
import { PanelMenu, PanelMenuItem, PanelMenuLine } from '@thinkix/ui/components/ui/panel';
import { COMMAND_KEYS } from '@/shared/constants';
import { switchTo } from '../actions';
import { openLibrary } from '../flight';
import { closePanel, openPanel, type PanelPlace } from '../store';
import { useCloudBoards, useFindProblem, useSavedCollections } from '../use-boards';
import { BareGlyph } from './Glyph';

const RECENT_COUNT = 6;

export function BoardsMenu(place: PanelPlace) {
  const { boards, currentBoard } = useBoardStore();
  const cloudBoards = useCloudBoards();
  const { collections, collectionOf } = useSavedCollections();
  const findProblem = useFindProblem();

  const newest = [...boards].sort((a, b) => b.updatedAt - a.updatedAt);
  const recent = newest.slice(0, RECENT_COUNT);
  const current = boards.find(({ id }) => id === currentBoard?.id);
  if (current && !recent.includes(current)) recent.splice(-1, 1, current);

  return (
    <PanelMenu className="w-66" label="Boards" {...place}>
      {recent.map((board) => {
        const home = collections.find(({ id }) => id === collectionOf.get(board.id));
        const problem = findProblem(board);
        return (
          <PanelMenuItem
            end={
              <>
                {problem && <span className="text-xs text-muted-foreground" title={problem}>Not synced</span>}
                {board === current && <CheckIcon aria-label="Open now" />}
              </>
            }
            icon={home ? <BareGlyph {...home} /> : <span className="w-4 shrink-0" />}
            itemKey={board.id}
            key={board.id}
            label={board.name || 'Untitled'}
            onSelect={() => {
              closePanel();
              if (board !== current) void switchTo(board);
            }}
          />
        );
      })}
      <PanelMenuLine />
      <PanelMenuItem
        end={<span className="text-xs text-muted-foreground tabular-nums">{boards.length + cloudBoards.length}</span>}
        icon={<SquaresFourIcon />}
        keys={COMMAND_KEYS.boards}
        label="All boards"
        onSelect={openLibrary}
      />
      <PanelMenuItem icon={<PlusIcon />} label="New board" onSelect={() => openPanel({ kind: 'new-board', opener: place.opener })} />
    </PanelMenu>
  );
}
