import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { AgreementActionType } from '../enums/agreement-action-type.enum';
import { Agreement } from './agreement.entity';

@Entity()
export class AgreementAction {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Agreement, { nullable: false, onDelete: 'CASCADE' })
  agreement!: Agreement;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  actor!: User;

  @Column({ type: 'enum', enum: AgreementActionType })
  type!: AgreementActionType;

  // Extra data: version number, new date or cancellation reason
  @Column({ type: 'jsonb', nullable: true })
  detail?: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt!: Date;
}
