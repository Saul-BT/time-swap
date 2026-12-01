import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { WalletOutputDto } from './dto-outputs/wallet.output.dto';
import { TimeAccount } from './entities/time-account.entity';
import { TimeTransaction } from './entities/time-transaction.entity';
import { TimeTransactionType } from './enums/time-transaction-type.enum';
import { DEFAULT_MINIMUM_BALANCE_MINUTES, minutesToHours } from './ledger.constants';
import { InsufficientMarginException } from './ledger.errors';

export type TransferCommand = {
    fromUserId: number;
    toUserId: number;
    minutes: number;
    /** Same key, same transfer: a retry returns the first result instead of moving credits twice. */
    idempotencyKey: string;
    exchangeId?: number;
};

export type TransferResult = {
    debit: TimeTransaction;
    credit: TimeTransaction;
    /** `false` when the key had already been settled. */
    applied: boolean;
};

const WALLET_ENTRIES = 20;

@Injectable()
export class LedgerService {
    constructor(private readonly dataSource: DataSource) {}

    /**
     * Debits the payer and credits the receiver atomically (ADR 0002). Pass the
     * caller's `manager` to settle inside its transaction.
     */
    transfer(command: TransferCommand, manager?: EntityManager): Promise<TransferResult> {
        if (manager) return this.transferWith(manager, command);
        return this.dataSource.transaction((m) => this.transferWith(m, command));
    }

    async balanceMinutes(userId: number, manager: EntityManager = this.dataSource.manager): Promise<number> {
        const account = await manager.findOneBy(TimeAccount, { userId });
        return account?.balanceMinutes ?? 0;
    }

    async wallet(userId: number): Promise<WalletOutputDto> {
        const em = this.dataSource.manager;
        const account = await em.findOneBy(TimeAccount, { userId });
        const balance = account?.balanceMinutes ?? 0;
        const minimum = account?.minimumBalanceMinutes ?? DEFAULT_MINIMUM_BALANCE_MINUTES;
        const entries = await em.find(TimeTransaction, {
            where: { account: { userId } },
            relations: { counterparty: true },
            order: { createdAt: 'DESC', id: 'DESC' },
            take: WALLET_ENTRIES,
        });

        return {
            balanceHours: minutesToHours(balance),
            minimumBalanceHours: minutesToHours(minimum),
            availableHours: minutesToHours(balance - minimum),
            entries: entries.map((entry) => ({
                id: entry.id,
                hours: minutesToHours(entry.amountMinutes),
                balanceAfterHours: minutesToHours(entry.balanceAfterMinutes),
                counterpartName: entry.counterparty ? (entry.counterparty.name ?? entry.counterparty.nickname) : null,
                exchangeId: entry.exchangeId,
                createdAt: entry.createdAt,
            })),
        };
    }

    private async transferWith(manager: EntityManager, command: TransferCommand): Promise<TransferResult> {
        const { fromUserId, toUserId, minutes, idempotencyKey } = command;
        if (!Number.isInteger(minutes) || minutes <= 0) {
            throw new BadRequestException('A transfer moves a positive whole number of minutes');
        }
        if (fromUserId === toUserId) {
            throw new BadRequestException('A transfer needs two different members');
        }

        await manager
            .createQueryBuilder()
            .insert()
            .into(TimeAccount)
            .values([{ userId: fromUserId }, { userId: toUserId }])
            .orIgnore()
            .execute();

        // Lock both accounts in id order so two opposite transfers cannot deadlock
        const accounts = await manager.find(TimeAccount, {
            where: { userId: In([fromUserId, toUserId]) },
            order: { userId: 'ASC' },
            lock: { mode: 'pessimistic_write' },
        });
        const from = accounts.find((a) => a.userId === fromUserId)!;
        const to = accounts.find((a) => a.userId === toUserId)!;

        const previous = await manager.find(TimeTransaction, {
            where: { idempotencyKey, account: { userId: In([fromUserId, toUserId]) } },
            relations: { account: true },
        });
        const previousDebit = previous.find((t) => t.account.userId === fromUserId);
        const previousCredit = previous.find((t) => t.account.userId === toUserId);
        if (previousDebit && previousCredit) {
            return { debit: previousDebit, credit: previousCredit, applied: false };
        }

        const fromAfter = from.balanceMinutes - minutes;
        if (fromAfter < from.minimumBalanceMinutes) {
            throw new InsufficientMarginException(from.balanceMinutes - from.minimumBalanceMinutes);
        }
        const toAfter = to.balanceMinutes + minutes;

        const debit = await manager.save(
            manager.create(TimeTransaction, {
                account: { userId: fromUserId },
                type: TimeTransactionType.SETTLEMENT_DEBIT,
                amountMinutes: -minutes,
                counterparty: { id: toUserId },
                exchangeId: command.exchangeId ?? null,
                balanceAfterMinutes: fromAfter,
                idempotencyKey,
                reversesTransactionId: null,
            }),
        );
        const credit = await manager.save(
            manager.create(TimeTransaction, {
                account: { userId: toUserId },
                type: TimeTransactionType.SETTLEMENT_CREDIT,
                amountMinutes: minutes,
                counterparty: { id: fromUserId },
                exchangeId: command.exchangeId ?? null,
                balanceAfterMinutes: toAfter,
                idempotencyKey,
                reversesTransactionId: null,
            }),
        );
        await manager.update(TimeAccount, { userId: fromUserId }, { balanceMinutes: fromAfter });
        await manager.update(TimeAccount, { userId: toUserId }, { balanceMinutes: toAfter });

        return { debit, credit, applied: true };
    }
}
