import { IInventoryCountRepository } from '../../interfaces/repositories/i-inventory-count.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { RequestAdjustmentUseCase } from '../adjustment/request-adjustment.use-case';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import {
  ConflictException,
  NotFoundException,
} from '../../exceptions/domain.exception';

export interface RegisterCountDto {
  contagemId: number;
  quantidadeFisica: number;
  usuarioId: number;
  isRecontagem?: boolean; // RN-INV-002: true se for segunda contagem
}

export class RegisterCountUseCase {
  constructor(
    private readonly inventoryCountRepository: IInventoryCountRepository,
    private readonly batchRepository: IBatchRepository,
    private readonly requestAdjustmentUseCase: RequestAdjustmentUseCase,
    private readonly addressRepository: IAddressRepository,
    private readonly movementRepository: IMovementRepository,
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute(dto: RegisterCountDto) {
    // Pré-checagem fail-fast fora do UnitOfWork
    const contagem = await this.inventoryCountRepository.findById(
      dto.contagemId,
    );

    if (!contagem) {
      throw new NotFoundException('Contagem não encontrada.');
    }

    if (contagem.status !== 'PENDENTE') {
      throw new ConflictException('Esta contagem já foi registrada.');
    }

    return await this.unitOfWork.execute(async (ctx) => {
      // Ordem global: ContagemInventario -> Lote -> Endereco
      await ctx.lockForUpdate('ContagemInventario', dto.contagemId);

      const contagemAtual = await ctx.inventoryCountRepository.findById(
        dto.contagemId,
      );
      if (!contagemAtual) {
        throw new NotFoundException('Contagem não encontrada.');
      }
      if (contagemAtual.status !== 'PENDENTE') {
        throw new ConflictException('Esta contagem já foi registrada.');
      }

      const delta = dto.quantidadeFisica - contagemAtual.quantidadeTeorica;
      const deltaPercent =
        contagemAtual.quantidadeTeorica > 0
          ? Math.abs(delta / contagemAtual.quantidadeTeorica) * 100
          : delta !== 0
            ? 100
            : 0;

      let status = 'CONCLUIDO';
      let recontagemExigida = false;

      if (delta !== 0) {
        // RN-INV-002: Recontagem obrigatória se Δ > 0,5%
        if (deltaPercent > 0.5 && !dto.isRecontagem) {
          status = 'RECONTAGEM';
          recontagemExigida = true;
        } else {
          status = 'DIVERGENTE';
        }
      }

      await ctx.lockForUpdate('Lote', contagemAtual.loteId);

      let enderecoId: number | null | undefined;
      if (!recontagemExigida) {
        const movements = await ctx.movementRepository.findByLote(
          contagemAtual.loteId,
        );
        const lastMov = movements.find(
          (m) => m.enderecoDestinoId || m.enderecoOrigemId,
        );
        enderecoId = lastMov?.enderecoDestinoId || lastMov?.enderecoOrigemId;
        if (enderecoId) {
          await ctx.lockForUpdate('Endereco', enderecoId);
        }
      }

      const contagemAtualizada = await ctx.inventoryCountRepository.updateCount(
        contagemAtual.id ?? dto.contagemId,
        dto.quantidadeFisica,
        status,
      );

      // RN-INV-006: Desbloqueia lote/endereço ANTES de solicitar ajuste
      if (!recontagemExigida) {
        if (enderecoId) {
          await ctx.addressRepository.desbloquear(enderecoId);
        }
        await ctx.loteRepository.updateInventarioStatus(
          contagemAtual.loteId,
          false,
        );
      }

      let ajusteResult: unknown = null;
      if (status === 'DIVERGENTE') {
        const adjustmentPayload = {
          loteId: contagemAtual.loteId,
          quantidadeDelta: delta,
          motivo: 'Divergência de Inventário',
          solicitanteId: dto.usuarioId,
        };
        if (this.requestAdjustmentUseCase instanceof RequestAdjustmentUseCase) {
          ajusteResult = await new RequestAdjustmentUseCase(
            ctx.adjustmentRepository,
            ctx.loteRepository,
            ctx.produtoRepository,
          ).execute(adjustmentPayload);
        } else {
          const fallback = this.requestAdjustmentUseCase as Pick<
            RequestAdjustmentUseCase,
            'execute'
          >;
          ajusteResult = await fallback.execute(adjustmentPayload);
        }
      }

      return {
        contagem: contagemAtualizada,
        ajusteSugerido: ajusteResult,
        recontagemExigida,
      };
    });
  }
}
