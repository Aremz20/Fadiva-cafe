/** What every admin form action returns: a message to show next to the button. */
export interface ActionState {
  ok?: boolean;
  message?: string;
}
export const done = (message: string): ActionState => ({ ok: true, message });
export const failed = (message: string): ActionState => ({ ok: false, message });

/** An unticked checkbox isn't sent at all, so "missing" has to mean "off". */
export const checkbox = (formData: FormData, name: string): boolean => formData.get(name) != null;
export const text = (formData: FormData, name: string, max = 500): string =>
  String(formData.get(name) ?? '')
    .trim()
    .slice(0, max);
