'use client';

import { startTransition, useActionState, useRef, type FormEvent } from 'react';
import type { ActionState } from '@/lib/action-state';

/**
 * useActionState for forms that must keep what was typed.
 *
 * With a plain `action={…}`, React empties the form after every submit, failed
 * ones included, and resets even controlled <select>s. Dispatching from
 * onSubmit avoids that. `action` stays on the form so it still works if it is
 * sent before the page's scripts have loaded.
 */
export function useFormAction<S extends ActionState>(
  action: (prev: S, formData: FormData) => Promise<S>,
  opts: { resetOnSuccess?: boolean; before?: (e: FormEvent<HTMLFormElement>) => boolean } = {},
) {
  const form = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState(async (prev: ActionState, data: FormData): Promise<ActionState> => {
    const next = await action(prev as S, data);
    if (next?.ok && opts.resetOnSuccess) form.current?.reset();
    return next ?? {};
  }, {});

  return {
    state: state as S,
    pending,
    formProps: {
      ref: form,
      action: action.bind(null, {} as S) as unknown as (formData: FormData) => void,
      onSubmit: (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (pending || (opts.before && !opts.before(e))) return;
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => dispatch(data));
      },
    },
  };
}
