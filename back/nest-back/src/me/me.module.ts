import { forwardRef, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UserModule } from '../user/user.module';
import { MeController } from './me.controller';

@Module({
    imports: [forwardRef(() => AuthModule), forwardRef(() => UserModule)],
    controllers: [MeController],
})
export class MeModule {}
