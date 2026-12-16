import type { PatientSex } from '@nutri/schemas';

/** Spanish words that agree with the patient: «archivada» / «archivado». */
function gendered(sex: PatientSex, female: string, male: string): string {
  return sex === 'female' ? female : male;
}

/**
 * Spanish UI texts. Every user-facing string lives here, keyed in English.
 * Components read them through `t` (see ./index.ts); never hardcode visible
 * text in components.
 */
export const es = {
  app: {
    name: 'Mi consulta',
    tagline: 'Registro de pacientes',
  },
  common: {
    loading: 'Cargando…',
    back: 'Volver',
    retry: 'Reintentar',
    notAvailable: '—',
    errorTitle: 'Algo salió mal',
    errorDescription: 'No pudimos cargar la información. Intenta de nuevo.',
    notFoundTitle: 'Página no encontrada',
    notFoundDescription: 'La página que buscas no existe.',
    todayDate: (date: string) => `Hoy, ${date}`,
    goHome: 'Ir al inicio',
    yes: 'Sí',
    no: 'No',
    remove: 'Quitar',
  },
  forms: {
    unanswered: 'Sin responder',
    computedHint: 'se calcula sola',
    showPassword: 'Mostrar',
    hidePassword: 'Ocultar',
    datePlaceholder: 'dd/mm/aaaa',
  },
  nav: {
    label: 'Principal',
    home: 'Inicio',
    patients: 'Pacientes',
    comingSoon: 'Próximamente',
  },
  account: {
    menu: 'Cuenta',
    signOut: 'Cerrar sesión',
    // Neutral wording: the staff app says «usted» and the portal «tú».
    signOutFailed: 'No se pudo cerrar la sesión: sigue abierta.',
    clinic: 'Consultorio',
    clinicHint: (clinicName: string) => `${clinicName} · zona horaria`,
  },
  clinicSettings: {
    title: 'Consultorio',
    subtitle: (clinicName: string) => `Ajustes de ${clinicName}`,
    data: 'Datos del consultorio',
    name: 'Nombre',
    timeZone: 'Zona horaria',
    // Around the time and the date, which are bold.
    now: { before: 'Ahora son las', between: 'del' },
    purpose:
      'Define qué día es «hoy» para todo el equipo: qué consultas aparecen en «Consultas de hoy» y qué fechas cuentan como futuras.',
    origin:
      'Al crear el consultorio se asigna sola, según el dispositivo que se use.',
    ownerOnly: 'Solo la dueña del consultorio puede cambiar la zona horaria.',
    change: 'Cambiar zona horaria',
    saved: 'Zona horaria guardada',
    savedHint: (city: string) =>
      `«Hoy» ahora sigue la hora de ${city} para todo el equipo.`,
    picker: {
      title: 'Elegir zona horaria',
      close: 'Cerrar',
      search: 'Buscar ciudad o país',
      placeholder: 'Por ejemplo: Bogota, Mexico, España',
      list: 'Zonas horarias',
      count: (count: number) => `${count} zonas · la marcada es la actual`,
      searchHint: 'La búsqueda no distingue tildes ni mayúsculas.',
      results: (count: number) =>
        count === 1 ? '1 resultado' : `${count} resultados`,
      groups: {
        nearby: 'Latinoamérica y España',
        world: 'Resto del mundo · A–Z',
      },
      otherDay: (date: string) => ` · ${date}`,
      noneTitle: (query: string) => `No encontramos «${query}»`,
      noneHint:
        'Prueba con la ciudad principal de tu país o con el nombre del país, por ejemplo «Venezuela».',
      clear: 'Borrar búsqueda',
      confirmHint:
        'Al elegir una zona te pediremos confirmar antes de guardar.',
    },
    confirm: {
      title: (zone: string) => `¿Cambiar la zona horaria a ${zone}?`,
      // «todo el equipo» and the time are bold.
      effect: (city: string) => `«Hoy» pasará a ser el día en ${city} para`,
      wholeTeam: 'todo el equipo',
      nowThere: 'Allí ahora son las',
      now: (time: string, date: string) => `${time} del ${date}`,
      scope:
        'Cambian «Consultas de hoy» y qué fechas cuentan como futuras. Las consultas ya guardadas no cambian.',
      to: 'cambia a',
      action: 'Cambiar zona horaria',
      saving: 'Guardando…',
      cancel: 'Cancelar',
      retry: 'Reintentar',
      failedTitle: 'No pudimos guardar el cambio.',
      failed: (zone: string) =>
        `La zona sigue siendo ${zone}. Revisa tu conexión e inténtalo de nuevo.`,
    },
  },
  comingSoon: {
    title: 'Próximamente',
    intro:
      'Funciones que se sumarán más adelante. Por ahora no están disponibles.',
    badge: 'Próximamente',
    features: {
      agenda: {
        menu: 'Agenda de citas',
        title: 'Agenda de citas',
        description: 'Programar consultas y ver el día de un vistazo.',
      },
      mealPlan: {
        menu: 'Plan alimenticio',
        title: 'Plan alimenticio',
        description: 'Armar y guardar el plan de cada paciente.',
      },
      pdfReport: {
        menu: 'Reporte PDF',
        title: 'Reporte PDF para el paciente',
        description:
          'Un resumen de su evolución, listo para imprimir o enviar.',
      },
      whatsapp: {
        menu: 'Recordatorios WhatsApp',
        title: 'Recordatorios por WhatsApp',
        description: 'Avisos de la próxima cita al teléfono del paciente.',
      },
    },
  },
  profileTabs: {
    label: 'Secciones de la ficha',
    summary: 'Resumen',
    history: 'Historia nutricional',
    measurements: 'Control de medidas',
    notes: 'Notas',
  },
  pagination: {
    label: (items: string) => `Páginas de ${items}`,
    newer: 'Más recientes',
    older: 'Más antiguas',
    page: (page: number) => `Página ${page}`,
    showing: (from: number, to: number, total: number, items: string) =>
      `Mostrando ${from}–${to} de ${total} ${items}`,
  },
  notices: {
    undo: 'Deshacer',
  },
  units: {
    kilograms: 'kg',
    meters: 'm',
    centimeters: 'cm',
    bmi: 'kg/m²',
  },
  home: {
    greeting: {
      morning: 'Buenos días',
      afternoon: 'Buenas tardes',
      evening: 'Buenas noches',
    },
    today: (date: string) => `Hoy · ${date}`,
    search: 'Buscar paciente',
    searchPlaceholder: 'Escriba el nombre del paciente',
    searchResults: 'Resultados de la búsqueda',
    todayTitle: 'Consultas de hoy',
    todayCount: (count: number) =>
      count === 1 ? '1 registrada' : `${count} registradas`,
    todayHint: 'Cada consulta que guarde hoy aparece en esta lista.',
    todayEmpty:
      'Todavía no hay consultas registradas hoy. Cada consulta que guarde hoy aparece aquí.',
    recentTitle: 'Vistos recientemente',
    recentEmpty: 'Las fichas que abra aparecerán aquí para volver rápido.',
    allPatients: (count: number) => `Ver todos los pacientes (${count})`,
  },
  patients: {
    listTitle: 'Pacientes',
    empty: 'Aún no hay pacientes registrados.',
    listCount: (count: number) =>
      `${count === 1 ? '1 paciente' : `${count} pacientes`} · ordenados por última consulta`,
    search: 'Buscar',
    searchPlaceholder: 'Nombre del paciente',
    searchCount: (count: number, query: string) =>
      `${count === 1 ? '1 resultado' : `${count} resultados`} para «${query}»`,
    noMatches: (query: string) => `Ningún paciente coincide con «${query}».`,
    age: (years: number) => (years === 1 ? '1 año' : `${years} años`),
    sex: {
      female: 'Femenino',
      male: 'Masculino',
    },
    birthDate: 'Fecha de nacimiento',
    phone: 'Teléfono',
    address: 'Dirección',
    notFound: 'Paciente no encontrado',
    backToList: 'Volver a pacientes',
    lastConsultation: (date: string) => `Última consulta ${date}`,
    noConsultations: 'Sin consultas todavía',
    viewProfile: 'Ver ficha',
    viewProfileOf: (name: string) => `Ver ficha de ${name}`,
    currentBmi: 'IMC actual',
    columns: {
      patient: 'Paciente',
      age: 'Edad',
      lastConsultation: 'Última consulta',
      currentWeight: 'Peso actual',
      trend: 'Tendencia',
    },
    newPatient: 'Nuevo paciente',
    moreActions: 'Más acciones',
    closeMenu: 'Cerrar',
    editPatient: 'Editar datos del paciente',
    /** Archiving and restoring (#130). Gendered words follow the sex. */
    archive: {
      action: 'Archivar paciente',
      confirmTitle: (name: string) => `¿Archivar a ${name}?`,
      confirmDescription: (sex: PatientSex) =>
        `Dejará de aparecer en la lista, la búsqueda e Inicio. No se borra nada: puedes ${gendered(sex, 'restaurarla', 'restaurarlo')} cuando quieras.`,
      confirmPortal: (sex: PatientSex) =>
        `Mientras esté ${gendered(sex, 'archivada', 'archivado')}, nadie podrá ver su progreso en el portal.`,
      confirm: 'Archivar',
      cancel: 'Cancelar',
      failed: 'No pudimos archivar al paciente.',
      done: (name: string) => `${name} se archivó`,
      doneDescription: 'Ya no aparece en la lista, la búsqueda ni Inicio.',
    },
    restore: {
      action: 'Restaurar',
      actionOf: (name: string) => `Restaurar a ${name}`,
      confirmTitle: (name: string) => `¿Restaurar a ${name}?`,
      confirmDescription:
        'Volverá a aparecer en la lista, la búsqueda e Inicio, con todas sus consultas, notas e historia.',
      confirmPortal:
        'Su acceso al portal vuelve a funcionar sin una nueva invitación.',
      failed: 'No pudimos restaurar al paciente.',
      tryAgain: 'Inténtalo de nuevo.',
      done: (name: string) => `${name} volvió a tu lista de pacientes`,
    },
    archived: {
      title: 'Archivados',
      link: 'Pacientes archivados',
      linkWithCount: (count: number) => `Pacientes archivados (${count})`,
      backToArchived: 'Volver a archivados',
      count: (count: number) =>
        count === 1 ? '1 paciente' : `${count} pacientes`,
      none: 'Sin pacientes archivados',
      hint: 'No aparecen en la lista, la búsqueda ni Inicio. No se borró nada.',
      hintReadOnly:
        'No aparecen en la lista, la búsqueda ni Inicio. Solo la dueña o una nutricionista pueden restaurarlos.',
      archivedOn: 'Archivado el',
      archivedOnDate: (sex: PatientSex, date: string) =>
        `${gendered(sex, 'Archivada', 'Archivado')} el ${date}`,
      emptyTitle: 'No hay pacientes archivados',
      emptyDescription:
        'Cuando archives a alguien desde su ficha, aparecerá aquí. Archivar no borra nada y puedes restaurar cuando quieras.',
      banner: 'Paciente archivado',
      bannerDescription: (date: string) =>
        `Desde el ${date}. No aparece en la lista, la búsqueda ni Inicio. Su historia y sus consultas siguen aquí, solo para leer.`,
      bannerReadOnly: (sex: PatientSex) =>
        `Solo la dueña o una nutricionista pueden ${gendered(sex, 'restaurarla', 'restaurarlo')}.`,
    },
    form: {
      createTitle: 'Nuevo paciente',
      editTitle: 'Editar paciente',
      firstName: 'Nombre',
      firstNameRequired: 'Escribe el nombre.',
      lastName: 'Apellidos',
      lastNameRequired: 'Escribe los apellidos.',
      sex: 'Sexo',
      sexRequired: 'Elige el sexo.',
      birthDateRequired: 'Escribe la fecha de nacimiento.',
      birthDateInvalid: 'Escribe la fecha como dd/mm/aaaa.',
      birthDateFuture: 'La fecha de nacimiento no puede ser futura.',
      tooLong: (characters: number) =>
        `Usa como máximo ${characters} caracteres.`,
      submitCreate: 'Registrar paciente',
      submitEdit: 'Guardar cambios',
      created: 'Paciente registrado',
      updated: 'Cambios guardados',
      createFailed: 'No pudimos registrar el paciente. Inténtalo de nuevo.',
      updateFailed: 'No pudimos guardar los cambios. Inténtalo de nuevo.',
    },
    summary: {
      initialWeight: 'Peso inicial',
      currentWeight: 'Peso actual',
      weightEvolution: 'Evolución del peso',
      vsInitial: 'vs peso inicial',
      daysSince: (days: number) =>
        days === 1 ? 'Hace 1 día' : `Hace ${days} días`,
      consultationsTotal: (count: number) =>
        count === 1 ? '1 consulta en total' : `${count} consultas en total`,
      diagnoses: 'Diagnósticos',
      clinicalDiagnosis: 'Clínico',
      nutritionalDiagnosis: 'Nutricional',
      empty:
        'Aún no hay consultas de este paciente. La primera consulta define el peso inicial.',
      measures: {
        title: 'Medidas',
        since: (date: string) => `· cambio desde el ${date}`,
        range: (from: string, to: string) => `de ${from} a ${to}`,
        rangeSince: (from: string, to: string, date: string) =>
          `de ${from} a ${to} · desde el ${date}`,
        onlyOne: (value: string, date: string) =>
          `Solo una medición: ${value} (${date})`,
        needsAnother: 'Falta una medición para comparar',
      },
    },
  },
  consultations: {
    listTitle: 'Consultas',
    empty: 'Este paciente aún no tiene consultas registradas.',
    newConsultation: 'Nueva consulta',
    date: 'Fecha',
    time: 'Hora',
    timeOptional: 'Opcional',
    timePlaceholder: 'hh:mm',
    timeInvalid: 'Escriba una hora entre 00:00 y 23:59.',
    types: { first: 'Primera consulta', follow_up: 'Control' },
    weight: 'Peso',
    height: 'Talla',
    bmi: 'IMC',
    arm: 'Brazo',
    waist: 'Cintura',
    leg: 'Pierna',
    hip: 'Cadera',
    notes: 'Notas',
    sincePrevious: (days: number) =>
      days === 1 ? 'vs. hace 1 día' : `vs. hace ${days} días`,
    withUnit: (label: string, unit: string) => `${label} (${unit})`,
    inUnit: (label: string, unit: string) => `${label} en ${unit}`,
    previous: (value: string) => `Anterior: ${value}`,
    difference: 'Diferencia',
    noChange: 'Sin cambio',
    noChangeInline: 'sin cambio',
    initial: 'inicial',
    latest: 'Última consulta',
    first: 'Primera consulta',
    numberOf: (number: number, total: number) =>
      `Consulta ${number} de ${total}`,
    totalChange: 'Cambio total',
    totalRange: (from: string, to: string) => `del ${from} al ${to}`,
    edit: 'Editar',
    editOf: (date: string) => `Editar consulta del ${date}`,
    save: 'Guardar',
    cancel: 'Cancelar',
    records: 'Registros',
    /** Plural noun for pagination: «Mostrando 1–3 de 4 consultas». */
    items: 'consultas',
    saved: 'Consulta guardada',
    viewMeasurements: 'Ver control de medidas',
    weightRequired: 'Escriba al menos el peso para poder guardar.',
    dateFuture: 'La fecha de la consulta no puede ser futura.',
    saveConsultation: 'Guardar consulta',
    today: 'Hoy',
    notFound: 'Consulta no encontrada',
    saveFailed: 'No pudimos guardar la consulta. Inténtalo de nuevo.',
    delete: 'Eliminar consulta',
    deleteTitle: (date: string) => `¿Eliminar la consulta del ${date}?`,
    deleteDescription:
      'Dejará de aparecer en la ficha, en Control de medidas y en Inicio, y la evolución del peso se calculará sin ella.',
    deleted: 'Consulta eliminada',
    deleteFailed: 'No pudimos eliminar la consulta. Inténtalo de nuevo.',
  },
  /** Control de medidas tab (§9.5). */
  nutritionHistory: {
    intro: (date: string) =>
      `Se llenó el ${date} · puede editarla cuando quiera`,
    introEmpty: 'Aún no se ha llenado. Complétela en la primera consulta.',
    /** Archived patients: the same history, only to read (#130). */
    filledOn: (date: string) => `Se llenó el ${date}`,
    emptyReadOnly: 'La historia nutricional no se llenó.',
    save: 'Guardar historia',
    saving: 'Guardando…',
    saved: 'Historia nutricional guardada.',
    saveFailed:
      'No se pudo guardar la historia. Revise los datos e intente de nuevo.',
    personal: {
      title: 'Datos personales',
      historyDate: 'Fecha de la historia',
      age: 'Edad',
      sex: 'Sexo',
      editHint:
        'Nombre, dirección, teléfono y nacimiento se editan en «Más acciones» de la ficha.',
    },
    weightHeight: {
      title: 'Peso y talla',
      weight: 'Peso',
      height: 'Talla',
      guide: 'Guía',
      guidePlaceholder: 'Escriba aquí',
    },
    diagnosis: {
      title: 'Diagnóstico',
      clinical: 'Diagnóstico clínico',
      nutritional: 'Diagnóstico nutricional',
    },
    antecedents: {
      title: 'Antecedentes clínicos',
      hint: 'Toque Sí o No. Tóquelo otra vez para dejarlo sin responder.',
      counter: (answered: number, unanswered: number) =>
        `${answered} ${answered === 1 ? 'respondido' : 'respondidos'} · ${unanswered} sin responder`,
      hidden: (labels: string) =>
        `No se muestra ${labels} porque no aplica por sexo o edad.`,
      labels: {
        hypertension: 'HTA',
        heartDisease: 'Cardiopatías',
        cholesterol: 'Colesterol',
        diabetes: 'Diabetes',
        stress: 'Estrés',
        triglycerides: 'Triglicéridos',
        insomnia: 'Insomnio',
        headache: 'Dolor de cabeza',
        allergies: 'Alergias',
        constipation: 'Estreñimiento',
        fluidRetention: 'Retención de líquidos',
        lowBackPain: 'Lumbago',
        menstruation: 'Menstruación',
        menopause: 'Menopausia',
        anxiety: 'Ansiedad',
        gastritis: 'Gastritis',
        circulationProblems: 'Problemas de circulación',
      },
    },
    otherPathologies: {
      title: 'Otras patologías',
      hint: 'Las que agregue aquí se pueden quitar cuando quiera.',
      add: 'Agregar otra patología',
      name: 'Nombre de la patología',
      confirm: 'Agregar',
      remove: (name: string) => `Quitar ${name}`,
      duplicate: 'Esa patología ya está en la lista.',
      limit: (max: number) => `Puede agregar hasta ${max} patologías.`,
    },
    observations: 'Observaciones',
    errors: {
      historyDate:
        'Escriba una fecha válida que no sea futura ni anterior al nacimiento.',
      weight: 'Escriba un peso válido en kg.',
      height: 'Escriba una talla válida en metros.',
    },
  },
  measurementsTab: {
    evolution: 'Evolución',
    /** Accessible name of the metric chips on phones. */
    metricPicker: 'Medida de la gráfica',
    recordsHint:
      'La más reciente primero. Bajo cada valor, el cambio frente a la consulta anterior.',
    noMetricRecords: (metric: string) =>
      `Aún no hay registros de ${metric.toLowerCase()} en las consultas.`,
    empty:
      'Aún no hay consultas de este paciente. Registra la primera para empezar el control de medidas.',
  },
  notes: {
    newNote: 'Nueva nota',
    placeholder: 'Escribe una nota interna…',
    save: 'Guardar nota',
    saved: 'Nota guardada',
    empty:
      'Todavía no hay notas. Las notas son internas: solo el consultorio las ve.',
    bodyRequired: 'Escribe la nota.',
    bodyTooLong: (characters: number) =>
      `Usa como máximo ${characters} caracteres.`,
    createFailed: 'No pudimos guardar la nota.',
    createFailedDescription: 'Inténtalo de nuevo.',
    deleteFailed: 'No pudimos eliminar la nota.',
    deleteFailedDescription: 'Inténtalo de nuevo.',
    delete: 'Eliminar',
    deleteOf: (date: string) => `Eliminar nota del ${date}`,
    deleteTitle: '¿Eliminar esta nota?',
    deleteDescription: 'La nota dejará de aparecer en la ficha del paciente.',
  },
  portalAccess: {
    title: 'Acceso al portal',
    noAccess: 'Sin acceso',
    newInvitation: 'Nueva invitación',
    pending: 'Pendiente',
    counts: (active: number, pending: number) =>
      [
        active > 0 && `${active} ${active === 1 ? 'activo' : 'activos'}`,
        pending > 0 && `${pending} pendiente`,
      ]
        .filter(Boolean)
        .join(' · '),
    nobodyYet: (firstName: string) =>
      `Nadie puede ver todavía el progreso de ${firstName} en línea.`,
    whatTheySee:
      'En el portal se ve el peso, las medidas, el IMC y las fechas de consulta, solo para leer. Nunca se ven diagnósticos, antecedentes ni notas.',
    invite: 'Invitar al portal',
    inviteAnother: 'Invitar a otra persona',
    inviteAnotherBlocked:
      'Ya hay una invitación pendiente. Cancélala o espera a que la acepten para invitar a otra persona.',
    whoLabel: '¿Quién va a usar el portal?',
    whoRequired: 'Elige quién va a usar el portal.',
    selfFemale: 'La propia paciente',
    selfMale: 'El propio paciente',
    guardianOption: 'Un representante',
    whoHelp:
      'Un representante es la madre, el padre o un tutor. Cada persona entra con su propio email.',
    emailLabel: 'Email de quien va a entrar',
    emailPlaceholder: 'nombre@correo.com',
    emailRequired: 'Escribe el email.',
    emailInvalid: 'Revisa el email: debe verse como nombre@correo.com',
    alreadyHasAccess: 'Este email ya tiene acceso a esta ficha.',
    inviteHintEmail:
      'Le llegará un email con un enlace para crear su acceso o, si ya tiene cuenta, para sumar este perfil. El enlace vence en 7 días.',
    inviteHintLink:
      'Te mostraremos un enlace para que se lo envíes, por ejemplo por WhatsApp. Con él crea su acceso o, si ya tiene cuenta, suma este perfil. El enlace vence en 7 días.',
    sendEmail: 'Enviar invitación',
    createLink: 'Crear invitación',
    cancel: 'Cancelar',
    pendingExists: 'Ya hay una invitación pendiente.',
    pendingExistsDescription:
      'Actualizamos la tarjeta: reenvíala o cancélala para invitar a otra persona.',
    createFailed: 'No pudimos crear la invitación.',
    tryAgain: 'Inténtalo de nuevo.',
    sentTo: (email: string) => `Invitación enviada a ${email}`,
    createdFor: (email: string) => `Invitación creada para ${email}`,
    expiresOn: (date: string) => `Vence el ${date}.`,
    linkLabel: 'Enlace de invitación',
    copyLink: 'Copiar enlace',
    copied: 'Enlace copiado',
    copyFailed: 'No pudimos copiarlo. Selecciona el enlace y cópialo a mano.',
    linkOnce: 'Cópialo ahora: este enlace no se volverá a mostrar.',
    linkLostEmail: 'Si se pierde, usa «Reenviar» y se creará uno nuevo.',
    linkLostLink: 'Si se pierde, usa «Nuevo enlace» y se creará uno nuevo.',
    linkShare:
      'Puedes mandarlo por WhatsApp. Solo funciona con el email invitado.',
    done: 'Listo',
    relationship: {
      self: 'Paciente',
      guardian: 'Representante',
    },
    email: 'Email',
    activeSince: 'Activo desde',
    lastAccess: 'Último ingreso',
    neverAccessed: 'Todavía no entra',
    revoke: 'Revocar',
    revokeOf: (name: string) => `Revocar acceso de ${name}`,
    revokeTitle: (name: string) => `¿Revocar el acceso de ${name}?`,
    revokeDescription: (name: string, patientFirstName: string) =>
      `${name} dejará de ver el progreso de ${patientFirstName} en el portal desde ahora. Sus otros perfiles, si los tiene, no cambian. Puedes volver a invitar a esta persona cuando quieras.`,
    revokeConfirm: 'Revocar acceso',
    goBack: 'No, volver',
    paused: 'En pausa',
    pausedAccess: (firstName: string, sex: PatientSex) =>
      `Nadie puede ver el progreso de ${firstName} en el portal mientras esté ${gendered(sex, 'archivada', 'archivado')}. Al ${gendered(sex, 'restaurarla', 'restaurarlo')}, el acceso vuelve sin una nueva invitación.`,
    pausedInvitation: (sex: PatientSex) =>
      `El enlace de la invitación no funciona mientras esté ${gendered(sex, 'archivada', 'archivado')}. Al ${gendered(sex, 'restaurarla', 'restaurarlo')}, vuelve a servir hasta que venza.`,
    pendingSentEmail: (relationship: string, sent: string, expires: string) =>
      `${relationship} · enviada el ${sent} · vence el ${expires}`,
    pendingSentLink: (relationship: string, sent: string, expires: string) =>
      `${relationship} · creada el ${sent} · vence el ${expires}`,
    resendEmail: 'Reenviar',
    resendLink: 'Nuevo enlace',
    cancelInvitation: 'Cancelar invitación',
    cancelTitle: '¿Cancelar la invitación?',
    cancelDescription: (email: string) =>
      `El enlace de la invitación a ${email} dejará de funcionar. Podrás invitar a otra persona en cuanto la canceles.`,
    actionFailed: 'No pudimos completar la acción.',
    actionFailedDescription:
      'Actualizamos la tarjeta: revísala y vuelve a intentarlo.',
    loadFailed: 'No pudimos cargar el acceso al portal.',
  },
  trend: {
    down: (amount: string) => `Bajó ${amount}`,
    up: (amount: string) => `Subió ${amount}`,
    none: 'Sin cambio',
  },
  /** Same as `trend`, inside a sentence: «58,4 kg · bajó 1,6 kg». */
  trendInline: {
    down: (amount: string) => `bajó ${amount}`,
    up: (amount: string) => `subió ${amount}`,
    none: 'sin cambio',
  },
  chart: {
    range: (from: string, to: string) => `De ${from} a ${to}`,
    singlePoint: 'Falta una consulta más para ver la evolución.',
  },
  bmi: {
    label: 'IMC',
    prompt: 'Escriba peso y talla para ver el IMC',
    withHeight: (height: string) => `con talla ${height}`,
    categories: {
      underweight: 'Bajo peso',
      normal: 'Peso normal',
      overweight: 'Sobrepeso',
      obesity1: 'Obesidad grado I',
      obesity2: 'Obesidad grado II',
      obesity3: 'Obesidad grado III',
    },
    minor: 'Menor de edad',
    percentileNote:
      'En menores de edad el IMC se interpreta por percentil según edad y sexo.',
  },
  auth: {
    title: 'Iniciar sesión',
    subtitle: 'Entra con tu cuenta de Google o con tu email.',
    panelTitle: 'El seguimiento nutricional, siempre a mano.',
    panelSubtitle:
      'Para nutricionistas y sus pacientes, en el teléfono y en la computadora.',
    email: 'Email',
    emailPlaceholder: 'nombre@correo.com',
    emailRequired: 'Escribe tu email.',
    emailInvalid: 'Revisa el email: debe verse como nombre@correo.com',
    password: 'Contraseña',
    passwordRequired: 'Escribe tu contraseña.',
    forgotPassword: '¿Olvidaste tu contraseña?',
    keepSessionPhone: 'Mantener la sesión abierta en este teléfono',
    keepSessionComputer: 'Mantener la sesión abierta en esta computadora',
    submit: 'Entrar',
    submitLocked: (time: string) => `Entrar · disponible en ${time}`,
    noAccount: '¿Eres nutricionista y no tienes cuenta?',
    createAccount: 'Crear cuenta',
    patientHint:
      '¿Eres paciente? Entra con el enlace de invitación que te envió tu nutricionista.',
    invalidCredentialsTitle: 'El email o la contraseña no coinciden.',
    invalidCredentialsBody: 'Revisa e inténtalo de nuevo.',
    /** Follows `invalidCredentialsBody`. */
    attemptsLeft: (attempts: number, minutes: number) =>
      `${
        attempts === 1 ? 'Te queda 1 intento' : `Te quedan ${attempts} intentos`
      } antes de una pausa de ${
        minutes === 1 ? '1 minuto' : `${minutes} minutos`
      }.`,
    tooManyAttemptsTitle: 'Demasiados intentos.',
    tooManyAttemptsBody: (minutes: number) =>
      `Por seguridad pausamos el acceso con contraseña. Podrás intentar de nuevo en ${
        minutes === 1 ? '1 minuto' : `${minutes} minutos`
      }.`,
    tooManyAttemptsLater:
      'Por seguridad pausamos el acceso con contraseña. Inténtalo de nuevo en unos minutos.',
    compromisedPasswordBody:
      'Esa contraseña es muy común o está comprometida. Elige una distinta.',
    createNewPassword: 'Crear una contraseña nueva ahora',
    emailNotVerifiedTitle: 'Falta verificar tu email.',
    emailNotVerifiedBody:
      'Abre el enlace que te enviamos para activar tu cuenta.',
    resendEmail: 'Reenviar enlace',
    emailResent: 'Te enviamos un enlace nuevo. El anterior ya no funciona.',
    resendFailed:
      'No pudimos reenviar el enlace. Inténtalo de nuevo en unos minutos.',
    signInFailedBody: 'No pudimos iniciar sesión. Inténtalo de nuevo.',
    googleOnlyBody: 'Por ahora solo puedes entrar con tu cuenta de Google.',
  },
  signUp: {
    title: 'Crear cuenta',
    subtitle:
      'Para nutricionistas. Tus pacientes no se registran: entran con la invitación que les envíes.',
    name: 'Nombre y apellido',
    namePlaceholder: 'Ej.: Carmen Rojas',
    nameRequired: 'Escribe tu nombre.',
    passwordMinLength: (characters: number) =>
      `Al menos ${characters} caracteres.`,
    passwordTip: 'Puedes usar espacios: una frase es fácil de recordar.',
    passwordTooShort: (characters: number) =>
      `Usa al menos ${characters} caracteres.`,
    clinicName: 'Nombre del consultorio',
    clinicNamePlaceholder: 'Ej.: Nutrición Rojas',
    clinicNameHelp:
      'Tus pacientes lo verán en sus invitaciones. Puedes cambiarlo después.',
    clinicNameRequired: 'Escribe el nombre de tu consultorio.',
    tooLong: (characters: number) =>
      `Usa como máximo ${characters} caracteres.`,
    submit: 'Crear cuenta',
    haveAccount: '¿Ya tienes cuenta?',
    signIn: 'Inicia sesión',
    tooManyAttemptsBody: (minutes: number) =>
      `Podrás intentarlo de nuevo en ${
        minutes === 1 ? '1 minuto' : `${minutes} minutos`
      }.`,
    tooManyAttemptsLater: 'Inténtalo de nuevo en unos minutos.',
    failedBody: 'No pudimos crear tu cuenta. Inténtalo de nuevo.',
    emailDisabledBody:
      'El registro con email no está disponible por ahora: crea tu cuenta con Google y después te pediremos el nombre de tu consultorio.',
  },
  checkEmail: {
    title: 'Verifica tu email',
    sentTo: 'Te enviamos un enlace a',
    /** Follows the email address. */
    openIt: '. Ábrelo para activar tu cuenta.',
    expires: 'El enlace vence en 24 horas.',
    spam: '¿No lo ves? Revisa las carpetas de spam y de promociones.',
    resend: 'Reenviar enlace',
    resendIn: (time: string) => `Podrás reenviarlo en ${time}`,
    resent: 'Te enviamos un enlace nuevo. El anterior ya no funciona.',
    resendThrottled: (minutes: number) =>
      `Ya enviamos varios enlaces. Podrás pedir otro en ${
        minutes === 1 ? '1 minuto' : `${minutes} minutos`
      }.`,
    resendThrottledLater:
      'Ya enviamos varios enlaces. Podrás pedir otro en unos minutos.',
    wrongEmail: '¿Escribiste mal tu email? Corrígelo',
    backToSignIn: 'Volver a iniciar sesión',
    resetTitle: 'Revisa tu email',
    resetSentTo: 'Si hay una cuenta con',
    resetOpenIt:
      ', te llegará un enlace en unos minutos para crear una contraseña nueva.',
    resetExpires: 'El enlace vence en 1 hora.',
    otherEmail: 'Usar otro email',
  },
  forgotPassword: {
    backToSignIn: 'Iniciar sesión',
    title: 'Recuperar contraseña',
    subtitle:
      'Escribe el email de tu cuenta y te enviaremos un enlace para crear una contraseña nueva.',
    submit: 'Enviar enlace',
    googleHint:
      'Si entras con Google, no necesitas contraseña: usa «Continuar con Google» en el inicio de sesión.',
    failedBody: 'No pudimos enviar el enlace. Inténtalo de nuevo.',
    disabledBody:
      'La recuperación de contraseña por email no está disponible por ahora.',
  },
  resetPassword: {
    title: 'Crea una contraseña nueva',
    password: 'Contraseña nueva',
    confirmation: 'Repite la contraseña',
    confirmationRequired: 'Repite la contraseña.',
    mismatch: 'Las dos contraseñas no son iguales.',
    submit: 'Guardar contraseña',
    signsOut: 'Al guardarla, se cerrará tu sesión en todos tus dispositivos.',
    failedBody: 'No pudimos guardar tu contraseña. Inténtalo de nuevo.',
    doneTitle: 'Listo, tu contraseña cambió',
    doneBody: 'Ya puedes entrar con tu contraseña nueva.',
    signIn: 'Iniciar sesión',
  },
  verifyEmail: {
    verifying: 'Verificando tu email…',
    failedTitle: 'No pudimos verificar tu email',
    failedBody: 'Revisa tu conexión e inténtalo de nuevo.',
    resendSubmit: 'Enviar enlace nuevo',
    resendHint:
      'Escribe el email con el que creaste tu cuenta y te enviaremos otro enlace.',
  },
  linkExpired: {
    title: 'Este enlace ya no funciona',
    body: 'Por seguridad, los enlaces duran poco tiempo y se usan una sola vez. Pide uno nuevo y ábrelo apenas te llegue.',
    verifiedHint: 'Si ya activaste tu cuenta, solo inicia sesión.',
    requestNew: 'Pedir un enlace nuevo',
  },
  google: {
    continue: 'Continuar con Google',
    orWithEmail: 'o con tu email',
    signUpHint: 'Después te pediremos el nombre de tu consultorio.',
    failedTitle: 'No pudimos iniciar sesión con Google.',
    failedBody: 'Inténtalo de nuevo o entra con tu email y tu contraseña.',
  },
  onboarding: {
    title: 'Crea tu consultorio',
    subtitle:
      'Un último paso: dinos cómo se llama tu consultorio para empezar a registrar pacientes.',
    submit: 'Crear consultorio',
    failedBody: 'No pudimos crear tu consultorio. Inténtalo de nuevo.',
    otherAccount: '¿No es tu cuenta?',
    signOut: 'Cerrar sesión',
    signOutFailed: 'No pudimos cerrar la sesión. Inténtalo de nuevo.',
  },
  /*
   * The page an invitee opens from the portal invitation link (#93):
   * /invitacion/$token. It never tells a signed-out visitor whether the
   * invited email already has an account.
   */
  invitation: {
    panelTitleSelf: 'Tu progreso, a la vista.',
    panelSubtitleSelf:
      'Mira la evolución de tu peso y tus medidas entre consultas, desde tu teléfono o tu computadora.',
    panelTitleGuardian: 'El progreso de tus hijos, a la vista.',
    panelSubtitleGuardian:
      'Mira cómo evolucionan entre consultas, desde tu teléfono o tu computadora.',
    loading: 'Cargando la invitación…',
    loadFailed: 'No pudimos cargar la invitación. Inténtalo de nuevo.',
    retry: 'Reintentar',
    greeting: (name: string) => `Hola, ${name}`,
    greetingGeneric: 'Hola',
    invitedSelf: (inviter: string, clinic: string) =>
      `${inviter} te invitó a ver tu progreso en ${clinic}`,
    invitedGuardian: (inviter: string, patient: string, clinic: string) =>
      `${inviter} te invitó a ver el progreso de ${patient} en ${clinic}`,
    benefitsSelf: [
      'Tu peso, tus medidas y tu IMC de cada consulta',
      'Gráficas de tu evolución',
      'Solo para ver: los datos los registra tu nutricionista',
    ],
    benefitsGuardian: (patient: string) => [
      `El peso, la talla, las medidas y el IMC de ${patient} en cada consulta`,
      'Gráficas de su evolución',
      'Solo para ver: los datos los registra su nutricionista',
    ],
    yourEmail: 'Tu email',
    emailHelp:
      'La invitación es para este email. Si no es el tuyo, avísale a tu nutricionista.',
    googleHint: 'Usa la cuenta de Google de este mismo email.',
    orPassword: 'o crea una contraseña',
    googleOnly:
      'Por ahora el acceso se crea con Google. Usa la cuenta de Google de este mismo email.',
    submit: 'Crear mi acceso',
    createFailed: 'No pudimos crear tu acceso. Inténtalo de nuevo.',
    expires: (date: string) => `Esta invitación vence el ${date}.`,
    haveAccount: '¿Ya tienes cuenta?',
    signIn: 'Inicia sesión',
    googleEmailTitle: 'Esta invitación es para otro email.',
    googleEmail: (email: string) =>
      `Esta invitación es para ${email}. Entra con la cuenta de Google de ese email.`,
    googleFailedTitle: 'No pudimos continuar con Google.',
    googleFailedBody: 'Inténtalo de nuevo o crea una contraseña.',
    googleFailedBodyGoogleOnly: 'Inténtalo de nuevo en unos minutos.',
    sameAccount: {
      title: (email: string) => `Ya tienes una cuenta con ${email}`,
      body: 'Al aceptar, se agrega un perfil nuevo a tu cuenta. Tus otros perfiles no cambian y ningún consultorio ve los datos del otro.',
      accept: 'Aceptar invitación',
      acceptFailed: 'No pudimos aceptar la invitación. Inténtalo de nuevo.',
      notYou: (name: string) => `¿No eres ${name}?`,
      signOut: 'Cerrar sesión',
    },
    otherAccount: {
      title: (email: string) => `Esta invitación es para ${email}`,
      body: (current: string) =>
        `Entraste como ${current}. Para aceptarla, cierra sesión y entra con el email de la invitación.`,
      signOut: 'Cerrar sesión y continuar',
      signOutFailed: 'No pudimos cerrar la sesión. Inténtalo de nuevo.',
      notForYou:
        'Si esta invitación no es para ti, puedes cerrar esta página. No se aceptó nada.',
    },
    added: {
      title: 'Agregamos un perfil nuevo',
      bodySelf: (clinic: string) =>
        `Ahora tu cuenta también ve tu progreso en ${clinic}. Puedes cambiar de perfil cuando quieras.`,
      bodyGuardian: (patient: string, clinic: string) =>
        `Ahora tu cuenta también ve el progreso de ${patient} en ${clinic}. Puedes cambiar de perfil cuando quieras.`,
      you: 'Tú',
      guardian: 'Representante',
      viewSelf: (clinic: string) => `Ver mi progreso en ${clinic}`,
      viewGuardian: (patient: string) => `Ver el progreso de ${patient}`,
      allProfiles: 'Ver todos mis perfiles',
    },
    closed: {
      expiredTitle: 'Esta invitación venció',
      expiredBody:
        'Las invitaciones duran 7 días. Pide a tu nutricionista que te envíe una nueva; te llegará por email.',
      expiredBodyNoEmail:
        'Las invitaciones duran 7 días. Pide a tu nutricionista que te envíe una nueva.',
      invalidTitle: 'Esta invitación ya no es válida',
      invalidBody: 'Pide a tu nutricionista que te envíe una nueva.',
      invalidHint:
        'Si te reenviaron la invitación, usa el enlace del email más reciente: los anteriores dejan de funcionar.',
      invalidHintNoEmail:
        'Si te reenviaron la invitación, usa el enlace más reciente: los anteriores dejan de funcionar.',
      usedTitle: 'Esta invitación ya se usó',
      usedBody:
        'Ya se creó un acceso con esta invitación. Entra con tu email y contraseña, o con Google.',
      usedHint:
        '¿No la usaste tú? Avísale a tu nutricionista para que revise quién tiene acceso.',
      signIn: 'Iniciar sesión',
      backToSignIn: 'Volver a iniciar sesión',
    },
  },
  /*
   * Patient portal (#95). It speaks «tú» to the patient; a guardian reads
   * about the child in the third person («Progreso de Sofía»).
   */
  portal: {
    title: 'Portal del paciente',
    nav: {
      home: 'Inicio',
      progress: 'Progreso',
      account: 'Mi cuenta',
    },
    /** Profiles (#96): one per grant, across clinics. */
    profiles: {
      chooserTitle: '¿A quién quieres ver?',
      chooserIntro: (count: number) =>
        `Tu cuenta tiene ${count} perfiles. Cada uno es una ficha en un consultorio y sus datos no se mezclan. Puedes cambiar cuando quieras.`,
      missing:
        '¿Falta alguien? Pídele a su nutricionista que te envíe una invitación.',
      signedInAs: (email: string) => `Entraste como ${email}`,
      change: 'Cambiar',
      /** Accessible name of the «Cambiar» button. */
      changeLabel: (name: string) => `Cambiar de perfil (ahora: ${name})`,
      switcherTitle: 'Cambiar de perfil',
      close: 'Cerrar',
      /** Next to the profile on screen, for assistive technology. */
      current: 'Perfil activo',
      self: 'Tú',
      guardian: 'Representante',
      /** «Nutrición Rojas · Lcda. Carmen Rojas». */
      clinicAndInviter: (clinic: string, inviter: string) =>
        `${clinic} · ${inviter}`,
    },
    /** An account whose every grant ended (#96). */
    noAccess: {
      title: 'Por ahora no tienes perfiles en el portal',
      accountBefore: 'Tu cuenta ',
      accountAfter: ' sigue activa, pero ya no tiene acceso a ninguna ficha.',
      whatNow: '¿Qué puedo hacer?',
      whatNowBody:
        'Habla con tu nutricionista. Solo tu consultorio puede volver a darte acceso, con una invitación nueva a este mismo email.',
    },
    /** Staff account menu entry, for staff who are also patients (#96). */
    myPortal: {
      label: 'Mi portal',
      hint: 'Tu progreso como paciente',
    },
    readOnly: 'solo para ver',
    footer: {
      self: 'Estos datos los registra tu nutricionista en cada consulta. Si algo no cuadra, coméntaselo en tu próxima cita.',
      guardian:
        'Estos datos los registra su nutricionista en cada consulta. Si algo no cuadra, coméntaselo en la próxima cita.',
    },
    profile: {
      /** Accessible name of the active-profile block. */
      label: 'Perfil activo',
      /** Fallback when the inviter's account no longer exists. */
      unknownInviter: 'Tu consultorio',
    },
    home: {
      greeting: (firstName: string) => `Hola, ${firstName}`,
      selfIntro: (clinic: string) => `Tu progreso en ${clinic}`,
      guardianIntro: (patient: string, clinic: string) =>
        `Estás viendo a ${patient} en ${clinic}`,
      currentWeight: 'Peso actual',
      consultationOf: (date: string) => `Consulta del ${date}`,
      totalChange: 'Cambio total',
      /** «Bajaste 5,5 kg desde el 10/03/2026». */
      changeSince: (change: string, date: string) =>
        `${change} desde el ${date}`,
      changeSelf: {
        down: (amount: string) => `Bajaste ${amount}`,
        up: (amount: string) => `Subiste ${amount}`,
        none: 'Sin cambio',
      },
      changeGuardian: {
        down: (amount: string) => `Bajó ${amount}`,
        up: (amount: string) => `Subió ${amount}`,
        none: 'Sin cambio',
      },
      noChangeYet: 'Hace falta una consulta más para ver el cambio.',
      bmi: 'IMC',
      noBmi: 'Falta la talla para calcularlo.',
      lastConsultation: 'Última consulta',
      daysAgo: (days: number) =>
        days === 0 ? 'hoy' : days === 1 ? 'hace 1 día' : `hace ${days} días`,
      consultations: (count: number) =>
        count === 1 ? '1 consulta' : `${count} consultas`,
      weightEvolution: 'Evolución del peso',
      viewProgressSelf: 'Ver todo mi progreso',
      viewProgressGuardian: (name: string) => `Ver todo el progreso de ${name}`,
      emptySelf:
        'Aún no hay consultas registradas. Tu nutricionista las anotará en tu próxima cita.',
      emptyGuardian: (name: string) =>
        `Aún no hay consultas de ${name}. Su nutricionista las anotará en la próxima cita.`,
    },
    progress: {
      titleSelf: 'Mi progreso',
      titleGuardian: (name: string) => `Progreso de ${name}`,
      /** «talla 1,62 m» in the subtitle. */
      height: (height: string) => `talla ${height}`,
      weightEvolution: 'Evolución del peso',
      evolution: 'Evolución',
      metricPicker: 'Medida de la gráfica',
      consultations: 'Consultas',
      recordsHint:
        'La más reciente primero · debajo de cada valor, el cambio frente a la consulta anterior',
      noMetricRecords: (metric: string) =>
        `Aún no hay registros de ${metric.toLowerCase()} en las consultas.`,
    },
    account: {
      title: 'Mi cuenta',
      yourData: 'Tus datos',
      name: 'Nombre',
      email: 'Email',
      correctHint: 'Para corregir un dato, pídeselo a tu nutricionista.',
      signIn: 'Cómo entras',
      google: 'Entras con Google',
      googleHint: (email: string) =>
        `Usas la cuenta de Google de ${email}. No necesitas contraseña.`,
      password: 'Entras con email y contraseña',
      passwordHint:
        'Si la olvidas, usa «¿Olvidaste tu contraseña?» al iniciar sesión.',
      profiles: 'Tus perfiles',
      profilesHint:
        'Cada perfil es una ficha en un consultorio. Los datos de un perfil nunca se mezclan con los de otro.',
      self: 'Tú',
      guardianOf: (name: string, age: number) =>
        `Representante de ${name}, ${age === 1 ? '1 año' : `${age} años`}`,
      viewingNow: 'Viendo ahora',
      nutritionist: 'Tu nutricionista',
      nutritionistHint: 'Por perfil: quien te envió cada invitación.',
      invitedToSee: (who: string) => `Te invitó a ver: ${who}`,
      /** The patient in «Te invitó a ver: Laura (tú)». */
      selfWho: (firstName: string) => `${firstName} (tú)`,
    },
  },
};

/** Shape every additional language must implement. */
export type Messages = typeof es;
