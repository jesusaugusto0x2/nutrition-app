/**
 * Drop-in slot for the portal access card (#92), the only patient-visible
 * control of the summary. Renders nothing until that ticket wires the real
 * card; keeping the slot here means #92 changes one component, not the
 * summary layout.
 */
export function PortalAccessSlot() {
  return null;
}
