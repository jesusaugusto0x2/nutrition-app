import type { PortalInvitationPreview } from '@nutri/schemas';
import { CheckIcon } from 'lucide-react';
import { initialsOf } from '@/components/ui/avatar';
import { t } from '@/i18n';

/** «CR» for «Carmen Rojas». */
export function personInitials(name: string): string {
  const [first = '', ...rest] = name.trim().split(/\s+/);
  return initialsOf(first, rest.at(-1) ?? '');
}

const headingClass =
  'm-0 font-heading text-display font-medium outline-none lg:text-[40px] lg:leading-[1.1]';

/**
 * Who invites, from which clinic, to see whom. A self invitation greets the
 * patient by name; a guardian's name is not known, so it says «Hola».
 */
export function InvitationIntro({
  invitation,
  benefits = false,
}: {
  invitation: PortalInvitationPreview;
  /** The «what you will see» list, on the signed-out form. */
  benefits?: boolean;
}) {
  const self = invitation.inviteeType === 'self';
  const items = self
    ? t.invitation.benefitsSelf
    : t.invitation.benefitsGuardian(invitation.patientFirstName);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-[46px] shrink-0 items-center justify-center rounded-full bg-primary text-body font-bold text-primary-foreground select-none"
        >
          {personInitials(invitation.inviterName)}
        </span>
        <div className="flex min-w-0 flex-col">
          <strong>{invitation.inviterName}</strong>
          <span className="text-meta text-muted-foreground">
            {invitation.clinicName}
          </span>
        </div>
      </div>

      <header className="flex flex-col gap-2">
        <h1 className={headingClass}>
          {self
            ? t.invitation.greeting(invitation.patientFirstName)
            : t.invitation.greetingGeneric}
        </h1>
        <p className="m-0 text-muted-foreground">
          {self
            ? t.invitation.invitedSelf(
                invitation.inviterName,
                invitation.clinicName,
              )
            : t.invitation.invitedGuardian(
                invitation.inviterName,
                invitation.patientFirstName,
                invitation.clinicName,
              )}
        </p>
      </header>

      {benefits && (
        <ul className="m-0 flex list-none flex-col gap-2.5 rounded-card bg-primary-soft px-[18px] py-4">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <CheckIcon
                aria-hidden
                className="mt-0.5 size-5 shrink-0 text-primary"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export { headingClass as invitationHeadingClass };
