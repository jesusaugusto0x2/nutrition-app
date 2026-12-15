import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { t } from '@/i18n';
import { zoneOf } from '../zones';
import { ZonePicker } from './zone-picker';

/*
 * Apart from the screen's spec: the focus moves in an animation frame, which
 * jsdom stops running in a file that freezes the clock.
 */

function Picker() {
  const [open, setOpen] = useState(false);
  return (
    <ZonePicker
      open={open}
      onOpenChange={setOpen}
      trigger={<button type="button" />}
      triggerLabel="Abrir"
      current={zoneOf('America/Caracas')}
      onPick={vi.fn()}
    />
  );
}

const trigger = () => screen.getByRole('button', { name: 'Abrir' });

describe('ZonePicker', () => {
  it('opens with the search focused and gives the focus back', async () => {
    render(<Picker />);
    const button = trigger();
    button.focus();

    fireEvent.click(button);
    const field = await screen.findByRole('combobox');
    await waitFor(() => expect(field).toHaveFocus());
    fireEvent.click(
      screen.getByRole('button', { name: t.clinicSettings.picker.close }),
    );

    await waitFor(() => expect(field).not.toBeInTheDocument());
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('opens by touch without the keyboard, which would cover the list', async () => {
    render(<Picker />);
    const button = trigger();

    fireEvent.pointerDown(button, { pointerType: 'touch' });
    // Without a count it would read as a press from the keyboard.
    fireEvent.click(button, { detail: 1 });

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());
  });

  it('closes with Escape from the search', async () => {
    render(<Picker />);
    fireEvent.click(trigger());
    const field = await screen.findByRole('combobox');

    fireEvent.keyDown(field, { key: 'Escape' });

    await waitFor(() => expect(field).not.toBeInTheDocument());
  });
});
