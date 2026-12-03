import { ApproveAdjustmentUseCase } from './approve-adjustment.use-case';
import { IAdjustmentRepository } from '../../interfaces/repositories/i-adjustment.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException, ConflictException } from '../../exceptions/domain.exception';

describe('ApproveAdjustmentUseCase', () => {
  let useCase: ApproveAdjustmentUseCase;
  let mockAdjRepo: jest.Mocked<IAdjustmentRepository>;
  let mockBatchRepo: jest.Mocked<IBatchRepository>;
  let mockProductRepo: jest.Mocked<IProductRepository>;
  let mockMovementRepo: jest.Mocked<IMovementRepository>;
  let mockUnitOfWork: jest.Mocked<IUnitOfWork>;
  let mockLockForUpdate: jest.Mock;

  beforeEach(() => {
    mockAdjRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn().mockImplementation((id, status, aprovadorId) => ({ id, statusAprovacao: status, aprovadorId })),
      sumFinancialLosses: jest.fn(),
      findPending: jest.fn(),
    };
    mockBatchRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findAvailableByProduct: jest.fn(),
      updateQuantidade: jest.fn(),
      updateQuantidadeDelta: jest.fn(),
      updateInventarioStatus: jest.fn(),
      countByNotaFiscal: jest.fn(),
      getDeadStockKpi: jest.fn(),
      findExpiring: jest.fn(),
      findActiveWithBalance: jest.fn(),
      findByNumeroLote: jest.fn(),
    };
    mockProductRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findBySku: jest.fn(),
      updateCustoMedio: jest.fn(),
      updateCurvaAbc: jest.fn(),
      disable: jest.fn(),
      findAll: jest.fn(),
      getRupturesKpi: jest.fn(),
    };
    mockMovementRepo = {
      create: jest.fn(),
      findByLote: jest.fn(),
      findAllOrdered: jest.fn(),
      findPaginatedOrdered: jest.fn(),
      countAll: jest.fn(),
      getMovementQuantitiesByProduct: jest.fn(),
      purgeBefore: jest.fn(),
      findAllocationByLote: jest.fn(),
    };
    mockLockForUpdate = jest.fn();
    mockUnitOfWork = {
      execute: jest.fn().mockImplementation(async (callback) => {
        return await callback({
          adjustmentRepository: mockAdjRepo,
          loteRepository: mockBatchRepo,
          produtoRepository: mockProductRepo,
          movementRepository: mockMovementRepo,
          lockForUpdate: mockLockForUpdate,
        });
      }),
    };
    useCase = new ApproveAdjustmentUseCase(
      mockAdjRepo,
      mockBatchRepo,
      mockProductRepo,
      mockMovementRepo,
      mockUnitOfWork,
    );
  });

  it('deve reprovar ajuste e criar movimento de rejeição', async () => {
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 1,
      loteId: 10,
      quantidadeDelta: 5,
      motivo: 'Sobra',
    } as any);

    const result = await useCase.execute({
      ajusteId: 1,
      aprovadorId: 3,
      aprovadorRole: 'GESTOR',
      aprovado: false,
    });

    expect(mockAdjRepo.updateStatus).toHaveBeenCalledWith(1, 'REJEITADO', 3);
    expect(mockBatchRepo.updateQuantidade).not.toHaveBeenCalled();
    expect(mockMovementRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'AJUSTE_REJEITADO',
        loteId: 10,
        quantidade: 5,
        motivo: 'Sobra',
        usuarioId: 3,
      })
    );
    expect(result.statusAprovacao).toBe('REJEITADO');
  });

  it('deve aprovar ajuste abaixo do limite sendo GESTOR e criar movimento', async () => {
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 1,
      loteId: 10,
      quantidadeDelta: 5,
      valorDelta: 50,
      saldoTeorico: 1000,
      motivo: 'Sobra',
    });
    mockBatchRepo.findById.mockResolvedValue({
      id: 10,
      produtoId: 20,
      quantidade: 1000,
    } as any); // Delta% = 0.5%
    mockProductRepo.findById.mockResolvedValue({ id: 20, custoMedio: 10.0 } as any);
    mockProductRepo.findById.mockResolvedValue({ id: 20, custoMedio: 10.0 } as any);

    await useCase.execute({
      ajusteId: 1,
      aprovadorId: 3,
      aprovadorRole: 'GESTOR',
      aprovado: true,
    });

    // Validação estrita da prevenção de deadlock (ADR-005): Lock de AjusteEstoque no topo, depois Lote
    expect(mockLockForUpdate).toHaveBeenCalledWith('AjusteEstoque', 1);
    expect(mockLockForUpdate).toHaveBeenCalledWith('Lote', 10);

    // Validação da ORDEM ESTRITA: O lock deve ocorrer ANTES de qualquer update ou insert no BD
    const lockAjusteOrder = mockLockForUpdate.mock.invocationCallOrder[0];
    const lockLoteOrder = mockLockForUpdate.mock.invocationCallOrder[1];
    const updateLoteOrder = mockBatchRepo.updateQuantidadeDelta.mock.invocationCallOrder[0];
    const createMovOrder = mockMovementRepo.create.mock.invocationCallOrder[0];

    expect(lockAjusteOrder).toBeLessThan(lockLoteOrder);
    expect(lockLoteOrder).toBeLessThan(updateLoteOrder);
    expect(updateLoteOrder).toBeLessThan(createMovOrder);

    expect(mockBatchRepo.updateQuantidadeDelta).toHaveBeenCalledWith(10, 5);
    expect(mockAdjRepo.updateStatus).toHaveBeenCalledWith(1, 'APROVADO', 3);
    expect(mockMovementRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'AJUSTE',
        loteId: 10,
        quantidade: 5,
        motivo: 'Sobra',
        usuarioId: 3,
      })
    );
  });

  it('deve falhar ao aprovar ajuste acima do limite sendo GESTOR (RN-AJU-004)', async () => {
    // Delta de 30 (3% de 1000, logo > 2%)
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 1,
      loteId: 10,
      quantidadeDelta: 30,
      valorDelta: 300,
      motivo: 'Avaria',
        saldoTeorico: 0,
    });
    mockBatchRepo.findById.mockResolvedValue({
      id: 10,
      produtoId: 20,
      quantidade: 1000,
    } as any);
    mockProductRepo.findById.mockResolvedValue({ id: 20 } as any);

    await expect(
      useCase.execute({
        ajusteId: 1,
        aprovadorId: 3,
        aprovadorRole: 'GESTOR',
        aprovado: true,
      }),
    ).rejects.toBeInstanceOf(DomainException);
    await expect(
      useCase.execute({
        ajusteId: 1,
        aprovadorId: 3,
        aprovadorRole: 'GESTOR',
        aprovado: true,
      }),
    ).rejects.toThrow(
      'RN-AJU-004: Ajustes acima de 2% ou R$ 1000 exigem aprovação de Controladoria/ADMIN.',
    );
  });

  it('deve aprovar ajuste acima do limite sendo ADMIN', async () => {
    // Delta valor = 2000 (> 1000)
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 1,
      loteId: 10,
      quantidadeDelta: 1,
      valorDelta: 2000,
      motivo: 'Roubo',
        saldoTeorico: 0,
    });
    mockBatchRepo.findById.mockResolvedValue({
      id: 10,
      produtoId: 20,
      quantidade: 1000,
    } as any);
    mockProductRepo.findById.mockResolvedValue({ id: 20 } as any);


    await useCase.execute({
      ajusteId: 1,
      aprovadorId: 9,
      aprovadorRole: 'ADMIN',
      aprovado: true,
    });

    expect(mockBatchRepo.updateQuantidadeDelta).toHaveBeenCalledWith(10, 1);
    expect(mockAdjRepo.updateStatus).toHaveBeenCalledWith(1, 'APROVADO', 9);
  });

  it('deve bloquear aprovação pelo próprio solicitante (RN-REL-004 SoD)', async () => {
    // Solicitante e aprovador são a MESMA PESSOA (userId = 5)
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 5,
      loteId: 10,
      quantidadeDelta: 2,
      valorDelta: 20,
      motivo: 'Sobra',
        saldoTeorico: 0,
    });

    await expect(
      useCase.execute({
        ajusteId: 1,
        aprovadorId: 5,
        aprovadorRole: 'ADMIN',
        aprovado: true,
      }),
    ).rejects.toBeInstanceOf(DomainException);
    await expect(
      useCase.execute({
        ajusteId: 1,
        aprovadorId: 5,
        aprovadorRole: 'ADMIN',
        aprovado: true,
      }),
    ).rejects.toThrow('RN-REL-004');

    expect(mockAdjRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('deve falhar se o lote estiver em inventário (RN-INV-006)', async () => {
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 1,
      loteId: 10,
    } as any);
    mockBatchRepo.findById.mockResolvedValue({
      id: 10,
      emInventario: true,
    } as any);

    await expect(
      useCase.execute({
        ajusteId: 1,
        aprovadorId: 3,
        aprovadorRole: 'GESTOR',
        aprovado: true,
      }),
    ).rejects.toBeInstanceOf(DomainException);
    await expect(
      useCase.execute({
        ajusteId: 1,
        aprovadorId: 3,
        aprovadorRole: 'GESTOR',
        aprovado: true,
      }),
    ).rejects.toThrow('RN-INV-006');
  });

  // =====================================================================
  // RN-AJU-005 / RN-CST-002: Ajustes NÃO alteram o Custo Médio Ponderado
  // =====================================================================

  it('NÃO deve alterar o custo médio ao aprovar ajuste POSITIVO (RN-AJU-005)', async () => {
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 1,
      loteId: 10,
      quantidadeDelta: 50, // Ajuste positivo
      valorDelta: 500,
      motivo: 'Sobra encontrada na contagem',
        saldoTeorico: 0,
    });
    mockBatchRepo.findById.mockResolvedValue({
      id: 10,
      produtoId: 20,
      quantidade: 1000,
    } as any);
    mockProductRepo.findById.mockResolvedValue({
      id: 20,
      custoMedio: 15.50,
    } as any);


    await useCase.execute({
      ajusteId: 1,
      aprovadorId: 3,
      aprovadorRole: 'ADMIN',
      aprovado: true,
    });

    // O custo médio do produto NÃO deve ter sido alterado
    expect(mockProductRepo.updateCustoMedio).not.toHaveBeenCalled();

    // O saldo DO lote deve ter sido atualizado normalmente
    expect(mockBatchRepo.updateQuantidadeDelta).toHaveBeenCalledWith(10, 50);
    expect(mockAdjRepo.updateStatus).toHaveBeenCalledWith(1, 'APROVADO', 3);
  });

  it('NÃO deve alterar o custo médio ao aprovar ajuste NEGATIVO (RN-AJU-005)', async () => {
    mockAdjRepo.findById.mockResolvedValue({
      id: 1,
      statusAprovacao: 'PENDENTE',
      solicitanteId: 1,
      loteId: 10,
      quantidadeDelta: -20, // Ajuste negativo
      valorDelta: -200,
      motivo: 'Perda por avaria',
        saldoTeorico: 0,
    });
    mockBatchRepo.findById.mockResolvedValue({
      id: 10,
      produtoId: 20,
      quantidade: 1000,
    } as any);
    mockProductRepo.findById.mockResolvedValue({
      id: 20,
      custoMedio: 15.50,
    } as any);


    await useCase.execute({
      ajusteId: 1,
      aprovadorId: 3,
      aprovadorRole: 'ADMIN',
      aprovado: true,
    });

    // O custo médio do produto NÃO deve ter sido alterado
    expect(mockProductRepo.updateCustoMedio).not.toHaveBeenCalled();

    // O saldo deve refletir a redução
    expect(mockBatchRepo.updateQuantidadeDelta).toHaveBeenCalledWith(10, -20);
    expect(mockAdjRepo.updateStatus).toHaveBeenCalledWith(1, 'APROVADO', 3);
  });

  describe('TAREFA 4.1 — TESTE DE REGRESSÃO DO DRIFT DE ALÇADA', () => {
    it('deve aprovar com GESTOR mesmo que o lote atual tenha despencado (fotografia protege contra drift)', async () => {
      // a. Criar um ajuste quando o lote tem quantidade = 200 (impacto baixo, classificação esperada: GESTOR).
      mockAdjRepo.findById.mockResolvedValue({
        id: 1,
        statusAprovacao: 'PENDENTE',
        solicitanteId: 2,
        loteId: 10,
        quantidadeDelta: 3, // 3 unidades
        valorDelta: 30, // R$30
        saldoTeorico: 200, // <--- FOTOGRAFIA: 3/200 = 1.5% -> GESTOR
        motivo: 'Quebra',
      } as any);

      // b. Simular uma movimentação/picking que reduz lote.quantidade para 50 ANTES da aprovação.
      mockBatchRepo.findById.mockResolvedValue({
        id: 10,
        produtoId: 20,
        quantidade: 50, // <--- SALDO ATUAL: 3/50 = 6% -> ADMIN (se não houvesse fotografia)
        emInventario: false,
      } as any);

      mockProductRepo.findById.mockResolvedValue({
        id: 20,
        custoMedio: 10,
      } as any);

      // c. Aprovar o ajuste com um aprovador GESTOR comum.
      // d. Confirmar que a aprovação é BEM-SUCEDIDA e que o repositório foi
      //    chamado com o status correto (não apenas que "não lançou erro").
      const result = await useCase.execute({
        ajusteId: 1,
        aprovadorId: 3,
        aprovadorRole: 'GESTOR',
        aprovado: true,
      });
      expect(result).toBeDefined();
      expect(mockAdjRepo.updateStatus).toHaveBeenCalledWith(1, 'APROVADO', 3);
    });

    it('Cenário inverso: deve EXIGIR ADMIN mesmo que o lote atual tenha sido reabastecido para saldo alto', async () => {
      // Ajuste criado com saldo baixo (classificação ADMIN)
      mockAdjRepo.findById.mockResolvedValue({
        id: 2,
        statusAprovacao: 'PENDENTE',
        solicitanteId: 2,
        loteId: 10,
        quantidadeDelta: 10,
        valorDelta: 100,
        saldoTeorico: 50, // <--- FOTOGRAFIA: 10/50 = 20% -> ADMIN
        motivo: 'Quebra',
      } as any);

      // Lote posteriormente reabastecido para saldo alto
      mockBatchRepo.findById.mockResolvedValue({
        id: 10,
        produtoId: 20,
        quantidade: 1000, // <--- SALDO ATUAL: 10/1000 = 1% -> GESTOR (se não houvesse fotografia)
        emInventario: false,
      } as any);

      mockProductRepo.findById.mockResolvedValue({
        id: 20,
        custoMedio: 10,
      } as any);

      // Deve EXIGIR ADMIN (falhar com GESTOR) porque o estado gravado (ADMIN) impera
      await expect(
        useCase.execute({
          ajusteId: 2,
          aprovadorId: 3,
          aprovadorRole: 'GESTOR',
          aprovado: true,
        }),
      ).rejects.toThrow('RN-AJU-004: Ajustes acima de 2% ou R$ 1000 exigem aprovação de Controladoria/ADMIN.');
    });
  });
});
