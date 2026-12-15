import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { UserActiveInterface } from 'src/common/interfaces/user-active.interface';
import { AuthGuard } from './auth.guard';

/**
 * AuthGuard variant for public routes whose content depends on who is asking
 * (visitor or signed-in member), such as the public profile (issue #22).
 * Unlike AuthGuard it never blocks the request: with a valid token it fills
 * request.user, and without one (or with an invalid one) it leaves
 * request.user undefined and lets the route decide what to show.
 */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
    constructor(private readonly jwtService: JwtService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context
            .switchToHttp()
            .getRequest<{ headers: { authorization?: string }; user?: UserActiveInterface }>();
        const token = AuthGuard.extractTokenFromHeader(request);

        if (!token) {
            return true;
        }

        try {
            const payload: UserActiveInterface = await this.jwtService.verifyAsync(token, {
                secret: process.env.JWT_SECRET,
            });
            request.user = payload;
        } catch {
            // Token present but invalid or expired: treated as a visitor,
            // the request is not blocked because of it
        }

        return true;
    }
}
