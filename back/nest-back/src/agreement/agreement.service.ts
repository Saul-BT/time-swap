import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { Conversation } from '../conversation/entities/conversation.entity';
import { ListingKind } from '../listing/enums/listing-kind.enum';
import {
  AgreementOutputDto,
  AgreementVersionOutputDto,
} from './dto-outputs/agreement.output.dto';
import { AcceptAgreementDto } from './dto/accept-agreement.dto';
import { AgreementTermsDto } from './dto/agreement-terms.dto';
import { CancelAgreementDto } from './dto/cancel-agreement.dto';
import { ProposeAgreementDto } from './dto/propose-agreement.dto';
import { RescheduleAgreementDto } from './dto/reschedule-agreement.dto';
import { RespondRescheduleDto } from './dto/respond-reschedule.dto';
import { AgreementAcceptance } from './entities/agreement-acceptance.entity';
import { AgreementAction } from './entities/agreement-action.entity';
import { AgreementVersion } from './entities/agreement-version.entity';
import { Agreement } from './entities/agreement.entity';
import { Exchange } from './entities/exchange.entity';
import { Obligation } from './entities/obligation.entity';
import { AgreementActionType } from './enums/agreement-action-type.enum';
import { AgreementStatus } from './enums/agreement-status.enum';
import { ExchangeMode } from './enums/exchange-mode.enum';
import { ObligationStatus } from './enums/obligation-status.enum';

// Statuses in which an agreement counts as "open" in its conversation
const OPEN_STATUSES = [
  AgreementStatus.PROPOSED,
  AgreementStatus.ACCEPTED,
  AgreementStatus.ACTIVE,
  AgreementStatus.RESCHEDULE_PENDING,
];

// Postgres error code for a unique constraint violation
const UNIQUE_VIOLATION = '23505';

@Injectable()
export class AgreementService {
  constructor(private readonly dataSource: DataSource) {}

