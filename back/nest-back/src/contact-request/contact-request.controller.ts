import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { ActiveUser } from '../common/decorators/active-user.decorator';
import { Role } from '../common/enums/role.enum';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { ContactRequestService } from './contact-request.service';
import { ContactRequestOutputDto } from './dto-outputs/contact-request.output.dto';
import { SendContactRequestDto } from './dto/send-contact-request.dto';

@ApiBearerAuth()
@ApiTags('contact-request - Permission to start a conversation')
@Controller('contact-request')
export class ContactRequestController {
    constructor(private readonly contactRequestService: ContactRequestService) {}

    @Post()
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'Ask the author of a listing for permission to talk' })
    @ApiResponse({ status: 201, type: ContactRequestOutputDto })
    @ApiResponse({ status: 403, description: 'CONTACT_UNAVAILABLE: generic, never says why.' })
    @ApiResponse({ status: 409, description: 'ALREADY_PENDING or INCOMING_PENDING.' })
    @ApiResponse({ status: 429, description: 'DAILY_LIMIT or PENDING_LIMIT, with retryAt.' })
    send(@ActiveUser() user: UserActiveInterface, @Body() dto: SendContactRequestDto): Promise<ContactRequestOutputDto> {
        return this.contactRequestService.send(user.id, dto);
    }

    @Get('received')
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'Pending requests waiting for my answer' })
    @ApiResponse({ status: 200, type: [ContactRequestOutputDto] })
    received(@ActiveUser() user: UserActiveInterface): Promise<ContactRequestOutputDto[]> {
        return this.contactRequestService.received(user.id);
    }

    @Get('sent')
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'Requests I sent: pending and resolved in the last 30 days' })
    @ApiResponse({ status: 200, type: [ContactRequestOutputDto] })
    sent(@ActiveUser() user: UserActiveInterface): Promise<ContactRequestOutputDto[]> {
        return this.contactRequestService.sent(user.id);
    }

    @Post(':id/accept')
    @Auth(Role.USER, Role.ADMIN)
    @ApiResponse({ status: 200, type: ContactRequestOutputDto })
    @ApiResponse({ status: 409, description: 'NOT_PENDING or EXPIRED.' })
    accept(@ActiveUser() user: UserActiveInterface, @Param('id', ParseIntPipe) id: number): Promise<ContactRequestOutputDto> {
        return this.contactRequestService.accept(user.id, id);
    }

    @Post(':id/reject')
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'Reject without giving a reason' })
    @ApiResponse({ status: 200, type: ContactRequestOutputDto })
    reject(@ActiveUser() user: UserActiveInterface, @Param('id', ParseIntPipe) id: number): Promise<ContactRequestOutputDto> {
        return this.contactRequestService.reject(user.id, id);
    }

    @Post(':id/withdraw')
    @Auth(Role.USER, Role.ADMIN)
    @ApiResponse({ status: 200, type: ContactRequestOutputDto })
    withdraw(@ActiveUser() user: UserActiveInterface, @Param('id', ParseIntPipe) id: number): Promise<ContactRequestOutputDto> {
        return this.contactRequestService.withdraw(user.id, id);
    }
}
