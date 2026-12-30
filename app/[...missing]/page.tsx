import { notFound } from 'next/navigation';

// A not-found file at the root would load with the board too.
export default function Missing() {
  notFound();
}
