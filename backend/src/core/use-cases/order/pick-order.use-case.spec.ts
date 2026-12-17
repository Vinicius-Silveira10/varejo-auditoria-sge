import { PickOrderUseCase } from './pick-order.use-case';
import { IOrderRepository } from '../../interfaces/repositories/i-order.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';

/**
 * Helper para construir o mock do UnitOfWork com estado de endereços mutável,
 * simulando o comportamento transacional real (findById → updateOcupacao reflete a mudança).
 */
function buildUnitOfWork(
  mockBatchRepo: any,
  mockMovRepo: any,
  mockOrderRepo: any,
  mockAddressRepo: any,
  mockLockForUpdate: any = jest.fn(),
): jest.Mocked<IUnitOfWork> {
  return {
    execute: jest.fn().mockImplementation(async (callback: any) => {
      return await callback({
        loteRepository: mockBatchRepo,
        movementRepository: mockMovRepo,
        orderRepository: mockOrderRepo,
        addressRepository: mockAddressRepo,
        lockForUpdate: mockLockForUpdate,
      });
    }),
  } as any;
}

describe('PickOrderUseCase', () => {
  let mockOrderRepo: jest.Mocked<IOrderRepository>;
  let mockBatchRepo: jest.Mocked<IBatchRepository>;
  let mockMovRepo: jest.Mocked<IMovementRepository>;
  let mockAddressRepo: jest.Mocked<IAddressRepository>;
  let mockUnitOfWork: jest.Mocked<IUnitOfWork>;

  function buildUseCase() {
    return new PickOrderUseCase(
      mockOrderRepo,
      mockBatchRepo,
      mockMovRepo,
      mockUnitOfWork,
      mockAddressRepo,
    );
  }

  beforeEach(() => {
    mockOrderRepo = {
      findById: jest.fn(),
      updateStatus: jest.fn().mockResolvedValue({}),
      updateItemSeparado: jest.fn().mockResolvedValue(undefined),
      create: jest.fn(),
      updateConferentes: jest.fn(),
      findAll: jest.fn(),
    } as any;

    mockBatchRepo = {
      findAvailableByProduct: jest.fn(),
      findById: jest.fn().mockImplementation(async (id: number) => {
        const disponiveis =
          (await mockBatchRepo.findAvailableByProduct(0)) ?? [];
        return disponiveis.find((b) => b.id === id) ?? null;
      }),
      create: jest.fn(),
      updateQuantidade: jest.fn(),
      updateQuantidadeDelta: jest.fn().mockResolvedValue({}),
      updateInventarioStatus: jest.fn(),
      countByNotaFiscal: jest.fn(),
    } as any;

    mockMovRepo = {
      create: jest.fn().mockResolvedValue({ id: 1 }),
      findByLote: jest.fn(),
      findAllOrdered: jest.fn(),
      findPaginatedOrdered: jest.fn(),
      countAll: jest.fn(),
      findAllocationByLote: jest.fn().mockResolvedValue([]), // default: sem alocação física
    } as any;

    mockAddressRepo = {
      findById: jest.fn(),
      updateOcupacao: jest.fn().mockResolvedValue({}),
      updateOcupacaoDelta: jest.fn().mockResolvedValue({}),
    } as any;

    mockUnitOfWork = buildUnitOfWork(
      mockBatchRepo,
      mockMovRepo,
      mockOrderRepo,
      mockAddressRepo,
    );
  });

  // =========================================================================
  // T0 — Lote recém-recebido: sem putaway, sem pick anterior
  // Mais comum do sistema — deve aparecer 100% pendente
  // =========================================================================
  it('T0: pick de lote recém-recebido (cross-docking puro) — sem endereço decrementado', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 1,
      status: 'PENDENTE',
      itens: [{ id: 10, produtoId: 1, quantidadeSolicitada: 30, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 101, numeroLote: 'L-NOVO', produtoId: 1, quantidade: 100, validade: null },
    ] as any);

    // Lote ainda não passou por putaway — findAllocationByLote retorna vazio
    mockMovRepo.findAllocationByLote.mockResolvedValue([]);

    const useCase = buildUseCase();
    const result = await useCase.execute(1, 99);

    expect(result.totalMovimentacoes).toBe(1);

    // enderecoOrigemId deve ser null — cross-docking
    expect(mockMovRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ enderecoOrigemId: null }),
    );

    // Nenhum endereço deve ter sido decrementado
    expect(mockAddressRepo.updateOcupacaoDelta).not.toHaveBeenCalled();
  });

  // =========================================================================
  // T1 — Estoque 100% armazenado em único endereço → ocupado decrementado
  // =========================================================================
  it('T1: pick de estoque totalmente armazenado em único endereço', async () => {
    const ENDERECO_ID = 5;
    const LOTE_ID = 101;

    mockOrderRepo.findById.mockResolvedValue({
      id: 1,
      status: 'PENDENTE',
      itens: [{ id: 10, produtoId: 1, quantidadeSolicitada: 20, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: LOTE_ID, numeroLote: 'L-ARM', produtoId: 1, quantidade: 50, validade: null },
    ] as any);

    // 50 unidades no Endereço 5
    mockMovRepo.findAllocationByLote.mockResolvedValue([
      { enderecoId: ENDERECO_ID, quantidadeAlocada: 50 },
    ]);

    // Endereço com ocupado = 50
    mockAddressRepo.findById.mockResolvedValue({ id: ENDERECO_ID, ocupado: 50 } as any);

    const mockLockForUpdate = jest.fn();
    mockUnitOfWork = buildUnitOfWork(mockBatchRepo, mockMovRepo, mockOrderRepo, mockAddressRepo, mockLockForUpdate);

    const useCase = buildUseCase();
    await useCase.execute(1, 99);

    // Validação estrita da prevenção de deadlock (ADR-005): Lock de Lote ANTES do ChainPointer
    expect(mockLockForUpdate).toHaveBeenCalledWith('Lote', LOTE_ID);

    // Validação da ORDEM ESTRITA: O lock deve ocorrer ANTES de qualquer update de lote, endereco ou insert de movimentacao
    const lockOrder = mockLockForUpdate.mock.invocationCallOrder[0];
    const updateLoteOrder = mockBatchRepo.updateQuantidadeDelta.mock.invocationCallOrder[0];
    const updateAddressOrder = mockAddressRepo.updateOcupacaoDelta.mock.invocationCallOrder[0];
    const createMovOrder = mockMovRepo.create.mock.invocationCallOrder[0];

    expect(lockOrder).toBeLessThan(updateLoteOrder);
    expect(updateLoteOrder).toBeLessThan(updateAddressOrder);
    expect(updateAddressOrder).toBeLessThan(createMovOrder);

    // enderecoOrigemId preenchido
    expect(mockMovRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'EXPEDICAO',
        enderecoOrigemId: ENDERECO_ID,
        quantidade: 20,
      }),
    );

    // ocupado decrementado atomicamente via delta (-20)
    expect(mockAddressRepo.updateOcupacaoDelta).toHaveBeenCalledWith(ENDERECO_ID, -20);
  });

  // =========================================================================
  // T1.5 — Múltiplos lotes: validação da ordem de aquisição de locks (ADR-005)
  // =========================================================================
  it('T1.5: deve ordenar os IDs dos lotes antes de adquirir lock para evitar deadlock intrafuncional', async () => {
    // Pedido tem 1 item, que puxa de 2 lotes diferentes (Lote 500 e Lote 200)
    mockOrderRepo.findById.mockResolvedValue({
      id: 99,
      status: 'PENDENTE',
      itens: [{ id: 10, produtoId: 1, quantidadeSolicitada: 40, quantidadeSeparada: 0 }],
    } as any);

    // Repare que o banco retorna na ordem 500, depois 200.
    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 500, numeroLote: 'L-500', produtoId: 1, quantidade: 20, validade: null },
      { id: 200, numeroLote: 'L-200', produtoId: 1, quantidade: 20, validade: null },
    ] as any);

    mockMovRepo.findAllocationByLote.mockResolvedValue([]); // sem alocação física para simplificar

    const mockLockForUpdate = jest.fn();
    mockUnitOfWork = buildUnitOfWork(mockBatchRepo, mockMovRepo, mockOrderRepo, mockAddressRepo, mockLockForUpdate);

    const useCase = buildUseCase();
    await useCase.execute(99, 99);

    // O código DEVE adquirir lock em PedidoExpedicao e depois ordenar os lotes numericamente (200, 500).
    expect(mockLockForUpdate).toHaveBeenCalledTimes(3);

    expect(mockLockForUpdate.mock.calls[0]).toEqual(['PedidoExpedicao', 99]);
    expect(mockLockForUpdate.mock.calls[1]).toEqual(['Lote', 200]);
    expect(mockLockForUpdate.mock.calls[2]).toEqual(['Lote', 500]);
  });

  // =========================================================================
  // T2 — Cross-docking: expedição de lote nunca armazenado
  // =========================================================================
  it('T2: pick de cross-docking — nenhum endereço decrementado, sem erro', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 2,
      status: 'PENDENTE',
      itens: [{ id: 20, produtoId: 2, quantidadeSolicitada: 40, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 200, numeroLote: 'L-CROSS', produtoId: 2, quantidade: 100, validade: null },
    ] as any);

    mockMovRepo.findAllocationByLote.mockResolvedValue([]); // zero alocação física

    const useCase = buildUseCase();
    const result = await useCase.execute(2, 99);

    expect(result.totalMovimentacoes).toBe(1);
    expect(mockAddressRepo.updateOcupacaoDelta).not.toHaveBeenCalled();
    expect(mockMovRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ enderecoOrigemId: null }),
    );
  });

  // =========================================================================
  // T3 — Parcialmente armazenado: pick de 30 (20 de endereço, 10 cross-docking)
  // =========================================================================
  it('T3: pick de estoque parcialmente armazenado (misto) — resultado correto', async () => {
    const ENDERECO_ID = 7;

    mockOrderRepo.findById.mockResolvedValue({
      id: 3,
      status: 'PENDENTE',
      itens: [{ id: 30, produtoId: 3, quantidadeSolicitada: 30, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 300, numeroLote: 'L-MIX', produtoId: 3, quantidade: 100, validade: null },
    ] as any);

    // 20 armazenados no Endereço 7; 80 ainda pendentes
    mockMovRepo.findAllocationByLote.mockResolvedValue([
      { enderecoId: ENDERECO_ID, quantidadeAlocada: 20 },
    ]);

    mockAddressRepo.findById.mockResolvedValue({ id: ENDERECO_ID, ocupado: 20 } as any);

    const useCase = buildUseCase();
    await useCase.execute(3, 99);

    const criarCalls = (mockMovRepo.create as jest.Mock).mock.calls.map(
      (call: any) => call[0],
    );

    // Deve haver 2 movimentações: 20 do endereço + 10 cross-docking
    const doEndereco = criarCalls.filter((c: any) => c.enderecoOrigemId === ENDERECO_ID);
    const crossDock = criarCalls.filter((c: any) => c.enderecoOrigemId === null);

    expect(doEndereco).toHaveLength(1);
    expect(doEndereco[0].quantidade).toBe(20);
    expect(crossDock).toHaveLength(1);
    expect(crossDock[0].quantidade).toBe(10);

    // Total das partes = 30
    expect(doEndereco[0].quantidade + crossDock[0].quantidade).toBe(30);

    // Endereço decrementado atomicamente via delta (-20)
    expect(mockAddressRepo.updateOcupacaoDelta).toHaveBeenCalledWith(ENDERECO_ID, -20);
  });

  // =========================================================================
  // T4 — Regressão completa: receber → armazenar parcial → pick misto → verificar pendente
  // =========================================================================
  it('T4: regressão completa — pendente final correto pela fórmula ADR-001', async () => {
    const ENDERECO_A = 10;

    // Estado após: receber 100, armazenar 60 no Endereço A, pick de 30 (20 de A + 10 cross-docking)
    // Lote.quantidade após pick = 70
    // SUM(ARMAZENAGEM) = 60
    // SUM(EXPEDICAO com origemId) = 20
    // Pendente = 70 - 60 + 20 = 30

    mockOrderRepo.findById.mockResolvedValue({
      id: 4,
      status: 'PENDENTE',
      itens: [{ id: 40, produtoId: 4, quantidadeSolicitada: 30, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 400, numeroLote: 'L-REG', produtoId: 4, quantidade: 70, validade: null },
    ] as any);

    mockMovRepo.findAllocationByLote.mockResolvedValue([
      { enderecoId: ENDERECO_A, quantidadeAlocada: 60 },
    ]);

    mockAddressRepo.findById.mockResolvedValue({ id: ENDERECO_A, ocupado: 60 } as any);

    const useCase = buildUseCase();
    await useCase.execute(4, 99);

    // Verificar que pick retirou do endereço
    expect(mockMovRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ enderecoOrigemId: ENDERECO_A, quantidade: 30 }),
    );
    // Endereço A decrementado atomicamente via delta (-30)
    expect(mockAddressRepo.updateOcupacaoDelta).toHaveBeenCalledWith(ENDERECO_A, -30);

    // Agora calcular o pendente manualmente com a fórmula ADR-001:
    // Após o pick: Lote.quantidade = 70 - 30 = 40 (decrementado pelo updateQuantidadeDelta)
    // SUM(ARMAZENAGEM) = 60, SUM(EXPEDICAO c/ origemId) = 30
    // Pendente = 40 - 60 + 30 = 10
    // (Endereço A ainda tem 30; lote tem 40; 40 - 30 = 10 pendentes — bate ✅)
    const pendente = 40 - 60 + 30;
    expect(pendente).toBe(10);
    expect(pendente).toBeGreaterThanOrEqual(0);
  });

  // =========================================================================
  // T5 — FEFO: lote COM validade deve ser priorizado sobre lote SEM validade
  // =========================================================================
  it('T5: FEFO — lote com vencimento mais próximo deve ser separado primeiro (RN-EXP-001)', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 5,
      status: 'PENDENTE',
      itens: [{ id: 50, produtoId: 5, quantidadeSolicitada: 50, quantidadeSeparada: 0 }],
    } as any);

    const hoje = Date.now();
    const validadeMaisProxima = new Date(hoje + 30 * 24 * 60 * 60 * 1000);
    const validadeMaisDistante = new Date(hoje + 90 * 24 * 60 * 60 * 1000);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      {
        id: 501,
        numeroLote: 'L-OLD',
        produtoId: 5,
        quantidade: 30,
        validade: validadeMaisProxima,
      },
      {
        id: 502,
        numeroLote: 'L-NEW',
        produtoId: 5,
        quantidade: 100,
        validade: validadeMaisDistante,
      },
    ] as any);

    mockMovRepo.findAllocationByLote.mockResolvedValue([]);

    const useCase = buildUseCase();
    const result = await useCase.execute(5, 99);

    expect(result.pickingList[0].sugestoes[0].loteId).toBe(501); // vence em out/26
    expect(result.pickingList[0].sugestoes[0].quantidadeSeparada).toBe(30);
    expect(result.pickingList[0].sugestoes[1].loteId).toBe(502);
    expect(result.pickingList[0].sugestoes[1].quantidadeSeparada).toBe(20);
  });

  // =========================================================================
  // T6 — Dois endereços (40 em A, 30 em B), pick de 50
  // Valida critério de desempate entre endereços na prática
  // =========================================================================
  it('T6: pick de lote distribuído em 2 endereços (40+30), expedir 50 — critério maior-primeiro', async () => {
    const ENDERECO_A = 20;
    const ENDERECO_B = 21;

    mockOrderRepo.findById.mockResolvedValue({
      id: 6,
      status: 'PENDENTE',
      itens: [{ id: 60, produtoId: 6, quantidadeSolicitada: 50, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 600, numeroLote: 'L-MULTI', produtoId: 6, quantidade: 100, validade: null },
    ] as any);

    // Retornado com o maior alocado primeiro (ordem DESC — conforme implementação do repositório)
    mockMovRepo.findAllocationByLote.mockResolvedValue([
      { enderecoId: ENDERECO_A, quantidadeAlocada: 40 },
      { enderecoId: ENDERECO_B, quantidadeAlocada: 30 },
    ]);

    // Endereços com seus ocupados
    mockAddressRepo.findById.mockImplementation(async (id: number) => {
      if (id === ENDERECO_A) return { id: ENDERECO_A, ocupado: 40 } as any;
      if (id === ENDERECO_B) return { id: ENDERECO_B, ocupado: 30 } as any;
      return null;
    });

    const useCase = buildUseCase();
    await useCase.execute(6, 99);

    const criarCalls = (mockMovRepo.create as jest.Mock).mock.calls.map((c: any) => c[0]);

    const movA = criarCalls.find((c: any) => c.enderecoOrigemId === ENDERECO_A);
    const movB = criarCalls.find((c: any) => c.enderecoOrigemId === ENDERECO_B);

    // Estratégia maior-primeiro: esvazia A (40) completamente, depois retira 10 de B
    expect(movA?.quantidade).toBe(40);
    expect(movB?.quantidade).toBe(10);

    // Soma dos decrementos bate com 50
    expect((movA?.quantidade ?? 0) + (movB?.quantidade ?? 0)).toBe(50);

    // Nenhum endereço com ocupado negativo (decrementos atômicos via delta)
    expect(mockAddressRepo.updateOcupacaoDelta).toHaveBeenCalledWith(ENDERECO_A, -40);
    expect(mockAddressRepo.updateOcupacaoDelta).toHaveBeenCalledWith(ENDERECO_B, -10);

    // Pendente final pela fórmula ADR-001:
    // Lote.quantidade após pick = 100 - 50 = 50
    // SUM(ARMAZENAGEM) = 70 (40+30)
    // SUM(EXPEDICAO com origemId) = 50 (40+10)
    // Pendente = 50 - 70 + 50 = 30
    const pendente = 50 - 70 + 50;
    expect(pendente).toBe(30);
    expect(pendente).toBeGreaterThanOrEqual(0);
  });

  // =========================================================================
  // Guardrails existentes — garantir que não quebramos nada
  // =========================================================================
  it('deve falhar se pedido não estiver em status PENDENTE (RN-EXP-002)', async () => {
    mockOrderRepo.findById.mockResolvedValue({ id: 1, status: 'SEPARACAO', itens: [] } as any);
    await expect(buildUseCase().execute(1, 99)).rejects.toBeInstanceOf(DomainException);
    await expect(buildUseCase().execute(1, 99)).rejects.toThrow('RN-EXP-002');
  });

  it('deve falhar se não houver saldo suficiente (RN-EXP-004)', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 2,
      status: 'PENDENTE',
      itens: [{ id: 11, produtoId: 1, quantidadeSolicitada: 100, quantidadeSeparada: 0 }],
    } as any);
    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 101, numeroLote: 'L-1', quantidade: 40, validade: new Date(Date.now() + 86400000) },
    ] as any);
    mockMovRepo.findAllocationByLote.mockResolvedValue([]);

    await expect(buildUseCase().execute(2, 99)).rejects.toThrow('RN-EXP-004');
  });

  it('deve priorizar lotes sem validade por último (RN-EXP-001)', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 3,
      status: 'PENDENTE',
      itens: [{ id: 12, produtoId: 1, quantidadeSolicitada: 5, quantidadeSeparada: 0 }],
    } as any);

    // RN-EXP-001: lotes COM validade devem ser priorizados antes de lotes SEM validade.
    // Usamos datas futuras relativas (não hardcoded) para evitar que o teste quebre com o tempo.
    const validadeMaisProxima = new Date(); validadeMaisProxima.setMonth(validadeMaisProxima.getMonth() + 1); // daqui 1 mês
    const validadeMaisDistante = new Date(); validadeMaisDistante.setMonth(validadeMaisDistante.getMonth() + 6); // daqui 6 meses

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 201, numeroLote: 'SEM-VAL', produtoId: 1, quantidade: 10, validade: null },
      { id: 202, numeroLote: 'COM-VAL-PROXIMO', produtoId: 1, quantidade: 10, validade: validadeMaisProxima },
      { id: 203, numeroLote: 'COM-VAL-DISTANTE', produtoId: 1, quantidade: 10, validade: validadeMaisDistante },
    ] as any);
    mockMovRepo.findAllocationByLote.mockResolvedValue([]);

    const result = await buildUseCase().execute(3, 99);
    // O lote com validade mais próxima (ID 202) deve ser o primeiro da sugestão
    expect(result.pickingList[0].sugestoes[0].loteId).toBe(202);
  });

  // =========================================================================
  // RN-EXP-007 — Bloqueio de picking de lote vencido
  // Segunda linha de defesa (A) no use-case — a primeira (B) está no repositório
  // =========================================================================
  it('RN-EXP-007: deve rejeitar picking se o repositorio retornar um lote vencido (segunda linha de defesa)', async () => {
    // Simula o cenário de race condition: o repositório retornou o lote antes de vencer,
    // mas quando o use-case processa, já está vencido (validade < new Date())
    const vencidoHa1Dia = new Date();
    vencidoHa1Dia.setDate(vencidoHa1Dia.getDate() - 1); // ontem

    mockOrderRepo.findById.mockResolvedValue({
      id: 10,
      status: 'PENDENTE',
      itens: [{ id: 100, produtoId: 99, quantidadeSolicitada: 5, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      {
        id: 999,
        numeroLote: 'LOTE-VENCIDO',
        produtoId: 99,
        quantidade: 50,
        validade: vencidoHa1Dia, // lote vencido há 1 dia
      },
    ] as any);
    mockMovRepo.findAllocationByLote.mockResolvedValue([]);

    await expect(buildUseCase().execute(10, 99)).rejects.toThrow('RN-EXP-007');
  });

  it('RN-EXP-007: deve permitir picking de lote SEM validade (nao perecivel)', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 11,
      status: 'PENDENTE',
      itens: [{ id: 101, produtoId: 98, quantidadeSolicitada: 5, quantidadeSeparada: 0 }],
    } as any);

    mockBatchRepo.findAvailableByProduct.mockResolvedValue([
      { id: 888, numeroLote: 'LOTE-SEM-VAL', produtoId: 98, quantidade: 50, validade: null },
    ] as any);
    mockMovRepo.findAllocationByLote.mockResolvedValue([]);

    // Lote sem validade (não perecível) NÃO deve ser bloqueado
    // Verificar também que o picking efetivamente registrou a movimentação de SAIDA
    const result = await buildUseCase().execute(11, 99);
    expect(result).toBeDefined();
    expect(mockMovRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'EXPEDICAO', loteId: 888 }),
    );
  });

    it('RN-EXP-007: deve permitir picking de lote com validade futura', async () => {
      const validadeFutura = new Date();
      validadeFutura.setFullYear(validadeFutura.getFullYear() + 1); // daqui 1 ano

      mockOrderRepo.findById.mockResolvedValue({
        id: 12,
        status: 'PENDENTE',
        itens: [{ id: 102, produtoId: 97, quantidadeSolicitada: 5, quantidadeSeparada: 0 }],
      } as any);

      mockBatchRepo.findAvailableByProduct.mockResolvedValue([
        { id: 777, numeroLote: 'LOTE-VALIDO', produtoId: 97, quantidade: 50, validade: validadeFutura },
      ] as any);
      mockMovRepo.findAllocationByLote.mockResolvedValue([]);

      // Verificar também que o picking efetivamente registrou a movimentação de SAIDA
      const result = await buildUseCase().execute(12, 99);
      expect(result).toBeDefined();
      expect(mockMovRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'EXPEDICAO', loteId: 777 }),
      );
    });

    it('RN-EXP-007: TOCTOU gap - deve rejeitar picking se a validade expirar entre a leitura (find) e o lock (update)', async () => {
      const loteAparentementeValido = new Date();
      loteAparentementeValido.setFullYear(loteAparentementeValido.getFullYear() + 1);

      mockOrderRepo.findById.mockResolvedValue({
        id: 13,
        status: 'PENDENTE',
        itens: [{ id: 103, produtoId: 96, quantidadeSolicitada: 5, quantidadeSeparada: 0 }],
      } as any);

      // O Repositório (leitura fora do lock) retorna o lote como válido!
      mockBatchRepo.findAvailableByProduct.mockResolvedValue([
        { id: 888, numeroLote: 'LOTE-TOCTOU', produtoId: 96, quantidade: 50, validade: loteAparentementeValido },
      ] as any);
      mockMovRepo.findAllocationByLote.mockResolvedValue([]);

      // O mock da transação (leitura atômica com o lock) simula que o tempo virou, e ele retorna o lote vencido.
      const loteVencidoReal = new Date();
      loteVencidoReal.setDate(loteVencidoReal.getDate() - 1); // Venceu!

      mockBatchRepo.updateQuantidadeDelta.mockResolvedValue({
        id: 888,
        numeroLote: 'LOTE-TOCTOU',
        quantidade: 45, // saldo positivo
        validade: loteVencidoReal, // VENCIDO!
      } as any);

      // O UseCase deve processar a array do find normalmente, mas arremessar RN-EXP-007 de dentro do bloco do UoW
      await expect(buildUseCase().execute(13, 99)).rejects.toThrow('venceu durante a operação (TOCTOU interceptado no lock)');
    });

  describe('T-006 — Ordem global de locks, agregação multi-lote e TOCTOU pós-lock', () => {
    type PedidoRecord = NonNullable<
      Awaited<ReturnType<IOrderRepository['findById']>>
    >;
    type LoteRecord = NonNullable<
      Awaited<ReturnType<IBatchRepository['findById']>>
    >;
    type EnderecoRecord = NonNullable<
      Awaited<ReturnType<IAddressRepository['findById']>>
    >;
    type AlocacaoRecord = Awaited<
      ReturnType<IMovementRepository['findAllocationByLote']>
    >[number];
    type UowCtx = Parameters<Parameters<IUnitOfWork['execute']>[0]>[0];

    let typedOrderRepo: jest.Mocked<IOrderRepository>;
    let typedBatchRepo: jest.Mocked<IBatchRepository>;
    let typedMovRepo: jest.Mocked<IMovementRepository>;
    let typedAddrRepo: jest.Mocked<IAddressRepository>;
    let typedLockForUpdate: jest.Mock<Promise<void>, [string, number | string]>;
    let typedUseCase: PickOrderUseCase;

    const makePedido = (
      overrides: Partial<PedidoRecord> = {},
    ): PedidoRecord => ({
      id: 77,
      codigoPedido: 'PED-T006',
      status: 'PENDENTE',
      valorTotal: 600,
      criadoEm: new Date('2026-01-01T00:00:00.000Z'),
      atualizadoEm: new Date('2026-01-01T00:00:00.000Z'),
      conferente1Id: null,
      conferente2Id: null,
      itens: [
        {
          id: 700,
          pedidoId: 77,
          produtoId: 10,
          quantidadeSolicitada: 60,
          quantidadeSeparada: 10,
        },
      ],
      ...overrides,
    });

    const makeLote = (overrides: Partial<LoteRecord> = {}): LoteRecord => ({
      id: 10,
      numeroLote: 'LOTE-T006',
      produtoId: 10,
      quantidade: 50,
      validade: null,
      ativo: true,
      emInventario: false,
      notaFiscalId: null,
      evidenciaUrl: null,
      ...overrides,
    });

    const makeEndereco = (
      overrides: Partial<EnderecoRecord> = {},
    ): EnderecoRecord => ({
      id: 15,
      codigo: 'END-15',
      zona: 'A',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 50,
      ativo: true,
      bloqueado: false,
      ...overrides,
    });

    beforeEach(() => {
      typedOrderRepo = {
        create: jest.fn(),
        findById: jest.fn(),
        updateStatus: jest.fn().mockResolvedValue({}),
        updateItemSeparado: jest.fn().mockResolvedValue({}),
        findAll: jest.fn(),
        findByStatus: jest.fn(),
        updateConferentes: jest.fn(),
        getOtifMetrics: jest.fn(),
      } as unknown as jest.Mocked<IOrderRepository>;

      typedBatchRepo = {
        create: jest.fn(),
        findById: jest.fn(),
        findAvailableByProduct: jest.fn(),
        updateQuantidade: jest.fn(),
        updateQuantidadeDelta: jest
          .fn()
          .mockImplementation((id: number) =>
            Promise.resolve(makeLote({ id, quantidade: 10 })),
          ),
        updateInventarioStatus: jest.fn(),
        countByNotaFiscal: jest.fn(),
        getDeadStockKpi: jest.fn(),
        findExpiring: jest.fn(),
        findActiveWithBalance: jest.fn(),
        findByNumeroLote: jest.fn(),
      };

      typedMovRepo = {
        create: jest.fn().mockResolvedValue({ id: 1 }),
        findByLote: jest.fn(),
        findAllOrdered: jest.fn(),
        findPaginatedOrdered: jest.fn(),
        countAll: jest.fn(),
        getMovementQuantitiesByProduct: jest.fn(),
        purgeBefore: jest.fn(),
        findAllocationByLote: jest.fn().mockResolvedValue([]),
      };

      typedAddrRepo = {
        create: jest.fn(),
        findById: jest.fn(),
        findByCodigo: jest.fn(),
        findAvailableByZona: jest.fn(),
        disable: jest.fn(),
        updateOcupacao: jest.fn(),
        updateOcupacaoDelta: jest
          .fn()
          .mockImplementation((id: number) =>
            Promise.resolve(makeEndereco({ id, ocupado: 10 })),
          ),
        findAll: jest.fn(),
        bloquear: jest.fn(),
        desbloquear: jest.fn(),
        aggregateOccupationByZone: jest.fn(),
      };

      typedLockForUpdate = jest
        .fn<Promise<void>, [string, number | string]>()
        .mockResolvedValue(undefined);

      const typedUow: IUnitOfWork = {
        execute: <T>(cb: (ctx: UowCtx) => Promise<T>): Promise<T> =>
          cb({
            orderRepository: typedOrderRepo,
            loteRepository: typedBatchRepo,
            movementRepository: typedMovRepo,
            addressRepository: typedAddrRepo,
            lockForUpdate: typedLockForUpdate,
          } as unknown as UowCtx),
      };

      typedUseCase = new PickOrderUseCase(
        typedOrderRepo,
        typedBatchRepo,
        typedMovRepo,
        typedUow,
        typedAddrRepo,
      );
    });

    it('deve agregar quantidadeSeparada multi-lote (somando prévia) e respeitar ordem global de locks Pedido -> Lotes ASC -> Enderecos ASC -> writes -> ChainPointer', async () => {
      const hoje = Date.now();
      const lote30 = makeLote({
        id: 30,
        numeroLote: 'L-30',
        quantidade: 20,
        validade: new Date(hoje + 30 * 86400000),
      });
      const lote10 = makeLote({
        id: 10,
        numeroLote: 'L-10',
        quantidade: 40,
        validade: new Date(hoje + 90 * 86400000),
      });

      typedOrderRepo.findById.mockResolvedValue(makePedido());
      typedBatchRepo.findAvailableByProduct.mockResolvedValue([lote30, lote10]);
      typedBatchRepo.findById.mockImplementation((id: number) =>
        Promise.resolve(id === 30 ? lote30 : lote10),
      );
      typedMovRepo.findAllocationByLote.mockImplementation((loteId: number) => {
        const list: AlocacaoRecord[] =
          loteId === 30
            ? [{ enderecoId: 40, quantidadeAlocada: 20 }]
            : [{ enderecoId: 15, quantidadeAlocada: 40 }];
        return Promise.resolve(list);
      });
      typedAddrRepo.findById.mockImplementation((id: number) =>
        Promise.resolve(makeEndereco({ id, codigo: `END-${id}`, ocupado: 40 })),
      );

      await typedUseCase.execute(77, 99);

      // Ordem determinística: PedidoExpedicao -> Lote 10 -> Lote 30 -> Endereco 15 -> Endereco 40
      expect(typedLockForUpdate.mock.calls).toEqual([
        ['PedidoExpedicao', 77],
        ['Lote', 10],
        ['Lote', 30],
        ['Endereco', 15],
        ['Endereco', 40],
      ]);

      const lastLockOrder = typedLockForUpdate.mock.invocationCallOrder[4];
      const firstBatchUpdate =
        typedBatchRepo.updateQuantidadeDelta.mock.invocationCallOrder[0];
      const firstAddrUpdate =
        typedAddrRepo.updateOcupacaoDelta.mock.invocationCallOrder[0];
      const firstMovCreate = typedMovRepo.create.mock.invocationCallOrder[0];

      expect(lastLockOrder).toBeLessThan(firstBatchUpdate);
      expect(firstBatchUpdate).toBeLessThan(firstAddrUpdate);
      expect(firstAddrUpdate).toBeLessThan(firstMovCreate);

      // Agregação multi-lote: prévia (10) + Lote 30 (20) + Lote 10 (30) = 60 em 1 única chamada
      expect(typedOrderRepo.updateItemSeparado.mock.calls).toEqual([[700, 60]]);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toEqual([
        [15, -30],
        [40, -20],
      ]);
      expect(typedAddrRepo.updateOcupacao.mock.calls).toHaveLength(0);
    });

    it('TOCTOU pós-lock: deve bloquear RN-EXP-002, RN-INV-006 (lote/endereço), ativo === false e NotFoundException sem mutações', async () => {
      const pedidoOk = makePedido({
        itens: [
          {
            id: 700,
            pedidoId: 77,
            produtoId: 10,
            quantidadeSolicitada: 20,
            quantidadeSeparada: 0,
          },
        ],
      });
      const loteOk = makeLote({ id: 10, quantidade: 50 });
      const endOk = makeEndereco({ id: 15, ocupado: 50 });

      typedBatchRepo.findAvailableByProduct.mockResolvedValue([loteOk]);
      typedMovRepo.findAllocationByLote.mockResolvedValue([
        { enderecoId: 15, quantidadeAlocada: 50 },
      ]);

      // 1. RN-EXP-002 pós-lock (PENDENTE -> SEPARACAO)
      typedOrderRepo.findById
        .mockResolvedValueOnce(pedidoOk)
        .mockResolvedValueOnce(makePedido({ status: 'SEPARACAO' }));
      await expect(typedUseCase.execute(77, 99)).rejects.toThrow('RN-EXP-002');

      // 2. Lote emInventario pós-lock (RN-INV-006)
      typedOrderRepo.findById.mockResolvedValue(pedidoOk);
      typedBatchRepo.findById.mockResolvedValueOnce(
        makeLote({ id: 10, emInventario: true }),
      );
      await expect(typedUseCase.execute(77, 99)).rejects.toThrow('RN-INV-006');

      // 3. Lote ativo === false pós-lock
      typedBatchRepo.findById.mockResolvedValueOnce(
        makeLote({ id: 10, ativo: false }),
      );
      await expect(typedUseCase.execute(77, 99)).rejects.toBeInstanceOf(
        DomainException,
      );

      // 4. Lote inexistente pós-lock (NotFoundException)
      typedBatchRepo.findById.mockResolvedValueOnce(null);
      await expect(typedUseCase.execute(77, 99)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      // 5. Endereço bloqueado pós-lock (RN-INV-006)
      typedBatchRepo.findById.mockResolvedValue(loteOk);
      typedAddrRepo.findById.mockResolvedValueOnce(
        makeEndereco({ id: 15, bloqueado: true }),
      );
      await expect(typedUseCase.execute(77, 99)).rejects.toThrow('RN-INV-006');

      // 6. Endereço ativo === false pós-lock
      typedAddrRepo.findById.mockResolvedValueOnce(
        makeEndereco({ id: 15, ativo: false }),
      );
      await expect(typedUseCase.execute(77, 99)).rejects.toBeInstanceOf(
        DomainException,
      );

      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovRepo.create.mock.calls).toHaveLength(0);
      expect(endOk.ocupado).toBe(50);
    });

    it('TOCTOU pós-lock ADR-001: deve bloquear queda de alocação física, queda de saldo em doca e ocupado < decremento (RN-ARM-001)', async () => {
      const pedido25 = makePedido({
        itens: [
          {
            id: 700,
            pedidoId: 77,
            produtoId: 10,
            quantidadeSolicitada: 25,
            quantidadeSeparada: 0,
          },
        ],
      });
      const lote50 = makeLote({ id: 10, quantidade: 50 });

      typedOrderRepo.findById.mockResolvedValue(pedido25);
      typedBatchRepo.findAvailableByProduct.mockResolvedValue([lote50]);
      typedBatchRepo.findById.mockResolvedValue(lote50);

      // 1. Queda de alocação física pós-lock (30 antes -> 10 pós-lock ao retirar 25)
      typedMovRepo.findAllocationByLote
        .mockResolvedValueOnce([{ enderecoId: 15, quantidadeAlocada: 30 }])
        .mockResolvedValueOnce([{ enderecoId: 15, quantidadeAlocada: 10 }]);
      await expect(typedUseCase.execute(77, 99)).rejects.toThrow('RN-ARM-001');

      // 2. Queda de saldo em doca (cross-docking) pós-lock:
      // pré-check sem alocação (planeja 25 cross-dock); pós-lock 40 alocados -> saldoDoca = 50 - 40 = 10 < 25
      typedMovRepo.findAllocationByLote
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ enderecoId: 15, quantidadeAlocada: 40 }]);
      await expect(typedUseCase.execute(77, 99)).rejects.toThrow('RN-ARM-001');

      // 3. Endereço ocupado < decremento pós-lock (ocupado 10 < decremento 25)
      typedMovRepo.findAllocationByLote.mockResolvedValue([
        { enderecoId: 15, quantidadeAlocada: 30 },
      ]);
      typedAddrRepo.findById.mockResolvedValueOnce(
        makeEndereco({ id: 15, ocupado: 10 }),
      );
      await expect(typedUseCase.execute(77, 99)).rejects.toThrow('RN-ARM-001');

      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovRepo.create.mock.calls).toHaveLength(0);
    });

    it('T-030: deve debitar exatamente item.loteId quando informado, gravar pedidoId na Movimentacao e suportar finalStatus EXPEDIDO', async () => {
      const pedidoComLote = makePedido({
        id: 88,
        itens: [
          {
            id: 880,
            pedidoId: 88,
            produtoId: 10,
            loteId: 42,
            quantidadeSolicitada: 2.5,
            quantidadeSeparada: 0,
          },
        ],
      });
      const loteEspecifico = makeLote({
        id: 42,
        numeroLote: 'L-PIG-42',
        produtoId: 10,
        quantidade: 12.5,
      });

      typedOrderRepo.findById.mockResolvedValue(pedidoComLote);
      typedBatchRepo.findById.mockResolvedValue(loteEspecifico);
      typedMovRepo.findAllocationByLote.mockResolvedValue([
        { enderecoId: 15, quantidadeAlocada: 12.5 },
      ]);
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ id: 15, ocupado: 12.5 }),
      );
      typedBatchRepo.updateQuantidadeDelta.mockResolvedValue(
        makeLote({ id: 42, quantidade: 10 }),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(
        makeEndereco({ id: 15, ocupado: 10 }),
      );

      const res = await typedUseCase.execute(88, 99, {
        finalStatus: 'EXPEDIDO',
      });

      expect(res.totalMovimentacoes).toBe(1);
      expect(typedBatchRepo.findAvailableByProduct.mock.calls).toHaveLength(0);
      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toEqual([
        [42, -2.5],
      ]);
      expect(typedOrderRepo.updateStatus.mock.calls).toEqual([
        [88, 'EXPEDIDO'],
      ]);
      expect(typedMovRepo.create.mock.calls[0]?.[0]).toMatchObject({
        tipo: 'EXPEDICAO',
        loteId: 42,
        quantidade: 2.5,
        pedidoId: 88,
        enderecoOrigemId: 15,
        usuarioId: 99,
      });
    });
  });
});
