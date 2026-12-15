import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import { CheckIcon, GlobeIcon, XIcon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { SearchInput } from '@/components/ui/search-input';
import { t } from '@/i18n';
import { formatShortDate, formatUtcOffset } from '@/lib/format';
import { clockIn } from '@/lib/time-zone';
import { useMinute } from '@/lib/use-minute';
import { cn } from '@/lib/utils';
import { searchZones, type Zone, zoneGroups } from '../zones';

const texts = t.clinicSettings.picker;

/** A type, not an interface: Base UI wants an index signature. */
type ListedGroup = {
  value: string;
  items: readonly Zone[];
};

function allZones(): ListedGroup[] {
  return zoneGroups().map(({ key, zones }) => ({
    value: texts.groups[key],
    items: zones,
  }));
}

interface ZonePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that opens it; its text goes in `triggerLabel`. */
  trigger: ReactElement;
  triggerLabel: ReactNode;
  /** The clinic's zone: marked in the list, choosing it just closes. */
  current: Zone;
  onPick: (zone: Zone) => void;
  /**
   * The confirmation, rendered inside so it stacks over the list: while it
   * is open the list steps aside, and cancelling it comes back to the same
   * search and place.
   */
  children?: ReactNode;
}

/**
 * Searchable list of every time zone with its current time. A bottom sheet
 * on phones, a dialog from `md`. The search keeps the focus and the arrows
 * move through the list (combobox pattern); by touch the sheet opens without
 * the keyboard, which would cover the list.
 */
