import type { ReactNode } from 'react';
import { Drawer, DrawerContent } from '@thinkix/ui/components/ui/drawer';

interface CommentDrawerProps {
  label: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
}

export function CommentDrawer({ label, isOpen, onOpenChange, children }: CommentDrawerProps) {
  return (
    <Drawer onOpenChange={onOpenChange} open={isOpen}>
      <DrawerContent aria-label={label} className="mx-auto max-w-lg">
        {children}
      </DrawerContent>
    </Drawer>
  );
}
