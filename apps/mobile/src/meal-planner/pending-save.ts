const pending = new Set<Promise<void>>();

/** Marks a meal plan change as on its way to the server. Call the returned function once its save finishes or fails. */
export function trackPlanSave(): () => void {
  let finish = () => {};
  const save = new Promise<void>((resolve) => { finish = resolve; });
  pending.add(save);
  return () => {
    pending.delete(save);
    finish();
  };
}

export const hasPendingPlanSave = () => pending.size > 0;

/** Resolves once no plan change is on its way, so what is read next includes them all. */
export async function planSavesFinished(): Promise<void> {
  while (pending.size) await Promise.all(pending);
}
