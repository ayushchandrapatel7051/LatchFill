import type { Decision } from '../contracts';

export function initiallySelected(decision: Decision): boolean {
  return decision.state === 'ready';
}
