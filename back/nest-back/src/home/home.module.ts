import { forwardRef, Module } from '@nestjs/common';
import { AgreementModule } from '../agreement/agreement.module';
import { AuthModule } from '../auth/auth.module';
import { ContactRequestModule } from '../contact-request/contact-request.module';
import { ConversationModule } from '../conversation/conversation.module';
import { DisputeModule } from '../dispute/dispute.module';
import { LedgerModule } from '../ledger/ledger.module';
import { ListingModule } from '../listing/listing.module';
import { ReviewModule } from '../review/review.module';
import { UserModule } from '../user/user.module';
import { HomeController } from './home.controller';
import { MemberHomeService } from './member-home.service';

@Module({
    imports: [
        forwardRef(() => AuthModule),
        forwardRef(() => UserModule),
        LedgerModule,
        ContactRequestModule,
        ConversationModule,
        AgreementModule,
        ReviewModule,
        DisputeModule,
        forwardRef(() => ListingModule),
    ],
    controllers: [HomeController],
    providers: [MemberHomeService],
})
export class HomeModule {}
