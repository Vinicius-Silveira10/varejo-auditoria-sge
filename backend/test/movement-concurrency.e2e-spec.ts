import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma/prisma.service';
import { GlobalExceptionFilter } from '../src/infrastructure/http/filters/http-exception.filter';
import { RegisterMovementUseCase } from '../src/core/use-cases/movement/register-movement.use-case';
import { DomainException } from '../src/core/exceptions/domain.exception';

describe('Movement Concurrency (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let registerMovementUseCase: RegisterMovementUseCase;

  let operadorToken: string;
  let operadorId: number;
  let produtoId: number;
  const runId = Date.now();
  const testSku = `E2E-MOV-CONC-${runId}`;
  const createdLoteIds: number[] = [];
  const createdEnderecoIds: number[] = [];

  type HttpServerParam = Parameters<typeof request>[0];

  const postMovementHttp = async (
    payload: Record<string, unknown>,
  ): Promise<{ status: number; body: Record<string, unknown> }> => {
    const res = await request(app.getHttpServer() as HttpServerParam)
      .post('/movements')
      .set('Authorization', `Bearer ${operadorToken}`)
      .send(payload);
    return {
      status: res.status,
      body: res.body as Record<string, unknown>,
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
    registerMovementUseCase = app.get(RegisterMovementUseCase);

    const salt = await bcrypt.genSalt(10);
    const senha = await bcrypt.hash('SenhaE2E123', salt);

    const user = await prisma.usuario.create({
      data: {
        nome: 'Operador Movement Concurrency',
        email: `op-mov-conc-${runId}@test.com`,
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
        descricao: 'Produto Movement Concurrency E2E',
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

  it('(a) estouro concorrente de capacidade em ENTRADA (cap 100, ocupado 80, duas +15) -> [201, 400], ocupado 95, 1 incremento Lote, 1 Movimentacao', async () => {
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T003-A-${runId}`,
        zona: 'A',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 80,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T003-A-${runId}`,
        produtoId,
        quantidade: 100,
      },
    });
    createdLoteIds.push(lote.id);

    const [res1, res2] = await Promise.all([
      postMovementHttp({
        tipo: 'ENTRADA',
        loteId: lote.id,
        quantidade: 15,
        motivo: 'T-003 Entrada concorrente 1',
        enderecoDestinoId: endereco.id,
      }),
      postMovementHttp({
        tipo: 'ENTRADA',
        loteId: lote.id,
        quantidade: 15,
        motivo: 'T-003 Entrada concorrente 2',
        enderecoDestinoId: endereco.id,
      }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const enderecoFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(enderecoFinal?.ocupado).toBe(95);

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(115);

    const movs = await prisma.movimentacao.findMany({
      where: { loteId: lote.id },
    });
    expect(movs).toHaveLength(1);
  });

  it('(b) anti-lost-update em ENTRADAs válidas (cap 100, ocupado 50, +20 e +15) -> [201, 201], ocupado 85, Lote +35, 2 Movimentacao com cadeia hash íntegra', async () => {
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T003-B-${runId}`,
        zona: 'B',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 50,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T003-B-${runId}`,
        produtoId,
        quantidade: 100,
      },
    });
    createdLoteIds.push(lote.id);

    const [res1, res2] = await Promise.all([
      postMovementHttp({
        tipo: 'ENTRADA',
        loteId: lote.id,
        quantidade: 20,
        motivo: 'T-003 Entrada válida 1',
        enderecoDestinoId: endereco.id,
      }),
      postMovementHttp({
        tipo: 'ENTRADA',
        loteId: lote.id,
        quantidade: 15,
        motivo: 'T-003 Entrada válida 2',
        enderecoDestinoId: endereco.id,
      }),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);

    const enderecoFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(enderecoFinal?.ocupado).toBe(85);

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(135);

    const movs = await prisma.movimentacao.findMany({
      where: { loteId: lote.id },
      orderBy: { id: 'asc' },
    });
    expect(movs).toHaveLength(2);
    expect(movs[0].hash).toBeTruthy();
    expect(movs[1].hash).toBeTruthy();
    expect(movs[1].previousHash).toBe(movs[0].hash);
  });

  it('(c) corrida de SAIDAs (Lote 50, Endereco ocupado 10, duas SAIDAs de 7) -> [201, 400], ocupado 3, Lote 43', async () => {
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T003-C-${runId}`,
        zona: 'C',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 10,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T003-C-${runId}`,
        produtoId,
        quantidade: 50,
      },
    });
    createdLoteIds.push(lote.id);

    const [res1, res2] = await Promise.all([
      postMovementHttp({
        tipo: 'SAIDA',
        loteId: lote.id,
        quantidade: 7,
        motivo: 'T-003 Saída concorrente 1',
        enderecoOrigemId: endereco.id,
      }),
      postMovementHttp({
        tipo: 'SAIDA',
        loteId: lote.id,
        quantidade: 7,
        motivo: 'T-003 Saída concorrente 2',
        enderecoOrigemId: endereco.id,
      }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const enderecoFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(enderecoFinal?.ocupado).toBe(3);

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(43);
  });

  it('(d) corrida saldo negativo AJUSTE/INVENTARIO via RegisterMovementUseCase (Lote 10, dois -7) -> 1 sucesso + 1 DomainException RN-TRV-002, Lote 3, 1 Movimentacao', async () => {
    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T003-D-${runId}`,
        produtoId,
        quantidade: 10,
      },
    });
    createdLoteIds.push(lote.id);

    const results = await Promise.allSettled([
      registerMovementUseCase.execute({
        tipo: 'AJUSTE',
        loteId: lote.id,
        quantidade: -7,
        motivo: 'T-003 Ajuste concorrente 1',
        enderecoOrigemId: null,
        enderecoDestinoId: null,
        usuarioId: operadorId,
      }),
      registerMovementUseCase.execute({
        tipo: 'INVENTARIO',
        loteId: lote.id,
        quantidade: -7,
        motivo: 'T-003 Inventário concorrente 2',
        enderecoOrigemId: null,
        enderecoDestinoId: null,
        usuarioId: operadorId,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const reason: unknown = rejected[0].reason;
    expect(reason).toBeInstanceOf(DomainException);
    expect((reason as Error).message).toContain('RN-TRV-002');

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(3);

    const movs = await prisma.movimentacao.findMany({
      where: { loteId: lote.id },
    });
    expect(movs).toHaveLength(1);
  });

  it('(e) anti-deadlock cruzado (End 1 -> End 2 vs End 2 -> End 1) em Promise.all sem 40P01 preservando ocupação exata', async () => {
    const end1 = await prisma.endereco.create({
      data: {
        codigo: `E2E-T003-E1-${runId}`,
        zona: 'E',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 50,
      },
    });
    const end2 = await prisma.endereco.create({
      data: {
        codigo: `E2E-T003-E2-${runId}`,
        zona: 'E',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 50,
      },
    });
    createdEnderecoIds.push(end1.id, end2.id);

    const loteA = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T003-EA-${runId}`,
        produtoId,
        quantidade: 50,
      },
    });
    const loteB = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T003-EB-${runId}`,
        produtoId,
        quantidade: 50,
      },
    });
    createdLoteIds.push(loteA.id, loteB.id);

    const [res1, res2] = await Promise.all([
      postMovementHttp({
        tipo: 'ENTRADA',
        loteId: loteA.id,
        quantidade: 10,
        motivo: 'T-003 Cruzado End1 -> End2',
        enderecoOrigemId: end1.id,
        enderecoDestinoId: end2.id,
      }),
      postMovementHttp({
        tipo: 'ENTRADA',
        loteId: loteB.id,
        quantidade: 15,
        motivo: 'T-003 Cruzado End2 -> End1',
        enderecoOrigemId: end2.id,
        enderecoDestinoId: end1.id,
      }),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);

    const end1Final = await prisma.endereco.findUnique({
      where: { id: end1.id },
    });
    const end2Final = await prisma.endereco.findUnique({
      where: { id: end2.id },
    });

    // End1: 50 - 10 + 15 = 55 | End2: 50 + 10 - 15 = 45
    expect(end1Final?.ocupado).toBe(55);
    expect(end2Final?.ocupado).toBe(45);
  });
});
