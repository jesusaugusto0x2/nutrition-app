// Spanish text of every email the API sends. This is the one place outside
// apps/web/src/i18n where user-facing Spanish lives (CLAUDE.md §2): emails
// are rendered by the API, which does not depend on the web app.

export const mailMessages = {
  appName: 'Mi consulta',
  greeting: (name: string) => `Hola, ${name}:`,
  greetingWithoutName: 'Hola:',
  ignoreIfNotYou:
    'Si no fuiste tú, puedes ignorar este correo; tu cuenta no cambiará.',
  linkFallback:
    'Si el botón no funciona, copia y pega este enlace en tu navegador:',
  emailVerification: {
    subject: 'Confirma tu correo electrónico',
    intro:
      'Gracias por registrarte en Mi consulta. Para empezar a usar tu cuenta, confirma tu correo electrónico.',
    action: 'Confirmar mi correo',
    expiry: 'El enlace vence en 24 horas.',
  },
  signUpAttempt: {
    subject: 'Alguien intentó crear una cuenta con tu correo',
    intro:
      'Alguien intentó crear una cuenta de Mi consulta con este correo electrónico, pero ya tienes una.',
    advice:
      'Si fuiste tú, inicia sesión. Si no recuerdas tu contraseña, puedes restablecerla desde la página de inicio de sesión.',
    action: 'Iniciar sesión',
  },
  passwordReset: {
    subject: 'Restablece tu contraseña',
    intro:
      'Recibimos una solicitud para restablecer la contraseña de tu cuenta de Mi consulta.',
    action: 'Elegir una contraseña nueva',
    expiry: 'El enlace vence en 1 hora y solo se puede usar una vez.',
  },
  passwordChanged: {
    subject: 'Tu contraseña cambió',
    intro:
      'La contraseña de tu cuenta de Mi consulta se cambió y se cerraron todas tus sesiones.',
    notYou:
      'Si no fuiste tú, restablece tu contraseña de inmediato desde la página de inicio de sesión.',
  },
  portalInvitation: {
    subject: (clinicName: string) =>
      `${clinicName} te invitó al portal de Mi consulta`,
    introSelf: (inviterName: string, clinicName: string) =>
      `${inviterName}, de ${clinicName}, te invitó a ver tu progreso en el portal de Mi consulta: tu peso, tus medidas y tu IMC de cada consulta, solo para ver.`,
    introGuardian: (
      inviterName: string,
      clinicName: string,
      patientFirstName: string,
    ) =>
      `${inviterName}, de ${clinicName}, te invitó a ver el progreso de ${patientFirstName} en el portal de Mi consulta: su peso, su talla, sus medidas y su IMC de cada consulta, solo para ver.`,
    howTo:
      'Entra con la cuenta de Google de este mismo correo o crea una contraseña. Si ya tienes una cuenta, inicia sesión y acepta la invitación.',
    action: 'Ver la invitación',
    expiry: (days: number) =>
      `La invitación vence en ${days} días y solo funciona con este correo.`,
    notExpected: 'Si no esperabas esta invitación, puedes ignorar este correo.',
  },
} as const;
