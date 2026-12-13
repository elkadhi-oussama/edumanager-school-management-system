import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@edumanager.tn' })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional({ description: '6-digit TOTP MFA code when enabled' })
  @IsOptional()
  @IsString()
  mfaCode?: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  token!: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  newPassword!: string;
}

export class VerifyMfaDto {
  @ApiProperty()
  @IsString()
  code!: string;
}

export class UpdatePreferencesDto {
  @ApiProperty({ enum: ['AR', 'FR'] })
  @IsIn(['AR', 'FR'])
  preferredLanguage!: 'AR' | 'FR';
}
