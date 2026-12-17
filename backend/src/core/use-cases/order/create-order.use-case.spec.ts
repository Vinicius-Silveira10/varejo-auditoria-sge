import { CreateOrderUseCase } from './create-order.use-case';
import { IOrderRepository } from '../../interfaces/repositories/i-order.repository';
import { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IClientRepository } from '../../interfaces/repositories/i-client.repository';
import {
  DomainException,
  NotFoundException,
} from '../../exceptions/domain.exception';

describe('CreateOrderUseCase', () => {
  let useCase: CreateOrderUseCase;
  let orderRepository: jest.Mocked<IOrderRepository>;
  let productRepository: jest.Mocked<IProductRepository>;

  beforeEach(() => {
    orderRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
      updateConferentes: jest.fn(),
      findAll: jest.fn(),
    } as any;

    productRepository = {
      findById: jest.fn(),
      findBySku: jest.fn(),
      create: jest.fn(),
      updateCustoMedio: jest.fn(),
      disable: jest.fn(),
    } as any;

    useCase = new CreateOrderUseCase(orderRepository, productRepository);
  });

  it('deve criar um pedido com sucesso', async () => {
    const dto = {
      codigoPedido: 'ORD-001',
      itens: [{ produtoId: 1, quantidadeSolicitada: 10 }],
    };

    productRepository.findById.mockResolvedValue({
      id: 1,
      sku: 'PROD1',
      nome: 'Produto 1',
    } as any);
    orderRepository.create.mockResolvedValue({
      id: 1,
      ...dto,
      status: 'CRIADO',
      itens: [],
    } as any);

    const result = await useCase.execute(dto);

    expect(result.id).toBe(1);
    expect(orderRepository.create).toHaveBeenCalled();
  });

  it('deve lançar erro se o produto não existir', async () => {
    const dto = {
      codigoPedido: 'ORD-002',
      itens: [{ produtoId: 999, quantidadeSolicitada: 10 }],
    };

    productRepository.findById.mockResolvedValue(null);

    await expect(useCase.execute(dto)).rejects.toBeInstanceOf(NotFoundException);
    await expect(useCase.execute(dto)).rejects.toThrow(
      'Produto com ID 999 não encontrado',
    );
  });

  describe('T-030: validacoes de clienteId, destino e loteId opcional', () => {
    let batchRepository: jest.Mocked<IBatchRepository>;
    let clientRepository: jest.Mocked<IClientRepository>;
    let fullUseCase: CreateOrderUseCase;

    beforeEach(() => {
      batchRepository = {
        findById: jest.fn(),
      } as unknown as jest.Mocked<IBatchRepository>;
      clientRepository = {
        findById: jest.fn(),
      } as unknown as jest.Mocked<IClientRepository>;
      fullUseCase = new CreateOrderUseCase(
        orderRepository,
        productRepository,
        batchRepository,
        clientRepository,
      );
    });

    it('deve validar cliente ativo e lote pertencente ao produto (nao vencido) e persistir clienteId/destino/loteId', async () => {
      clientRepository.findById.mockResolvedValue({
        id: 1,
        nome: 'Tintas Fortal',
        documento: null,
        telefone: null,
        email: null,
        cidade: 'Fortaleza',
        ativo: true,
        criadoEm: new Date(),
      });
      productRepository.findById.mockResolvedValue({ id: 10 } as never);
      batchRepository.findById.mockResolvedValue({
        id: 20,
        numeroLote: 'L-20',
        produtoId: 10,
        quantidade: 12.5,
        validade: new Date('2099-01-01'),
        ativo: true,
        emInventario: false,
        notaFiscalId: null,
        evidenciaUrl: null,
      });
      orderRepository.create.mockResolvedValue({
        id: 5,
        codigoPedido: 'PED-T030',
        clienteId: 1,
        destino: 'Fortaleza - CE',
        status: 'PENDENTE',
        valorTotal: 0,
        conferente1Id: null,
        conferente2Id: null,
        criadoEm: new Date(),
        atualizadoEm: new Date(),
        itens: [],
      });

      const res = await fullUseCase.execute({
        codigoPedido: 'PED-T030',
        clienteId: 1,
        destino: '  Fortaleza - CE  ',
        itens: [{ produtoId: 10, loteId: 20, quantidadeSolicitada: 2.5 }],
      });

      expect(res.id).toBe(5);
      expect(orderRepository.create).toHaveBeenCalledWith({
        codigoPedido: 'PED-T030',
        clienteId: 1,
        destino: 'Fortaleza - CE',
        itens: [{ produtoId: 10, loteId: 20, quantidadeSolicitada: 2.5 }],
      });
    });

    it('deve rejeitar cliente inativo, lote de outro produto e lote vencido (RN-EXP-007)', async () => {
      clientRepository.findById.mockResolvedValueOnce({
        id: 2,
        nome: 'Cliente Inativo',
        documento: null,
        telefone: null,
        email: null,
        cidade: null,
        ativo: false,
        criadoEm: new Date(),
      });
      await expect(
        fullUseCase.execute({
          codigoPedido: 'PED-ERR-1',
          clienteId: 2,
          itens: [{ produtoId: 10, quantidadeSolicitada: 1 }],
        }),
      ).rejects.toBeInstanceOf(DomainException);

      // Lote de outro produto
      productRepository.findById.mockResolvedValue({ id: 10 } as never);
      batchRepository.findById.mockResolvedValueOnce({
        id: 99,
        numeroLote: 'L-OUTRO',
        produtoId: 999,
        quantidade: 10,
        validade: null,
        ativo: true,
        emInventario: false,
        notaFiscalId: null,
        evidenciaUrl: null,
      });
      await expect(
        fullUseCase.execute({
          codigoPedido: 'PED-ERR-2',
          itens: [{ produtoId: 10, loteId: 99, quantidadeSolicitada: 1 }],
        }),
      ).rejects.toThrow(/não pertence ao produto/);

      // Lote vencido (RN-EXP-007)
      batchRepository.findById.mockResolvedValueOnce({
        id: 98,
        numeroLote: 'L-VENCIDO',
        produtoId: 10,
        quantidade: 10,
        validade: new Date('2020-01-01'),
        ativo: true,
        emInventario: false,
        notaFiscalId: null,
        evidenciaUrl: null,
      });
      await expect(
        fullUseCase.execute({
          codigoPedido: 'PED-ERR-3',
          itens: [{ produtoId: 10, loteId: 98, quantidadeSolicitada: 1 }],
        }),
      ).rejects.toThrow(/RN-EXP-007/);
    });
  });
});
