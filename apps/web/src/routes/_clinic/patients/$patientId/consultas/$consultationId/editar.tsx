import type { Consultation } from '@nutri/schemas';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { NotFoundState } from '@/components/not-found-state';
import { consultationsQueryOptions } from '@/features/consultations/api';
import { ConsultationForm } from '@/features/consultations/components/consultation-form';
import { patientQueryOptions } from '@/features/patients/api';
import { requireActivePatient } from '@/features/patients/guards';
import { patientFullName } from '@/features/patients/patient-name';
import { t } from '@/i18n';
import { ApiClientError } from '@/lib/api-client';
import { formatDate } from '@/lib/format';

export const Route = createFileRoute(
  '/_clinic/patients/$patientId/consultas/$consultationId/editar',
)({
  loader: async ({ context, params }) => {
    try {
      await Promise.all([
        requireActivePatient(context.queryClient, params.patientId),
        context.queryClient.ensureQueryData(
          consultationsQueryOptions(params.patientId),
        ),
      ]);
    } catch (error) {
      // Unknown ids, ids from another clinic and malformed ids all mean
      // "not found" to the user.
      if (
        error instanceof ApiClientError &&
        (error.status === 404 || error.status === 400)
      ) {
        throw notFound();
      }
      throw error;
    }
    // The consultation comes from the cached list: an id that is not there
    // is as missing as the patient would be.
    const consultations = context.queryClient.getQueryData(
      consultationsQueryOptions(params.patientId).queryKey,
    );
    if (!consultations?.some((c) => c.id === params.consultationId)) {
      throw notFound();
    }
  },
  component: EditarConsultaPage,
  notFoundComponent: () => <NotFoundState title={t.consultations.notFound} />,
});

function EditarConsultaPage() {
  const { patientId, consultationId } = Route.useParams();
  // A fresh page per consultation, so the snapshot below never carries over.
  return (
    <EditarConsulta
      key={consultationId}
      patientId={patientId}
      consultationId={consultationId}
    />
  );
}

function EditarConsulta({
  patientId,
  consultationId,
}: {
  patientId: string;
  consultationId: string;
}) {
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId));
  const { data: consultations } = useSuspenseQuery(
    consultationsQueryOptions(patientId),
  );
  // The records as the page opened: after «Eliminar consulta» the list
  // refetches without this one before the page navigates away, and the form
  // must keep rendering until then. The loader guarantees it is in the list.
  const [{ consultation, previous }] = useState(() => {
    const index = consultations.findIndex((c) => c.id === consultationId);
    return {
      consultation: consultations[index] as Consultation,
      // Most recent first: the previous one is the next in the list.
      previous: consultations[index + 1],
    };
  });

  return (
    <div className="space-y-6">
      <Link
        to="/patients/$patientId"
        params={{ patientId }}
        className="text-muted-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft aria-hidden className="size-4" />
        {patientFullName(patient)}
      </Link>
      <h1 className="m-0 font-heading text-display font-medium">
        {t.consultations.editOf(formatDate(consultation.date))}
      </h1>
      <div className="max-w-[720px]">
        <ConsultationForm
          patientId={patientId}
          consultation={consultation}
          previous={previous}
        />
      </div>
    </div>
  );
}
