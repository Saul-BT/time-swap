export class WalletEntryOutputDto {
    id!: number;
    hours!: number;
    balanceAfterHours!: number;
    counterpartName!: string | null;
    exchangeId!: number | null;
    createdAt!: Date;
}

export class WalletOutputDto {
    balanceHours!: number;
    minimumBalanceHours!: number;
    /** How many hours the member can still receive: balance minus the minimum. */
    availableHours!: number;
    entries!: WalletEntryOutputDto[];
}
