'use client';

import { useEffect, useMemo } from 'react';
import { keepPreviousData, QueryClient, useInfiniteQuery } from '@tanstack/react-query';

export interface Page<Item, Cursor> {
  items: Item[];
  next?: Cursor;
}

interface PagesOptions<Item, Cursor> {
  key: readonly unknown[];
  readPage: (cursor?: Cursor) => Promise<Page<Item, Cursor>>;
  version?: unknown;
}

const client = new QueryClient();

export function usePages<Item, Cursor>({ key, readPage, version }: PagesOptions<Item, Cursor>) {
  const { data, isPending, isError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useInfiniteQuery(
    {
      queryKey: key,
      queryFn: ({ pageParam }) => readPage(pageParam as Cursor | undefined),
      initialPageParam: undefined as Cursor | undefined,
      getNextPageParam: (page: Page<Item, Cursor>) => page.next,
      networkMode: 'always',
      placeholderData: keepPreviousData,
      staleTime: Infinity,
      gcTime: 0,
      refetchOnWindowFocus: false,
    },
    client,
  );

  useEffect(() => {
    if (version !== undefined) void refetch();
  }, [refetch, version]);

  const items = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);
  const readMore = () => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  };
  return { items, isPending, isError, hasMore: hasNextPage, readMore, retry: () => void refetch() };
}

export type Pages<Item> = Omit<ReturnType<typeof usePages<Item, unknown>>, 'items'> & { items: Item[] };
