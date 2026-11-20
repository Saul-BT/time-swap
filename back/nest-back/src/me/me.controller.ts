import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { ActiveUser } from '../common/decorators/active-user.decorator';
import { Role } from '../common/enums/role.enum';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { MemberIdentityDto } from '../user/member-identity';
import { UserService } from '../user/user.service';

@ApiBearerAuth()
@ApiTags('me - The authenticated member')
@Controller('me')
export class MeController {
    constructor(private readonly userService: UserService) {}

    @Get()
    @Auth(Role.USER, Role.ADMIN, Role.SUPER_ADMIN)
    @ApiOperation({ summary: 'Name, initials, masked email and verification of the member' })
    @ApiResponse({ status: 200, type: MemberIdentityDto })
    identity(@ActiveUser() user: UserActiveInterface): Promise<MemberIdentityDto> {
        return this.userService.getMemberIdentity(user.id);
    }
}
