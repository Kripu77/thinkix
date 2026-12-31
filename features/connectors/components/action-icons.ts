import {
  ChatTextIcon,
  FileTextIcon,
  type Icon,
  ListBulletsIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import type { Action } from '../catalog';

export const ACTION_ICONS: Record<Action, Icon> = {
  search: MagnifyingGlassIcon,
  list: ListBulletsIcon,
  open: FileTextIcon,
  person: UserCircleIcon,
  edit: PencilSimpleIcon,
  comment: ChatTextIcon,
};
