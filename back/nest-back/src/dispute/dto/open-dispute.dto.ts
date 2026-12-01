import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class OpenDisputeDto {
    @IsInt()
    @Min(1)
    exchangeId!: number;

    @Transform(trim)
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    reason!: string;

    @Transform(trim)
    @IsString()
    @IsNotEmpty()
    @MaxLength(2000)
    description!: string;
}
