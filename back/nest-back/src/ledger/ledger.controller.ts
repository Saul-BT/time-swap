import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { ActiveUser } from '../common/decorators/active-user.decorator';
import { Role } from '../common/enums/role.enum';
import type { UserActiveInterface } from '../common/interfaces/user-active.interface';
import { WalletOutputDto } from './dto-outputs/wallet.output.dto';
import { LedgerService } from './ledger.service';

@ApiBearerAuth()
@ApiTags('wallet - Time credits of the member')
@Controller('wallet')
export class LedgerController {
    constructor(private readonly ledgerService: LedgerService) {}

    @Get()
    @Auth(Role.USER, Role.ADMIN)
    @ApiOperation({ summary: 'Balance, margin and latest entries of the member' })
    @ApiResponse({ status: 200, type: WalletOutputDto })
    wallet(@ActiveUser() user: UserActiveInterface): Promise<WalletOutputDto> {
        return this.ledgerService.wallet(user.id);
    }
}
