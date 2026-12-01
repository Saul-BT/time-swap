import { DataSource } from 'typeorm';
import { asMember, creditTerms, openConversation, services } from '../../../test/support/agreement-flow';
import { createTestDataSource } from '../../../test/support/test-database';
import { DAY_MS } from '../../common/config/domain-config';
import { slotOf } from '../../common/time/member-calendar';
import { TimeTransaction } from '../../ledger/entities/time-transaction.entity';
import { LedgerService } from '../../ledger/ledger.service';
import { AgreementHomeService } from '../agreement-home.service';
import { Exchange } from '../entities/exchange.entity';
import { Obligation } from '../entities/obligation.entity';
import { ExchangeStatus } from '../enums/exchange-status.enum';
import { ExchangeService } from '../exchange.service';

describe('Agreements on the member home (Postgres)', () => {
    let dataSource: DataSource;
    let s: ReturnType<typeof services>;
    let home: AgreementHomeService;
    let exchanges: ExchangeService;
    let ledger: LedgerService;

    beforeAll(async () => {
        dataSource = await createTestDataSource();
        s = services(dataSource);
        home = new AgreementHomeService(dataSource);
        ledger = new LedgerService(dataSource);
        exchanges = new ExchangeService(dataSource, ledger, s.bus);
    });

    afterAll(() => dataSource.destroy());

    it('counts unread messages per participant', async () => {
        const { ana, beto, conversation } = await openConversation(dataSource, s);

        await s.conversations.sendMessage(conversation.id, { content: 'Hola' }, asMember(ana));
        await s.conversations.markRead(conversation.id, asMember(beto));
        await s.conversations.sendMessage(conversation.id, { content: '¿Te viene bien el jueves?' }, asMember(ana));

        expect(await s.conversations.unreadFor(beto.id)).toEqual([
            expect.objectContaining({ unread: 1, excerpt: '¿Te viene bien el jueves?', counterpart: 'Ana' }),
        ]);
        expect(await s.conversations.unreadFor(ana.id)).toEqual([]);
    });

    it('shows a proposal to whoever must answer and as waiting to whoever proposed', async () => {
        const { ana, beto, conversation } = await openConversation(dataSource, s);
        const start = new Date(Date.now() + 3 * DAY_MS);
        const proposal = await s.agreements.propose(
            { conversationId: conversation.id, ...creditTerms(ana, beto, 60, start) },
            asMember(beto),
        );
        const later = new Date(start.getTime() + 2 * 60 * 60_000);
        await s.agreements.counter(proposal.id, creditTerms(ana, beto, 60, later), asMember(ana));

        const forBeto = await home.forMember(beto.id);
        expect(forBeto.pending).toEqual([
            expect.objectContaining({ kind: 'proposal', version: 2, change: 'time', slot: slotOf(later), hours: 1, mode: 'inPerson' }),
        ]);
        expect(forBeto.appointments).toEqual([expect.objectContaining({ status: 'awaitingYou', direction: 'receive' })]);
        expect((await home.forMember(ana.id)).waiting).toEqual([
            expect.objectContaining({ kind: 'proposalReview', counterpart: 'Beto', version: 2 }),
        ]);
    });

    it('settles exactly the agreed hours, once, when the recipient confirms', async () => {
        const { ana, beto, conversation } = await openConversation(dataSource, s);
        const proposal = await s.agreements.propose(
            { conversationId: conversation.id, ...creditTerms(ana, beto, 90, new Date(Date.now() + DAY_MS)) },
            asMember(beto),
        );
        await s.agreements.accept(proposal.id, { version: 1 }, asMember(ana));
        expect((await home.forMember(ana.id)).appointments).toEqual([
            expect.objectContaining({ status: 'confirmed', direction: 'give', hours: 1.5 }),
        ]);

        const exchange = await dataSource.getRepository(Exchange).findOneOrFail({ where: { agreement: { id: proposal.id } } });
        const obligation = await dataSource.getRepository(Obligation).findOneOrFail({ where: { exchange: { id: exchange.id } } });

        await expect(exchanges.confirm(obligation.id, beto.id)).rejects.toThrow('marked as done');
        await exchanges.markDone(obligation.id, ana.id);
        expect((await home.forMember(beto.id)).pending).toEqual([
            expect.objectContaining({ kind: 'confirmExchange', direction: 'received', hours: 1.5 }),
        ]);

        const confirmed = await exchanges.confirm(obligation.id, beto.id);

        expect(confirmed.exchangeStatus).toBe(ExchangeStatus.COMPLETED);
        expect(await ledger.balanceMinutes(beto.id)).toBe(-90);
        expect(await ledger.balanceMinutes(ana.id)).toBe(90);
        const entries = await dataSource.getRepository(TimeTransaction).find({ where: { exchangeId: exchange.id } });
        expect(entries.map((e) => e.amountMinutes).sort((a, b) => a - b)).toEqual([-90, 90]);

        await expect(exchanges.confirm(obligation.id, beto.id)).rejects.toThrow('not active');
        expect(await ledger.balanceMinutes(ana.id)).toBe(90);
    });

    it('moves no credits when the recipient says it does not match', async () => {
        const { ana, beto, conversation } = await openConversation(dataSource, s);
        const proposal = await s.agreements.propose({ conversationId: conversation.id, ...creditTerms(ana, beto, 60) }, asMember(beto));
        await s.agreements.accept(proposal.id, { version: 1 }, asMember(ana));
        const obligation = await dataSource
            .getRepository(Obligation)
            .findOneOrFail({ where: { exchange: { agreement: { id: proposal.id } } } });

        await exchanges.markDone(obligation.id, ana.id);
        await exchanges.reject(obligation.id, beto.id);

        expect(await ledger.balanceMinutes(ana.id)).toBe(0);
        expect(await ledger.balanceMinutes(beto.id)).toBe(0);
    });
});
