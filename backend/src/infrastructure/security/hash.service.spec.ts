import { Prisma } from '@prisma/client';
import { HashService } from './hash.service';

describe('HashService (T-027 Prisma.Decimal defensive guard)', () => {
  let service: HashService;

  beforeEach(() => {
    service = new HashService();
  });

  it('deve gerar hash identico para Prisma.Decimal e number equivalentes em kg', () => {
    const hashNumber = service.generateHash(
      { tipo: 'ENTRADA', loteId: 1, quantidade: 12.5 },
      null,
    );
    const hashDecimal = service.generateHash(
      { tipo: 'ENTRADA', loteId: 1, quantidade: new Prisma.Decimal('12.500') },
      null,
    );

    expect(hashDecimal).toBe(hashNumber);
  });

  it('deve normalizar Prisma.Decimal aninhado e fracionario (0.25, 1.375) com determinismo de chaves', () => {
    const hashA = service.generateHash(
      {
        quantidadeNova: new Prisma.Decimal('1.375'),
        quantidadeAnterior: new Prisma.Decimal('0.250'),
        produtoId: 7,
      },
      'prev-hash',
    );
    const hashB = service.generateHash(
      {
        produtoId: 7,
        quantidadeAnterior: 0.25,
        quantidadeNova: 1.375,
      },
      'prev-hash',
    );

    expect(hashA).toBe(hashB);
  });
});
