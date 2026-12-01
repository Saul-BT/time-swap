import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { DEFAULT_MINIMUM_BALANCE_MINUTES } from '../ledger.constants';

/**
 * Projection of a member's ledger (ADR 0002). `balanceMinutes` always equals the
 * sum of the member's `TimeTransaction.amountMinutes`; it exists so a transfer
 * can lock one row instead of summing the history.
 */
@Entity()
export class TimeAccount {
    @PrimaryColumn()
    userId!: number;

    @OneToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user!: User;

    @Column({ type: 'int', default: 0 })
    balanceMinutes!: number;

    @Column({ type: 'int', default: DEFAULT_MINIMUM_BALANCE_MINUTES })
    minimumBalanceMinutes!: number;

    @UpdateDateColumn()
    updatedAt!: Date;
}
