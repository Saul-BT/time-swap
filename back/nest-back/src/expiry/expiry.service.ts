import { Injectable, Logger } from '@nestjs/common';
import { ContactRequestService } from '../contact-request/contact-request.service';
import { ListingService } from '../listing/listing.service';

/**
 * Writes the `expired` status that `expiresAt` already implies. Correctness never
 * depends on it: reads and transitions check `expiresAt` themselves. It exists
 * so the column matches and members get the ADR 0017 notice.
 */
@Injectable()
export class ExpiryService {
    private readonly logger = new Logger(ExpiryService.name);

    constructor(
        private readonly contactRequests: ContactRequestService,
        private readonly listings: ListingService,
    ) {}

    async run(now = new Date()): Promise<{ contactRequests: number; listings: number }> {
        const contactRequests = await this.contactRequests.expireDue(now);
        const listings = await this.listings.expireDue(now);
        if (contactRequests + listings > 0) {
            this.logger.log(`Expired ${contactRequests} contact requests and ${listings} listings`);
        }
        return { contactRequests, listings };
    }
}
