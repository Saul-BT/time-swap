import { DataSource } from 'typeorm';
import { AgreementService } from '../../src/agreement/agreement.service';
import { AgreementModality } from '../../src/agreement/enums/agreement-modality.enum';
import { ExchangeMode } from '../../src/agreement/enums/exchange-mode.enum';
import type { UserActiveInterface } from '../../src/common/interfaces/user-active.interface';
import { ContactRequestService } from '../../src/contact-request/contact-request.service';
import { ContactPermissionService } from '../../src/conversation/contact-permission.service';
import { ConversationService } from '../../src/conversation/conversation.service';
import { Conversation } from '../../src/conversation/entities/conversation.entity';
import { Message } from '../../src/conversation/entities/message.entity';
import { Listing } from '../../src/listing/entities/listing.entity';
import { MemberNotices } from '../../src/notices/member-notices.service';
import type { User } from '../../src/user/entities/user.entity';
import { createListing, createUser } from './fixtures';

export const asMember = (user: User) => ({ id: user.id }) as UserActiveInterface;

export function services(dataSource: DataSource, bus = new MemberNotices()) {
    const contactRequests = new ContactRequestService(dataSource, bus);
    const conversations = new ConversationService(
        dataSource.getRepository(Conversation),
        dataSource.getRepository(Message),
        dataSource.getRepository(Listing),
        new ContactPermissionService(contactRequests),
        bus,
    );
    const agreements = new AgreementService(dataSource, bus);
    return { bus, contactRequests, conversations, agreements };
}

/** Ana offers something, Beto asks, Ana accepts, and both can talk. */
export async function openConversation(dataSource: DataSource, s: ReturnType<typeof services>, title = 'Clases de guitarra') {
    const ana = await createUser(dataSource, 'Ana');
    const beto = await createUser(dataSource, 'Beto');
    const listing = await createListing(dataSource, ana, { title });
    const request = await s.contactRequests.send(beto.id, { listingId: listing.id });
    await s.contactRequests.accept(ana.id, request.id);
    const conversation = await s.conversations.open({ listingId: listing.id }, asMember(beto));
    return { ana, beto, listing, conversation };
}

export function creditTerms(performer: User, recipient: User, minutes: number, startDateTime?: Date) {
    return {
        exchangeMode: ExchangeMode.TIME_CREDITS,
        services: [{ performerId: performer.id, recipientId: recipient.id, description: 'Clase', expectedMinutes: minutes }],
        modality: AgreementModality.IN_PERSON,
        locationOrChannel: 'Centro',
        startDateTime,
        cancellationTerms: 'Avisar un día antes',
    };
}
