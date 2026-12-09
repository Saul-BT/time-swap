import type {
  ExpenseItem,
  ServiceItem,
} from '../entities/agreement-version.entity';
import { AgreementActionType } from '../enums/agreement-action-type.enum';
import { AgreementModality } from '../enums/agreement-modality.enum';
import { AgreementStatus } from '../enums/agreement-status.enum';
import { ExchangeMode } from '../enums/exchange-mode.enum';

export class AgreementVersionOutputDto {
  version!: number;
  exchangeMode!: ExchangeMode;
  services!: ServiceItem[];
  modality!: AgreementModality;
  locationOrChannel!: string | null;
  startDateTime!: Date | null;
  expenses!: ExpenseItem[];
  cancellationTerms!: string;
  proposedById!: number;
  createdAt!: Date;
}

export class AgreementActionOutputDto {
  type!: AgreementActionType;
  actorId!: number;
  detail!: Record<string, unknown> | null;
  createdAt!: Date;
}

export class AgreementOutputDto {
  id!: number;
  conversationId!: number;
  listingId!: number;
  providerId!: number;
  receiverId!: number;
  status!: AgreementStatus;
  currentVersion!: number;
  acceptedByUserIds!: number[];
  scheduledStart!: Date | null;
  pendingStart!: Date | null;
  rescheduleRequestedById!: number | null;
  versions!: AgreementVersionOutputDto[];
  history!: AgreementActionOutputDto[];
  createdAt!: Date;
}
