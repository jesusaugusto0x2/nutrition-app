import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { EllipsisIcon, type LucideIcon } from 'lucide-react';
import {
  type ComponentPropsWithRef,
  Fragment,
  type ReactElement,
  useState,
} from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ActionMenuItemBase {
  label: string;
  icon: LucideIcon;
}

/** An action (`onSelect`) or a real link (`link` renders the anchor). */
export type ActionMenuItem = ActionMenuItemBase &
  (
    | { onSelect: () => void; link?: undefined }
    | {
        link: (props: ComponentPropsWithRef<'a'>) => ReactElement;
        onSelect?: undefined;
      }
  );

interface ActionMenuProps {
  /** Accessible name of the «⋯» button and the menu. */
  label: string;
  /** Heading of the phone sheet: what the actions are about. */
  title: string;
  closeLabel: string;
  items: readonly ActionMenuItem[];
}

const itemClass =
  'flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-nav px-3 py-1.5 text-left text-base font-bold text-foreground no-underline outline-none hover:bg-background hover:text-foreground data-highlighted:bg-background';

const triggerClass = cn(
  buttonVariants({ variant: 'secondary', size: 'icon-sm' }),
  'aria-expanded:bg-primary-soft',
);

function ItemContent({ item }: { item: ActionMenuItem }) {
  return (
    <>
      <item.icon aria-hidden className="size-5 text-muted-foreground" />
      {item.label}
    </>
  );
}

/**
 * «Más acciones»: the less frequent actions of a screen behind one «⋯»
 * button. A menu from `md`, a bottom sheet on phones; both are rendered and
 * CSS switches them, like the portal's profile switcher.
 */
export function ActionMenu(props: ActionMenuProps) {
  return (
    <>
      <ActionMenuPopup {...props} />
      <ActionMenuSheet {...props} />
    </>
  );
}

function ActionMenuPopup({ label, items }: ActionMenuProps) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        className={cn(triggerClass, 'hidden md:inline-flex')}
      >
        <EllipsisIcon aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-20"
        >
          <Menu.Popup className="flex w-[300px] flex-col gap-0.5 rounded-card-sm border bg-popover p-2 text-popover-foreground shadow-popover outline-none">
            {items.map((item, index) => (
              <Fragment key={item.label}>
                {index > 0 && (
                  <Menu.Separator className="my-1 h-px bg-divider" />
                )}
                {item.link ? (
                  <Menu.LinkItem
                    closeOnClick
                    className={itemClass}
                    render={(linkProps) => item.link(linkProps)}
                  >
                    <ItemContent item={item} />
                  </Menu.LinkItem>
                ) : (
                  <Menu.Item className={itemClass} onClick={item.onSelect}>
                    <ItemContent item={item} />
                  </Menu.Item>
                )}
              </Fragment>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ActionMenuSheet({ label, title, closeLabel, items }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={label}
        className={cn(triggerClass, 'md:hidden')}
      >
        <EllipsisIcon aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/40" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col gap-0.5 overflow-y-auto rounded-t-card border bg-surface px-3 pt-3 pb-6 shadow-popover outline-none">
          <span
            aria-hidden
            className="mb-2.5 h-[5px] w-11 self-center rounded-full bg-input"
          />
          <Dialog.Title className="m-0 px-3 pb-1.5 text-[13px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
            {title}
          </Dialog.Title>
          <ul className="m-0 flex list-none flex-col divide-y divide-divider p-0">
            {items.map((item) => (
              <li key={item.label} className="py-0.5">
                {item.link ? (
                  item.link({
                    className: itemClass,
                    onClick: () => setOpen(false),
                    children: <ItemContent item={item} />,
                  })
                ) : (
                  <button
                    type="button"
                    className={itemClass}
                    onClick={() => {
                      setOpen(false);
                      item.onSelect();
                    }}
                  >
                    <ItemContent item={item} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Button
            variant="secondary"
            fullWidth
            className="mt-2.5"
            onClick={() => setOpen(false)}
          >
            {closeLabel}
          </Button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
