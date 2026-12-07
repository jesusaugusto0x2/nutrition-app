import { LogOutIcon, UserRoundXIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';

/**
 * «Sin acceso»: the account still works, but every portal grant ended
 * (revoked, or the patient record was deleted). Only a new invitation from
 * the clinic gives access back, so the one action is signing out. It says
 * nothing about which grant ended or why.
 */
export function NoAccessScreen({
  email,
  onSignOut,
  signingOut = false,
  failed = false,
}: {
  email: string;
  onSignOut: () => void;
  signingOut?: boolean;
  failed?: boolean;
}) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <span className="flex size-16 items-center justify-center rounded-full bg-primary-soft text-primary">
        <UserRoundXIcon aria-hidden className="size-8" strokeWidth={1.8} />
      </span>

      <header className="flex flex-col gap-2">
        <h1 className="m-0 font-heading text-display font-medium lg:text-[40px] lg:leading-[1.1]">
          {t.portal.noAccess.title}
        </h1>
        <p className="m-0">
          {t.portal.noAccess.accountBefore}
          <b className="break-all">{email}</b>
          {t.portal.noAccess.accountAfter}
        </p>
      </header>

      <section className="flex flex-col gap-2 rounded-card-sm border bg-surface p-4 text-meta">
        <h2 className="m-0 text-meta font-bold">{t.portal.noAccess.whatNow}</h2>
        <p className="m-0">{t.portal.noAccess.whatNowBody}</p>
      </section>

      <Button
        variant="secondary"
        size="lg"
        fullWidth
        onClick={onSignOut}
        disabled={signingOut}
      >
        <LogOutIcon aria-hidden />
        {t.account.signOut}
      </Button>
      {failed && (
        <p role="alert" className="m-0 text-sm font-bold text-error">
          {t.account.signOutFailed}
        </p>
      )}
    </div>
  );
}
