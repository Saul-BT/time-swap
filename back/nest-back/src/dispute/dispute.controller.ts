import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { ActiveUser } from '../common/decorators/active-user.decorator';
import { Role } from '../common/enums/role.enum';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { DisputeOutput, DisputeService } from './dispute.service';
import { OpenDisputeDto } from './dto/open-dispute.dto';

@ApiBearerAuth()
@ApiTags('dispute - Disagreements about an exchange')
@Controller('dispute')
export class DisputeController {
    constructor(private readonly disputeService: DisputeService) {}

    @Post()
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'Open a dispute; the exchange stops settling until it is resolved' })
    open(@ActiveUser() user: UserActiveInterface, @Body() dto: OpenDisputeDto): Promise<DisputeOutput> {
        return this.disputeService.open(user.id, dto);
    }

    @Get(':id')
    @Auth(Role.USER, Role.ADMIN)
    findOne(@ActiveUser() user: UserActiveInterface, @Param('id', ParseIntPipe) id: number): Promise<DisputeOutput> {
        return this.disputeService.findOne(user.id, id);
    }
}
