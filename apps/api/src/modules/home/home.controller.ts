import { Controller, Get } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { ClinicAccess } from '../../common/decorators/clinic-access.decorator';
import { ClinicTimeZone } from '../../common/decorators/clinic-time-zone.decorator';
import { CurrentClinic } from '../../common/decorators/current-clinic.decorator';
import { HomeDto } from './dto/home.dto';
import { HomeService } from './home.service';

@ClinicAccess()
@Controller('clinic/home')
export class HomeController {
  constructor(private readonly homeService: HomeService) {}

  @Get()
  @ZodSerializerDto(HomeDto)
  get(@CurrentClinic() clinicId: string, @ClinicTimeZone() timeZone: string) {
    return this.homeService.get(clinicId, timeZone);
  }
}
