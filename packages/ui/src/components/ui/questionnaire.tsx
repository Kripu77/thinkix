'use client';

import type { ComponentProps } from 'react';
import { Questionnaire as QuestionnairePrimitive } from '@shadcn/react/questionnaire';
import { CheckIcon, PencilSimpleIcon } from '@phosphor-icons/react';
import { cn } from '../../lib/utils';
import { buttonVariants } from './button';

const ROW =
  'relative flex min-h-9 items-start gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors duration-150 max-sm:min-h-11 max-sm:py-3';

export function Questionnaire({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Root>) {
  return (
    <QuestionnairePrimitive.Root
      className={cn('w-full min-w-0 rounded-lg bg-card text-card-foreground shadow-float', className)}
      {...props}
    />
  );
}

export function QuestionnaireProgress({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Progress>) {
  return (
    <QuestionnairePrimitive.Progress
      className={cn('px-4 pt-3 text-xs text-muted-foreground tabular-nums', className)}
      {...props}
    />
  );
}

export function QuestionnaireItem({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Item>) {
  return (
    <QuestionnairePrimitive.Item
      className={cn('min-w-0 animate-in px-1.5 pb-1.5 duration-150 outline-none fade-in-0', className)}
      {...props}
    />
  );
}

export function QuestionnaireTitle({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Title>) {
  return (
    <QuestionnairePrimitive.Title
      className={cn('px-2.5 pt-3 pb-2 text-sm font-semibold text-pretty wrap-anywhere', className)}
      {...props}
    />
  );
}

export function QuestionnaireChoices({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Choices>) {
  return <QuestionnairePrimitive.Choices className={cn('grid min-w-0 gap-0.5', className)} {...props} />;
}

interface QuestionnaireChoiceProps extends Omit<ComponentProps<typeof QuestionnairePrimitive.Choice>, 'children'> {
  label: string;
  description?: string;
}

export function QuestionnaireChoice({ className, label, description, ...props }: QuestionnaireChoiceProps) {
  return (
    <QuestionnairePrimitive.Choice
      className={cn(
        ROW,
        'group cursor-pointer select-none hover:bg-muted has-focus-visible:ring-1 has-focus-visible:ring-ring has-focus-visible:ring-inset data-checked:bg-accent',
        className,
      )}
      {...props}
    >
      <QuestionnairePrimitive.ChoiceInput className="absolute inset-0 size-full cursor-pointer opacity-0" />
      <span
        aria-hidden
        className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-sm border border-muted-foreground transition-colors duration-150 group-data-checked:border-spark group-data-checked:bg-spark group-data-[type=radio]:rounded-full"
      >
        <CheckIcon className="size-3 text-card opacity-0 group-data-checked:opacity-100" weight="bold" />
      </span>
      <QuestionnairePrimitive.ChoiceLabel className="min-w-0 flex-1 wrap-anywhere">
        {label}
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </QuestionnairePrimitive.ChoiceLabel>
      <QuestionnairePrimitive.ChoiceShortcut className="w-4 shrink-0 text-center text-xs leading-5 text-muted-foreground tabular-nums pointer-coarse:hidden" />
    </QuestionnairePrimitive.Choice>
  );
}

/** A row for an answer in the person's own words. Needs an `aria-label`. */
export function QuestionnaireInput({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Input>) {
  return (
    <label
      className={cn(
        ROW,
        'group cursor-text hover:bg-muted focus-within:ring-1 focus-within:ring-ring focus-within:ring-inset has-[[name]]:bg-accent',
      )}
    >
      <PencilSimpleIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground group-has-[[name]]:text-spark" />
      <QuestionnairePrimitive.Input
        className={cn(
          'min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground max-sm:text-base',
          className,
        )}
        {...props}
      />
    </label>
  );
}

export function QuestionnaireError({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Error>) {
  return (
    <QuestionnairePrimitive.Error className={cn('px-2.5 pt-1.5 text-xs text-destructive', className)} {...props} />
  );
}

export function QuestionnaireActions({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center justify-end gap-1 border-t p-2', className)} {...props} />;
}

const TEXT_BUTTON = buttonVariants({ size: 'sm', variant: 'ghost', className: 'text-muted-foreground max-sm:h-9' });
const MAIN_BUTTON = buttonVariants({ size: 'sm', className: 'max-sm:h-9' });

export function QuestionnairePrevious({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Previous>) {
  return <QuestionnairePrimitive.Previous className={cn(TEXT_BUTTON, 'mr-auto', className)} {...props} />;
}

export function QuestionnaireSkip({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Skip>) {
  return <QuestionnairePrimitive.Skip className={cn(TEXT_BUTTON, className)} {...props} />;
}

export function QuestionnaireNext({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Next>) {
  return <QuestionnairePrimitive.Next className={cn(MAIN_BUTTON, className)} {...props} />;
}

export function QuestionnaireSubmit({ className, ...props }: ComponentProps<typeof QuestionnairePrimitive.Submit>) {
  return <QuestionnairePrimitive.Submit className={cn(MAIN_BUTTON, className)} {...props} />;
}
