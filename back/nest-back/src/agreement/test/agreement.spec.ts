/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { Conversation } from '../../conversation/entities/conversation.entity';
import { ListingKind } from '../../listing/enums/listing-kind.enum';
import { AgreementService } from '../agreement.service';
import { ProposeAgreementDto } from '../dto/propose-agreement.dto';
import { AgreementAcceptance } from '../entities/agreement-acceptance.entity';
import { AgreementVersion } from '../entities/agreement-version.entity';
import { Agreement } from '../entities/agreement.entity';
import { Exchange } from '../entities/exchange.entity';
import { Obligation } from '../entities/obligation.entity';
import { AgreementModality } from '../enums/agreement-modality.enum';
import { AgreementStatus } from '../enums/agreement-status.enum';
import { ExchangeMode } from '../enums/exchange-mode.enum';

const ana = { id: 1 } as any; // owner of the listing
const beto = { id: 2 } as any; // the one who contacts
const carla = { id: 3 } as any; // a stranger

const conversationOffer = () => ({
    id: 100,
    listing: { id: 10, kind: ListingKind.OFFER },
    requester: { id: 2 },
    owner: { id: 1 },
});

// An agreement with its relations, as the database would return it
const agreementFixture = (status: AgreementStatus, currentVersion = 1) => ({
    id: 5,
    status,
    currentVersion,
    conversation: { id: 100 },
    listing: { id: 10 },
    provider: { id: 1 },
    receiver: { id: 2 },
    createdAt: new Date(),
});

const creditsService = {
    performerId: 1,
    recipientId: 2,
    description: 'Guitar lessons',
    expectedMinutes: 60,
};

const versionFixture = (services: unknown[] = [creditsService], exchangeMode = ExchangeMode.TIME_CREDITS) => ({
    version: 1,
    exchangeMode,
    services,
    modality: AgreementModality.REMOTE,
    locationOrChannel: null,
    startDateTime: null,
    expenses: [],
    cancellationTerms: 'Warn 24 hours before',
    proposedBy: { id: 2 },
    createdAt: new Date(),
});

const creditsTerms = (): ProposeAgreementDto =>
    ({
        conversationId: 100,
        exchangeMode: ExchangeMode.TIME_CREDITS,
        services: [creditsService],
        modality: AgreementModality.REMOTE,
        cancellationTerms: 'Warn 24 hours before',
    }) as ProposeAgreementDto;

