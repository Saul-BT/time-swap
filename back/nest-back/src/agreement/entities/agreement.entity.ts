import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Conversation } from '../../conversation/entities/conversation.entity';
import { Listing } from '../../listing/entities/listing.entity';
import { User } from '../../user/entities/user.entity';
import { AgreementStatus } from '../enums/agreement-status.enum';

// Only ONE open agreement per conversation. Cancelled ones do not count.
@Entity()
@Index(['conversation'], {
  unique: true,
  where: `"status" IN ('proposed', 'accepted', 'active', 'reschedulePending')`,
})
export class Agreement {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Conversation, { nullable: false, onDelete: 'CASCADE' })
  conversation!: Conversation;

  @ManyToOne(() => Listing, { nullable: false, onDelete: 'CASCADE' })
  listing!: Listing;

  // Who performs the service of the listing
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  provider!: User;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  receiver!: User;

  @Column({
    type: 'enum',
    enum: AgreementStatus,
    default: AgreementStatus.PROPOSED,
  })
  status!: AgreementStatus;

  @Column({ type: 'int', default: 1 })
  currentVersion!: number;

  // Agreed start. Set on activation, changed when a reschedule is accepted
  @Column({ type: 'timestamptz', nullable: true })
  scheduledStart?: Date | null;

  // New start waiting for an answer while status is RESCHEDULE_PENDING
  @Column({ type: 'timestamptz', nullable: true })
  pendingStart?: Date | null;

  // Id of the user who asked for the reschedule
  @Column({ type: 'int', nullable: true })
  rescheduleRequestedById?: number | null;

  @CreateDateColumn()
  createdAt!: Date;
}
