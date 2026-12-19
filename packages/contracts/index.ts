export type Decision = {
  handle: string;
  state: 'ready' | 'review' | 'missing' | 'skip';
  factKey?: string;
  reason: string;
  evidence: string[];
};
