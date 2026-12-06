import { zodResolver } from '@hookform/resolvers/zod';
import {
  type CreatePortalInvitationInput,
  createPortalInvitationSchema,
  emailSchema,
  type PatientSex,
} from '@nutri/schemas';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ChoiceField } from '@/components/ui/choice-field';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/components/ui/notice';
import { t } from '@/i18n';

/**
 * The shared schema decides the rules; the messages are codes the form maps
 * to Spanish. `inviteeType` starts empty so the choice is deliberate.
 */
const inviteFormSchema = z.object({
  inviteeType: createPortalInvitationSchema.shape.inviteeType
    .nullable()
    .refine((value) => value !== null, 'required'),
  // Normalized like the API does (`emailSchema`), so the body is what
  // gets stored.
  email: z.string().trim().min(1, 'email-required').pipe(emailSchema),
});

type InviteFormValues = z.input<typeof inviteFormSchema>;

/** Why the API refused the invitation, as the form shows it. */
export type InviteFormError = 'already-has-access' | 'pending' | 'failed';

export function InviteForm({
  patientSex,
  emailEnabled,
  busy = false,
  serverError = null,
  defaultValues,
  onSubmit,
  onCancel,
}: {
  patientSex: PatientSex;
  /** Whether the API emails the link (`emailAuthEnabled`). */
  emailEnabled: boolean;
  busy?: boolean;
  serverError?: InviteFormError | null;
  defaultValues?: Partial<CreatePortalInvitationInput>;
  onSubmit: (values: CreatePortalInvitationInput) => void;
  onCancel: () => void;
}) {
  const { portalAccess: texts } = t;
  const { control, handleSubmit, formState } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: {
      inviteeType: defaultValues?.inviteeType ?? null,
      email: defaultValues?.email ?? '',
    },
  });

  const emailErrorCode = formState.errors.email?.message;
  const emailError =
    emailErrorCode === 'email-required'
      ? texts.emailRequired
      : emailErrorCode
        ? texts.emailInvalid
        : serverError === 'already-has-access'
          ? texts.alreadyHasAccess
          : undefined;
  const typeError = formState.errors.inviteeType
    ? texts.whoRequired
    : undefined;

  const submit = handleSubmit((values) => {
    if (values.inviteeType) {
      onSubmit({ inviteeType: values.inviteeType, email: values.email });
    }
  });

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex flex-col gap-4"
    >
      {serverError === 'pending' && (
        <FormAlert title={texts.pendingExists}>
          {texts.pendingExistsDescription}
        </FormAlert>
      )}
      {serverError === 'failed' && (
        <FormAlert title={texts.createFailed}>{texts.tryAgain}</FormAlert>
      )}

      <Controller
        name="inviteeType"
        control={control}
        render={({ field }) => (
          <ChoiceField
            label={texts.whoLabel}
            value={field.value}
            onChange={field.onChange}
            error={typeError}
            options={[
              {
                value: 'self',
                label:
                  patientSex === 'male' ? texts.selfMale : texts.selfFemale,
              },
              { value: 'guardian', label: texts.guardianOption },
            ]}
          />
        )}
      />
      <p className="m-0 -mt-2 text-meta text-muted-foreground">
        {texts.whoHelp}
      </p>

      <Controller
        name="email"
        control={control}
        render={({ field }) => (
          <FormField
            label={texts.emailLabel}
            error={emailError}
            description={
              emailEnabled ? texts.inviteHintEmail : texts.inviteHintLink
            }
          >
            {(controlProps) => (
              <Input
                {...controlProps}
                {...field}
                type="text"
                inputMode="email"
                autoComplete="off"
                placeholder={texts.emailPlaceholder}
              />
            )}
          </FormField>
        )}
      />

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {emailEnabled ? texts.sendEmail : texts.createLink}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={onCancel}
        >
          {texts.cancel}
        </Button>
      </div>
    </form>
  );
}
