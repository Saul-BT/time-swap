import { BullModule } from '@nestjs/bull';
import { INestApplication, Type, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Role } from '../../src/common/enums/role.enum';
import { NoticesModule } from '../../src/notices/notices.module';
import type { User } from '../../src/user/entities/user.entity';
import { Language } from '../../src/user/enums/language.enum';
import { TEST_DATABASE_URL } from './test-database';

export const TEST_JWT_SECRET = 'e2e-secret';

/**
 * A Nest app with the given feature modules on the test database. Needs the
 * Redis of `TEST_REDIS_PORT` (default 56389) because `AuthModule` registers the mail queue.
 */
export async function createTestApp(modules: Type[]): Promise<{ app: INestApplication<App>; dataSource: DataSource }> {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    const moduleRef = await Test.createTestingModule({
        imports: [
            ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => ({ JWT_SECRET: TEST_JWT_SECRET })] }),
            BullModule.forRoot({
                redis: { host: 'localhost', port: Number(process.env.TEST_REDIS_PORT ?? 56389) },
            }),
            TypeOrmModule.forRoot({
                type: 'postgres',
                url: TEST_DATABASE_URL,
                autoLoadEntities: true,
                synchronize: true,
                dropSchema: true,
            }),
            NoticesModule,
            ...modules,
        ],
    }).compile();

    const app = moduleRef.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    return { app, dataSource: app.get(DataSource) };
}

export function bearer(app: INestApplication, user: User): string {
    const token = app.get(JwtService).sign(
        { id: user.id, mail: user.mail, name: user.name ?? '', role: Role.USER, validated: true, language: Language.EN },
        { secret: TEST_JWT_SECRET },
    );
    return `Bearer ${token}`;
}
