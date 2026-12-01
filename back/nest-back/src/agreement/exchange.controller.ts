import { Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { ActiveUser } from '../common/decorators/active-user.decorator';
import { Role } from '../common/enums/role.enum';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { ObligationOutputDto } from './dto-outputs/obligation.output.dto';
import { ExchangeService } from './exchange.service';

@ApiBearerAuth()
@ApiTags('exchange - Doing, confirming and settling what was agreed')
@Controller('exchange/obligation')
export class ExchangeController {
    constructor(private readonly exchangeService: ExchangeService) {}

    @Post(':id/done')
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'The performer marks the obligation as done' })
    @ApiResponse({ status: 201, type: ObligationOutputDto })
    markDone(@Param('id', ParseIntPipe) id: number, @ActiveUser() user: UserActiveInterface): Promise<ObligationOutputDto> {
        return this.exchangeService.markDone(id, user.id);
    }

    @Post(':id/confirm')
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'The recipient confirms; the last confirmation settles the exchange' })
    @ApiResponse({ status: 201, type: ObligationOutputDto })
    @ApiResponse({ status: 409, description: 'INSUFFICIENT_MARGIN when the recipient would cross -3 h.' })
    confirm(@Param('id', ParseIntPipe) id: number, @ActiveUser() user: UserActiveInterface): Promise<ObligationOutputDto> {
        return this.exchangeService.confirm(id, user.id);
    }

    @Post(':id/reject')
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'The recipient says it does not match; no credits move' })
    @ApiResponse({ status: 201, type: ObligationOutputDto })
    reject(@Param('id', ParseIntPipe) id: number, @ActiveUser() user: UserActiveInterface): Promise<ObligationOutputDto> {
        return this.exchangeService.reject(id, user.id);
    }
}
