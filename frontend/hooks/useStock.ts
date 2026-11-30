import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { StockAdjustMode, StockAlert, StockChoices, StockItem, StockItemInput } from '@/types';

export function useStock() {
  return useQuery({
    queryKey: ['stock', 'items'],
    queryFn: async () => (await api.get<StockItem[]>('/api/stock')).data,
  });
}

/** Low-stock items for the admin bell. Re-checked every 30 seconds while the admin panel is open. */
export function useStockAlerts() {
  return useQuery({
    queryKey: ['stock', 'alerts'],
    queryFn: async () => (await api.get<StockAlert[]>('/api/stock/alerts')).data,
    refetchInterval: 30_000,
    refetchIntervalInBackground: true,
  });
}

/** Which products make the waiter pick a stock item (e.g. SODA -> brand). */
export function useStockChoices() {
  return useQuery({
    queryKey: ['stock', 'choices'],
    queryFn: async () => (await api.get<StockChoices>('/api/stock/choices')).data,
    staleTime: 60_000,
  });
}

function useStockMutation<TVars, TResult>(mutationFn: (vars: TVars) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock'] });
    },
  });
}

export function useCreateStockItem() {
  return useStockMutation(async (data: StockItemInput) =>
    (await api.post<StockItem>('/api/stock', data)).data);
}

export function useUpdateStockItem() {
  return useStockMutation(async ({ id, data }: { id: string; data: Partial<StockItemInput> }) =>
    (await api.put<StockItem>(`/api/stock/${id}`, data)).data);
}

export function useAdjustStock() {
  return useStockMutation(async ({ id, mode, amount }: { id: string; mode: StockAdjustMode; amount: number }) =>
    (await api.post<StockItem>(`/api/stock/${id}/adjust`, { mode, amount })).data);
}

export function useDeleteStockItem() {
  return useStockMutation(async (id: string) => {
    await api.delete(`/api/stock/${id}`);
  });
}
