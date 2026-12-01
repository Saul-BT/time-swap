import { DataSource } from 'typeorm';
import { createTestDataSource } from '../../../test/support/test-database';
import { createUser } from '../../../test/support/fixtures';
import { TimeAccount } from '../entities/time-account.entity';
import { TimeTransaction } from '../entities/time-transaction.entity';
import { LedgerService } from '../ledger.service';
import { InsufficientMarginException } from '../ledger.errors';

describe('LedgerService (Postgres)', () => {
    let dataSource: DataSource;
    let ledger: LedgerService;

    beforeAll(async () => {
        dataSource = await createTestDataSource();
        ledger = new LedgerService(dataSource);
    });

    afterAll(() => dataSource.destroy());

    it('debits and credits the same amount', async () => {
        const ana = await createUser(dataSource, 'Ana');
        const beto = await createUser(dataSource, 'Beto');

        await ledger.transfer({ fromUserId: ana.id, toUserId: beto.id, minutes: 90, idempotencyKey: 'k1' });

        expect(await ledger.balanceMinutes(ana.id)).toBe(-90);
        expect(await ledger.balanceMinutes(beto.id)).toBe(90);
    });

    it('refuses a transfer that would cross the -3 h floor', async () => {
        const ana = await createUser(dataSource, 'Ana');
        const beto = await createUser(dataSource, 'Beto');

        await expect(
            ledger.transfer({ fromUserId: ana.id, toUserId: beto.id, minutes: 181, idempotencyKey: 'k' }),
        ).rejects.toBeInstanceOf(InsufficientMarginException);
        expect(await ledger.balanceMinutes(ana.id)).toBe(0);
    });

    it('lets two concurrent transfers through only if both fit above the floor', async () => {
        const ana = await createUser(dataSource, 'Ana');
        const beto = await createUser(dataSource, 'Beto');
        const carla = await createUser(dataSource, 'Carla');
        // Existing accounts, so the account insert cannot serialise the two transfers by itself
        await dataSource
            .getRepository(TimeAccount)
            .insert([{ userId: ana.id }, { userId: beto.id }, { userId: carla.id }]);

        const results = await Promise.allSettled([
            ledger.transfer({ fromUserId: ana.id, toUserId: beto.id, minutes: 120, idempotencyKey: 'a' }),
            ledger.transfer({ fromUserId: ana.id, toUserId: carla.id, minutes: 120, idempotencyKey: 'b' }),
        ]);

        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
        const rejected = results.find((r) => r.status === 'rejected');
        expect(rejected?.reason).toBeInstanceOf(InsufficientMarginException);
        expect(await ledger.balanceMinutes(ana.id)).toBe(-120);
        expect((await ledger.balanceMinutes(beto.id)) + (await ledger.balanceMinutes(carla.id))).toBe(120);
    });

    it('settles a key once even when retried concurrently', async () => {
        const ana = await createUser(dataSource, 'Ana');
        const beto = await createUser(dataSource, 'Beto');
        const command = { fromUserId: ana.id, toUserId: beto.id, minutes: 60, idempotencyKey: 'same' };

        const results = await Promise.all([ledger.transfer(command), ledger.transfer(command)]);

        expect(results.map((r) => r.applied).sort()).toEqual([false, true]);
        expect(await ledger.balanceMinutes(beto.id)).toBe(60);
        expect(await dataSource.getRepository(TimeTransaction).countBy({ idempotencyKey: 'same' })).toBe(2);
    });

    it('reports balance, floor and available margin in hours', async () => {
        const ana = await createUser(dataSource, 'Ana');
        const beto = await createUser(dataSource, 'Beto');
        await ledger.transfer({ fromUserId: ana.id, toUserId: beto.id, minutes: 60, idempotencyKey: 'w' });

        const wallet = await ledger.wallet(ana.id);

        expect(wallet).toMatchObject({ balanceHours: -1, minimumBalanceHours: -3, availableHours: 2 });
        expect(wallet.entries[0]).toMatchObject({ hours: -1, balanceAfterHours: -1, counterpartName: 'Beto' });
    });
});
