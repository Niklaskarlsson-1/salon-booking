import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Booking,
  DayAvailability,
  OpeningHours,
  Overview,
  ScheduleDay,
  Service,
  SiteInfo,
  Stylist,
  StylistDetails,
  TimeOff,
  User,
  WorkingHours,
} from '@salon/shared';
import type { CreateBookingInput, LoginInput, RegisterInput, ServiceInput } from '@salon/shared/schemas';
import { BOOKING_RULES } from '@salon/shared';
import { api, query } from './api.ts';

// --- Inloggning -------------------------------------------------------------

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<User | null>('/auth/me'), staleTime: 5 * 60_000 });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => api<User>('/auth/login', { method: 'POST', body: input }),
    onSuccess: (user) => {
      qc.clear();
      qc.setQueryData(['me'], user);
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => api<User>('/auth/register', { method: 'POST', body: input }),
    onSuccess: (user) => {
      qc.clear();
      qc.setQueryData(['me'], user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(['me'], null);
    },
  });
}

// --- Salongen ---------------------------------------------------------------

export const useServices = () => useQuery({ queryKey: ['services'], queryFn: () => api<Service[]>('/services') });
export const useStylists = () => useQuery({ queryKey: ['stylists'], queryFn: () => api<Stylist[]>('/stylists') });
export const useOpeningHours = () => useQuery({ queryKey: ['opening-hours'], queryFn: () => api<OpeningHours[]>('/opening-hours') });

export const useSiteInfo = () => useQuery({ queryKey: ['info'], queryFn: () => api<SiteInfo>('/info'), staleTime: Infinity });

export function useAvailability(serviceId: string | null, stylistId: string | null, from: string, days = 7) {
  return useQuery({
    queryKey: ['availability', serviceId, stylistId, from, days],
    queryFn: () => api<DayAvailability[]>(`/availability${query({ serviceId, stylistId, from, days })}`),
    enabled: Boolean(serviceId),
    // Tider tas snabbt av andra, så hämta om när man kommer tillbaka till fliken.
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
}

/**
 * Första lediga tiden de kommande två veckorna för en tjänst, hos en viss frisör
 * eller vem som helst (null). Används för "Nästa lediga tid" på startsidan.
 */
export function useNextSlot(serviceId: string | null, stylistId: string | null, today: string) {
  const availability = useAvailability(serviceId, stylistId, today, BOOKING_RULES.maxDaysPerRequest);
  const slot = availability.data?.flatMap((d) => d.slots)[0] ?? null;
  return { slot, isPending: availability.isPending && Boolean(serviceId), error: availability.error };
}

// --- Bokningar --------------------------------------------------------------

export const useMyBookings = () => useQuery({ queryKey: ['bookings', 'mine'], queryFn: () => api<Booking[]>('/bookings/mine') });
export const useBooking = (id: string) => useQuery({ queryKey: ['bookings', id], queryFn: () => api<Booking>(`/bookings/${id}`) });

export function useCreateBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBookingInput) => api<Booking>('/bookings', { method: 'POST', body: input }),
    onSuccess: (booking) => {
      qc.setQueryData(['bookings', booking.id], booking);
      qc.invalidateQueries({ queryKey: ['bookings', 'mine'] });
    },
    // Lyckad eller inte: de lediga tiderna har ändrats.
    onSettled: () => qc.invalidateQueries({ queryKey: ['availability'] }),
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<Booking>(`/bookings/${id}/cancel`, { method: 'POST' }),
    onSuccess: (booking) => {
      qc.setQueryData(['bookings', booking.id], booking);
      for (const key of [['bookings', 'mine'], ['availability'], ['schedule'], ['admin', 'overview']]) qc.invalidateQueries({ queryKey: key });
    },
  });
}

// --- Personal och admin -----------------------------------------------------

export function useSchedule(date: string, stylistId?: string) {
  return useQuery({
    queryKey: ['schedule', date, stylistId],
    queryFn: () => api<ScheduleDay>(`/schedule${query({ date, stylistId })}`),
    placeholderData: (prev) => prev,
  });
}

export const useOverview = () => useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api<Overview>('/admin/overview') });
export const useAdminServices = () => useQuery({ queryKey: ['admin', 'services'], queryFn: () => api<Service[]>('/admin/services') });
export const useAdminStylists = () => useQuery({ queryKey: ['admin', 'stylists'], queryFn: () => api<StylistDetails[]>('/admin/stylists') });

function useAdminMutation<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const key of [['admin'], ['services'], ['stylists'], ['availability'], ['schedule'], ['opening-hours']]) qc.invalidateQueries({ queryKey: key });
    },
  });
}

export const useSaveService = () =>
  useAdminMutation(({ id, input }: { id?: string; input: Partial<ServiceInput> }) =>
    id ? api<Service>(`/admin/services/${id}`, { method: 'PATCH', body: input }) : api<Service>('/admin/services', { method: 'POST', body: input })
  );

export const useSaveHours = () =>
  useAdminMutation(({ stylistId, hours }: { stylistId: string; hours: WorkingHours[] }) =>
    api<StylistDetails>(`/admin/stylists/${stylistId}/hours`, { method: 'PUT', body: hours })
  );

export const useSaveStylistServices = () =>
  useAdminMutation(({ stylistId, serviceIds }: { stylistId: string; serviceIds: string[] }) =>
    api<StylistDetails>(`/admin/stylists/${stylistId}/services`, { method: 'PUT', body: { serviceIds } })
  );

export const useAddTimeOff = () =>
  useAdminMutation(({ stylistId, ...body }: { stylistId: string; startsAt: string; endsAt: string; reason: string }) =>
    api<{ timeOff: TimeOff; conflictingBookings: number }>(`/admin/stylists/${stylistId}/time-off`, { method: 'POST', body })
  );

export const useDeleteTimeOff = () => useAdminMutation((id: string) => api<void>(`/admin/time-off/${id}`, { method: 'DELETE' }));
