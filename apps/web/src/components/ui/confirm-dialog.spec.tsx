import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

function dialog(busy: boolean, onConfirm = vi.fn()) {
  return (
    <ConfirmDialog
      open
      onOpenChange={vi.fn()}
      title="Title"
      confirmLabel="Confirm"
      cancelLabel="Cancel"
      onConfirm={onConfirm}
      busy={busy}
    >
      Consequence
    </ConfirmDialog>
  );
}

describe('ConfirmDialog', () => {
  it('keeps the confirm button focusable but inert while busy', () => {
    const onConfirm = vi.fn();
    const { rerender } = render(dialog(false, onConfirm));
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    confirm.focus();

    rerender(dialog(true, onConfirm));
    // The `disabled` attribute is what makes a browser drop the focus; jsdom
    // keeps it either way, so the attribute is the part worth asserting.
    expect(confirm).not.toHaveAttribute('disabled');
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(confirm).toHaveFocus();
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();

    rerender(dialog(false, onConfirm));
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('disables cancel while busy', () => {
    render(dialog(true));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
