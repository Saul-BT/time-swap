import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class SendContactRequestDto {
    @IsInt()
    @Min(1)
    listingId!: number;

    @IsOptional()
    @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value))
    @IsString()
    @MaxLength(500)
    message?: string;
}