  async propose(
    dto: ProposeAgreementDto,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    const conversation = await this.dataSource.manager.findOne(Conversation, {
      where: [
        { id: dto.conversationId, requester: { id: user.id } },
        { id: dto.conversationId, owner: { id: user.id } },
      ],
      relations: { listing: true, requester: true, owner: true },
    });
    // Not a participant: it is as if it did not exist
    if (!conversation) throw new NotFoundException('Conversation not found');

    // The provider is whoever the listing says: the author of an offer, the contacting user of a request
    const isOffer = conversation.listing.kind === ListingKind.OFFER;
    const provider = isOffer ? conversation.owner : conversation.requester;
    const receiver = isOffer ? conversation.requester : conversation.owner;

    this.validateTerms(dto, provider.id, receiver.id);

    try {
      const agreementId = await this.dataSource.transaction(async (manager) => {
        const open = await manager.findOne(Agreement, {
          where: {
            conversation: { id: conversation.id },
            status: In(OPEN_STATUSES),
          },
        });
        if (open) {
          throw new ConflictException(
            'This conversation already has an open agreement',
          );
        }

        const agreement = await manager.save(
          manager.create(Agreement, {
            conversation: { id: conversation.id },
            listing: { id: conversation.listing.id },
            provider: { id: provider.id },
            receiver: { id: receiver.id },
            status: AgreementStatus.PROPOSED,
            currentVersion: 1,
          }),
        );
        await this.saveVersion(manager, agreement.id, 1, dto, user.id);
        await this.logAction(
          manager,
          agreement.id,
          user.id,
          AgreementActionType.PROPOSED,
          { version: 1 },
        );
        return agreement.id;
      });
      // TODO: publish AgreementProposed once the event library is chosen
      return await this.getOutput(agreementId);
    } catch (error) {
      // Two proposals at once: the database rejects the second one
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new ConflictException(
          'This conversation already has an open agreement',
        );
      }
      throw error;
    }
  }

  // A counter offer creates a new version; acceptances of older versions stop counting
  async counter(
    id: number,
    terms: AgreementTermsDto,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    await this.dataSource.transaction(async (manager) => {
      const agreement = await this.lockAndLoad(manager, id, user.id);
      if (agreement.status !== AgreementStatus.PROPOSED) {
        throw new ConflictException(
          'Agreement cannot be modified in its current status',
        );
      }
      this.validateTerms(terms, agreement.provider.id, agreement.receiver.id);

      const next = agreement.currentVersion + 1;
      await this.saveVersion(manager, agreement.id, next, terms, user.id);
      await manager.update(
        Agreement,
        { id: agreement.id },
        { currentVersion: next },
      );
      await this.logAction(
        manager,
        id,
        user.id,
        AgreementActionType.COUNTERED,
        { version: next },
      );
    });
    return this.getOutput(id);
  }

  async accept(
    id: number,
    dto: AcceptAgreementDto,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    await this.dataSource.transaction(async (manager) => {
      const agreement = await this.lockAndLoad(manager, id, user.id);

      if (agreement.status !== AgreementStatus.PROPOSED) {
        throw new ConflictException('Agreement is not waiting for acceptance');
      }
      if (dto.version !== agreement.currentVersion) {
        throw new ConflictException('Version is outdated');
      }

      const already = await manager.findOne(AgreementAcceptance, {
        where: {
          agreement: { id },
          version: dto.version,
          user: { id: user.id },
        },
      });
      if (already)
        throw new ConflictException('You already accepted this version');

      await manager.save(
        manager.create(AgreementAcceptance, {
          agreement: { id },
          version: dto.version,
          user: { id: user.id },
        }),
      );
      await this.logAction(manager, id, user.id, AgreementActionType.ACCEPTED, {
        version: dto.version,
      });
      // TODO: publish AgreementVersionAccepted

      const accepted = await manager.count(AgreementAcceptance, {
        where: { agreement: { id }, version: dto.version },
      });
      // Only two participants: two acceptances of the same version activate it
      if (accepted >= 2) {
        await this.activate(manager, agreement);
      }
    });
    return this.getOutput(id);
  }

  // Any participant can cancel while the agreement is open and nothing has been marked as done
  async cancel(
    id: number,
    dto: CancelAgreementDto,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    await this.dataSource.transaction(async (manager) => {
      const agreement = await this.lockAndLoad(manager, id, user.id);
      if (!OPEN_STATUSES.includes(agreement.status)) {
        throw new ConflictException('Agreement is already closed');
      }

      const hasExchange =
        agreement.status === AgreementStatus.ACTIVE ||
        agreement.status === AgreementStatus.RESCHEDULE_PENDING;
      if (hasExchange) {
        const exchange = await manager.findOne(Exchange, {
          where: { agreement: { id } },
        });
        if (exchange) {
          const obligations = await manager.find(Obligation, {
            where: { exchange: { id: exchange.id } },
          });
          // Work already marked as done is settled through a dispute, not here
          if (obligations.some((o) => o.status !== ObligationStatus.PENDING)) {
            throw new ConflictException(
              'Some work is already marked as done, use a dispute',
            );
          }
          if (obligations.length > 0) {
            await manager.update(
              Obligation,
              { id: In(obligations.map((o) => o.id)) },
              { status: ObligationStatus.CANCELLED },
            );
          }
        }
      }

      await manager.update(
        Agreement,
        { id },
        {
          status: AgreementStatus.CANCELLED,
          pendingStart: null,
          rescheduleRequestedById: null,
        },
      );
      await this.logAction(
        manager,
        id,
        user.id,
        AgreementActionType.CANCELLED,
        { reason: dto.reason },
      );
      // TODO: publish AgreementCancelled
    });
    return this.getOutput(id);
  }

  // Propose a new start date for an active agreement
  async reschedule(
    id: number,
    dto: RescheduleAgreementDto,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    const start = new Date(dto.startDateTime);
    if (start <= new Date()) {
      throw new BadRequestException('The new date must be in the future');
    }

    await this.dataSource.transaction(async (manager) => {
      const agreement = await this.lockAndLoad(manager, id, user.id);
      if (agreement.status !== AgreementStatus.ACTIVE) {
        throw new ConflictException(
          'Only an active agreement can be rescheduled',
        );
      }
      await manager.update(
        Agreement,
        { id },
        {
          status: AgreementStatus.RESCHEDULE_PENDING,
          pendingStart: start,
          rescheduleRequestedById: user.id,
        },
      );
      await this.logAction(
        manager,
        id,
        user.id,
        AgreementActionType.RESCHEDULE_REQUESTED,
        {
          startDateTime: start.toISOString(),
        },
      );
    });
    return this.getOutput(id);
  }

  // The other participant accepts or rejects the new date
  async respondReschedule(
    id: number,
    dto: RespondRescheduleDto,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    await this.dataSource.transaction(async (manager) => {
      const agreement = await this.lockAndLoad(manager, id, user.id);
      if (agreement.status !== AgreementStatus.RESCHEDULE_PENDING) {
        throw new ConflictException(
          'There is no reschedule waiting for an answer',
        );
      }
      if (agreement.rescheduleRequestedById === user.id) {
        throw new ForbiddenException(
          'The other person has to answer the reschedule',
        );
      }

      if (dto.accept) {
        await manager.update(
          Agreement,
          { id },
          {
            status: AgreementStatus.ACTIVE,
            scheduledStart: agreement.pendingStart ?? null,
            pendingStart: null,
            rescheduleRequestedById: null,
          },
        );
        await this.logAction(
          manager,
          id,
          user.id,
          AgreementActionType.RESCHEDULE_ACCEPTED,
          {
            startDateTime: agreement.pendingStart?.toISOString() ?? null,
          },
        );
        // TODO: publish AgreementRescheduled
      } else {
        await manager.update(
          Agreement,
          { id },
          {
            status: AgreementStatus.ACTIVE,
            pendingStart: null,
            rescheduleRequestedById: null,
          },
        );
        await this.logAction(
          manager,
          id,
          user.id,
          AgreementActionType.RESCHEDULE_REJECTED,
        );
      }
    });
    return this.getOutput(id);
  }

  async findOne(
    id: number,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    const agreement = await this.dataSource.manager.findOne(Agreement, {
      where: { id },
      relations: { provider: true, receiver: true },
    });
    if (!agreement || !this.isParticipant(agreement, user.id)) {
      throw new NotFoundException('Agreement not found');
    }
    return this.getOutput(id);
  }

  async findByConversation(
    conversationId: number,
    user: UserActiveInterface,
  ): Promise<AgreementOutputDto> {
    const agreement = await this.dataSource.manager.findOne(Agreement, {
      where: {
        conversation: { id: conversationId },
        status: In(OPEN_STATUSES),
      },
      relations: { provider: true, receiver: true },
    });
    if (!agreement || !this.isParticipant(agreement, user.id)) {
      throw new NotFoundException('Agreement not found');
    }
    return this.getOutput(agreement.id);
  }

  private isParticipant(agreement: Agreement, userId: number): boolean {
    return agreement.provider.id === userId || agreement.receiver.id === userId;
  }

  // Loads the agreement, checks the user is a participant and LOCKS the row until the
  // transaction ends, so two requests at once cannot overwrite each other
  private async lockAndLoad(
    manager: EntityManager,
    id: number,
    userId: number,
  ): Promise<Agreement> {
    const agreement = await manager.findOne(Agreement, {
      where: { id },
      relations: { provider: true, receiver: true },
    });
    if (!agreement || !this.isParticipant(agreement, userId)) {
      throw new NotFoundException('Agreement not found');
    }

    // Lock, then read again in case the data changed while waiting
    const fresh = await manager.findOne(Agreement, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!fresh) throw new NotFoundException('Agreement not found');
    agreement.status = fresh.status;
    agreement.currentVersion = fresh.currentVersion;
    agreement.scheduledStart = fresh.scheduledStart;
    agreement.pendingStart = fresh.pendingStart;
    agreement.rescheduleRequestedById = fresh.rescheduleRequestedById;
    return agreement;
  }

  private async logAction(
    manager: EntityManager,
    agreementId: number,
    actorId: number,
    type: AgreementActionType,
    detail?: Record<string, unknown>,
  ): Promise<void> {
    await manager.save(
      manager.create(AgreementAction, {
        agreement: { id: agreementId },
        actor: { id: actorId },
        type,
        detail: detail ?? null,
      }),
    );
  }

  // Saves a new version and records the automatic acceptance of whoever proposes it
  private async saveVersion(
    manager: EntityManager,
    agreementId: number,
    version: number,
    terms: AgreementTermsDto,
    proposerId: number,
  ): Promise<void> {
    await manager.save(
      manager.create(AgreementVersion, {
        agreement: { id: agreementId },
        version,
        exchangeMode: terms.exchangeMode,
        services: terms.services.map((s) => ({
          performerId: s.performerId,
          recipientId: s.recipientId,
          description: s.description,
          expectedMinutes: s.expectedMinutes,
        })),
        modality: terms.modality,
        locationOrChannel: terms.locationOrChannel ?? null,
        startDateTime: terms.startDateTime ?? null,
        expenses: (terms.expenses ?? []).map((e) => ({
          concept: e.concept,
          responsibleId: e.responsibleId,
        })),
        cancellationTerms: terms.cancellationTerms,
        proposedBy: { id: proposerId },
      }),
    );
    await manager.save(
      manager.create(AgreementAcceptance, {
        agreement: { id: agreementId },
        version,
        user: { id: proposerId },
      }),
    );
  }

  // Activates the agreement and creates the exchange with its obligations, in the same transaction
  private async activate(
    manager: EntityManager,
    agreement: Agreement,
  ): Promise<void> {
    const version = await manager.findOne(AgreementVersion, {
      where: {
        agreement: { id: agreement.id },
        version: agreement.currentVersion,
      },
    });
    if (!version) throw new NotFoundException('Agreement version not found');

    await manager.update(
      Agreement,
      { id: agreement.id },
      {
        status: AgreementStatus.ACTIVE,
        scheduledStart: version.startDateTime ?? null,
      },
    );

    const exchange = await manager.save(
      manager.create(Exchange, { agreement: { id: agreement.id } }),
    );
    for (const service of version.services) {
      await manager.save(
        manager.create(Obligation, {
          exchange: { id: exchange.id },
          performer: { id: service.performerId },
          recipient: { id: service.recipientId },
          description: service.description,
          expectedMinutes: service.expectedMinutes,
        }),
      );
    }
    // TODO: publish AgreementActivated
  }

  private validateTerms(
    terms: AgreementTermsDto,
    providerId: number,
    receiverId: number,
  ): void {
    const participants = [providerId, receiverId];

    for (const s of terms.services) {
      if (
        !participants.includes(s.performerId) ||
        !participants.includes(s.recipientId)
      ) {
        throw new BadRequestException(
          'Services must be between the two participants',
        );
      }
      if (s.performerId === s.recipientId) {
        throw new BadRequestException(
          'A service needs a different performer and recipient',
        );
      }
    }

    if (terms.exchangeMode === ExchangeMode.TIME_CREDITS) {
      const service = terms.services[0];
      if (terms.services.length !== 1 || !service) {
        throw new BadRequestException('timeCredits needs exactly 1 service');
      }
      if (
        service.performerId !== providerId ||
        service.recipientId !== receiverId
      ) {
        throw new BadRequestException(
          'With timeCredits, the provider of the listing performs the service',
        );
      }
    } else {
      const performers = new Set(terms.services.map((s) => s.performerId));
      if (terms.services.length !== 2 || performers.size !== 2) {
        throw new BadRequestException(
          'directSwap needs one service from each participant',
        );
      }
    }

    for (const e of terms.expenses ?? []) {
      if (!participants.includes(e.responsibleId)) {
        throw new BadRequestException(
          'The person responsible for an expense must be a participant',
        );
      }
    }

    // TODO (ANU-03): once the listing says which compensation it accepts,
    // check here that exchangeMode is one of them.
  }

  private async getOutput(id: number): Promise<AgreementOutputDto> {
    const em = this.dataSource.manager;
    const agreement = await em.findOne(Agreement, {
      where: { id },
      relations: {
        conversation: true,
        listing: true,
        provider: true,
        receiver: true,
      },
    });
    if (!agreement) throw new NotFoundException('Agreement not found');

    const versions = await em.find(AgreementVersion, {
      where: { agreement: { id } },
      relations: { proposedBy: true },
      order: { version: 'ASC' },
    });
    const acceptances = await em.find(AgreementAcceptance, {
      where: { agreement: { id }, version: agreement.currentVersion },
      relations: { user: true },
    });
    const actions = await em.find(AgreementAction, {
      where: { agreement: { id } },
      relations: { actor: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });

    return {
      id: agreement.id,
      conversationId: agreement.conversation.id,
      listingId: agreement.listing.id,
      providerId: agreement.provider.id,
      receiverId: agreement.receiver.id,
      status: agreement.status,
      currentVersion: agreement.currentVersion,
      acceptedByUserIds: acceptances.map((a) => a.user.id),
      scheduledStart: agreement.scheduledStart ?? null,
      pendingStart: agreement.pendingStart ?? null,
      rescheduleRequestedById: agreement.rescheduleRequestedById ?? null,
      versions: versions.map((v): AgreementVersionOutputDto => ({
        version: v.version,
        exchangeMode: v.exchangeMode,
        services: v.services,
        modality: v.modality,
        locationOrChannel: v.locationOrChannel ?? null,
        startDateTime: v.startDateTime ?? null,
        expenses: v.expenses,
        cancellationTerms: v.cancellationTerms,
        proposedById: v.proposedBy.id,
        createdAt: v.createdAt,
      })),
      history: actions.map((a) => ({
        type: a.type,
        actorId: a.actor.id,
        detail: a.detail ?? null,
        createdAt: a.createdAt,
      })),
      createdAt: agreement.createdAt,
    };
  }
}
