import {
  ArchiveIcon,
  LockIcon,
  SmartphoneIcon,
  Trash2Icon,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { comingSoonItems } from '@/components/navigation/nav-items';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  ComingSoonCard,
  EmptyPage,
  EmptyState,
} from '@/components/ui/empty-state';
import {
  FloatingNotice,
  FormAlert,
  InfoNotice,
  SuccessNotice,
  UndoNotice,
} from '@/components/ui/notice';
import { SaveBar } from '@/components/ui/save-bar';
import { patientFullName } from '@/features/patients/patient-name';
import { t } from '@/i18n';
import { samplePatient } from '../sample-records';
import { catalog } from '../samples';
import { CatalogRow, CatalogSection } from './catalog-section';

const { components, samples } = catalog;
const samplePatientName = patientFullName(samplePatient);

export function MessagesCatalog() {
  const [removed, setRemoved] = useState(true);

  return (
    <>
      <CatalogSection id="success" title={components.success}>
        <SuccessNotice
          action={
            <a href="#records-table">{t.consultations.viewMeasurements}</a>
          }
        >
          {t.consultations.saved}
        </SuccessNotice>
      </CatalogSection>
      <CatalogSection id="undo" title={components.undo}>
        {removed ? (
          <UndoNotice onUndo={() => setRemoved(false)}>
            {samples.removed}
          </UndoNotice>
        ) : (
          <Button
            variant="danger"
            className="w-fit"
            onClick={() => setRemoved(true)}
          >
            <Trash2Icon aria-hidden />
            {samples.remove}
          </Button>
        )}
      </CatalogSection>
      <CatalogSection id="info" title={components.info}>
        <InfoNotice>{samples.notShown}</InfoNotice>
        <InfoNotice tone="clinical">{t.bmi.percentileNote}</InfoNotice>
      </CatalogSection>
      <CatalogSection id="form-alert" title={components.formAlert}>
        <FormAlert title={t.auth.invalidCredentialsTitle}>
          {t.auth.invalidCredentialsBody}
        </FormAlert>
        <FormAlert
          icon={LockIcon}
          title={t.auth.tooManyAttemptsTitle}
          action={
            <a href="#form-alert" className="font-bold">
              {t.auth.createNewPassword}
            </a>
          }
        >
          {t.auth.tooManyAttemptsBody(15)}
        </FormAlert>
      </CatalogSection>
      <CatalogSection id="empty" title={components.empty}>
        <EmptyState action={<a href="#text-field">{samples.createPatient}</a>}>
          {samples.noResults}
        </EmptyState>
      </CatalogSection>
      <CatalogSection id="coming-soon-card" title={components.comingSoonCard}>
        <div className="grid gap-5 md:grid-cols-2">
          {comingSoonItems.map((item) => (
            <ComingSoonCard
              key={item.feature}
              icon={item.icon}
              title={t.comingSoon.features[item.feature].title}
              description={t.comingSoon.features[item.feature].description}
            />
          ))}
        </div>
      </CatalogSection>
      <CatalogSection id="save-bar" title={components.saveBar}>
        <div className="grid gap-5 md:grid-cols-3">
          <CatalogRow label={samples.saveBarStates.ready} className="block">
            <SaveBar
              label={t.consultations.saveConsultation}
              onSave={() => undefined}
              className="static rounded-card border"
            />
          </CatalogRow>
          <CatalogRow
            label={samples.saveBarStates.incomplete}
            className="block"
          >
            <SaveBar
              label={t.consultations.saveConsultation}
              missing={t.consultations.weightRequired}
              onSave={() => undefined}
              className="static rounded-card border"
            />
          </CatalogRow>
          <CatalogRow label={samples.saveBarStates.saved} className="block">
            <SaveBar
              label={t.consultations.saveConsultation}
              saved={t.consultations.saved}
              onSave={() => undefined}
              className="static rounded-card border"
            />
          </CatalogRow>
        </div>
      </CatalogSection>
      <CatalogSection id="confirm-dialog" title={components.confirmDialog}>
        <CatalogRow label={samples.deleteNote.confirm} className="block">
          <ConfirmDialogTrigger />
        </CatalogRow>
        <CatalogRow label={t.patients.archive.confirm} className="block">
          <ArchiveDialogTrigger />
        </CatalogRow>
      </CatalogSection>
      <CatalogSection id="floating-notice" title={components.floatingNotice}>
        <FloatingNotice
          className="static"
          description={t.patients.archive.doneDescription}
          action={
            <Button
              variant="text"
              className="px-3 text-base text-primary-soft underline hover:text-primary-foreground"
            >
              {t.patients.restore.action}
            </Button>
          }
        >
          {t.patients.archive.done(samplePatientName)}
        </FloatingNotice>
        <FloatingNotice className="static">
          {t.patients.restore.done(samplePatientName)}
        </FloatingNotice>
      </CatalogSection>
      <CatalogSection id="empty-page" title={components.emptyPage}>
        <EmptyPage
          icon={ArchiveIcon}
          title={t.patients.archived.emptyTitle}
          action={
            <Button variant="secondary" className="text-primary">
              {t.patients.backToList}
            </Button>
          }
        >
          {t.patients.archived.emptyDescription}
        </EmptyPage>
      </CatalogSection>
    </>
  );
}

/** The undoable variant: primary button and a note about the portal. */
function ArchiveDialogTrigger() {
  const [open, setOpen] = useState(false);
  const { archive } = t.patients;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <ArchiveIcon aria-hidden />
        {archive.action}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        tone="primary"
        title={archive.confirmTitle(samplePatientName)}
        note={{ icon: SmartphoneIcon, text: archive.confirmPortal('female') }}
        confirmLabel={archive.confirm}
        cancelLabel={archive.cancel}
        onConfirm={() => setOpen(false)}
      >
        {archive.confirmDescription('female')}
      </ConfirmDialog>
    </>
  );
}

/** Opens the catalog dialog; the dialog itself renders in a portal. */
function ConfirmDialogTrigger() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        <Trash2Icon aria-hidden />
        {samples.deleteNote.confirm}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={samples.deleteNote.title}
        confirmLabel={samples.deleteNote.confirm}
        cancelLabel={samples.deleteNote.cancel}
        onConfirm={() => setOpen(false)}
      >
        {samples.deleteNote.description}
      </ConfirmDialog>
    </>
  );
}
