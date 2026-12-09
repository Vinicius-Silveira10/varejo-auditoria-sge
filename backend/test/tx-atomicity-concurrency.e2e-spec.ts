import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma/prisma.service';
import { GlobalExceptionFilter } from '../src/infrastructure/http/filters/http-exception.filter';

describe('Transaction Atomicity & Concurrency T-010 (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let adminToken: string;
  let adminId: number;
  const runId = Date.now();
  const createdPedidoIds: number[] = [];
  const createdContagemIds: number[] = [];
  const createdLoteIds: number[] = [];
  const createdEnderecoIds: number[] = [];
  const createdProdutoIds: number[] = [];

  type HttpServerParam = Parameters<typeof request>[0];

  const reqHttp = (method: 'get' | 'post' | 'patch', url: string) =>
    request(app.getHttpServer() as HttpServerParam)
      [method](url)
      .set('Authorization', `Bearer ${adminToken}`);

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
        nome: 'Admin Tx Atomicity T010',
        email: `admin-tx-t010-${runId}@test.com`,
        senha,
        perfil: 'ADMIN',
      },
    });
    adminId = user.id;

    const loginRes = await request(app.getHttpServer() as HttpServerParam)
      .post('/auth/login')
      .send({ email: user.email, senhaBruta: 'SenhaE2E123' });
    const loginBody = loginRes.body as { accessToken: string };
    adminToken = loginBody.accessToken;
  });

  afterAll(async () => {
    try {
      if (createdPedidoIds.length > 0) {
        await prisma.itemPedido.deleteMany({
          where: { pedidoId: { in: createdPedidoIds } },
        });
        await prisma.pedidoExpedicao.deleteMany({
          where: { id: { in: createdPedidoIds } },
        });
      }
      if (createdLoteIds.length > 0) {
        await prisma.contagemInventario.deleteMany({
          where: { loteId: { in: createdLoteIds } },
        });
        await prisma.ajusteEstoque.deleteMany({
          where: { loteId: { in: createdLoteIds } },
        });
        await prisma.movimentacao.deleteMany({
          where: { loteId: { in: createdLoteIds } },
        });
        await prisma.lote.deleteMany({
          where: { id: { in: createdLoteIds } },
        });
      }
      if (createdContagemIds.length > 0) {
        await prisma.contagemInventario.deleteMany({
          where: { id: { in: createdContagemIds } },
        });
      }
      await prisma.chainPointer.deleteMany({
        where: { tabela: 'Movimentacao' },
      });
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
      await prisma.usuario.deleteMany({ where: { id: adminId } });
    } finally {
      await app.close();
    }
  });

  it('(a) gênese concorrente em ChainPointer(Movimentacao): 5 movimentações paralelas -> 5x201 e /audit/verify INTEGRO', async () => {
    await prisma.movimentacao.deleteMany({});
    await prisma.logCusto.deleteMany({});
    await prisma.chainPointer.deleteMany({});

    const prod = await prisma.produto.create({
      data: {
        sku: `E2E-T010-GEN-${runId}`,
        descricao: 'Produto Gênese Concorrente T010',
        categoria: 'Teste',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 10,
      },
    });
    createdProdutoIds.push(prod.id);

    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T010-GEN-${runId}`,
        zona: 'A',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 50,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const loteIds: number[] = [];
    for (let i = 1; i <= 5; i++) {
      const lote = await prisma.lote.create({
        data: {
          numeroLote: `LOTE-T010-GEN-${i}-${runId}`,
          produtoId: prod.id,
          quantidade: 50,
        },
      });
      createdLoteIds.push(lote.id);
      loteIds.push(lote.id);
    }

    const responses = await Promise.all(
      loteIds.map((loteId) =>
        reqHttp('post', '/movements').send({
          loteId,
          tipo: 'SAIDA',
          quantidade: 1,
          enderecoOrigemId: endereco.id,
        }),
      ),
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
    }

    const verifyRes = await reqHttp('get', '/audit/verify');
    expect(verifyRes.status).toBe(200);
    const verifyBody = verifyRes.body as { status: string };
    expect(verifyBody.status).toBe('INTEGRO');
  });

  it('(b) duplo POST /inventory/register concorrente -> [201, 409], 1 AjusteEstoque e lote/endereço desbloqueados', async () => {
    const prod = await prisma.produto.create({
      data: {
        sku: `E2E-T010-INV-${runId}`,
        descricao: 'Produto Inventário Concorrente T010',
        categoria: 'Teste',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 10,
      },
    });
    createdProdutoIds.push(prod.id);

    const endereco = await prisma.endereco.create({
      data: {
        codigo: `E2E-T010-INV-${runId}`,
        zona: 'B',
        tipoZona: 'SECO',
        capacidade: 200,
        ocupado: 0,
      },
    });
    createdEnderecoIds.push(endereco.id);

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOTE-T010-INV-${runId}`,
        produtoId: prod.id,
        quantidade: 100,
      },
    });
    createdLoteIds.push(lote.id);

    const putawayRes = await reqHttp('post', '/addresses/putaway').send({
      loteId: lote.id,
      enderecoDestinoId: endereco.id,
      quantidade: 100,
    });
    expect(putawayRes.status).toBe(201);

    const startRes = await reqHttp('post', '/inventory/start').send({
      loteId: lote.id,
    });
    expect(startRes.status).toBe(201);
    const startBody = startRes.body as { id: number };
    const contagemId = startBody.id;
    createdContagemIds.push(contagemId);

    const [res1, res2] = await Promise.all([
      reqHttp('post', '/inventory/register').send({
        contagemId,
        quantidadeFisica: 95,
        isRecontagem: true,
      }),
      reqHttp('post', '/inventory/register').send({
        contagemId,
        quantidadeFisica: 95,
        isRecontagem: true,
      }),
    ]);

    expect([res1.status, res2.status].sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);

    const ajustes = await prisma.ajusteEstoque.findMany({
      where: { loteId: lote.id },
    });
    expect(ajustes).toHaveLength(1);

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    const endFinal = await prisma.endereco.findUnique({
      where: { id: endereco.id },
    });
    expect(loteFinal?.emInventario).toBe(false);
    expect(endFinal?.bloqueado).toBe(false);
  });

  it('(c) duplo PATCH /orders/:id/verify e duplo PATCH /orders/:id/close concorrentes -> [200, 400]', async () => {
    const prod = await prisma.produto.create({
      data: {
        sku: `E2E-T010-ORD-${runId}`,
        descricao: 'Produto Order Concorrente T010',
        categoria: 'Teste',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 10,
      },
    });
    createdProdutoIds.push(prod.id);

    const pedido = await prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: `PED-T010-ORD-${runId}`,
        status: 'SEPARACAO',
        valorTotal: 100,
        itens: {
          create: [
            {
              produtoId: prod.id,
              quantidadeSolicitada: 10,
              quantidadeSeparada: 10,
            },
          ],
        },
      },
    });
    createdPedidoIds.push(pedido.id);

    const [ver1, ver2] = await Promise.all([
      reqHttp('patch', `/orders/${pedido.id}/verify`).send({
        conferente1Id: adminId,
      }),
      reqHttp('patch', `/orders/${pedido.id}/verify`).send({
        conferente1Id: adminId,
      }),
    ]);
    expect([ver1.status, ver2.status].sort((a, b) => a - b)).toEqual([
      200, 400,
    ]);

    const pedidoConferido = await prisma.pedidoExpedicao.findUnique({
      where: { id: pedido.id },
    });
    expect(pedidoConferido?.status).toBe('CONFERIDO');

    const [cls1, cls2] = await Promise.all([
      reqHttp('patch', `/orders/${pedido.id}/close`),
      reqHttp('patch', `/orders/${pedido.id}/close`),
    ]);
    expect([cls1.status, cls2.status].sort((a, b) => a - b)).toEqual([
      200, 400,
    ]);

    const pedidoFinal = await prisma.pedidoExpedicao.findUnique({
      where: { id: pedido.id },
    });
    expect(pedidoFinal?.status).toBe('EXPEDIDO');
  });
});
