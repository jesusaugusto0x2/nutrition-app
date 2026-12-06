import type { PortalInvitation } from '@nutri/schemas';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * The invitation link right after create or resend: the only time it exists
 * outside the API (only its hash is stored). «Listo» drops it for good.
 */
export function IssuedLink({
  invitation,
  link,
  emailEnabled,
  onDone,
}: {
  invitation: PortalInvitation;
  link: string;
  emailEnabled: boolean;
  onDone: () => void;
}) {
  const { portalAccess: texts } = t;
  const inputId = useId();
  const [copy, setCopy] = useState<CopyState>('idle');

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0">
        <strong className="break-all">
          {emailEnabled
            ? texts.sentTo(invitation.invitedEmail)
            : texts.createdFor(invitation.invitedEmail)}
        </strong>{' '}
        {texts.expiresOn(formatDate(invitation.expiresAt))}
      </p>

      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="font-bold">
          {texts.linkLabel}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id={inputId}
            readOnly
            value={link}
            onFocus={(event) => event.currentTarget.select()}
            className="border-transparent bg-background"
          />
          <Button
            type="button"
            variant="secondary"
            className="text-primary hover:text-primary"
            onClick={() => void copyLink()}
          >
            {copy === 'copied' ? (
              <CheckIcon aria-hidden />
            ) : (
              <CopyIcon aria-hidden />
            )}
            {texts.copyLink}
          </Button>
        </div>
        <p role="status" className="m-0 text-meta font-bold text-primary">
          {copy === 'copied' && texts.copied}
        </p>
        {copy === 'failed' && (
          <p role="alert" className="m-0 text-meta text-error-soft-foreground">
            {texts.copyFailed}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1 text-meta text-muted-foreground">
        <p className="m-0 font-bold text-foreground">{texts.linkOnce}</p>
        <p className="m-0">
          {emailEnabled ? texts.linkLostEmail : texts.linkLostLink}
        </p>
        <p className="m-0">{texts.linkShare}</p>
      </div>

      <div>
        <Button type="button" variant="secondary" onClick={onDone}>
          {texts.done}
        </Button>
      </div>
    </div>
  );
}
