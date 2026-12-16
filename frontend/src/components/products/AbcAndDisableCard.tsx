'use client';

import * as React from 'react';
import { BarChart3, Ban } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  classifyAbc,
  disableProduct,
  type ProductRecord,
} from '@/services/products.service';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function getCurveBadgeVariant(curva?: string | null): BadgeVariant {
  if (curva === 'A') return 'success';
  if (curva === 'B') return 'info';
  return 'neutral';
}

export function AbcAndDisableCard() {
  const [dias, setDias] = React.useState('30');
  const [classifying, setClassifying] = React.useState(false);
  const [abcProducts, setAbcProducts] = React.useState<ProductRecord[]>([]);
  const [hasClassified, setHasClassified] = React.useState(false);

  const [disableIdInput, setDisableIdInput] = React.useState('');
  const [disablingId, setDisablingId] = React.useState<number | null>(null);

  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const handleClassifyAbc = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const parsedDias = Number.parseInt(dias, 10);
    if (Number.isNaN(parsedDias) || parsedDias < 1) {
      setErrorMsg('Informe uma janela de dias válida (>= 1).');
      return;
    }

    setClassifying(true);
    try {
      const response = await classifyAbc(parsedDias);
      setAbcProducts(response.data);
      setHasClassified(true);
      setSuccessMsg(response.message);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: response.message },
        }),
      );
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao recalcular Curva ABC.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setClassifying(false);
    }
  };

  const executeDisable = async (productId: number) => {
    setErrorMsg('');
    setSuccessMsg('');
    setDisablingId(productId);

    try {
      const response = await disableProduct(productId);
      const msg = response.message || 'Produto desativado com sucesso.';
      setSuccessMsg(msg);
      setAbcProducts((prev) =>
        prev.map((prod) =>
          prod.id === productId ? { ...prod, ativo: false } : prod,
        ),
      );

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao desativar produto.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setDisablingId(null);
    }
  };

  const handleDirectDisable = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const parsedId = Number.parseInt(disableIdInput, 10);
    if (Number.isNaN(parsedId) || parsedId < 1) {
      setErrorMsg('Informe um ID do Produto válido (>= 1) para desativar.');
      return;
    }
    await executeDisable(parsedId);
    setDisableIdInput('');
  };

  return (
    <Card
      title="Curva ABC & Desativação"
      subtitle="Recálculo de Curva ABC e desativação segura (RN-PROD-002/003)"
      action={<Badge variant="info">GESTOR / ADMIN</Badge>}
    >
      <div className="space-y-5">
        {errorMsg && (
          <StateMessage
            variant="error"
            title="Operação bloqueada"
            message={errorMsg}
          />
        )}

        {successMsg && (
          <StateMessage
            variant="success"
            title="Operação concluída"
            message={successMsg}
          />
        )}

        <form
          onSubmit={(e) => void handleClassifyAbc(e)}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <Input
              label="Janela (dias)"
              name="abcDias"
              type="number"
              min={1}
              value={dias}
              onChange={(e) => setDias(e.target.value)}
              placeholder="30"
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            loading={classifying}
            icon={<BarChart3 className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Recalcular Curva ABC
          </Button>
        </form>

        {hasClassified && abcProducts.length === 0 ? (
          <StateMessage
            variant="empty"
            message="Nenhum produto retornado na classificação ABC."
          />
        ) : abcProducts.length > 0 ? (
          <ul className="divide-y divide-border rounded-xl border border-border px-3">
            {abcProducts.map((product) => (
              <li
                key={product.id}
                className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      #{product.id} — {product.sku}
                    </span>
                    <Badge variant={getCurveBadgeVariant(product.curvaAbc)}>
                      Curva {product.curvaAbc || 'C'}
                    </Badge>
                    {product.ativo === false && (
                      <Badge variant="danger">Inativo</Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-ink-muted">
                    {product.descricao}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={disablingId === product.id}
                  disabled={product.ativo === false || disablingId !== null}
                  onClick={() => void executeDisable(product.id)}
                  className="w-full sm:w-auto shrink-0"
                >
                  Desativar
                </Button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="border-t border-border pt-4">
          <form
            onSubmit={(e) => void handleDirectDisable(e)}
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <Input
                label="ID do Produto para desativação direta"
                name="disableProductId"
                type="number"
                min={1}
                value={disableIdInput}
                onChange={(e) => setDisableIdInput(e.target.value)}
                placeholder="Ex: 10"
              />
            </div>
            <Button
              type="submit"
              variant="danger"
              loading={
                disablingId !== null &&
                String(disablingId) === disableIdInput.trim()
              }
              icon={<Ban className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Desativar Produto
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}
