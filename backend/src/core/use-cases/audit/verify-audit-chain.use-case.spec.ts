import { VerifyAuditChainUseCase } from './verify-audit-chain.use-case';
import { HashService } from '../../../infrastructure/security/hash.service';

describe('VerifyAuditChainUseCase', () => {
  let useCase: VerifyAuditChainUseCase;
  let hashService: HashService;

  beforeEach(() => {
    hashService = new HashService();
    useCase = new VerifyAuditChainUseCase(hashService);
  });

  it('deve validar cadeia íntegra (3 registros encadeados)', async () => {
    // Simula a criação de 3 registros encadeados corretamente
    const payload1 = { tipo: 'ENTRADA', loteId: 1, quantidade: 10 };
    const payload2 = { tipo: 'SAIDA', loteId: 1, quantidade: 5 };
    const payload3 = { tipo: 'ENTRADA', loteId: 2, quantidade: 20 };

    const hash1 = hashService.generateHash(payload1, null);
    const hash2 = hashService.generateHash(payload2, hash1);
    const hash3 = hashService.generateHash(payload3, hash2);

    const records = [
      { id: 1, ...payload1, hash: hash1, previousHash: null },
      { id: 2, ...payload2, hash: hash2, previousHash: hash1 },
      { id: 3, ...payload3, hash: hash3, previousHash: hash2 },
    ];

    const mockRepo = {
      countAll: jest.fn().mockResolvedValue(records.length),
      findPaginatedOrdered: jest.fn().mockResolvedValue(records),
    };

    const result = await useCase.verify('Movimentacao', mockRepo);

    expect(result.integridadeOk).toBe(true);
    expect(result.falhas).toHaveLength(0);
    expect(result.totalRegistros).toBe(3);
  });

  it('deve detectar adulteração de dados (quantidade alterada no registro 2)', async () => {
    const payload1 = { tipo: 'ENTRADA', loteId: 1, quantidade: 10 };
    const payload2 = { tipo: 'SAIDA', loteId: 1, quantidade: 5 };
    const payload3 = { tipo: 'ENTRADA', loteId: 2, quantidade: 20 };

    const hash1 = hashService.generateHash(payload1, null);
    const hash2 = hashService.generateHash(payload2, hash1);
    const hash3 = hashService.generateHash(payload3, hash2);

    // ADULTERAÇÃO: alguém mudou a quantidade de 5 para 50 no registro 2
    const records = [
      { id: 1, ...payload1, hash: hash1, previousHash: null },
      {
        id: 2,
        tipo: 'SAIDA',
        loteId: 1,
        quantidade: 50,
        hash: hash2,
        previousHash: hash1,
      },
      { id: 3, ...payload3, hash: hash3, previousHash: hash2 },
    ];

    const mockRepo = {
      countAll: jest.fn().mockResolvedValue(records.length),
      findPaginatedOrdered: jest.fn().mockResolvedValue(records),
    };

    const result = await useCase.verify('Movimentacao', mockRepo);

    expect(result.integridadeOk).toBe(false);
    expect(result.falhas.length).toBeGreaterThanOrEqual(1);
    // Registro 2 foi adulterado, então seu hash recalculado não bate
    expect(result.falhas[0].registroId).toBe(2);
  });

  it('deve detectar adulteração do hash do registro anterior (corrente quebrada)', async () => {
    const payload1 = { tipo: 'ENTRADA', loteId: 1, quantidade: 10 };
    const payload2 = { tipo: 'SAIDA', loteId: 1, quantidade: 5 };

    const hash1 = hashService.generateHash(payload1, null);
    const hash2 = hashService.generateHash(payload2, hash1);

    // ADULTERAÇÃO: previousHash do registro 2 foi trocado
    const records = [
      { id: 1, ...payload1, hash: hash1, previousHash: null },
      { id: 2, ...payload2, hash: hash2, previousHash: 'HASH_FALSO_INJETADO' },
    ];

    const mockRepo = {
      countAll: jest.fn().mockResolvedValue(records.length),
      findPaginatedOrdered: jest.fn().mockResolvedValue(records),
    };

    const result = await useCase.verify('Movimentacao', mockRepo);

    expect(result.integridadeOk).toBe(false);
    expect(result.falhas.length).toBeGreaterThanOrEqual(1);
    expect(result.falhas[0].registroId).toBe(2);
    expect(result.falhas[0].previousHashArmazenado).toBe('HASH_FALSO_INJETADO');
  });

  it('deve validar cadeia vazia (zero registros)', async () => {
    const mockRepo = {
      countAll: jest.fn().mockResolvedValue(0),
      findPaginatedOrdered: jest.fn().mockResolvedValue([]),
    };

    const result = await useCase.verify('LogCusto', mockRepo);

    expect(result.integridadeOk).toBe(true);
    expect(result.totalRegistros).toBe(0);
    expect(result.falhas).toHaveLength(0);
  });

  it('deve validar cadeia com registro único (GENESIS)', async () => {
    const payload = { produtoId: 1, custoAnterior: 10, custoNovo: 12 };
    const hash = hashService.generateHash(payload, null);

    const records = [{ id: 1, ...payload, hash, previousHash: null }];

    const mockRepo = {
      countAll: jest.fn().mockResolvedValue(records.length),
      findPaginatedOrdered: jest.fn().mockResolvedValue(records),
    };

    const result = await useCase.verify('LogCusto', mockRepo);

    expect(result.integridadeOk).toBe(true);
    expect(result.falhas).toHaveLength(0);
  });

  it('deve detectar quebra de previousHash na virada entre chunk 1 e chunk 2 via cursor', async () => {
    const records: Array<{
      id: number;
      tipo: string;
      loteId: number;
      quantidade: number;
      hash: string;
      previousHash: string | null;
    }> = [];

    let prevHash: string | null = null;
    for (let id = 1; id <= 1002; id++) {
      const payload = { tipo: 'ENTRADA', loteId: 1, quantidade: id };
      const hash = hashService.generateHash(payload, prevHash);
      records.push({
        id,
        ...payload,
        hash,
        previousHash: id === 1001 ? 'HASH_QUEBRADO_VIRADA_CHUNK' : prevHash,
      });
      prevHash = hash;
    }

    const findCursorOrdered = jest.fn((afterId: number, take: number) =>
      Promise.resolve(records.filter((r) => r.id > afterId).slice(0, take)),
    );
    const countAll = jest.fn();
    const findPaginatedOrdered = jest.fn();

    const result = await useCase.verify('Movimentacao', {
      countAll,
      findPaginatedOrdered,
      findCursorOrdered,
    });

    expect(countAll).not.toHaveBeenCalled();
    expect(findPaginatedOrdered).not.toHaveBeenCalled();
    expect(findCursorOrdered).toHaveBeenCalledTimes(2);
    expect(findCursorOrdered).toHaveBeenNthCalledWith(1, 0, 1000);
    expect(findCursorOrdered).toHaveBeenNthCalledWith(2, 1000, 1000);
    expect(result.totalRegistros).toBe(1002);
    expect(result.integridadeOk).toBe(false);
    expect(result.falhas).toHaveLength(1);
    expect(result.falhas[0].registroId).toBe(1001);
    expect(result.falhas[0].previousHashArmazenado).toBe(
      'HASH_QUEBRADO_VIRADA_CHUNK',
    );
    expect(result.falhas[0].previousHashEsperado).toBe(records[999].hash);
  });

  it('T-027: deve omitir defensivamente pedidoId quando null/undefined e preservar quando preenchido na verificacao SHA-256', async () => {
    const payloadLegado = { tipo: 'ENTRADA', loteId: 1, quantidade: 12.5 };
    const hash1 = hashService.generateHash(payloadLegado, null);

    const payloadComPedido = {
      tipo: 'EXPEDICAO',
      loteId: 1,
      quantidade: 1.375,
      pedidoId: 42,
    };
    const hash2 = hashService.generateHash(payloadComPedido, hash1);

    const records = [
      {
        id: 1,
        ...payloadLegado,
        pedidoId: null, // vindo sem passar pelo mapToDomain
        hash: hash1,
        previousHash: null,
      },
      {
        id: 2,
        ...payloadComPedido,
        hash: hash2,
        previousHash: hash1,
      },
    ];

    const result = await useCase.verify('Movimentacao', {
      countAll: jest.fn().mockResolvedValue(records.length),
      findPaginatedOrdered: jest.fn().mockResolvedValue(records),
    });

    expect(result.integridadeOk).toBe(true);
    expect(result.totalRegistros).toBe(2);
    expect(result.falhas).toHaveLength(0);
  });
});
