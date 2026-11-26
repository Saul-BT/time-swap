import { DataSource } from 'typeorm';
import { asMember, creditTerms, openConversation, services } from '../../../test/support/agreement-flow';
import { createTestDataSource } from '../../../test/support/test-database';
import { Exchange } from '../../agreement/entities/exchange.entity';
import { Obligation } from '../../agreement/entities/obligation.entity';
import { ExchangeService } from '../../agreement/exchange.service';
import { DisputeService } from '../../dispute/dispute.service';
import { LedgerService } from '../../ledger/ledger.service';
import { Review } from '../entities/review.entity';
import { ReviewService } from '../review.service';

describe('Reviews and disputes (Postgres)', () => {
    let dataSource: DataSource;
    let s: ReturnType<typeof services>;
    let exchanges: ExchangeService;
    let reviews: ReviewService;
    let disputes: DisputeService;
    let ledger: LedgerService;

    beforeAll(async () => {
        dataSource = await createTestDataSource();
        s = services(dataSource);
        ledger = new LedgerService(dataSource);
        exchanges = new ExchangeService(dataSource, ledger, s.bus);
        reviews = new ReviewService(dataSource.getRepository(Review), dataSource.getRepository(Exchange));
        disputes = new DisputeService(dataSource, s.bus);
    });

    afterAll(() => dataSource.destroy());

    async function activeExchange() {
        const flow = await openConversation(dataSource, s);
        const proposal = await s.agreements.propose(
            { conversationId: flow.conversation.id, ...creditTerms(flow.ana, flow.beto, 60) },
            asMember(flow.beto),
        );
        await s.agreements.accept(proposal.id, { version: 1 }, asMember(flow.ana));
        const obligation = await dataSource
            .getRepository(Obligation)
            .findOneOrFail({ where: { exchange: { agreement: { id: proposal.id } } }, relations: { exchange: true } });
        return { ...flow, obligation, exchangeId: obligation.exchange.id };
    }

    it('cannot review an exchange that is not completed', async () => {
        const { beto, exchangeId } = await activeExchange();

        await expect(reviews.create(asMember(beto), { exchangeId, score: 5, description: 'Genial' })).rejects.toThrow(
            'Only a completed exchange can be reviewed',
        );
    });

    it('lists completed exchanges as pending to review until each side reviews', async () => {
        const { ana, beto, obligation, exchangeId } = await activeExchange();
        await exchanges.markDone(obligation.id, ana.id);
        await exchanges.confirm(obligation.id, beto.id);

        expect(await reviews.pendingFor(beto.id)).toEqual([expect.objectContaining({ exchangeId, counterpart: 'Ana' })]);

        const review = await reviews.create(asMember(beto), { exchangeId, score: 4, description: 'Muy bien' });
        expect(review).toMatchObject({ authorId: beto.id, reviewedId: ana.id, exchangeId, score: 4 });
        expect(await reviews.pendingFor(beto.id)).toEqual([]);
        expect(await reviews.pendingFor(ana.id)).toHaveLength(1);
        await expect(reviews.create(asMember(beto), { exchangeId, score: 1, description: 'Otra' })).rejects.toThrow(
            'already exists',
        );
    });

    it('opens a dispute with a deadline that blocks the settlement', async () => {
        const { ana, beto, obligation, exchangeId } = await activeExchange();
        await exchanges.markDone(obligation.id, ana.id);
        await exchanges.reject(obligation.id, beto.id);

        const dispute = await disputes.open(beto.id, { exchangeId, reason: 'notDone', description: 'No vino' });

        expect(dispute.responseDueAt.getTime() - dispute.createdAt.getTime()).toBe(7 * 86_400_000);
        expect(await disputes.unresolvedFor(ana.id)).toEqual([
            expect.objectContaining({ disputeId: dispute.id, counterpart: 'Beto', dueAt: dispute.responseDueAt }),
        ]);
        await expect(exchanges.markDone(obligation.id, ana.id)).rejects.toThrow('not active');
        await expect(disputes.open(ana.id, { exchangeId, reason: 'x', description: 'y' })).rejects.toThrow('cannot be disputed');
        expect(await ledger.balanceMinutes(ana.id)).toBe(0);
    });
});
