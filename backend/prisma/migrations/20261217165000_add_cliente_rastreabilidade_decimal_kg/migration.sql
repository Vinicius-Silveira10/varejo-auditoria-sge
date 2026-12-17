-- AlterTable
ALTER TABLE "Produto" ADD COLUMN     "estoqueMinimo" DECIMAL(12,3);

-- AlterTable
ALTER TABLE "ItemNfe" ALTER COLUMN "quantidade" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "Lote" ALTER COLUMN "quantidade" SET DEFAULT 0,
ALTER COLUMN "quantidade" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "Endereco" ALTER COLUMN "capacidade" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "ocupado" SET DEFAULT 0,
ALTER COLUMN "ocupado" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "Movimentacao" ADD COLUMN     "pedidoId" INTEGER,
ALTER COLUMN "quantidade" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "AjusteEstoque" ALTER COLUMN "quantidadeDelta" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "saldoTeorico" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "LogCusto" ALTER COLUMN "quantidadeAnterior" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "quantidadeNova" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "ContagemInventario" ALTER COLUMN "quantidadeFisica" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "quantidadeTeorica" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "PedidoExpedicao" ADD COLUMN     "clienteId" INTEGER,
ADD COLUMN     "destino" TEXT;

-- AlterTable
ALTER TABLE "ItemPedido" ADD COLUMN     "loteId" INTEGER,
ALTER COLUMN "quantidadeSolicitada" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "quantidadeSeparada" SET DEFAULT 0,
ALTER COLUMN "quantidadeSeparada" SET DATA TYPE DECIMAL(12,3);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "documento" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "cidade" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_documento_key" ON "Cliente"("documento");

-- CreateIndex
CREATE INDEX "Cliente_ativo_nome_idx" ON "Cliente"("ativo", "nome");

-- CreateIndex
CREATE INDEX "Movimentacao_pedidoId_idx" ON "Movimentacao"("pedidoId");

-- CreateIndex
CREATE INDEX "PedidoExpedicao_clienteId_idx" ON "PedidoExpedicao"("clienteId");

-- CreateIndex
CREATE INDEX "ItemPedido_loteId_idx" ON "ItemPedido"("loteId");

-- AddForeignKey
ALTER TABLE "Movimentacao" ADD CONSTRAINT "Movimentacao_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "PedidoExpedicao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoExpedicao" ADD CONSTRAINT "PedidoExpedicao_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemPedido" ADD CONSTRAINT "ItemPedido_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "Lote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

