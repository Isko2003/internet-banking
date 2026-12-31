import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AccountsService } from './accounts.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { TopUpDto } from './dto/top-up.dto';
import { TopUpService } from './top-up.service';
import { IdempotencyInterceptor } from '../common/idempotency.interceptor';

@UseGuards(JwtAuthGuard)
@Controller('accounts')
export class AccountsController {
  constructor(
    private accountsService: AccountsService,
    private topUpService: TopUpService,
  ) {}

  @Get()
  findAll(@CurrentUser() user: { id: number }) {
    return this.accountsService.findAllForUser(user.id);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: { id: number },
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.accountsService.findOne(user.id, id);
  }

  @Post()
  create(@CurrentUser() user: { id: number }, @Body() dto: CreateAccountDto) {
    return this.accountsService.create(user.id, dto);
  }

  @Post(':id/top-up')
  @UseInterceptors(IdempotencyInterceptor)
  topUp(
    @CurrentUser() user: { id: number },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TopUpDto,
  ) {
    return this.topUpService.topUp(user.id, id, dto.amount);
  }
}
