-- CreateIndex
CREATE INDEX "NotaFiscal_status_dataEmissao_idx" ON "NotaFiscal"("status", "dataEmissao");

-- CreateIndex
CREATE INDEX "ItemNfe_notaFiscalId_idx" ON "ItemNfe"("notaFiscalId");

-- CreateIndex
CREATE INDEX "Lote_produtoId_ativo_emInventario_validade_idx" ON "Lote"("produtoId", "ativo", "emInventario", "validade");

-- CreateIndex
CREATE INDEX "Lote_notaFiscalId_idx" ON "Lote"("notaFiscalId");

-- CreateIndex
CREATE INDEX "Lote_ativo_validade_idx" ON "Lote"("ativo", "validade");

-- CreateIndex
CREATE INDEX "Lote_numeroLote_idx" ON "Lote"("numeroLote");

-- CreateIndex
CREATE INDEX "Endereco_tipoZona_ativo_bloqueado_ocupado_idx" ON "Endereco"("tipoZona", "ativo", "bloqueado", "ocupado");

-- CreateIndex
CREATE INDEX "Movimentacao_loteId_tipo_idx" ON "Movimentacao"("loteId", "tipo");

-- CreateIndex
CREATE INDEX "Movimentacao_loteId_criadoEm_idx" ON "Movimentacao"("loteId", "criadoEm");

-- CreateIndex
CREATE INDEX "Movimentacao_tipo_criadoEm_idx" ON "Movimentacao"("tipo", "criadoEm");

-- CreateIndex
CREATE INDEX "Movimentacao_criadoEm_idx" ON "Movimentacao"("criadoEm");

-- CreateIndex
CREATE INDEX "Movimentacao_enderecoOrigemId_idx" ON "Movimentacao"("enderecoOrigemId");

-- CreateIndex
CREATE INDEX "Movimentacao_enderecoDestinoId_idx" ON "Movimentacao"("enderecoDestinoId");

-- CreateIndex
CREATE INDEX "Movimentacao_usuarioId_idx" ON "Movimentacao"("usuarioId");

-- CreateIndex
CREATE INDEX "AjusteEstoque_statusAprovacao_criadoEm_idx" ON "AjusteEstoque"("statusAprovacao", "criadoEm");

-- CreateIndex
CREATE INDEX "AjusteEstoque_loteId_idx" ON "AjusteEstoque"("loteId");

-- CreateIndex
CREATE INDEX "AjusteEstoque_solicitanteId_idx" ON "AjusteEstoque"("solicitanteId");

-- CreateIndex
CREATE INDEX "AjusteEstoque_aprovadorId_idx" ON "AjusteEstoque"("aprovadorId");

-- CreateIndex
CREATE INDEX "LogCusto_produtoId_criadoEm_idx" ON "LogCusto"("produtoId", "criadoEm");

-- CreateIndex
CREATE INDEX "LogCusto_criadoEm_idx" ON "LogCusto"("criadoEm");

-- CreateIndex
CREATE INDEX "ContagemInventario_loteId_status_criadoEm_idx" ON "ContagemInventario"("loteId", "status", "criadoEm");

-- CreateIndex
CREATE INDEX "ContagemInventario_status_criadoEm_idx" ON "ContagemInventario"("status", "criadoEm");

-- CreateIndex
CREATE INDEX "ContagemInventario_usuarioId_idx" ON "ContagemInventario"("usuarioId");

-- CreateIndex
CREATE INDEX "PedidoExpedicao_status_criadoEm_idx" ON "PedidoExpedicao"("status", "criadoEm");

-- CreateIndex
CREATE INDEX "PedidoExpedicao_conferente1Id_idx" ON "PedidoExpedicao"("conferente1Id");

-- CreateIndex
CREATE INDEX "PedidoExpedicao_conferente2Id_idx" ON "PedidoExpedicao"("conferente2Id");

-- CreateIndex
CREATE INDEX "ItemPedido_pedidoId_idx" ON "ItemPedido"("pedidoId");

-- CreateIndex
CREATE INDEX "ItemPedido_produtoId_idx" ON "ItemPedido"("produtoId");

