import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Conversation } from './conversation.entity';

@Entity()
export class Message {
    @PrimaryGeneratedColumn()
    id!: number;

    // Index so loading the messages of a conversation is fast
    @Index()
    @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    conversation!: Conversation;

    // Who wrote it (always taken from the token, never from what the client sends)
    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    sender!: User;

    @Column({ type: 'text' })
    content!: string;

    @CreateDateColumn()
    createdAt!: Date;
}