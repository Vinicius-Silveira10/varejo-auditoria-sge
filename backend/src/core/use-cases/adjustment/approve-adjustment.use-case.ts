import { IAdjustmentRepository } from '../../interfaces/repositories/i-adjustment.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException, ConflictException } from '../../exceptions/domain.exception';
import { calcularNivelAprovacaoExigido } from '../../domain/adjustment/adjustment.rules';
import { roundKg } from '../../domain/utils/quantity.util';
import { isSingleUserMode } from '../../domain/utils/single-user-mode.util';

export interface ApproveAdjustmentDto {
  ajusteId: number;
  aprovadorId: number;
  aprovadorRole: string;
  aprovado: boolean;
}

export class ApproveAdjustmentUseCase {
  constructor(
    private readonly adjustmentRepository: IAdjustmentRepository,
    private readonly batchRepository: IBatchRepository,
    private readonly productRepository: IProductRepository,
    private readonly movementRepository: IMovementRepository,
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute(dto: ApproveAdjustmentDto) {
    const ajuste = await this.adjustmentRepository.findById(dto.ajusteId);
    if (!ajuste) {
      throw new NotFoundException('Ajuste não encontrado.');
    }

    // Verificação removida daqui e movida para DENTRO da transação atômica

    // RN-REL-004: Segregação de Funções — quem solicita não pode aprovar (flexibilizada em SINGLE_USER_MODE=true)
    if (!isSingleUserMode() && ajuste.solicitanteId === dto.aprovadorId) {
      throw new DomainException(
        'RN-REL-004: Segregação de funções violada. O solicitante não pode aprovar o próprio ajuste.',
      );
    }

    if (!dto.aprovado) {
      const ajusteRejeitado = await this.unitOfWork.execute(async (ctx) => {
        // FIX RACE CONDITION: Adquirir lock na linha do AjusteEstoque antes de prosseguir
        await ctx.lockForUpdate('AjusteEstoque', dto.ajusteId);
        
        // Re-verificar o status atomicamente
        const ajusteAtual = await ctx.adjustmentRepository.findById(dto.ajusteId);
        if (!ajusteAtual) {
          throw new NotFoundException('Ajuste não encontrado.');
        }
        if (ajusteAtual.statusAprovacao !== 'PENDENTE') {
          throw new ConflictException('Este ajuste já foi processado.');
        }

        // Ordem: AjusteEstoque -> Lote -> ChainPointer
        await ctx.lockForUpdate('Lote', ajusteAtual.loteId);

        const atualizado = await ctx.adjustmentRepository.updateStatus(
          dto.ajusteId,
          'REJEITADO',
          dto.aprovadorId,
        );

        await ctx.movementRepository.create({
          tipo: 'AJUSTE_REJEITADO',
          loteId: ajusteAtual.loteId,
          quantidade: ajusteAtual.quantidadeDelta,
          motivo: ajusteAtual.motivo,
          usuarioId: dto.aprovadorId,
          enderecoOrigemId: null,
          enderecoDestinoId: null,
        });

        return atualizado;
      });

      return ajusteRejeitado;
    }

    const lote = await this.batchRepository.findById(ajuste.loteId);
    if (!lote) {
      throw new NotFoundException('Lote não encontrado.');
    }

    if (lote.emInventario) {
      throw new DomainException(
        'RN-INV-006: Lote bloqueado para contagem de inventário. Efetivação de ajustes suspensa.',
      );
    }

    const produto = await this.productRepository.findById(lote.produtoId);
    if (!produto) {
      throw new NotFoundException('Produto não encontrado.');
    }

    // Validação de Alçada (RN-AJU-004) — delegada à função pura do domínio
    const nivelExigido = calcularNivelAprovacaoExigido(
      ajuste.quantidadeDelta,
      ajuste.valorDelta,
      ajuste.saldoTeorico,
    );

    if (nivelExigido === 'GESTOR_CONTROLADORIA') {
      if (dto.aprovadorRole !== 'ADMIN') {
        throw new DomainException(
          'RN-AJU-004: Ajustes acima de 2% ou R$ 1000 exigem aprovação de Controladoria/ADMIN.',
        );
      }
    } else {
      if (dto.aprovadorRole !== 'GESTOR' && dto.aprovadorRole !== 'ADMIN') {
        throw new DomainException('RN-AJU-004: Aprovador deve ser GESTOR ou superior.');
      }
    }

    // RN-AJU-005 / RN-CST-002: Ajustes de estoque NÃO recalculam o Custo Médio Ponderado.
    // O CMP só é alterado em fluxos de entrada real de mercadoria (ex.: recebimento de NF-e).
    // Vide ADR: docs/adr/0001-ajuste-nao-altera-custo-medio.md

    // 4. Executa a aprovação e atualização do saldo de forma ATÔMICA, incluindo a Movimentação
    const ajusteAtualizado = await this.unitOfWork.execute(async (ctx) => {
      // (a) Lock em AjusteEstoque e releitura sob lock
      await ctx.lockForUpdate('AjusteEstoque', dto.ajusteId);
      const ajusteAtual = await ctx.adjustmentRepository.findById(dto.ajusteId);
      if (!ajusteAtual) {
        throw new NotFoundException('Ajuste não encontrado.');
      }
      if (ajusteAtual.statusAprovacao !== 'PENDENTE') {
        throw new ConflictException('Este ajuste já foi processado.');
      }

      // (b) Lock em Lote (ordem: AjusteEstoque -> Lote -> ChainPointer) e releitura sob lock
      await ctx.lockForUpdate('Lote', ajusteAtual.loteId);
      const loteAtual = await ctx.loteRepository.findById(ajusteAtual.loteId);
      if (!loteAtual) {
        throw new NotFoundException('Lote não encontrado.');
      }

      // (c) Revalidar RN-INV-006 sob lock
      if (loteAtual.emInventario) {
        throw new DomainException(
          'RN-INV-006: Lote bloqueado para contagem de inventário. Efetivação de ajustes suspensa.',
        );
      }

      // (d) Validar RN-TRV-002 sob lock (proibir saldo negativo)
      const novoSaldo = roundKg(
        loteAtual.quantidade + ajusteAtual.quantidadeDelta,
      );
      if (novoSaldo < 0) {
        throw new DomainException(
          'RN-TRV-002: Saldo insuficiente no lote. O ajuste resultaria em saldo negativo.',
        );
      }

      // (e) Atualizar saldo atomicamente via delta (sem reutilizar saldo lido fora da transação)
      const loteAtualizado = await ctx.loteRepository.updateQuantidadeDelta(
        loteAtual.id,
        ajusteAtual.quantidadeDelta,
      );
      if (loteAtualizado && loteAtualizado.quantidade < 0) {
        throw new DomainException('RN-TRV-002: Saldo insuficiente no lote.');
      }

      // (f) Atualizar status do ajuste e gerar Movimentação de Auditoria na mesma transação
      const atualizado = await ctx.adjustmentRepository.updateStatus(
        dto.ajusteId,
        'APROVADO',
        dto.aprovadorId,
      );

      await ctx.movementRepository.create({
        tipo: 'AJUSTE',
        loteId: loteAtual.id,
        quantidade: ajusteAtual.quantidadeDelta,
        motivo: ajusteAtual.motivo,
        usuarioId: dto.aprovadorId,
        enderecoOrigemId: null,
        enderecoDestinoId: null,
      });

      return atualizado;
    });

    return ajusteAtualizado;
  }
}
