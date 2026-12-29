"use client"

import * as React from "react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
  type UniqueIdentifier,
} from "@dnd-kit/core"
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable"
import { DotsSixVerticalIcon } from "@phosphor-icons/react"
import { cn } from "../../lib/utils"

interface SortableItem {
  id: string
  name: string
}

interface SortableRowProps {
  item: SortableItem
  children: (handle: React.ReactNode) => React.ReactNode
}

function SortableRow({ item, children }: SortableRowProps) {
  const { attributes, isDragging, listeners, setActivatorNodeRef, setNodeRef, transform, transition } = useSortable({
    id: item.id,
  })

  const handleKeyDown = (event: React.KeyboardEvent) => {
    listeners?.onKeyDown(event)
    // Tells whatever else listens for arrow keys that this list has taken them.
    if (event.key.startsWith("Arrow")) event.preventDefault()
  }

  return (
    <li
      className={cn("relative shrink-0 rounded-lg", isDragging && "z-10 bg-popover shadow-float")}
      ref={setNodeRef}
      style={{ transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined, transition }}
    >
      {children(
        <button
          {...attributes}
          {...listeners}
          aria-label={`Move ${item.name}`}
          className="grid h-11 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          onKeyDown={handleKeyDown}
          ref={setActivatorNodeRef}
          type="button"
        >
          <DotsSixVerticalIcon className="size-4" weight="bold" />
        </button>,
      )}
    </li>
  )
}

interface SortableListProps<Item extends SortableItem> {
  items: Item[]
  /** Its flex direction is the axis that items move along. */
  className: string
  onMove: (id: string, index: number) => void
  children: (item: Item, index: number, handle: React.ReactNode) => React.ReactNode
}

/** A list to reorder by pointer, touch or keyboard. Import it by path, so that only its users load dnd-kit. */
export function SortableList<Item extends SortableItem>({ items, className, onMove, children }: SortableListProps<Item>) {
  const listRef = React.useRef<HTMLOListElement>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: "auto" }),
  )

  const keepOnAxis: Modifier = ({ transform }) => {
    const isRow = listRef.current !== null && getComputedStyle(listRef.current).flexDirection === "row"
    return isRow ? { ...transform, y: 0 } : { ...transform, x: 0 }
  }

  const findIndex = (id?: UniqueIdentifier) => items.findIndex((item) => item.id === id)

  const announce = (id: UniqueIdentifier, action: string, placeId?: UniqueIdentifier) => {
    const place = findIndex(placeId)
    const item = items[findIndex(id)]
    return item && place >= 0 ? `${item.name}, ${action} ${place + 1} of ${items.length}` : undefined
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const from = findIndex(active.id)
    const to = findIndex(over?.id)
    if (from >= 0 && to >= 0 && from !== to) onMove(items[from].id, to)
  }

  return (
    <DndContext
      accessibility={{
        announcements: {
          onDragStart: () => undefined,
          onDragOver: ({ active, over }) => announce(active.id, active.id === over?.id ? "at" : "moved to", over?.id),
          onDragEnd: ({ active, over }) => announce(active.id, "dropped at", over?.id),
          onDragCancel: ({ active }) => announce(active.id, "back at", active.id),
        },
        screenReaderInstructions: {
          draggable: "Press Space to pick up, arrow keys to move, Space to drop, Escape to cancel.",
        },
      }}
      collisionDetection={closestCenter}
      modifiers={[keepOnAxis]}
      onDragEnd={handleDragEnd}
      sensors={sensors}
    >
      <SortableContext items={items} strategy={rectSortingStrategy}>
        <ol className={className} ref={listRef}>
          {items.map((item, index) => (
            <SortableRow item={item} key={item.id}>
              {(handle) => children(item, index, handle)}
            </SortableRow>
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
