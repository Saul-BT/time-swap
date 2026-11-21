import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { TimeAccount } from './entities/time-account.entity';
import { TimeTransaction } from './entities/time-transaction.entity';
import { LedgerController } from './ledger.controller';
import { LedgerService } from './ledger.service';

@Module({
    imports: [TypeOrmModule.forFeature([TimeAccount, TimeTransaction]), forwardRef(() => AuthModule)],
    controllers: [LedgerController],
    providers: [LedgerService],
    exports: [LedgerService],
})
export class LedgerModule {}
