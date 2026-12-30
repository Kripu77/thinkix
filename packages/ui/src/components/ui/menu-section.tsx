'use client';

import { useState, type ReactNode } from 'react';
import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from './dropdown-menu';
import { useIsCompact } from '../../lib/use-is-compact';

interface MenuSectionProps {
  icon: ReactNode;
  label: ReactNode;
  shortcut?: string;
  testId: string;
  children: ReactNode;
}

export const ONE_SECTION_AT_A_TIME = 'has-[>[data-open-section]]:[&>:not([data-open-section])]:hidden';

export function MenuSection({ icon, label, shortcut, testId, children }: MenuSectionProps) {
  const isCompact = useIsCompact();
  const [isOpen, setIsOpen] = useState(false);

  if (!isCompact) {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger data-testid={testId} shortcut={shortcut}>
          {icon}
          {label}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>{children}</DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  }

  const toggle = (event: Event) => {
    event.preventDefault();
    setIsOpen(!isOpen);
  };

  return (
    <div data-open-section={isOpen || undefined}>
      <DropdownMenuItem aria-expanded={isOpen} data-testid={testId} onSelect={toggle}>
        {isOpen ? <CaretLeftIcon /> : icon}
        {label}
        {!isOpen && <CaretRightIcon className="ml-auto" />}
      </DropdownMenuItem>
      {isOpen && (
        <>
          <DropdownMenuSeparator />
          {children}
        </>
      )}
    </div>
  );
}
