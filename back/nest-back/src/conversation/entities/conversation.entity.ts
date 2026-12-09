import {
    CreateDateColumn,
    Entity,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    Unique,
} from 'typeorm';
import { Listing } from '../../listing/entities/listing.entity';
import { User } from '../../user/entities/user.entity';
import { Message } from './message.entity';

// A user can only have ONE conversation per listing.
// Different users can each contact the same listing.
@Entity()
@Unique(['listing', 'requester'])
export class Conversation {
    @PrimaryGeneratedColumn()
    id!: number;

    // The listing being discussed
    @ManyToOne(() => Listing, { nullable: false, onDelete: 'CASCADE' })
    listing!: Listing;

    // The user who pressed "Contact"
    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    requester!: User;

    // The owner of the listing (its author)
    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    owner!: User;

    @OneToMany(() => Message, (message) => message.conversation)
    messages!: Message[];

    @CreateDateColumn()
    createdAt!: Date;
}