import { homeSchema } from '@nutri/schemas';
import { createZodDto } from 'nestjs-zod';

export class HomeDto extends createZodDto(homeSchema) {}
