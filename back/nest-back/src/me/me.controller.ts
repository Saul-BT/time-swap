import { Controller, Get, Post } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { ActiveUser } from '../common/decorators/active-user.decorator';
import { Role } from '../common/enums/role.enum';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { MemberIdentityDto } from '../user/member-identity';
import { REALTIME_AUDIENCE, type RealtimeTicketPayload, realtimeTicketSecret, TICKET_TTL_SECONDS } from '../realtime/realtime-ticket';
import { UserService } from '../user/user.service';

@ApiBearerAuth()
@ApiTags('me - The authenticated member')
@Controller('me')
export class MeController {
    constructor(
        private readonly userService: UserService,
        private readonly jwtService: JwtService,
    ) {}

    @Get()
    @Auth(Role.USER, Role.ADMIN, Role.SUPER_ADMIN)
    @ApiOperation({ summary: 'Name, initials, masked email and verification of the member' })
    @ApiResponse({ status: 200, type: MemberIdentityDto })
    identity(@ActiveUser() user: UserActiveInterface): Promise<MemberIdentityDto> {
        return this.userService.getMemberIdentity(user.id);
    }

    @Post('realtime-ticket')
    @Auth(Role.USER, Role.ADMIN, Role.SUPER_ADMIN)
    @ApiOperation({ summary: 'Short-lived ticket to open the notices socket without exposing the access token' })
    async realtimeTicket(
        @ActiveUser() user: UserActiveInterface & { exp?: number },
    ): Promise<{ ticket: string }> {
        const payload: RealtimeTicketPayload = {
            id: user.id,
            validated: user.validated,
            aud: REALTIME_AUDIENCE,
            sessionExp: user.exp,
        };
        const ticket = await this.jwtService.signAsync(payload, {
            secret: realtimeTicketSecret(),
            expiresIn: TICKET_TTL_SECONDS,
        });
        return { ticket };
    }
}
