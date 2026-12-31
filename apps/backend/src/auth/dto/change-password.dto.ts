import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

// bcrypt ignores everything after 72 bytes
export const PASSWORD_MAX_LENGTH = 72;

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @MaxLength(PASSWORD_MAX_LENGTH)
  newPassword: string;
}
