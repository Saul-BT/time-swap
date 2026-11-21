import { join } from 'path';
import { DataSource } from 'typeorm';

/**
 * Integration tests run against a disposable Postgres. Point `TEST_DATABASE_URL`
 * at one, for example:
 * `docker run -d -p 55442:5432 -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=timeswap_it postgres:18.6-alpine3.24`
 */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:55442/timeswap_it';

export const ENTITY_GLOB = join(__dirname, '../../src/**/*.entity.ts');

export async function createTestDataSource(): Promise<DataSource> {
    const dataSource = new DataSource({
        type: 'postgres',
        url: TEST_DATABASE_URL,
        entities: [ENTITY_GLOB],
        synchronize: true,
        dropSchema: true,
    });
    return dataSource.initialize();
}
