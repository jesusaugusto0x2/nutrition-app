import { zodResolver } from '@hookform/resolvers/zod';
import { NOTE_BODY_MAX_LENGTH, createNoteSchema } from '@nutri/schemas';
import { useSuspenseQuery } from '@tanstack/react-query';
import { TrashIcon } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { FormAlert, SuccessNotice } from '@/components/ui/notice';
import { Textarea } from '@/components/ui/textarea';
import { useIsPatientArchived } from '@/features/patients/api';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { notesQueryOptions, useCreateNote, useDeleteNote } from '../api';

/**
 * The shared schema decides the rules; the messages are codes the form
 * maps to Spanish, like the patient form does.
 */
const noteFormSchema = createNoteSchema.extend({
  body: z
    .string()
    .trim()
    .min(1, 'required')
    .max(NOTE_BODY_MAX_LENGTH, 'too-long'),
});

type NoteFormValues = z.infer<typeof noteFormSchema>;

const noteFormErrorTexts: Record<string, string> = {
  required: t.notes.bodyRequired,
  'too-long': t.notes.bodyTooLong(NOTE_BODY_MAX_LENGTH),
};

/**
 * Notas tab: internal notes (nutritionist-only, never portal). Create on
 * top, most recent first below, delete behind a confirmation dialog. An
 * archived patient's notes are only to read (#130).
 */
export function NotesTab({ patientId }: { patientId: string }) {
  const { data: notes } = useSuspenseQuery(notesQueryOptions(patientId));
  const readOnly = useIsPatientArchived(patientId);
  const createNote = useCreateNote(patientId);
  const deleteNote = useDeleteNote(patientId);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);

  const { control, handleSubmit, reset, formState } = useForm<NoteFormValues>({
    resolver: zodResolver(noteFormSchema),
    defaultValues: { body: '' },
  });
  const bodyErrorCode = formState.errors.body?.message;
  const bodyError = bodyErrorCode
    ? (noteFormErrorTexts[bodyErrorCode] ?? bodyErrorCode)
    : undefined;

  const onSubmit = handleSubmit((values) => {
    // `mutate`, not `mutateAsync`: a failed save stays in `createNote.isError`
    // and must not reject out of the submit handler.
    createNote.mutate(values, { onSuccess: () => reset() });
  });

  return (
    <section className="space-y-5" aria-label={t.profileTabs.notes}>
      {createNote.isSuccess && !formState.isDirty && (
        <SuccessNotice>{t.notes.saved}</SuccessNotice>
      )}
      {createNote.isError && (
        <FormAlert title={t.notes.createFailed}>
          {t.notes.createFailedDescription}
        </FormAlert>
      )}
      {deleteNote.isError && (
        <FormAlert title={t.notes.deleteFailed}>
          {t.notes.deleteFailedDescription}
        </FormAlert>
      )}

      {!readOnly && (
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-3">
          <FormField label={t.notes.newNote} error={bodyError}>
            {(controlProps) => (
              <Controller
                name="body"
                control={control}
                render={({ field }) => (
                  <Textarea
                    {...controlProps}
                    {...field}
                    rows={4}
                    maxLength={NOTE_BODY_MAX_LENGTH}
                    placeholder={t.notes.placeholder}
                  />
                )}
              />
            )}
          </FormField>
          <Button type="submit" disabled={createNote.isPending}>
            {t.notes.save}
          </Button>
        </form>
      )}

      {notes.length === 0 ? (
        <EmptyState>{t.notes.empty}</EmptyState>
      ) : (
        <ul className="space-y-3">
          {notes.map((note) => {
            const date = formatDate(note.createdAt);
            return (
              <li
                key={note.id}
                className="rounded-card-sm border bg-surface p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="m-0 text-sm font-bold text-muted-foreground">
                    {date}
                  </p>
                  {!readOnly && (
                    <Button
                      variant="danger"
                      size="sm"
                      aria-label={t.notes.deleteOf(date)}
                      onClick={() => setNoteToDelete(note.id)}
                    >
                      <TrashIcon aria-hidden />
                      {t.notes.delete}
                    </Button>
                  )}
                </div>
                <p className="m-0 mt-2 whitespace-pre-wrap">{note.body}</p>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={noteToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setNoteToDelete(null);
        }}
        title={t.notes.deleteTitle}
        confirmLabel={t.notes.delete}
        cancelLabel={t.consultations.cancel}
        busy={deleteNote.isPending}
        onConfirm={() => {
          if (noteToDelete) {
            deleteNote.mutate(noteToDelete, {
              onSuccess: () => setNoteToDelete(null),
            });
          }
        }}
      >
        {t.notes.deleteDescription}
      </ConfirmDialog>
    </section>
  );
}
