import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { isUUID } from 'class-validator';
import { createHash } from 'node:crypto';
import { catchError, from, mergeMap, Observable, of, throwError } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';

type AuthenticatedRequest = Request & { user: { id: number } };

// A new one-time code must not turn a retry into a different request
const IGNORED_FIELDS = ['otpSessionId'];

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([name]) => !IGNORED_FIELDS.includes(name))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([name, item]) => `${JSON.stringify(name)}:${stableStringify(item)}`,
      );
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(private prisma: PrismaService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const key = request.header('idempotency-key');

    if (!key || !isUUID(key)) {
      throw new BadRequestException(
        'Idempotency-Key başlığı tələb olunur. Səhifəni yeniləyin.',
      );
    }

    const userId = request.user.id;
    const requestHash = createHash('sha256')
      .update(`${request.path}:${stableStringify(request.body)}`)
      .digest('hex');

    try {
      // The unique (userId, key) index lets only one of parallel requests pass
      await this.prisma.idempotencyKey.create({
        data: { userId, key, requestHash },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return of(await this.replay(userId, key, requestHash));
      }
      throw error;
    }

    const where = { userId_key: { userId, key } };

    return next.handle().pipe(
      // Our own HTTP errors are thrown before any money moves, so the key can
      // be reused. After an unexpected error the result is unknown: keep it.
      catchError((error: unknown) => {
        if (!(error instanceof HttpException)) {
          return throwError(() => error);
        }
        return from(this.prisma.idempotencyKey.delete({ where })).pipe(
          mergeMap(() => throwError(() => error)),
        );
      }),
      mergeMap(async (response: unknown) => {
        try {
          await this.prisma.idempotencyKey.update({
            where,
            data: {
              response: JSON.parse(
                JSON.stringify(response),
              ) as Prisma.InputJsonValue,
            },
          });
        } catch (error) {
          this.logger.error('Could not store the response', error);
        }
        return response;
      }),
    );
  }

  private async replay(userId: number, key: string, requestHash: string) {
    const stored = await this.prisma.idempotencyKey.findUnique({
      where: { userId_key: { userId, key } },
    });

    if (stored && stored.requestHash !== requestHash) {
      throw new UnprocessableEntityException(
        'Bu açar başqa bir sorğu üçün istifadə olunub',
      );
    }
    if (!stored || stored.response === null) {
      throw new ConflictException(
        'Əməliyyat hələ tamamlanmayıb. Tarixçəni yoxlayın.',
      );
    }
    return stored.response;
  }
}
