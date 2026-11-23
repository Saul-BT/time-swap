import { DataSource } from 'typeorm';
import { Category } from '../../src/category/entities/category.entity';
import { Listing } from '../../src/listing/entities/listing.entity';
import { ListingKind } from '../../src/listing/enums/listing-kind.enum';
import { ListingMode } from '../../src/listing/enums/listing-mode.enum';
import { ListingStatus } from '../../src/listing/enums/listing-status.enum';
import { User } from '../../src/user/entities/user.entity';

let sequence = 0;

export async function createUser(dataSource: DataSource, name: string, extra: Partial<User> = {}): Promise<User> {
    sequence += 1;
    return dataSource.getRepository(User).save(
        dataSource.getRepository(User).create({
            mail: `${name.toLowerCase()}-${sequence}@test.es`,
            nickname: name.toLowerCase(),
            name,
            verified: true,
            ...extra,
        }),
    );
}

export async function createListing(
    dataSource: DataSource,
    author: User,
    extra: Partial<Listing> = {},
): Promise<Listing> {
    sequence += 1;
    const category = await dataSource
        .getRepository(Category)
        .save({ name: `category ${sequence}`, description: 'test category' });
    return dataSource.getRepository(Listing).save(
        dataSource.getRepository(Listing).create({
            title: `Listing ${sequence}`,
            description: 'A listing for tests',
            kind: ListingKind.OFFER,
            mode: ListingMode.REMOTE,
            duration: '1 h',
            status: ListingStatus.ACTIVE,
            expiresAt: new Date(Date.now() + 60 * 86_400_000),
            category,
            author,
            ...extra,
        }),
    );
}
