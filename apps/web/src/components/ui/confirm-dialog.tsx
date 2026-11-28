import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Confirmation dialog for destructive or otherwise consequential actions.
 * Cancel is the safe default and stays enabled; the confirm button carries
 * the danger styling. Labels arrive as props so the dialog stays generic.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  busy = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** The consequence, e.g. what exactly will stop being visible. */
  children: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  /** Disables both buttons while the action runs. */
  busy?: boolean;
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
          <Dialog.Description className="m-0 mt-2 text-muted-foreground">
            {children}
          </Dialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button variant="danger" disabled={busy} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
