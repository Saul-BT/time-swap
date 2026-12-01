import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { ActiveUser } from '../common/decorators/active-user.decorator';
import { Role } from '../common/enums/role.enum';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { MemberHomeService } from './member-home.service';
import type { MemberHome } from './member-home.types';

@ApiBearerAuth()
@ApiTags('me - The authenticated member')
@Controller('me')
export class HomeController {
    constructor(private readonly home: MemberHomeService) {}

    @Get('home')
    @Auth(Role.USER, Role.ADMIN, Role.SUPER_ADMIN)
    @ApiOperation({ summary: 'Everything the member home shows, in the shape of the front MemberHome type' })
    memberHome(@ActiveUser() user: UserActiveInterface): Promise<MemberHome> {
        return this.home.forMember(user);
    }
}
