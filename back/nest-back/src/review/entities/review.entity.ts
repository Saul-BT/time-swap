import { Column, CreateDateColumn, Entity, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Exchange } from 'src/agreement/entities/exchange.entity';
import { User } from 'src/user/entities/user.entity';

/** ADR 0005: a review only exists for a completed exchange, one per participant. */
@Entity()
@Unique(['exchange', 'author'])
export class Review {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({
        type: 'decimal',
        precision: 2,
        scale: 1,
    })
    score!: number;

    @Column({ type:'varchar', nullable: true, length: 1000 })
    description?: string;

    @CreateDateColumn()
    createdAt!: Date;

    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    author!: User;

    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    reviewedUser!: User;

    @ManyToOne(() => Exchange, { nullable: false, onDelete: 'CASCADE' })
    exchange!: Exchange;
}
