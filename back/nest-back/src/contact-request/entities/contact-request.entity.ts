import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Listing } from '../../listing/entities/listing.entity';
import { User } from '../../user/entities/user.entity';
import { ContactRequestStatus } from '../enums/contact-request-status.enum';

/**
 * Permission to start a conversation (ADR 0003). `expiresAt` is the source of
 * truth: a `pending` row past it is already expired, whether or not the hourly
 * job has written `expired` yet.
 */
@Entity()
@Index(['sender', 'recipient'], { unique: true, where: `"status" = 'pending'` })
export class ContactRequest {
    @PrimaryGeneratedColumn()
    id!: number;

    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    sender!: User;

    @Index()
    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    recipient!: User;

    @ManyToOne(() => Listing, { nullable: false, onDelete: 'CASCADE' })
    listing!: Listing;

    @Column({ type: 'text', nullable: true })
    initialMessage!: string | null;

    @Column({ type: 'enum', enum: ContactRequestStatus, default: ContactRequestStatus.PENDING })
    status!: ContactRequestStatus;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;

    @Index()
    @Column({ type: 'timestamptz' })
    expiresAt!: Date;

    @Column({ type: 'timestamptz', nullable: true })
    resolvedAt!: Date | null;
}
