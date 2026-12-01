import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { LedgerService } from '../ledger/ledger.service';
import type { MemberNoticeType } from '../notices/member-notice';
import { MemberNotices } from '../notices/member-notices.service';
import { displayName } from '../user/member-identity';
import { ObligationOutputDto } from './dto-outputs/obligation.output.dto';
import { AgreementVersion } from './entities/agreement-version.entity';
import { Agreement } from './entities/agreement.entity';
import { Exchange } from './entities/exchange.entity';
import { Obligation } from './entities/obligation.entity';
import { AgreementStatus } from './enums/agreement-status.enum';
import { ExchangeMode } from './enums/exchange-mode.enum';
import { ExchangeStatus } from './enums/exchange-status.enum';
import { ObligationStatus } from './enums/obligation-status.enum';

const OBLIGATION_RELATIONS = {
    performer: true,
    recipient: true,
    exchange: { agreement: { listing: true } },
} as const;

/** Clave de idempotencia de la liquidación: un intercambio se liquida una sola vez. */
export const settlementKey = (exchangeId: number) => `exchange:${exchangeId}`;

@Injectable()
export class ExchangeService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly ledger: LedgerService,
        private readonly notices: MemberNotices,
    ) {}

    // Quien presta marca su prestación como hecha
    async markDone(obligationId: number, userId: number, now = new Date()): Promise<ObligationOutputDto> {
        await this.dataSource.transaction(async (manager) => {
            const obligation = await this.lockForParticipant(manager, obligationId, userId, 'performer');
            if (obligation.status !== ObligationStatus.PENDING) {
                throw new ConflictException('Only a pending obligation can be marked as done');
            }
            await manager.update(Obligation, { id: obligationId }, { status: ObligationStatus.MARKED_COMPLETED, markedCompletedAt: now });
        });
        return this.respond(obligationId, 'recipient', 'exchange.marked');
    }

    /**
     * Quien recibe confirma. Al confirmar la última prestación, el intercambio se
     * completa y, si es por créditos, se liquida en la misma transacción (ADR 0002).
     */
    async confirm(obligationId: number, userId: number, now = new Date()): Promise<ObligationOutputDto> {
        await this.dataSource.transaction(async (manager) => {
            const obligation = await this.lockForParticipant(manager, obligationId, userId, 'recipient');
            if (obligation.status !== ObligationStatus.MARKED_COMPLETED) {
                throw new ConflictException('Only an obligation marked as done can be confirmed');
            }
            await manager.update(Obligation, { id: obligationId }, { status: ObligationStatus.CONFIRMED, confirmedAt: now });

            const siblings = await manager.find(Obligation, { where: { exchange: { id: obligation.exchange.id } } });
            if (siblings.every((o) => o.id === obligationId || o.status === ObligationStatus.CONFIRMED)) {
                await this.complete(manager, obligation.exchange, now);
            }
        });
        return this.respond(obligationId, 'performer', 'exchange.confirmed');
    }

    // Quien recibe dice que no coincide: no se mueve ningún crédito y se puede abrir disputa
    async reject(obligationId: number, userId: number, now = new Date()): Promise<ObligationOutputDto> {
        await this.dataSource.transaction(async (manager) => {
            const obligation = await this.lockForParticipant(manager, obligationId, userId, 'recipient');
            if (obligation.status !== ObligationStatus.MARKED_COMPLETED) {
                throw new ConflictException('Only an obligation marked as done can be rejected');
            }
            await manager.update(Obligation, { id: obligationId }, { status: ObligationStatus.REJECTED, rejectedAt: now });
        });
        return this.respond(obligationId, 'performer', 'exchange.rejected');
    }

    private async complete(manager: EntityManager, exchange: Exchange, now: Date): Promise<void> {
        const agreement = exchange.agreement;
        const version = await manager.findOneOrFail(AgreementVersion, {
            where: { agreement: { id: agreement.id }, version: agreement.currentVersion },
        });

        if (version.exchangeMode === ExchangeMode.TIME_CREDITS) {
            const [service] = version.services;
            await this.ledger.transfer(
                {
                    fromUserId: service.recipientId,
                    toUserId: service.performerId,
                    minutes: service.expectedMinutes,
                    idempotencyKey: settlementKey(exchange.id),
                    exchangeId: exchange.id,
                },
                manager,
            );
        }

        await manager.update(Exchange, { id: exchange.id }, { status: ExchangeStatus.COMPLETED, completedAt: now });
        await manager.update(Agreement, { id: agreement.id }, { status: AgreementStatus.COMPLETED });
    }

    // Carga la prestación si eres la parte indicada y bloquea su intercambio hasta acabar la transacción
    private async lockForParticipant(
        manager: EntityManager,
        obligationId: number,
        userId: number,
        role: 'performer' | 'recipient',
    ): Promise<Obligation> {
        const obligation = await manager.findOne(Obligation, { where: { id: obligationId }, relations: OBLIGATION_RELATIONS });
        if (!obligation || (obligation.performer.id !== userId && obligation.recipient.id !== userId)) {
            throw new NotFoundException('Obligation not found');
        }
        if (obligation[role].id !== userId) {
            throw new ConflictException(`Only the ${role} can do this`);
        }

        const exchange = await manager.findOne(Exchange, { where: { id: obligation.exchange.id }, lock: { mode: 'pessimistic_write' } });
        if (exchange?.status !== ExchangeStatus.ACTIVE) {
            throw new ConflictException('Exchange is not active');
        }
        const fresh = await manager.findOneByOrFail(Obligation, { id: obligationId });
        obligation.status = fresh.status;
        return obligation;
    }

    private async respond(obligationId: number, notify: 'performer' | 'recipient', type: MemberNoticeType): Promise<ObligationOutputDto> {
        const obligation = await this.dataSource.manager.findOneOrFail(Obligation, {
            where: { id: obligationId },
            relations: OBLIGATION_RELATIONS,
        });
        const actor = notify === 'performer' ? obligation.recipient : obligation.performer;
        this.notices.publish([
            {
                memberId: obligation[notify].id,
                type,
                resourceId: obligation.exchange.id,
                counterpart: displayName(actor),
                listing: obligation.exchange.agreement.listing.title,
            },
        ]);
        return {
            id: obligation.id,
            exchangeId: obligation.exchange.id,
            exchangeStatus: obligation.exchange.status,
            performerId: obligation.performer.id,
            recipientId: obligation.recipient.id,
            description: obligation.description,
            expectedMinutes: obligation.expectedMinutes,
            status: obligation.status,
            markedCompletedAt: obligation.markedCompletedAt ?? null,
            confirmedAt: obligation.confirmedAt ?? null,
            rejectedAt: obligation.rejectedAt ?? null,
        };
    }
}
