import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { TimeTransactionType } from '../enums/time-transaction-type.enum';
import { TimeAccount } from './time-account.entity';

/** Immutable ledger entry. Errors are fixed with a compensating entry, never by editing one. */
@Entity()
@Unique(['account', 'idempotencyKey'])
export class TimeTransaction {
    @PrimaryGeneratedColumn()
    id!: number;

    @Index()
    @ManyToOne(() => TimeAccount, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'accountUserId' })
    account!: TimeAccount;

    @Column({ type: 'enum', enum: TimeTransactionType })
    type!: TimeTransactionType;

    /** Negative for debits. */
    @Column({ type: 'int' })
    amountMinutes!: number;

    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    counterparty!: User | null;

    @Column({ type: 'int', nullable: true })
    exchangeId!: number | null;

    @Column({ type: 'int' })
    balanceAfterMinutes!: number;

    @Column({ type: 'varchar', length: 200 })
    idempotencyKey!: string;

    @Column({ type: 'int', nullable: true })
    reversesTransactionId!: number | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;
}
