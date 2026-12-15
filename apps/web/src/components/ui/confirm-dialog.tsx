import { Dialog } from '@base-ui/react/dialog';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Confirmation dialog for destructive or otherwise consequential actions.
 * Cancel is the safe default and stays enabled; the confirm button carries
 * the danger styling unless the action can be undone (`tone="primary"`,
 * e.g. archiving). Labels arrive as props so the dialog stays generic.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  alert,
  children,
  note,
  details,
  confirmLabel,
  cancelLabel,
  onConfirm,
  busy = false,
  tone = 'danger',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** A `FormAlert` when the action failed and the dialog offers a retry. */
  alert?: ReactNode;
  /** The consequence, e.g. what exactly will stop being visible. */
  children: ReactNode;
  /** A side effect worth its own line, in amber under the consequence. */
  note?: { icon: LucideIcon; text: ReactNode };
  /** Anything else to weigh before confirming, e.g. the old and new value. */
  details?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  /**
   * Disables both buttons while the action runs. The confirm button keeps the
   * focus, so a retry after an error is one key away.
   */
  busy?: boolean;
  tone?: 'danger' | 'primary';
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/40" />
        <Dialog.Popup
          className={cn(
            'fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2.5rem)] max-w-[440px]',
            '-translate-x-1/2 -translate-y-1/2',
            'rounded-card border bg-surface p-6 shadow-popover',
          )}
        >
          <Dialog.Title className="m-0 font-heading text-section font-bold">
            {title}
          </Dialog.Title>
          {alert && <div className="mt-3">{alert}</div>}
          <Dialog.Description className="m-0 mt-2 text-muted-foreground">
            {children}
          </Dialog.Description>
          {note && (
            <p className="m-0 mt-3 flex items-start gap-2 text-amber">
              <note.icon aria-hidden className="mt-0.5 size-4.5 flex-none" />
              <span>{note.text}</span>
            </p>
          )}
          {details && <div className="mt-3">{details}</div>}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              variant={tone}
              disabled={busy}
              // It has the focus when clicked: losing it to the page would
              // make a keyboard user tab back here to retry.
              focusableWhenDisabled
              aria-busy={busy || undefined}
              onClick={onConfirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
