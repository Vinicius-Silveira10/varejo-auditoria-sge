import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma/prisma.service';
import { GlobalExceptionFilter } from '../src/infrastructure/http/filters/http-exception.filter';

interface AuditVerifyResponse {
  status: string;
  resultados: Array<{
    tabela: string;
    totalRegistros: number;
    integridadeOk: boolean;
    falhas: unknown[];
  }>;
}

interface OrdersListResponse {
  data: Array<{ id: number; codigoPedido: string; status: string }>;
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

describe('Audit Streaming, Cursor Verify & Pagination Cap T-012 (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let adminId: number;
  let adminEmail: string;
  let produtoId: number;
  let loteId: number;
  let enderecoId: number;
  const runId = Date.now();
  const orderPrefix = `PED-T012-${runId}-`;

  type HttpServerParam = Parameters<typeof request>[0];

  const reqHttp = (method: 'get' | 'post', url: string) =>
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
    const senha = await bcrypt.hash('SenhaT012E2E', salt);
    adminEmail = `admin-t012-${runId}@test.com`;

    const user = await prisma.usuario.create({
      data: {
        nome: 'Admin T012 Streaming',
        email: adminEmail,
        senha,
        perfil: 'ADMIN',
      },
    });
    adminId = user.id;

    const loginRes = await request(app.getHttpServer() as HttpServerParam)
      .post('/auth/login')
      .send({ email: adminEmail, senhaBruta: 'SenhaT012E2E' });
    const loginBody = loginRes.body as { accessToken: string };
    adminToken = loginBody.accessToken;

    const produto = await prisma.produto.create({
      data: {
        sku: `SKU-T012-${runId}`,
        descricao: 'Produto Streaming T012',
        categoria: 'Secos',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 15,
      },
    });
    produtoId = produto.id;

    const endereco = await prisma.endereco.create({
      data: {
        codigo: `END-T012-${runId}`,
        zona: 'Z-T012',
        tipoZona: 'SECO',
        capacidade: 500,
        ocupado: 0,
      },
    });
    enderecoId = endereco.id;

    const lote = await prisma.lote.create({
      data: {
        numeroLote: `LOT-T012-${runId}`,
        produtoId,
        quantidade: 50,
        ativo: true,
      },
    });
    loteId = lote.id;

    // Gera movimentacao real via API para popular cadeia de hashes
    const movRes = await reqHttp('post', '/movements').send({
      tipo: 'ENTRADA',
      loteId,
      enderecoDestinoId: enderecoId,
      quantidade: 10,
      motivo: 'Seed T-012 streaming',
    });
    expect(movRes.status).toBe(201);

    // Popula 105 pedidos PENDENTE para validar teto <= 100 em GET /orders?limit=9999
    await prisma.pedidoExpedicao.createMany({
      data: Array.from({ length: 105 }, (_, idx) => ({
        codigoPedido: `${orderPrefix}${idx + 1}`,
        status: 'PENDENTE',
        valorTotal: 10,
      })),
    });
  });

  afterAll(async () => {
    await prisma.pedidoExpedicao.deleteMany({
      where: { codigoPedido: { startsWith: orderPrefix } },
    });
    await prisma.movimentacao.deleteMany({ where: { loteId } });
    await prisma.lote.deleteMany({ where: { id: loteId } });
    await prisma.endereco.deleteMany({ where: { id: enderecoId } });
    await prisma.logCusto.deleteMany({ where: { produtoId } });
    await prisma.produto.deleteMany({ where: { id: produtoId } });
    await prisma.usuario.deleteMany({ where: { id: adminId } });
    await app.close();
  });

  it('GET /audit/export deve retornar 200 text/csv em streaming com hash LGPD valido', async () => {
    const res = await reqHttp('get', '/audit/export');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain(
      'TipoLog,Data,TargetId,Quantidade,CustoMedio,UsuarioAnonimizado,Hash,HashAnterior',
    );
    expect(res.text).toContain(`Lote ${loteId}`);
    expect(res.text).not.toContain(adminEmail);

    const expectedLgpdHash = crypto
      .createHash('sha256')
      .update(`USER_ID_${adminId}SGE_SALT_LGPD_2026`)
      .digest('hex')
      .substring(0, 16);
    expect(expectedLgpdHash).toMatch(/^[0-9a-f]{16}$/);
    expect(res.text).toContain(expectedLgpdHash);
  });

  it('GET /audit/verify deve retornar 200 INTEGRO percorrendo cadeia via cursor', async () => {
    const res = await reqHttp('get', '/audit/verify');

    expect(res.status).toBe(200);
    const body = res.body as AuditVerifyResponse;
    expect(body.status).toBe('INTEGRO');

    const movResult = body.resultados.find((r) => r.tabela === 'Movimentacao');
    expect(movResult).toBeDefined();
    expect(movResult?.integridadeOk).toBe(true);
    expect(movResult?.totalRegistros).toBeGreaterThanOrEqual(1);
    expect(movResult?.falhas).toHaveLength(0);
  });

  it('GET /orders?limit=9999 deve limitar o retorno a no maximo 100 registros', async () => {
    const res = await reqHttp('get', '/orders?status=PENDENTE&limit=9999');

    expect(res.status).toBe(200);
    const body = res.body as OrdersListResponse;
    expect(body.meta.total).toBeGreaterThanOrEqual(105);
    expect(body.data.length).toBeLessThanOrEqual(100);
    expect(body.data.length).toBe(100);
  });
});
