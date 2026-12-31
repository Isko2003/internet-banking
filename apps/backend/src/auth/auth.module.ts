import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { PasswordController } from './password.controller';
import { JwtStrategy } from './jwt.strategy';
import { RefreshTokenCleanupService } from './refresh-token-cleanup.service';
import { AccountsModule } from '../accounts/accounts.module';
import { OtpModule } from '../otp/otp.module'; // ⬅️ yeni

@Module({
  imports: [PassportModule, JwtModule.register({}), AccountsModule, OtpModule],
  controllers: [AuthController, PasswordController],
  providers: [AuthService, JwtStrategy, RefreshTokenCleanupService],
})
export class AuthModule {}
