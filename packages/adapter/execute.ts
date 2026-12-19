import type { BoundWindow, Operation, Outcome } from './target';
import { validTarget, type Target } from '../contracts/target';

export async function release(target: Target, run: string) {
  await chrome.scripting.executeScript({
    target: { tabId: target.tabId, documentIds: [target.documentId] }, world: 'ISOLATED',
    func: (id: string) => (window as BoundWindow).latchTargets?.get(id)?.clear(),
    args: [run],
  });
}

export async function execute(target: Target, run: string, command: Operation): Promise<Outcome> {
  if (!validTarget(target, Date.now()) || command.deadline <= Date.now()) return 'expired';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const results = await Promise.race([
      chrome.scripting.executeScript({
        target: { tabId: target.tabId, documentIds: [target.documentId] }, world: 'ISOLATED',
        func: async (id: string, origin: string, op: Operation): Promise<Outcome> => {
          const binding = (window as BoundWindow).latchTargets?.get(id);
          if (window !== top || origin !== location.origin || !binding?.active() || !binding.execute) return 'expired';
          return binding.execute(op);
        },
        args: [run, target.origin, command],
      }),
      new Promise<never>((_, reject) => { timer = setTimeout(reject, 5000); }),
    ]);
    const [result] = results;
    if (results.length === 1 && result?.documentId === target.documentId && result.frameId === 0 &&
        (result.result === (command.op === 'apply' ? 'verified' : 'restored') ||
          result.result === 'skipped' || result.result === 'expired')) {
      return result.result;
    }
  } catch {
    // A missing response cannot tell us whether the assignment ran.
  } finally { clearTimeout(timer); }
  return 'uncertain';
}
