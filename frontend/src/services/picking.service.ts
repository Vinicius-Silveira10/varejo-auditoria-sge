import { apiFetch } from '@/lib/api';

export type OrderStatus = 'PENDENTE' | 'SEPARACAO' | 'CONFERIDO' | 'EXPEDIDO';

export interface OrderItem {
  id: number;
  produtoId: number;
  quantidadeSolicitada: number;
  quantidadeSeparada: number;
}

export interface Order {
  id: number;
  codigoPedido?: string;
  status: OrderStatus | string;
  createdAt: string;
  itens: OrderItem[];
}

export interface CreateOrderItemPayload {
  produtoId: number;
  quantidadeSolicitada: number;
}

export interface CreateOrderPayload {
  codigoPedido: string;
  itens: CreateOrderItemPayload[];
}

export interface VerifyOrderPayload {
  conferente1Id: number;
  conferente2Id: number;
}

interface OrdersListResponse {
  data?: Order[];
}

interface OrderActionResponse {
  message: string;
  data: Order | unknown;
}

export async function fetchOrders(
  status: OrderStatus = 'PENDENTE',
  page = 1,
  limit = 20,
): Promise<Order[]> {
  const response = (await apiFetch(
    `/orders?status=${encodeURIComponent(status)}&page=${page}&limit=${limit}`,
  )) as OrdersListResponse;
  return Array.isArray(response?.data) ? response.data : [];
}

export async function createOrder(
  payload: CreateOrderPayload,
): Promise<{ message: string; data: Order }> {
  return (await apiFetch('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as { message: string; data: Order };
}

export async function pickOrder(orderId: number): Promise<OrderActionResponse> {
  return (await apiFetch(`/orders/${orderId}/pick`, {
    method: 'POST',
  })) as OrderActionResponse;
}

export async function verifyOrder(
  orderId: number,
  payload: VerifyOrderPayload,
): Promise<OrderActionResponse> {
  return (await apiFetch(`/orders/${orderId}/verify`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })) as OrderActionResponse;
}

export async function closeOrder(
  orderId: number,
): Promise<OrderActionResponse> {
  return (await apiFetch(`/orders/${orderId}/close`, {
    method: 'PATCH',
  })) as OrderActionResponse;
}
