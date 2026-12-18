import { useQuery } from '@tanstack/react-query';

import {
  fetchCurrentWeek,
  fetchFreeTasks,
  fetchMemberAssignments,
  fetchPendingReviews,
  fetchReview,
  fetchWeekAssignments,
  fetchValidatedIds,
} from '@/features/week/api';
import { toDateString } from '@/features/week/dates';

export function useCurrentWeek(householdId: string | undefined) {
  const today = toDateString(new Date());
  return useQuery({
    queryKey: ['week', householdId, today],
    queryFn: () => fetchCurrentWeek(householdId as string, today),
    enabled: !!householdId,
  });
}

export function useWeekAssignments(weekId: string | undefined) {
  return useQuery({
    queryKey: ['assignments', weekId],
    queryFn: () => fetchWeekAssignments(weekId as string),
    enabled: !!weekId,
  });
}

export function useFreeTasks(householdId: string | undefined) {
  return useQuery({
    queryKey: ['free-tasks', householdId],
    queryFn: () => fetchFreeTasks(householdId as string),
    enabled: !!householdId,
  });
}

export function usePendingReviews(myMemberId: string | undefined) {
  return useQuery({
    queryKey: ['reviews', myMemberId],
    queryFn: () => fetchPendingReviews(myMemberId as string),
    enabled: !!myMemberId,
  });
}

export function useValidatedIds(myMemberId: string | undefined) {
  return useQuery({
    queryKey: ['validated-ids', myMemberId],
    queryFn: () => fetchValidatedIds(myMemberId as string),
    enabled: !!myMemberId,
  });
}

export function useReview(reviewId: string | undefined) {
  return useQuery({
    queryKey: ['review', reviewId],
    queryFn: () => fetchReview(reviewId as string),
    enabled: !!reviewId,
  });
}

export function useMemberAssignments(weekId: string | undefined, memberId: string | undefined) {
  return useQuery({
    queryKey: ['review-lines', weekId, memberId],
    queryFn: () => fetchMemberAssignments(weekId as string, memberId as string),
    enabled: !!weekId && !!memberId,
  });
}
