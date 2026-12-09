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

// Only ONE open agreement (proposed, accepted or active) per conversation.
// Cancelled ones do not count, so a new one can be proposed.
@Entity()
@Index(['conversation'], {
    unique: true,
    where: `"status" IN ('proposed', 'accepted', 'active')`,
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

    // Who receives it
    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    receiver!: User;

    @Column({ type: 'enum', enum: AgreementStatus, default: AgreementStatus.PROPOSED })
    status!: AgreementStatus;

    // Number of the current version (1, 2, 3...)
    @Column({ type: 'int', default: 1 })
    currentVersion!: number;

    @CreateDateColumn()
    createdAt!: Date;
}