describe('AgreementService', () => {
    let service: AgreementService;
    let manager: Record<string, jest.Mock>;
    let dataSource: { manager: Record<string, jest.Mock>; transaction: jest.Mock };

    // Sets what findOne returns for each table. A list returns one value per call.
    function setFindOne(results: Map<unknown, unknown>) {
        manager.findOne.mockImplementation(async (entity: unknown) => {
            const value = results.get(entity);
            if (Array.isArray(value)) return value.length > 1 ? value.shift() : value[0];
            return value ?? null;
        });
    }

    // How many times something of that table was created
    const createdOf = (entity: unknown) =>
        manager.create.mock.calls.filter((call: unknown[]) => call[0] === entity);

    beforeEach(async () => {
        manager = {
            findOne: jest.fn(),
            find: jest.fn(),
            count: jest.fn(),
            save: jest.fn(async (x: object) => ({ id: 5, ...x })),
            create: jest.fn((_entity: unknown, x: object) => x),
            update: jest.fn(),
        };
        // By default: one saved version and no acceptances
        manager.find.mockImplementation(async (entity: unknown) =>
            entity === AgreementVersion ? [versionFixture()] : [],
        );
        // The transaction runs its callback with the same fake manager
        dataSource = {
            manager,
            transaction: jest.fn((callback: (m: unknown) => unknown) => callback(manager)),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [AgreementService, { provide: DataSource, useValue: dataSource }],
        }).compile();

        service = module.get(AgreementService);
    });

    describe('propose', () => {
        it('throws 404 when you are not in the conversation', async () => {
            setFindOne(new Map([[Conversation, null]]));
            await expect(service.propose(creditsTerms(), carla)).rejects.toThrow(NotFoundException);
        });

        it('throws 400 when, with credits, the one who performs is not the listing provider', async () => {
            setFindOne(new Map<unknown, unknown>([[Conversation, conversationOffer()]]));
            const dto = creditsTerms();
            // In an offer Ana (1) performs; here Beto (2) tries to perform
            dto.services = [{ ...creditsService, performerId: 2, recipientId: 1 }];
            await expect(service.propose(dto, beto)).rejects.toThrow(BadRequestException);
        });

        it('throws 409 when the conversation already has an open agreement', async () => {
            setFindOne(
                new Map<unknown, unknown>([
                    [Conversation, conversationOffer()],
                    [Agreement, agreementFixture(AgreementStatus.PROPOSED)],
                ]),
            );
            await expect(service.propose(creditsTerms(), beto)).rejects.toThrow(ConflictException);
        });

        it('creates the agreement (offer: the author performs) and the acceptance of whoever proposes', async () => {
            setFindOne(
                new Map<unknown, unknown>([
                    [Conversation, conversationOffer()],
                    // 1st call: is there an open one? No. 2nd: the final response.
                    [Agreement, [null, agreementFixture(AgreementStatus.PROPOSED)]],
                ]),
            );

            const result = await service.propose(creditsTerms(), beto);

            expect(createdOf(Agreement)[0]?.[1]).toEqual(
                expect.objectContaining({
                    provider: { id: 1 },
                    receiver: { id: 2 },
                    currentVersion: 1,
                    status: AgreementStatus.PROPOSED,
                }),
            );
            expect(createdOf(AgreementAcceptance)[0]?.[1]).toEqual(
                expect.objectContaining({ version: 1, user: { id: 2 } }),
            );
            expect(result.status).toBe(AgreementStatus.PROPOSED);
        });

        it('in a request the one who contacts performs', async () => {
            setFindOne(
                new Map<unknown, unknown>([
                    [
                        Conversation,
                        { ...conversationOffer(), listing: { id: 10, kind: ListingKind.REQUEST } },
                    ],
                    [Agreement, [null, agreementFixture(AgreementStatus.PROPOSED)]],
                ]),
            );
            const dto = creditsTerms();
            dto.services = [{ ...creditsService, performerId: 2, recipientId: 1 }];

            await service.propose(dto, beto);

            expect(createdOf(Agreement)[0]?.[1]).toEqual(
                expect.objectContaining({ provider: { id: 2 }, receiver: { id: 1 } }),
            );
        });
    });

    describe('counter', () => {
        it('throws 404 for a stranger', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.PROPOSED)]]));
            await expect(service.counter(5, creditsTerms(), carla)).rejects.toThrow(NotFoundException);
        });

        it('throws 409 when the agreement is already active', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.ACTIVE)]]));
            await expect(service.counter(5, creditsTerms(), ana)).rejects.toThrow(ConflictException);
        });

        it('creates version 2 and makes it the current one', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.PROPOSED, 1)]]));

            await service.counter(5, creditsTerms(), ana);

            expect(createdOf(AgreementVersion)[0]?.[1]).toEqual(
                expect.objectContaining({ version: 2, proposedBy: { id: 1 } }),
            );
            expect(manager.update).toHaveBeenCalledWith(Agreement, { id: 5 }, { currentVersion: 2 });
        });
    });

    describe('accept', () => {
        it('throws 409 when the version is no longer the current one', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.PROPOSED, 2)]]));
            await expect(service.accept(5, { version: 1 }, ana)).rejects.toThrow(ConflictException);
            expect(createdOf(AgreementAcceptance)).toHaveLength(0);
        });

        it('with two acceptances on different versions only the current one counts', async () => {
            // Ana reads version 1, but when she gets the lock Beto has already
            // created version 2. After the lock she reads again and her acceptance is outdated.
            setFindOne(
                new Map<unknown, unknown>([
                    [
                        Agreement,
                        [
                            agreementFixture(AgreementStatus.PROPOSED, 1), // first read
                            agreementFixture(AgreementStatus.PROPOSED, 2), // after the lock
                        ],
                    ],
                ]),
            );

            await expect(service.accept(5, { version: 1 }, ana)).rejects.toThrow('Version is outdated');
            expect(createdOf(AgreementAcceptance)).toHaveLength(0);
            expect(manager.update).not.toHaveBeenCalled();
        });

        it('throws 409 when you already accepted that version', async () => {
            setFindOne(
                new Map<unknown, unknown>([
                    [Agreement, agreementFixture(AgreementStatus.PROPOSED, 1)],
                    [AgreementAcceptance, { id: 1 }],
                ]),
            );
            await expect(service.accept(5, { version: 1 }, ana)).rejects.toThrow(ConflictException);
        });

        it('with only one acceptance it does not activate', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.PROPOSED, 1)]]));
            manager.count.mockResolvedValue(1);

            await service.accept(5, { version: 1 }, ana);

            expect(createdOf(AgreementAcceptance)).toHaveLength(1);
            expect(createdOf(Exchange)).toHaveLength(0);
            expect(manager.update).not.toHaveBeenCalled();
        });

        it('with both acceptances it activates and creates the exchange with 1 obligation (credits)', async () => {
            setFindOne(
                new Map<unknown, unknown>([
                    [Agreement, agreementFixture(AgreementStatus.PROPOSED, 1)],
                    [AgreementVersion, versionFixture()],
                ]),
            );
            manager.count.mockResolvedValue(2);

            await service.accept(5, { version: 1 }, ana);

            expect(manager.update).toHaveBeenCalledWith(Agreement, { id: 5 }, { status: AgreementStatus.ACTIVE });
            expect(createdOf(Exchange)).toHaveLength(1);
            expect(createdOf(Obligation)).toHaveLength(1);
        });

        it('in a swap 2 obligations are created', async () => {
            const swapServices = [
                creditsService,
                { performerId: 2, recipientId: 1, description: 'English lessons', expectedMinutes: 60 },
            ];
            setFindOne(
                new Map<unknown, unknown>([
                    [Agreement, agreementFixture(AgreementStatus.PROPOSED, 1)],
                    [AgreementVersion, versionFixture(swapServices, ExchangeMode.DIRECT_SWAP)],
                ]),
            );
            manager.count.mockResolvedValue(2);

            await service.accept(5, { version: 1 }, ana);

            expect(createdOf(Obligation)).toHaveLength(2);
        });
    });

    describe('cancel', () => {
        it('throws 409 when the agreement is already active', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.ACTIVE)]]));
            await expect(service.cancel(5, ana)).rejects.toThrow(ConflictException);
        });

        it('cancels a pending agreement', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.PROPOSED)]]));
            await service.cancel(5, ana);
            expect(manager.update).toHaveBeenCalledWith(Agreement, { id: 5 }, { status: AgreementStatus.CANCELLED });
        });
    });

    describe('findOne', () => {
        it('throws 404 for a stranger', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.PROPOSED)]]));
            await expect(service.findOne(5, carla)).rejects.toThrow(NotFoundException);
        });

        it('a participant sees the agreement and who has accepted', async () => {
            setFindOne(new Map([[Agreement, agreementFixture(AgreementStatus.PROPOSED)]]));
            manager.find.mockImplementation(async (entity: unknown) =>
                entity === AgreementVersion ? [versionFixture()] : [{ user: { id: 2 } }],
            );

            const result = await service.findOne(5, ana);

            expect(result.id).toBe(5);
            expect(result.acceptedByUserIds).toEqual([2]);
            expect(result.versions).toHaveLength(1);
        });
    });
});