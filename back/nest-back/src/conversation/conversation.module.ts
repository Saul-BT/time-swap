import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ContactRequestModule } from '../contact-request/contact-request.module';
import { Listing } from '../listing/entities/listing.entity';
import { ContactPermissionService } from './contact-permission.service';
import { ConversationController } from './conversation.controller';
import { ConversationService } from './conversation.service';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([Conversation, Message, Listing]),
        forwardRef(() => AuthModule),
        ContactRequestModule,
    ],
    controllers: [ConversationController],
    providers: [ConversationService, ContactPermissionService],
    exports: [ConversationService],
})
export class ConversationModule {}