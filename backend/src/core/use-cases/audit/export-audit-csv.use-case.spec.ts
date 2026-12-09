import { ExportAuditCsvUseCase } from './export-audit-csv.use-case';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { ILogCustoRepository } from '../../interfaces/repositories/i-log-custo.repository';
import * as crypto from 'crypto';

describe('ExportAuditCsvUseCase (LGPD & Security)', () => {
  let useCase: ExportAuditCsvUseCase;
  let mockMovementRepo: jest.Mocked<IMovementRepository>;
  let mockLogCustoRepo: jest.Mocked<ILogCustoRepository>;

  beforeEach(() => {
    mockMovementRepo = {
      findAllOrdered: jest.fn().mockResolvedValue([
        {
          id: 1,
          tipo: 'ENTRADA',
          loteId: 10,
          quantidade: 50,
          usuarioId: 100,
          criadoEm: new Date('2026-07-01T10:00:00Z'),
          hash: 'mov-hash-1',
          previousHash: null,
          usuario: { email: 'operator@nexus.com', nome: 'Operador' },
        },
      ]),
      create: jest.fn(),
      findByLote: jest.fn(),
      findPaginatedOrdered: jest.fn(),
      countAll: jest.fn(),
      getMovementQuantitiesByProduct: jest.fn(),
      purgeBefore: jest.fn(),
      findAllocationByLote: jest.fn(),
    };

    mockLogCustoRepo = {
      findAllOrdered: jest.fn().mockResolvedValue([
        {
          id: 1,
          produtoId: 2,
          custoAnterior: 10,
          custoNovo: 12,
          quantidadeAnterior: 100,
          quantidadeNova: 150,
          motivo: 'Recebimento',
          criadoEm: new Date('2026-07-01T11:00:00Z'),
          hash: 'cost-hash-1',
          previousHash: 'prev-cost-hash',
        },
      ]),
      create: jest.fn(),
      findByProdutoId: jest.fn(),
      findPaginatedOrdered: jest.fn(),
      countAll: jest.fn(),
      purgeBefore: jest.fn(),
    };

    useCase = new ExportAuditCsvUseCase(mockMovementRepo, mockLogCustoRepo);
  });

  it('deve exportar logs de auditoria formatados em CSV com pseudonimização do usuário (LGPD)', async () => {
    const csvContent = await useCase.execute();

    expect(mockMovementRepo.findAllOrdered).toHaveBeenCalled();
    expect(mockLogCustoRepo.findAllOrdered).toHaveBeenCalled();

    const lines = csvContent.split('\n');
    expect(lines[0]).toBe(
      'TipoLog,Data,TargetId,Quantidade,CustoMedio,UsuarioAnonimizado,Hash,HashAnterior',
    );

    // Linha de movimentação pseudonimizada
    const movLine = lines[1];
    expect(movLine).toContain('MOVIMENTACAO_ENTRADA');
    expect(movLine).toContain('Lote 10');
    expect(movLine).toContain('50');

    // Valida que o email puro do usuário NÃO está no CSV
    expect(movLine).not.toContain('operator@nexus.com');
    expect(movLine).not.toContain('Operador');

    // Valida que o hash SHA-256 (do email + salt) está presente (comprimento de 16 caracteres substring)
    const salt = 'SGE_SALT_LGPD_2026';
    const expectedHash = crypto
      .createHash('sha256')
      .update('operator@nexus.com' + salt)
      .digest('hex')
      .substring(0, 16);
    expect(movLine).toContain(expectedHash);

    // Linha de log de custo
    const costLine = lines[2];
    expect(costLine).toContain('CUSTO_UPDATE');
    expect(costLine).toContain('Produto 2');
    expect(costLine).toContain('12');
    expect(costLine).toContain('SISTEMA');
    expect(costLine).toContain('cost-hash-1');
    expect(costLine).toContain('prev-cost-hash');
  });

  it('deve fazer streaming CSV multi-chunk por cursor (chunkSize=2 com 5 movimentacoes)', async () => {
    const movs = Array.from({ length: 5 }, (_, idx) => ({
      id: idx + 1,
      tipo: 'ENTRADA',
      loteId: 10 + idx,
      quantidade: 10 * (idx + 1),
      usuarioId: 100 + idx,
      criadoEm: new Date(`2026-07-0${idx + 1}T10:00:00Z`),
      hash: `mov-hash-${idx + 1}`,
      previousHash: idx === 0 ? null : `mov-hash-${idx}`,
    }));

    const findMovCursor = jest.fn(
      (afterId: number, take: number) =>
        Promise.resolve(
          movs.filter((m) => m.id > afterId).slice(0, take),
        ) as ReturnType<NonNullable<IMovementRepository['findCursorOrdered']>>,
    );
    const findLogCursor = jest.fn(
      () =>
        Promise.resolve([]) as ReturnType<
          NonNullable<ILogCustoRepository['findCursorOrdered']>
        >,
    );
    const findMovAll = jest.fn();
    const findLogAll = jest.fn();

    const cursorUseCase = new ExportAuditCsvUseCase(
      {
        ...mockMovementRepo,
        findAllOrdered: findMovAll,
        findCursorOrdered: findMovCursor,
      },
      {
        ...mockLogCustoRepo,
        findAllOrdered: findLogAll,
        findCursorOrdered: findLogCursor,
      },
    );

    const chunks: string[] = [];
    for await (const chunk of cursorUseCase.generateCsvChunks(2)) {
      chunks.push(chunk);
    }

    expect(findMovAll).not.toHaveBeenCalled();
    expect(findLogAll).not.toHaveBeenCalled();
    expect(findMovCursor).toHaveBeenNthCalledWith(1, 0, 2);
    expect(findMovCursor).toHaveBeenNthCalledWith(2, 2, 2);
    expect(findMovCursor).toHaveBeenNthCalledWith(3, 4, 2);
    expect(findLogCursor).toHaveBeenCalledWith(0, 2);

    const streamedCsv = chunks.join('');
    const lines = streamedCsv.trim().split('\n');
    expect(lines).toHaveLength(6); // cabecalho + 5 movimentacoes
    expect(lines[0]).toBe(
      'TipoLog,Data,TargetId,Quantidade,CustoMedio,UsuarioAnonimizado,Hash,HashAnterior',
    );
    expect(lines[5]).toContain('Lote 14');
    expect(lines[5]).toContain('mov-hash-5');
  });

  it('deve retornar cabecalho identico a execute() quando nao houver registros no streaming', async () => {
    const findMovCursor = jest.fn(() => Promise.resolve([]));
    const findLogCursor = jest.fn(() => Promise.resolve([]));

    const emptyUseCase = new ExportAuditCsvUseCase(
      { ...mockMovementRepo, findCursorOrdered: findMovCursor },
      { ...mockLogCustoRepo, findCursorOrdered: findLogCursor },
    );

    const chunks: string[] = [];
    for await (const chunk of emptyUseCase.generateCsvChunks(2)) {
      chunks.push(chunk);
    }

    const fromExecute = await emptyUseCase.execute();
    const expectedHeader =
      'TipoLog,Data,TargetId,Quantidade,CustoMedio,UsuarioAnonimizado,Hash,HashAnterior';

    expect(chunks.join('')).toBe(expectedHeader);
    expect(fromExecute).toBe(expectedHeader);
  });
});
