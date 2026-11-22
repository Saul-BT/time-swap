import { Global, Module } from '@nestjs/common';
import { MemberNotices } from './member-notices.service';

@Global()
@Module({
    providers: [MemberNotices],
    exports: [MemberNotices],
})
export class NoticesModule {}
