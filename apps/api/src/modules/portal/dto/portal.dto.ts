import {
  idSchema,
  portalAccessSchema,
  portalMeSchema,
  portalProgressSchema,
} from '@nutri/schemas';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export class PortalMeDto extends createZodDto(portalMeSchema) {}

export class PortalProgressDto extends createZodDto(portalProgressSchema) {}

export class PortalAccessDto extends createZodDto(portalAccessSchema) {}

export class PortalPatientParamsDto extends createZodDto(
  z.object({ patientId: idSchema }),
) {}

export class PortalAccessParamsDto extends createZodDto(
  z.object({ patientId: idSchema, accessId: idSchema }),
) {}
