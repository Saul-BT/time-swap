import { ExchangeStatus } from '../enums/exchange-status.enum';
import { ObligationStatus } from '../enums/obligation-status.enum';

export class ObligationOutputDto {
    id!: number;
    exchangeId!: number;
    exchangeStatus!: ExchangeStatus;
    performerId!: number;
    recipientId!: number;
    description!: string;
    expectedMinutes!: number;
    status!: ObligationStatus;
    markedCompletedAt!: Date | null;
    confirmedAt!: Date | null;
    rejectedAt!: Date | null;
}
