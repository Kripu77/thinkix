'use client';

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { cn } from '../../lib/utils';
import type { Pages } from '../../lib/use-pages';
import { Button } from './button';

export interface LongListHandle {
  scrollTo: (index: number) => void;
}

interface LongListProps<Item> {
  pages: Pages<Item>;
  scrollRef: RefObject<HTMLElement | null>;
  label: string;
  getKey: (item: Item) => string;
  getHeight: (width: number) => number;
  children: (item: Item, index: number) => ReactNode;
  minWidth?: number;
  minColumns?: number;
  isSideways?: boolean;
  gap?: { x: number; y: number };
  empty?: ReactNode;
  className?: string;
  ref?: Ref<LongListHandle>;
}

const NO_GAP = { x: 0, y: 0 };

export function LongList<Item>({
  pages: { items, hasMore, readMore, isPending, isError, retry },
  scrollRef,
  label,
  getKey,
  getHeight,
  children,
  minWidth = Infinity,
  minColumns = 1,
  isSideways = false,
  gap = NO_GAP,
  empty,
  className,
  ref,
}: LongListProps<Item>) {
  const listRef = useRef<HTMLUListElement>(null);
  const [{ width, top, screen }, setBox] = useState({ width: 0, top: 0, screen: 0 });
  const hasList = !isError && (isPending || items.length > 0);

  useEffect(() => {
    const list = listRef.current;
    const scroller = scrollRef.current;
    if (!hasList || !list || !scroller) return;
    const measure = () => {
      const offset = list.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      setBox({ width: isSideways ? scroller.clientWidth : list.clientWidth, top: Math.round(offset), screen: isSideways ? scroller.clientWidth : scroller.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [scroller, ...scroller.children, ...(list.parentElement?.children ?? [])]) observer.observe(element);
    return () => observer.disconnect();
  }, [hasList, isSideways, scrollRef]);

  const columns = isSideways ? 1 : Math.max(minColumns, Math.floor((width + gap.x) / (minWidth + gap.x)) || 1);
  const itemWidth = isSideways ? minWidth : (width - gap.x * (columns - 1)) / columns;
  const height = getHeight(itemWidth);
  const size = isSideways ? itemWidth : height;
  const space = isSideways ? gap.x : gap.y;
  const margin = isSideways ? 0 : top;

  const virtualizer = useVirtualizer({
    count: width > 0 ? items.length : 0,
    horizontal: isSideways,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => size,
    getItemKey: (index) => getKey(items[index]),
    gap: space,
    lanes: columns,
    overscan: columns * 2,
    scrollMargin: margin,
  });
  useLayoutEffect(() => virtualizer.measure(), [virtualizer, size, columns]);
  useImperativeHandle(ref, () => ({ scrollTo: (index) => virtualizer.scrollToIndex(index, { align: 'center' }) }), [virtualizer]);

  const shown = virtualizer.getVirtualItems();
  const itemsPerScreen = columns * Math.ceil(screen / (size + space));
  const isNearEnd = (shown.at(-1)?.index ?? 0) + itemsPerScreen >= items.length;
  useLayoutEffect(() => {
    if (width > 0 && hasMore && isNearEnd) readMore();
  });

  if (isError) {
    return (
      <div className="grid justify-items-center gap-3 py-14 text-sm text-muted-foreground" role="alert">
        This list did not load.
        <Button onClick={retry} variant="outline">Try again</Button>
      </div>
    );
  }
  if (!hasList) return empty;

  const length = virtualizer.getTotalSize();
  return (
    <ul
      aria-busy={isPending}
      aria-label={label}
      className={cn('relative', className)}
      ref={listRef}
      style={isSideways ? { width: length, height } : { height: length }}
    >
      {shown.map(({ index, key, lane, start }) => {
        const [x, y] = isSideways ? [start, 0] : [lane * (itemWidth + gap.x), start - margin];
        return (
          <li
            aria-posinset={index + 1}
            aria-setsize={hasMore ? -1 : items.length}
            className="absolute top-0 left-0 transition-transform duration-300 ease-settle motion-reduce:transition-none"
            key={key}
            style={{ width: itemWidth, height, transform: `translate(${x}px, ${y}px)` }}
          >
            {children(items[index], index)}
          </li>
        );
      })}
    </ul>
  );
}