export function ZonePicker({
  open,
  onOpenChange,
  trigger,
  triggerLabel,
  current,
  onPick,
  children,
}: ZonePickerProps) {
  const popup = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger render={trigger}>{triggerLabel}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/40" />
        <Dialog.Popup
          ref={popup}
          initialFocus={(openType) =>
            openType === 'touch' ? popup.current : input.current
          }
          className={cn(
            'fixed inset-x-0 top-16 bottom-0 z-50 flex flex-col gap-3 rounded-t-card bg-surface px-4 pt-2.5 pb-5 shadow-popover outline-none',
            'md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:h-[min(760px,calc(100dvh-3rem))] md:w-[560px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-card md:p-6',
            // Not `invisible`: the focus has to be able to come back.
            'data-nested-dialog-open:opacity-0',
          )}
        >
          <span
            aria-hidden
            className="h-[5px] w-11 flex-none self-center rounded-full bg-input md:hidden"
          />
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="m-0 text-section font-bold">
              {texts.title}
            </Dialog.Title>
            <Dialog.Close
              aria-label={texts.close}
              className="-mr-2 flex size-touch cursor-pointer items-center justify-center rounded-nav text-foreground hover:bg-background"
            >
              <XIcon aria-hidden className="size-5.5" />
            </Dialog.Close>
          </div>
          <ZoneSearch
            inputRef={input}
            current={current}
            onPick={(zone) =>
              zone.id === current.id ? onOpenChange(false) : onPick(zone)
            }
          />
          <p className="m-0 border-t border-divider pt-2.5 text-sm text-muted-foreground">
            {texts.confirmHint}
          </p>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The field and the list. Mounted with the dialog, so it opens clean. */
function ZoneSearch({
  inputRef,
  current,
  onPick,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  current: Zone;
  onPick: (zone: Zone) => void;
}) {
  const [query, setQuery] = useState('');
  const [everything] = useState(allZones);
  const list = useRef<HTMLDivElement>(null);
  const searching = query.trim() !== '';

  const found = searching ? searchZones(query) : null;
  const groups: ListedGroup[] =
    found === null
      ? everything
      : found.length > 0
        ? [{ value: texts.results(found.length), items: found }]
        : [];
  const total = everything.reduce((sum, group) => sum + group.items.length, 0);

  // The current zone may be hundreds of rows down.
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  return (
    <Combobox.Root<Zone>
      inline
      open
      items={everything}
      filteredItems={groups}
      value={current}
      isItemEqualToValue={(zone, value) => zone.id === value.id}
      itemToStringLabel={(zone) => zone.city}
      inputValue={query}
      onInputValueChange={(value, { reason }) => {
        // Choosing a zone would also write its name in the field.
        if (reason === 'input-change' || reason === 'input-clear') {
          setQuery(value);
        }
      }}
      autoHighlight
      onValueChange={(zone, { reason }) => {
        if (zone && reason === 'item-press') {
          onPick(zone);
        }
      }}
    >
      <FormField label={texts.search}>
        {(control) => (
          <Combobox.Input
            ref={inputRef}
            placeholder={texts.placeholder}
            render={<SearchInput />}
            {...control}
          />
        )}
      </FormField>
      <Combobox.Status className="text-sm text-muted-foreground">
        {found === null ? (
          texts.count(total)
        ) : (
          <>
            {found.length > 0 && texts.searchHint}
            <span className="sr-only">{texts.results(found.length)}</span>
          </>
        )}
      </Combobox.Status>
      {found?.length === 0 && (
        <NoZones
          query={query.trim()}
          onClear={() => {
            setQuery('');
            inputRef.current?.focus();
          }}
        />
      )}
      <Combobox.List
        ref={list}
        aria-label={texts.list}
        className={cn(
          'flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain',
          found?.length === 0 && 'hidden',
        )}
      >
        <ZoneRows groups={groups} current={current} />
      </Combobox.List>
    </Combobox.Root>
  );
}

/** Apart, so a new minute renders the rows and nothing else. */
function ZoneRows({
  groups,
  current,
}: {
  groups: readonly ListedGroup[];
  current: Zone;
}) {
  const now = useMinute();
  const today = clockIn(current.id, now).date;

  return groups.map((group) => (
    <Combobox.Group
      key={group.value}
      items={group.items}
      className="flex flex-col gap-2"
    >
      <Combobox.GroupLabel className="px-0.5 pt-1.5 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">
        {group.value}
      </Combobox.GroupLabel>
      {group.items.map((zone) => (
        <ZoneRow key={zone.id} zone={zone} now={now} today={today} />
      ))}
    </Combobox.Group>
  ));
}

function ZoneRow({
  zone,
  now,
  today,
}: {
  zone: Zone;
  now: Date;
  /** The clinic's today: another day is spelled out. */
  today: string;
}) {
  const clock = clockIn(zone.id, now);
  return (
    <Combobox.Item
      value={zone}
      className={cn(
        'flex min-h-14 cursor-pointer items-center gap-3 rounded-field border-2 border-border bg-surface px-3 py-2 outline-none',
        'data-highlighted:border-ring data-highlighted:bg-background',
        'data-selected:border-primary data-selected:bg-primary-soft',
        // Rows out of view cost nothing to draw.
        '[contain-intrinsic-size:auto_58px] [content-visibility:auto]',
      )}
    >
      <span className="flex w-5 flex-none text-primary">
        <Combobox.ItemIndicator>
          <CheckIcon aria-hidden className="size-5" strokeWidth={2.6} />
        </Combobox.ItemIndicator>
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-snug">
        <span className="font-bold">{zone.city}</span>
        <span className="text-sm text-muted-foreground">{zone.country}</span>
      </span>
      <span className="flex flex-none flex-col text-right leading-snug">
        <span className="font-bold tabular-nums">
          {clock.time}
          {clock.date !== today && (
            <span className="text-sm font-normal text-muted-foreground">
              {texts.otherDay(formatShortDate(clock.date))}
            </span>
          )}
        </span>
        <span className="text-sm text-muted-foreground">
          {formatUtcOffset(clock.offsetMinutes)}
        </span>
      </span>
    </Combobox.Item>
  );
}

function NoZones({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-2.5 overflow-y-auto px-3 py-7 text-center">
      <span className="flex size-14 flex-none items-center justify-center rounded-full bg-background text-muted-foreground">
        <GlobeIcon aria-hidden className="size-6.5" />
      </span>
      <p className="m-0 max-w-full text-lg font-bold break-words">
        {texts.noneTitle(query)}
      </p>
      <p className="m-0 max-w-[300px] text-sm text-muted-foreground">
        {texts.noneHint}
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="text-primary hover:text-primary"
        onClick={onClear}
      >
        {texts.clear}
      </Button>
    </div>
  );
}
