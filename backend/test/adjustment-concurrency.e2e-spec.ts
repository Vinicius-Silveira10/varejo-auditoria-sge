import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
const request = require('supertest');
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma/prisma.service';
import { GlobalExceptionFilter } from '../src/infrastructure/http/filters/http-exception.filter';
import * as bcrypt from 'bcrypt';

describe('Adjustment Concurrency (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  
  let gestorToken1: string;
  let gestorToken2: string;
  let adminApproverToken1: string;
  let adminApproverToken2: string;
  let adminId: number; 
  let gestorId1: number;
  let gestorId2: number;
  let adminApproverId1: number;
  let adminApproverId2: number;
  let produtoId: number;
  let testSku = `E2E-CONCURRENCY-${Date.now()}`;
  let testBatch = `E2E-BATCH-CONC-${Date.now()}`;
  let loteId: number;
  const extraLoteIds: number[] = [];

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
    
    const userAdmin = await prisma.usuario.create({
      data: {
        nome: 'Admin Solicitante',
        email: `admin-req-${Date.now()}@test.com`,
        senha,
        perfil: 'ADMIN',
      },
    });
    adminId = userAdmin.id;
    
    const userGestor1 = await prisma.usuario.create({
      data: {
        nome: 'Gestor 1',
        email: `gestor1-conc-${Date.now()}@test.com`,
        senha,
        perfil: 'GESTOR',
      },
    });
    gestorId1 = userGestor1.id;

    const userGestor2 = await prisma.usuario.create({
      data: {
        nome: 'Gestor 2',
        email: `gestor2-conc-${Date.now()}@test.com`,
        senha,
        perfil: 'GESTOR',
      },
    });
    gestorId2 = userGestor2.id;

    const loginGestor1 = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: userGestor1.email, senhaBruta: 'SenhaE2E123' });
    gestorToken1 = loginGestor1.body.accessToken;

    const loginGestor2 = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: userGestor2.email, senhaBruta: 'SenhaE2E123' });
    gestorToken2 = loginGestor2.body.accessToken;

    const userAdminApprover1 = await prisma.usuario.create({
      data: {
        nome: 'Admin Aprovador 1',
        email: `admin-app1-conc-${Date.now()}@test.com`,
        senha,
        perfil: 'ADMIN',
      },
    });
    adminApproverId1 = userAdminApprover1.id;

    const userAdminApprover2 = await prisma.usuario.create({
      data: {
        nome: 'Admin Aprovador 2',
        email: `admin-app2-conc-${Date.now()}@test.com`,
        senha,
        perfil: 'ADMIN',
      },
    });
    adminApproverId2 = userAdminApprover2.id;

    const loginAdminApprover1: { body: { accessToken: string } } = await (
      request as (server: unknown) => {
        post: (url: string) => {
          send: (
            payload: Record<string, unknown>,
          ) => Promise<{ body: { accessToken: string } }>;
        };
      }
    )(app.getHttpServer())
      .post('/auth/login')
      .send({ email: userAdminApprover1.email, senhaBruta: 'SenhaE2E123' });
    adminApproverToken1 = loginAdminApprover1.body.accessToken;

    const loginAdminApprover2: { body: { accessToken: string } } = await (
      request as (server: unknown) => {
        post: (url: string) => {
          send: (
            payload: Record<string, unknown>,
          ) => Promise<{ body: { accessToken: string } }>;
        };
      }
    )(app.getHttpServer())
      .post('/auth/login')
      .send({ email: userAdminApprover2.email, senhaBruta: 'SenhaE2E123' });
    adminApproverToken2 = loginAdminApprover2.body.accessToken;

    const prod = await prisma.produto.create({
      data: {
        sku: testSku,
        descricao: 'Produto Concurrency E2E',
        categoria: 'Teste',
        perecivel: false,
        custoMedio: 10.0,
      },
    });
    produtoId = prod.id;
    
    const lote = await prisma.lote.create({
      data: {
        numeroLote: testBatch,
        produtoId: prod.id,
        quantidade: 100,
      }
    });
    loteId = lote.id;
  });

  afterAll(async () => {
    const allLoteIds = [loteId, ...extraLoteIds];
    await prisma.ajusteEstoque.deleteMany({
      where: { loteId: { in: allLoteIds } },
    });
    await prisma.chainPointer.deleteMany({ where: { tabela: 'Movimentacao' } });
    await prisma.movimentacao.deleteMany({
      where: { loteId: { in: allLoteIds } },
    });
    await prisma.lote.deleteMany({ where: { id: { in: allLoteIds } } });
    await prisma.produto.deleteMany({ where: { sku: testSku } });
    await prisma.usuario.deleteMany({
      where: {
        id: {
          in: [
            adminId,
            gestorId1,
            gestorId2,
            adminApproverId1,
            adminApproverId2,
          ],
        },
      },
    });
    await app.close();
  });

  it('deve impedir a dupla aprovação do mesmo ajuste (Fix Race Condition)', async () => {
    const ajuste = await prisma.ajusteEstoque.create({
      data: {
        loteId,
        quantidadeDelta: 1,
        motivo: 'Teste Concorrência',
        valorDelta: 10,
        saldoTeorico: 100,
        statusAprovacao: 'PENDENTE',
        solicitanteId: adminId,
      }
    });

    const req1 = request(app.getHttpServer())
      .post('/adjustments/approve')
      .set('Authorization', `Bearer ${gestorToken1}`)
      .send({
        ajusteId: ajuste.id,
        aprovado: true
      });

    const req2 = request(app.getHttpServer())
      .post('/adjustments/approve')
      .set('Authorization', `Bearer ${gestorToken2}`)
      .send({
        ajusteId: ajuste.id,
        aprovado: true
      });

    const [res1, res2] = await Promise.all([req1, req2]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    
    expect(statuses).toEqual([201, 409]);

    const loteAtualizado = await prisma.lote.findUnique({ where: { id: loteId } });
    expect(Number(loteAtualizado!.quantidade)).toBe(101);
  });

  it('deve lidar com aprovação e rejeição simultâneas para o mesmo ajuste garantindo que o delta seja aplicado no máximo uma vez', async () => {
    // Para este teste, o lote deve ter quantidade inicial de 101 (resultado do teste anterior)
    const loteAntes = await prisma.lote.findUnique({ where: { id: loteId } });
    const saldoInicial = Number(loteAntes!.quantidade);

    const ajuste = await prisma.ajusteEstoque.create({
      data: {
        loteId,
        quantidadeDelta: 1,
        motivo: 'Teste Concorrência Aprovação vs Rejeição',
        valorDelta: 10,
        saldoTeorico: 100,
        statusAprovacao: 'PENDENTE',
        solicitanteId: adminId,
      }
    });

    const reqApprove = request(app.getHttpServer())
      .post('/adjustments/approve')
      .set('Authorization', `Bearer ${gestorToken1}`)
      .send({
        ajusteId: ajuste.id,
        aprovado: true
      });

    const reqReject = request(app.getHttpServer())
      .post('/adjustments/approve')
      .set('Authorization', `Bearer ${gestorToken2}`)
      .send({
        ajusteId: ajuste.id,
        aprovado: false
      });

    const [resApprove, resReject] = await Promise.all([reqApprove, reqReject]);

    const statuses = [resApprove.status, resReject.status].sort((a, b) => a - b);
    
    // Um deve passar (201) e o outro falhar com conflito (409)
    expect(statuses).toEqual([201, 409]);

    const loteAtualizado = await prisma.lote.findUnique({ where: { id: loteId } });
    
    // Se a aprovação passou primeiro, o saldo deve ser saldoInicial + 5.
    // Se a rejeição passou primeiro, o saldo deve ser saldoInicial.
    // Portanto, o saldo atualizado NÃO PODE SER saldoInicial + 10 (aplicado duas vezes de alguma forma errônea, 
    // ou seja, ambas terem sucesso não esperado).
    
    if (resApprove.status === 201) {
      expect(Number(loteAtualizado!.quantidade)).toBe(saldoInicial + 1);
    } else {
      expect(Number(loteAtualizado!.quantidade)).toBe(saldoInicial);
    }
  });

  type ApproveHttpResponse = {
    status: number;
    body: { message?: string | string[] };
  };

  const approveAdjustmentHttp = (
    token: string,
    ajusteId: number,
    aprovado: boolean,
  ): Promise<ApproveHttpResponse> =>
    (
      request as (server: unknown) => {
        post: (url: string) => {
          set: (
            header: string,
            value: string,
          ) => {
            send: (
              payload: Record<string, unknown>,
            ) => Promise<ApproveHttpResponse>;
          };
        };
      }
    )(app.getHttpServer())
      .post('/adjustments/approve')
      .set('Authorization', `Bearer ${token}`)
      .send({ ajusteId, aprovado });

  it('(a) dois ajustes distintos simultâneos no mesmo lote (100, +15 e -25) devem ambos aprovar (201) com saldo final 90 e cadeia hash íntegra', async () => {
    const lote = await prisma.lote.create({
      data: {
        numeroLote: `E2E-T002-A-${Date.now()}`,
        produtoId,
        quantidade: 100,
      },
    });
    extraLoteIds.push(lote.id);

    const ajustePos = await prisma.ajusteEstoque.create({
      data: {
        loteId: lote.id,
        quantidadeDelta: 15,
        motivo: 'T-002 Sobra concorrente',
        valorDelta: 150,
        saldoTeorico: 100,
        statusAprovacao: 'PENDENTE',
        solicitanteId: adminId,
      },
    });

    const ajusteNeg = await prisma.ajusteEstoque.create({
      data: {
        loteId: lote.id,
        quantidadeDelta: -25,
        motivo: 'T-002 Perda concorrente',
        valorDelta: 250,
        saldoTeorico: 100,
        statusAprovacao: 'PENDENTE',
        solicitanteId: adminId,
      },
    });

    const [res1, res2] = await Promise.all([
      approveAdjustmentHttp(adminApproverToken1, ajustePos.id, true),
      approveAdjustmentHttp(adminApproverToken2, ajusteNeg.id, true),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(90);

    const movs = await prisma.movimentacao.findMany({
      where: { loteId: lote.id },
      orderBy: { id: 'asc' },
    });
    expect(movs).toHaveLength(2);
    expect(movs[0].hash).toBeTruthy();
    expect(movs[1].hash).toBeTruthy();
    expect(movs[1].previousHash).toBe(movs[0].hash);
  });

  it('(b) dois ajustes negativos concorrentes que violam RN-TRV-002 (10, -7 e -7) devem resultar em [201, 400], saldo final 3, 1 APROVADO, 1 PENDENTE e 1 Movimentacao', async () => {
    const lote = await prisma.lote.create({
      data: {
        numeroLote: `E2E-T002-B-${Date.now()}`,
        produtoId,
        quantidade: 10,
      },
    });
    extraLoteIds.push(lote.id);

    const ajuste1 = await prisma.ajusteEstoque.create({
      data: {
        loteId: lote.id,
        quantidadeDelta: -7,
        motivo: 'T-002 Perda concorrente 1',
        valorDelta: 70,
        saldoTeorico: 10,
        statusAprovacao: 'PENDENTE',
        solicitanteId: adminId,
      },
    });

    const ajuste2 = await prisma.ajusteEstoque.create({
      data: {
        loteId: lote.id,
        quantidadeDelta: -7,
        motivo: 'T-002 Perda concorrente 2',
        valorDelta: 70,
        saldoTeorico: 10,
        statusAprovacao: 'PENDENTE',
        solicitanteId: adminId,
      },
    });

    const [res1, res2] = await Promise.all([
      approveAdjustmentHttp(adminApproverToken1, ajuste1.id, true),
      approveAdjustmentHttp(adminApproverToken2, ajuste2.id, true),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(3);

    const ajustes = await prisma.ajusteEstoque.findMany({
      where: { id: { in: [ajuste1.id, ajuste2.id] } },
    });
    const statusList = ajustes.map((a) => a.statusAprovacao).sort();
    expect(statusList).toEqual(['APROVADO', 'PENDENTE']);

    const movs = await prisma.movimentacao.findMany({
      where: { loteId: lote.id },
    });
    expect(movs).toHaveLength(1);
  });

  it('(c) ajuste negativo único excedendo saldo via HTTP (3, -4) deve retornar 400 RN-TRV-002 mantendo saldo 3 e ajuste PENDENTE', async () => {
    const lote = await prisma.lote.create({
      data: {
        numeroLote: `E2E-T002-C-${Date.now()}`,
        produtoId,
        quantidade: 3,
      },
    });
    extraLoteIds.push(lote.id);

    const ajuste = await prisma.ajusteEstoque.create({
      data: {
        loteId: lote.id,
        quantidadeDelta: -4,
        motivo: 'T-002 Perda acima do saldo',
        valorDelta: 40,
        saldoTeorico: 3,
        statusAprovacao: 'PENDENTE',
        solicitanteId: adminId,
      },
    });

    const res = await approveAdjustmentHttp(
      adminApproverToken1,
      ajuste.id,
      true,
    );

    expect(res.status).toBe(400);
    const bodyMsg = Array.isArray(res.body.message)
      ? res.body.message.join(' ')
      : (res.body.message ?? '');
    expect(bodyMsg).toContain('RN-TRV-002');

    const loteFinal = await prisma.lote.findUnique({ where: { id: lote.id } });
    expect(loteFinal?.quantidade).toBe(3);

    const ajusteFinal = await prisma.ajusteEstoque.findUnique({
      where: { id: ajuste.id },
    });
    expect(ajusteFinal?.statusAprovacao).toBe('PENDENTE');
  });
});
