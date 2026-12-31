import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { TopUpService } from './top-up.service';

@Module({
  controllers: [AccountsController],
  providers: [AccountsService, TopUpService],
  exports: [AccountsService],
})
export class AccountsModule {}
