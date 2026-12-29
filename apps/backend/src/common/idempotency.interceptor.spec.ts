import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lastValueFrom, of, throwError } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { IdempotencyInterceptor } from './idempotency.interceptor';

type StoredKey = { requestHash: string; response: unknown };

describe('IdempotencyInterceptor', () => {
  const KEY = '3f2b8c1e-9d4a-4b7e-a1c2-5e6f7a8b9c0d';
  let rows: Map<string, StoredKey>;
  let interceptor: IdempotencyInterceptor;

  // In-memory stand-in for the table and its unique (userId, key) index
  type Where = { where: { userId_key: { userId: number; key: string } } };
  const id = ({ where }: Where) =>
    `${where.userId_key.userId}:${where.userId_key.key}`;

  beforeEach(() => {
    rows = new Map();
    const prisma = {
      idempotencyKey: {
        create: ({
          data,
        }: {
          data: { userId: number; key: string; requestHash: string };
        }) => {
          const rowId = `${data.userId}:${data.key}`;
          if (rows.has(rowId)) {
            return Promise.reject(
              new Prisma.PrismaClientKnownRequestError('duplicate', {
                code: 'P2002',
                clientVersion: 'test',
              }),
            );
          }
          rows.set(rowId, {
            requestHash: data.requestHash,
            response: null,
          });
          return Promise.resolve();
        },
        findUnique: (args: Where) => Promise.resolve(rows.get(id(args))),
        update: (args: Where & { data: { response: unknown } }) => {
          rows.get(id(args))!.response = args.data.response;
          return Promise.resolve();
        },
        delete: (args: Where) => Promise.resolve(rows.delete(id(args))),
      },
    };
    interceptor = new IdempotencyInterceptor(
      prisma as unknown as PrismaService,
    );
  });

  const run = async (
    handler: CallHandler,
    body: object = { amount: 10 },
    key: string | undefined = KEY,
  ) => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          header: () => key,
          user: { id: 1 },
          path: '/transfers',
          body,
        }),
      }),
    } as unknown as ExecutionContext;

    return lastValueFrom(await interceptor.intercept(context, handler));
  };

  const succeed = () => ({ handle: jest.fn(() => of({ id: 7 })) });

  it('runs the operation once and replays the response', async () => {
    const handler = succeed();

    await expect(
      run(handler, { amount: 10, otpSessionId: 'a' }),
    ).resolves.toEqual({ id: 7 });
    await expect(
      run(handler, { otpSessionId: 'b', amount: 10 }),
    ).resolves.toEqual({ id: 7 });

    expect(handler.handle).toHaveBeenCalledTimes(1);
  });

  it('rejects the same key with a different request', async () => {
    await run(succeed());

    await expect(run(succeed(), { amount: 11 })).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('releases the key after a business rejection', async () => {
    const rejected = {
      handle: () => throwError(() => new BadRequestException('no funds')),
    };

    await expect(run(rejected)).rejects.toThrow(BadRequestException);
    await expect(run(succeed())).resolves.toEqual({ id: 7 });
  });

  it('keeps the key when the result is unknown', async () => {
    const crashed = {
      handle: () => throwError(() => new Error('connection lost')),
    };
    const retry = succeed();

    await expect(run(crashed)).rejects.toThrow('connection lost');
    await expect(run(retry)).rejects.toThrow(ConflictException);

    expect(retry.handle).not.toHaveBeenCalled();
  });

  it('requires a valid key', async () => {
    await expect(run(succeed(), {}, 'not-a-uuid')).rejects.toThrow(
      BadRequestException,
    );
  });
});
