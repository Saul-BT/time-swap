import { IsDateString } from 'class-validator';

export class RescheduleAgreementDto {
  @IsDateString()
  startDateTime!: string;
}
