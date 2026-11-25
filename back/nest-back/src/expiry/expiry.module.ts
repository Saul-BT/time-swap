import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { ContactRequestModule } from '../contact-request/contact-request.module';
import { ListingModule } from '../listing/listing.module';
import { ExpiryProcessor } from './expiry.processor';
import { EXPIRY_QUEUE } from './expiry.queue';
import { ExpiryService } from './expiry.service';

@Module({
    imports: [BullModule.registerQueue({ name: EXPIRY_QUEUE }), ContactRequestModule, ListingModule],
    providers: [ExpiryService, ExpiryProcessor],
    exports: [ExpiryService],
})
export class ExpiryModule {}
