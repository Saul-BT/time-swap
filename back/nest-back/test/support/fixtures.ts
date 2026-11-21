import { DataSource } from 'typeorm';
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
