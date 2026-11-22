import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ContactRequestController } from './contact-request.controller';
import { ContactRequestService } from './contact-request.service';
import { ContactRequest } from './entities/contact-request.entity';

@Module({
    imports: [TypeOrmModule.forFeature([ContactRequest]), forwardRef(() => AuthModule)],
    controllers: [ContactRequestController],
    providers: [ContactRequestService],
    exports: [ContactRequestService],
})
export class ContactRequestModule {}
