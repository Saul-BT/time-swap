import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Exchange } from '../../agreement/entities/exchange.entity';
import { User } from '../../user/entities/user.entity';
import { DisputeStatus } from '../enums/dispute-status.enum';

/** A disagreement about an exchange. While unresolved, the exchange is not settled (INT-06). */
@Entity()
@Index(['exchange'], { unique: true, where: `"status" IN ('open', 'awaitingInformation', 'underReview')` })
export class Dispute {
    @PrimaryGeneratedColumn()
    id!: number;

    @ManyToOne(() => Exchange, { nullable: false, onDelete: 'CASCADE' })
    exchange!: Exchange;

    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    openedBy!: User;

    @Column({ type: 'varchar', length: 100 })
    reason!: string;

    @Column({ type: 'text' })
    description!: string;

    @Column({ type: 'enum', enum: DisputeStatus, default: DisputeStatus.OPEN })
    status!: DisputeStatus;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;

    /** The other member has until then to give their side. */
    @Column({ type: 'timestamptz' })
    responseDueAt!: Date;

    @Column({ type: 'timestamptz', nullable: true })
    resolvedAt!: Date | null;
}
