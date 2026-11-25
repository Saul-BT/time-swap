import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AgreementController } from './agreement.controller';
import { LedgerModule } from '../ledger/ledger.module';
import { AgreementHomeService } from './agreement-home.service';
import { AgreementService } from './agreement.service';
import { ExchangeController } from './exchange.controller';
import { ExchangeService } from './exchange.service';
import { AgreementAcceptance } from './entities/agreement-acceptance.entity';
import { AgreementVersion } from './entities/agreement-version.entity';
import { Agreement } from './entities/agreement.entity';
import { Exchange } from './entities/exchange.entity';
import { Obligation } from './entities/obligation.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            Agreement,
            AgreementVersion,
            AgreementAcceptance,
            Exchange,
            Obligation,
        ]),
        forwardRef(() => AuthModule),
        LedgerModule,
    ],
    controllers: [AgreementController, ExchangeController],
    providers: [AgreementService, ExchangeService, AgreementHomeService],
    exports: [AgreementHomeService],
})
export class AgreementModule {}