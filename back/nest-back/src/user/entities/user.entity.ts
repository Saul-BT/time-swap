import {
    Column,
    CreateDateColumn,
    DeleteDateColumn,
    Entity,
    ManyToMany,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { UserCompany } from '../../company/entities/user-company.entity';
import { Language } from '../enums/language.enum';
import { TemporalOtp } from './temporal-2fa.entity';
import { LoginLog } from 'src/auth/entities/user-login-log.entity';
import { CategoryRequest } from 'src/category/entities/category-request.entity';
import { Listing } from 'src/listing/entities/listing.entity';
import { Category } from 'src/category/entities/category.entity';
import { Review } from 'src/listing/entities/review.entity';

@Entity()
export class User {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ unique: true })
    mail!: string;

    @Column({ type: 'text', nullable: false })
    nickname!: string;

    @Column({ type: 'text', nullable: true })
    name!: string | null;

    @Column({ type: 'text', nullable: true, select: false })
    password!: string | null;

    @Column({ type: 'enum', nullable: false, default: Role.USER, enum: Role })
    role!: Role;

    @Column({
        type: 'enum',
        nullable: false,
        default: Language.EN,
        enum: Language,
    })
    language!: Language;

    @Column({
        type: 'bigint',
        default: 0,
        nullable: false,
    })
    points!: number;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;

    @DeleteDateColumn()
    deletedAt!: Date | null;

    //@Column({ type: 'varchar', nullable: true, length: 255 })
    //avatarFileName?: string;

    /**
     * Este valor se usa para saber si el usuario tiene activo un segundo
     * factor de autenticación o no
     */
    @Column({ type: 'boolean', default: false })
    twoFactorCode!: boolean;

    /** The member confirmed they own `mail`. Same column as PR #35. */
    @Column({ type: 'boolean', default: false })
    verified!: boolean;

    /**
     * Relación con la columna que almacena los OneTimePassword que se gestionan
     * junto a los 2FA
     */
    @OneToMany(() => TemporalOtp, (otp) => otp.user, { cascade: ['insert', 'update', 'remove'] })
    otps!: TemporalOtp[];

    @OneToMany(() => UserCompany, (userCompany) => userCompany.user, { cascade: ['insert', 'update', 'remove'] })
    userCompanies!: UserCompany[];
    
    @Column({ type: 'varchar', nullable: true, default: null })
    theme!: string | null;

    @Column({ type: 'varchar', nullable: true, default: null })
    postalCode!: string | null;

    @Column({ type: 'timestamp', nullable: true })
    lastLogIn!: Date;

    @OneToMany(() => LoginLog, (log) => log.user)
    logins!: LoginLog[];

    @ManyToMany(() => Category, (category) => category.teachers, { cascade: ['insert', 'update'] })
    skills!: Category[];

    @ManyToMany(() => Category, (category) => category.students, { cascade: ['insert', 'update'] })
    interests!: Category[];

    @ManyToMany(() => CategoryRequest, requests => requests.voters, {
        cascade: ['insert', 'update', 'remove']
    })
    requests!: CategoryRequest[];

    @OneToMany(() => Listing, (listing) => listing.author, {
        cascade: ['insert', 'update']
    })
    listingsBy!: Listing[];

    @OneToMany(() => Listing, (listing) => listing.author, {
        cascade: ['insert', 'update']
    })
    listingsFor!: Listing[];

    @OneToMany(() => Review, (review) => review.author, { cascade: ['insert', 'update', 'remove']})
    reviewsBy!: [];

    @OneToMany(() => Review, (review) => review.reviewedUser, { cascade: ['insert', 'update', 'remove']})
    reviewsFor!: [];
}

export { Role };
