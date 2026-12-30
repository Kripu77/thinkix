import { CheckIcon } from '@phosphor-icons/react/ssr';

export function FeatureList({ features }: { features: string[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {features.map((text) => (
        <li className="flex gap-2.5" key={text}>
          <CheckIcon className="mt-0.5 size-4.5 shrink-0 text-spark" />
          {text}
        </li>
      ))}
    </ul>
  );
}
