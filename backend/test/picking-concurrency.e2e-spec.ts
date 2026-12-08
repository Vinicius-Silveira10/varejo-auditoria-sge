import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma/prisma.service';
import { GlobalExceptionFilter } from '../src/infrastructure/http/filters/http-exception.filter';

describe('Picking Concurrency (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let operadorToken: string;
  let operadorId: number;
  const runId = Date.now();
  const createdPedidoIds: number[] = [];
  const createdLoteIds: number[] = [];
  const createdEnderecoIds: number[] = [];
  const createdProdutoIds: number[] = [];

  type HttpServerParam = Parameters<typeof request>[0];

  const postHttp = async (
    url: string,
    payload?: Record<string, unknown>,
  ): Promise<{ status: number; body: { message?: string | string[] } }> => {
    const req = request(app.getHttpServer() as HttpServerParam)
      .post(url)
      .set('Authorization', `Bearer ${operadorToken}`);
    const res = payload ? await req.send(payload) : await req;
    return {
      status: res.status,
      body: res.body as { message?: string | string[] },
    };
  };

  const extractMessage = (body: { message?: string | string[] }): string =>
    Array.isArray(body.message) ? body.message.join(' ') : (body.message ?? '');

  const createIsolatedProduct = async (suffix: string) => {
    const prod = await prisma.produto.create({
      data: {
        sku: `E2E-PICK-CONC-${suffix}-${runId}`,
        descricao: `Produto Picking Concurrency ${suffix}`,
        categoria: 'Teste',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 10,
      },
    });
    createdProdutoIds.push(prod.id);
    return prod;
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
        nome: 'Operador Picking Concurrency',
        email: `op-pick-conc-${runId}@test.com`,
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
  });

  afterAll(async () => {
    if (createdPedidoIds.length > 0) {
      await prisma.itemPedido.deleteMany({
        where: { pedidoId: { in: createdPedidoIds } },
      });
      await prisma.pedidoExpedicao.deleteMany({
        where: { id: { in: createdPedidoIds } },
      });
    }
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
    if (createdProdutoIds.length > 0) {
      await prisma.produto.deleteMany({
        where: { id: { in: createdProdutoIds } },
      });
    }
    await prisma.usuario.deleteMany({ where: { id: operadorId } });
    await app.close();
  });

  it('(a) concorrência no mesmo pedido (RN-EXP-002): duplo pick simultâneo -> [201, 400], débito único em lote e endereço', async () => {
    const prod = await createIsolatedProduct('A');
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T006-A-${runId}`,
        zona: 'A',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 0,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T006-A-${runId}`,
        produtoId: prod.id,
        quantidade: 50,
      },
    });
    createdLoteIds.push(lote.id);

    const putawayRes = await postHttp('/addresses/putaway', {
      loteId: lote.id,
      enderecoDestinoId: endereco.id,
      quantidade: 50,
    });
    expect(putawayRes.status).toBe(201);

    const pedido = await prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: `PED-T006-A-${runId}`,
        status: 'PENDENTE',
        valorTotal: 200,
        itens: {
          create: [{ produtoId: prod.id, quantidadeSolicitada: 20 }],
        },
      },
      include: { itens: true },
    });
    createdPedidoIds.push(pedido.id);

    const [res1, res2] = await Promise.all([
      postHttp(`/orders/${pedido.id}/pick`),
      postHttp(`/orders/${pedido.id}/pick`),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const failed = res1.status === 400 ? res1 : res2;
    expect(extractMessage(failed.body)).toContain('RN-EXP-002');

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(30);

    const endFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(endFinal?.ocupado).toBe(30);

    const movsExp = await prisma.movimentacao.findMany({
      where: { loteId: lote.id, tipo: 'EXPEDICAO' },
    });
    expect(movsExp).toHaveLength(1);
  });

  it('(b) concorrência de 2 pedidos pelo mesmo lote/endereço: corrida excedendo saldo [201, 400] (RN-TRV-002/RN-ARM-001) e corrida válida [201, 201] sem lost update + ChainPointer íntegro', async () => {
    // Parte 1: corrida excedendo saldo (Lote 15, Endereço 15, dois pedidos de 10 -> [201, 400])
    const prod1 = await createIsolatedProduct('B1');
    const end1 = await prisma.endereco.create({
      data: {
        codigo: `E2E-T006-B1-${runId}`,
        zona: 'B',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 0,
      },
    });
    createdEnderecoIds.push(end1.id);

    const lote1 = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T006-B1-${runId}`,
        produtoId: prod1.id,
        quantidade: 15,
      },
    });
    createdLoteIds.push(lote1.id);

    expect(
      (
        await postHttp('/addresses/putaway', {
          loteId: lote1.id,
          enderecoDestinoId: end1.id,
          quantidade: 15,
        })
      ).status,
    ).toBe(201);

    const ped1 = await prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: `PED-T006-B1A-${runId}`,
        status: 'PENDENTE',
        valorTotal: 100,
        itens: { create: [{ produtoId: prod1.id, quantidadeSolicitada: 10 }] },
      },
    });
    const ped2 = await prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: `PED-T006-B1B-${runId}`,
        status: 'PENDENTE',
        valorTotal: 100,
        itens: { create: [{ produtoId: prod1.id, quantidadeSolicitada: 10 }] },
      },
    });
    createdPedidoIds.push(ped1.id, ped2.id);

    const [r1, r2] = await Promise.all([
      postHttp(`/orders/${ped1.id}/pick`),
      postHttp(`/orders/${ped2.id}/pick`),
    ]);
    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 400]);

    const lote1Final = await prisma.lote.findUnique({
      where: { id: lote1.id },
    });
    const end1Final = await prisma.endereco.findUnique({
      where: { id: end1.id },
    });
    expect(lote1Final?.quantidade).toBe(5);
    expect(end1Final?.ocupado).toBe(5);

    // Parte 2: corrida válida anti-lost-update + ChainPointer íntegro (Lote 50, End 50, pedidos de 15 e 20 -> [201, 201])
    const prod2 = await createIsolatedProduct('B2');
    const end2 = await prisma.endereco.create({
      data: {
        codigo: `E2E-T006-B2-${runId}`,
        zona: 'B',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 0,
      },
    });
    createdEnderecoIds.push(end2.id);

    const lote2 = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T006-B2-${runId}`,
        produtoId: prod2.id,
        quantidade: 50,
      },
    });
    createdLoteIds.push(lote2.id);

    expect(
      (
        await postHttp('/addresses/putaway', {
          loteId: lote2.id,
          enderecoDestinoId: end2.id,
          quantidade: 50,
        })
      ).status,
    ).toBe(201);

    const ped3 = await prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: `PED-T006-B2A-${runId}`,
        status: 'PENDENTE',
        valorTotal: 150,
        itens: { create: [{ produtoId: prod2.id, quantidadeSolicitada: 15 }] },
      },
    });
    const ped4 = await prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: `PED-T006-B2B-${runId}`,
        status: 'PENDENTE',
        valorTotal: 200,
        itens: { create: [{ produtoId: prod2.id, quantidadeSolicitada: 20 }] },
      },
    });
    createdPedidoIds.push(ped3.id, ped4.id);

    const [r3, r4] = await Promise.all([
      postHttp(`/orders/${ped3.id}/pick`),
      postHttp(`/orders/${ped4.id}/pick`),
    ]);
    expect(r3.status).toBe(201);
    expect(r4.status).toBe(201);

    const lote2Final = await prisma.lote.findUnique({
      where: { id: lote2.id },
    });
    const end2Final = await prisma.endereco.findUnique({
      where: { id: end2.id },
    });
    expect(lote2Final?.quantidade).toBe(15);
    expect(end2Final?.ocupado).toBe(15);

    const movsExp2 = await prisma.movimentacao.findMany({
      where: { loteId: lote2.id, tipo: 'EXPEDICAO' },
      orderBy: { id: 'asc' },
    });
    expect(movsExp2).toHaveLength(2);
    expect(movsExp2[0].hash).toBeTruthy();
    expect(movsExp2[1].hash).toBeTruthy();
    expect(movsExp2[1].previousHash).toBe(movsExp2[0].hash);

    const pointer = await prisma.chainPointer.findUnique({
      where: { tabela: 'Movimentacao' },
    });
    expect(pointer?.lastHash).toBe(movsExp2[1].hash);
  });

  it('(c) anti-deadlock ExecutePutaway vs PickOrder + agregação multi-lote em itemPedidoId sem 40P01', async () => {
    const prod = await createIsolatedProduct('C');
    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T006-C-${runId}`,
        zona: 'C',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 0,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const hoje = Date.now();
    const lote1 = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T006-C1-${runId}`,
        produtoId: prod.id,
        quantidade: 20,
        validade: new Date(hoje + 30 * 86400000),
      },
    });
    const lote2 = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T006-C2-${runId}`,
        produtoId: prod.id,
        quantidade: 50,
        validade: new Date(hoje + 90 * 86400000),
      },
    });
    createdLoteIds.push(lote1.id, lote2.id);

    // Armazenar 20 do lote1 e 30 do lote2 (20 do lote2 ficam pendentes em doca para o putaway concorrente)
    expect(
      (
        await postHttp('/addresses/putaway', {
          loteId: lote1.id,
          enderecoDestinoId: endereco.id,
          quantidade: 20,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await postHttp('/addresses/putaway', {
          loteId: lote2.id,
          enderecoDestinoId: endereco.id,
          quantidade: 30,
        })
      ).status,
    ).toBe(201);

    const pedido = await prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: `PED-T006-C-${runId}`,
        status: 'PENDENTE',
        valorTotal: 350,
        itens: {
          create: [{ produtoId: prod.id, quantidadeSolicitada: 35 }],
        },
      },
      include: { itens: true },
    });
    createdPedidoIds.push(pedido.id);

    // Corrida simultânea: Pick multi-lote (20 de lote1 + 15 de lote2) vs Putaway de 10 do lote2 no mesmo endereço
    const [resPick, resPutaway] = await Promise.all([
      postHttp(`/orders/${pedido.id}/pick`),
      postHttp('/addresses/putaway', {
        loteId: lote2.id,
        enderecoDestinoId: endereco.id,
        quantidade: 10,
      }),
    ]);

    expect(resPick.status).toBe(201);
    expect(resPutaway.status).toBe(201);

    const itemFinal = await prisma.itemPedido.findUnique({
      where: { id: pedido.itens[0].id },
    });
    expect(itemFinal?.quantidadeSeparada).toBe(35);

    const lote1Final = await prisma.lote.findUnique({
      where: { id: lote1.id },
    });
    const lote2Final = await prisma.lote.findUnique({
      where: { id: lote2.id },
    });
    const endFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });

    expect(lote1Final?.quantidade).toBe(0);
    expect(lote2Final?.quantidade).toBe(35);
    // Ocupação inicial 50 - 35 (pick) + 10 (putaway) = 25
    expect(endFinal?.ocupado).toBe(25);
  });
});
