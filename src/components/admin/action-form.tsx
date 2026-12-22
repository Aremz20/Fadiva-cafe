'use client';

import * as React from 'react';
import { useFormAction } from '@/components/ui/use-form-action';
import type { ActionState } from '@/lib/action-state';
import { cn } from '@/lib/cn';

const Pending = React.createContext(false);

type Action<S extends ActionState> = (prev: S, formData: FormData) => Promise<S>;

/**
 * A form around a server action that says what happened. `confirm` asks first,
 * for the things that can't be undone with another click.
 */
export function ActionForm<S extends ActionState>({
  action,
  children,
  className,
  confirm,
  resetOnSuccess = false,
}: {
  action: Action<S>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
}) {
  const [question, setQuestion] = React.useState(false);
  const sure = React.useRef(false);
  const { state, pending, formProps } = useFormAction(action, {
    resetOnSuccess,
    before: () => {
      if (!confirm || sure.current) {
        sure.current = false;
        return true;
      }
      setQuestion(true);
      return false;
    },
  });

  return (
    <Pending.Provider value={pending}>
      <form {...formProps} className={className}>
        {children}
        {question && (
          <div
            role="alertdialog"
            aria-label={confirm}
            className="mt-3 w-full rounded-md border border-warning/50 bg-warning/10 p-3 text-sm"
          >
            <p>{confirm}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="min-h-10 rounded-md bg-danger px-3 text-sm font-medium text-white hover:opacity-90"
                onClick={() => {
                  setQuestion(false);
                  sure.current = true;
                  formProps.ref.current?.requestSubmit();
                }}
              >
                Yes, go ahead
              </button>
              <button
                type="button"
                className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm hover:bg-surface-3"
                onClick={() => setQuestion(false)}
              >
                No, keep it
              </button>
            </div>
          </div>
        )}
        {state.message && (
          <p
            role={state.ok ? 'status' : 'alert'}
            className={cn('mt-2 w-full text-sm', state.ok ? 'text-success' : 'text-danger')}
          >
            {state.message}
          </p>
        )}
        {'link' in state && typeof state.link === 'string' && <CopyLink link={state.link} />}
      </form>
    </Pending.Provider>
  );
}

export function CopyLink({ link, label = 'Copy link' }: { link: string; label?: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="mt-2 flex w-full flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 select-all break-all rounded-md border border-border bg-surface-2 p-2 text-xs">
        {link}
      </code>
      <button
        type="button"
        className="min-h-10 rounded-md border border-border px-3 text-sm hover:bg-surface-3"
        onClick={() =>
          void navigator.clipboard
            .writeText(link)
            .then(() => setCopied(true))
            .catch(() => undefined)
        }
      >
        {copied ? 'Copied' : label}
      </button>
    </div>
  );
}

const TONES = {
  primary: 'bg-accent text-accent-fg hover:opacity-90',
  outline: 'border border-border bg-surface hover:bg-surface-3',
  danger: 'border border-danger/50 text-danger hover:bg-danger/10',
} as const;

/** Submit button that disables itself while its form is being saved. */
export function SubmitButton({
  children,
  tone = 'primary',
  className,
  pendingText = 'Saving…',
}: {
  children: React.ReactNode;
  tone?: keyof typeof TONES;
  className?: string;
  pendingText?: string;
}) {
  const pending = React.useContext(Pending);
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        'min-h-10 rounded-md px-3 text-sm font-medium disabled:opacity-60',
        TONES[tone],
        className,
      )}
    >
      {pending ? pendingText : children}
    </button>
  );
}
