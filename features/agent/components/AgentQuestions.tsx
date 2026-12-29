'use client';

import type { ToolUIPart } from 'ai';
import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from '@thinkix/ui';
import type { AskInput, AskOutput } from '@thinkix/ai';
import type { FormEvent } from 'react';
import { Trace } from './ai-elements/trace';

interface QuestionCardProps {
  questions: AskInput['questions'];
  onAnswer: (answers: string[][]) => void;
}

function QuestionCard({ questions, onAnswer }: QuestionCardProps) {
  const items = questions.map(({ options }, index) => ({
    name: String(index),
    choices: options.map(({ label }) => ({ value: label })),
  }));

  const submitAnswers = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onAnswer(items.map(({ name }) => form.getAll(name).map((answer) => String(answer).trim())));
  };

  return (
    <Questionnaire
      className="animate-in duration-200 ease-settle fade-in-0 slide-in-from-bottom-1"
      data-testid="agent-questions"
      items={items}
      onSubmit={submitAnswers}
      shortcuts="numbers"
    >
      {questions.length > 1 && <QuestionnaireProgress />}
      {questions.map(({ question, options, multiple }, index) => (
        <QuestionnaireItem key={index} multiple={multiple} name={String(index)}>
          <QuestionnaireTitle>{question}</QuestionnaireTitle>
          <QuestionnaireChoices>
            {options.map(({ label, description }, optionIndex) => (
              <QuestionnaireChoice description={description} key={optionIndex} label={label} value={label} />
            ))}
            <QuestionnaireInput aria-label="Your own answer" placeholder="Type your own answer" />
          </QuestionnaireChoices>
          <QuestionnaireError>Choose an answer, or skip this one.</QuestionnaireError>
        </QuestionnaireItem>
      ))}
      <QuestionnaireActions>
        <QuestionnairePrevious>Back</QuestionnairePrevious>
        <QuestionnaireSkip>Skip</QuestionnaireSkip>
        <QuestionnaireNext>Next</QuestionnaireNext>
        <QuestionnaireSubmit>{questions.length > 1 ? 'Send answers' : 'Send answer'}</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  );
}

interface AgentQuestionsProps {
  part: ToolUIPart;
  isActive: boolean;
  /** Set only while the questions can be answered. */
  onAnswer?: (toolCallId: string, answers: string[][]) => void;
}

export function AgentQuestions({ part, isActive, onAnswer }: AgentQuestionsProps) {
  const isUnasked = part.state === 'input-streaming' || (part.state === 'input-available' && isActive);
  if (isUnasked && !onAnswer) {
    return <Trace Icon={ChatCircleDotsIcon} isRunning={isActive} title={isActive ? 'Thinking of a question' : 'Stopped'} />;
  }

  const { questions } = (part.input ?? {}) as Partial<AskInput>;
  // The assistant is told what was wrong with a malformed question and asks again.
  if (part.state === 'output-error' || !Array.isArray(questions)) return null;
  if (onAnswer) return <QuestionCard onAnswer={(answers) => onAnswer(part.toolCallId, answers)} questions={questions} />;

  const { answers } = (part.output ?? {}) as Partial<AskOutput>;
  const noAnswer = answers ? 'Skipped' : 'No choice picked';
  return questions.map(({ question }, index) => (
    <Trace Icon={ChatCircleDotsIcon} detail={answers?.[index]?.join(', ') || noAnswer} key={index} title={question} />
  ));
}
