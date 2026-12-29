import { Module } from '@nestjs/common';
import { TransfersController } from './transfers.controller';
import { TransfersService } from './transfers.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';

@Module({
  imports: [NotificationsModule, ExchangeRatesModule],
  controllers: [TransfersController],
  providers: [TransfersService],
})
export class TransfersModule {}
