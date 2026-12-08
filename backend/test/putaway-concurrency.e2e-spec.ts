import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma/prisma.service';
import { GlobalExceptionFilter } from '../src/infrastructure/http/filters/http-exception.filter';

describe('Putaway Concurrency (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let operadorToken: string;
  let operadorId: number;
  let produtoId: number;
  const runId = Date.now();
  const testSku = `E2E-PUTAWAY-CONC-${runId}`;
  const createdLoteIds: number[] = [];
  const createdEnderecoIds: number[] = [];

  type HttpServerParam = Parameters<typeof request>[0];

  const postPutawayHttp = async (payload: {
    loteId: number;
    enderecoDestinoId: number;
    quantidade: number;
  }): Promise<{ status: number; body: { message?: string | string[] } }> => {
    const res = await request(app.getHttpServer() as HttpServerParam)
      .post('/addresses/putaway')
      .set('Authorization', `Bearer ${operadorToken}`)
      .send(payload);
    return {
      status: res.status,
      body: res.body as { message?: string | string[] },
    };
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);

    const salt = await bcrypt.genSalt(10);
    const senha = await bcrypt.hash('SenhaE2E123', salt);

    const user = await prisma.usuario.create({
      data: {
        nome: 'Operador Putaway Concurrency',
        email: `op-putaway-conc-${runId}@test.com`,
        senha,
        perfil: 'OPERADOR',
      },
    });
    operadorId = user.id;

    const loginRes = await request(app.getHttpServer() as HttpServerParam)
      .post('/auth/login')
      .send({ email: user.email, senhaBruta: 'SenhaE2E123' });
    const loginBody = loginRes.body as { accessToken: string };
    operadorToken = loginBody.accessToken;

    const produto = await prisma.produto.create({
      data: {
        sku: testSku,
        descricao: 'Produto Putaway Concurrency E2E',
        categoria: 'Teste',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 10,
      },
    });
    produtoId = produto.id;
  });

  afterAll(async () => {
    if (createdLoteIds.length > 0) {
      await prisma.movimentacao.deleteMany({
        where: { loteId: { in: createdLoteIds } },
      });
      await prisma.lote.deleteMany({
        where: { id: { in: createdLoteIds } },
      });
    }
    await prisma.chainPointer.deleteMany({ where: { tabela: 'Movimentacao' } });
    if (createdEnderecoIds.length > 0) {
      await prisma.endereco.deleteMany({
        where: { id: { in: createdEnderecoIds } },
      });
    }
    await prisma.produto.deleteMany({ where: { id: produtoId } });
    await prisma.usuario.deleteMany({ where: { id: operadorId } });
    await app.close();
  });

  it('(a) 2 putaways concorrentes estourando capacidade do mesmo endereço (cap 100, ocupado 70, +20 e +20) -> [201, 400], ocupado 90 exato e 1 ARMAZENAGEM', async () => {
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T005-A-${runId}`,
        zona: 'A',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 70,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T005-A-${runId}`,
        produtoId,
        quantidade: 100,
      },
    });
    createdLoteIds.push(lote.id);

    const [res1, res2] = await Promise.all([
      postPutawayHttp({
        loteId: lote.id,
        enderecoDestinoId: endereco.id,
        quantidade: 20,
      }),
      postPutawayHttp({
        loteId: lote.id,
        enderecoDestinoId: endereco.id,
        quantidade: 20,
      }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const failed = res1.status === 400 ? res1 : res2;
    const failedMsg = Array.isArray(failed.body.message)
      ? failed.body.message.join(' ')
      : (failed.body.message ?? '');
    expect(failedMsg).toContain('RN-ARM-001');

    const enderecoFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(enderecoFinal?.ocupado).toBe(90);

    const movs = await prisma.movimentacao.findMany({
      where: { loteId: lote.id, tipo: 'ARMAZENAGEM' },
    });
    expect(movs).toHaveLength(1);
  });

  it('(b) 2 putaways concorrentes do mesmo lote excedendo pendência ADR-001 (lote 50, +30 e +30 em endereço amplo) -> [201, 400], ocupado 30 e 1 ARMAZENAGEM', async () => {
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T005-B-${runId}`,
        zona: 'B',
        tipoZona: 'SECO',
        capacidade: 200,
        ocupado: 0,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T005-B-${runId}`,
        produtoId,
        quantidade: 50,
      },
    });
    createdLoteIds.push(lote.id);

    const [res1, res2] = await Promise.all([
      postPutawayHttp({
        loteId: lote.id,
        enderecoDestinoId: endereco.id,
        quantidade: 30,
      }),
      postPutawayHttp({
        loteId: lote.id,
        enderecoDestinoId: endereco.id,
        quantidade: 30,
      }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const failed = res1.status === 400 ? res1 : res2;
    const failedMsg = Array.isArray(failed.body.message)
      ? failed.body.message.join(' ')
      : (failed.body.message ?? '');
    expect(failedMsg).toContain('excede o saldo pendente de armazenagem');

    const enderecoFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(enderecoFinal?.ocupado).toBe(30);

    const movs = await prisma.movimentacao.findMany({
      where: { loteId: lote.id, tipo: 'ARMAZENAGEM' },
    });
    expect(movs).toHaveLength(1);
  });

  it('(c) 2 putaways válidos concorrentes no mesmo endereço (cap 100, ocupado 20, loteA +25 e loteB +35) -> [201, 201] sem lost update (ocupado 80) e ChainPointer íntegro', async () => {
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T005-C-${runId}`,
        zona: 'C',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 20,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const loteA = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T005-CA-${runId}`,
        produtoId,
        quantidade: 60,
      },
    });
    const loteB = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T005-CB-${runId}`,
        produtoId,
        quantidade: 60,
      },
    });
    createdLoteIds.push(loteA.id, loteB.id);

    const [res1, res2] = await Promise.all([
      postPutawayHttp({
        loteId: loteA.id,
        enderecoDestinoId: endereco.id,
        quantidade: 25,
      }),
      postPutawayHttp({
        loteId: loteB.id,
        enderecoDestinoId: endereco.id,
        quantidade: 35,
      }),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);

    const enderecoFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(enderecoFinal?.ocupado).toBe(80);

    const movs = await prisma.movimentacao.findMany({
      where: { enderecoDestinoId: endereco.id, tipo: 'ARMAZENAGEM' },
      orderBy: { id: 'asc' },
    });
    expect(movs).toHaveLength(2);
    expect(movs[0].hash).toBeTruthy();
    expect(movs[1].hash).toBeTruthy();
    expect(movs[1].previousHash).toBe(movs[0].hash);

    const pointer = await prisma.chainPointer.findUnique({
      where: { tabela: 'Movimentacao' },
    });
    expect(pointer?.lastHash).toBe(movs[1].hash);
  });
});
