-- Migración 1: extensiones y enums (ver docs/modelo-de-datos.md).
-- pgtap NO se instala acá: solo se usa en los tests (supabase/tests).

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create type public.member_role as enum ('admin', 'adult', 'teen', 'child');
create type public.household_template as enum ('couple', 'family_young_kids', 'family_teens');
create type public.task_kind as enum ('assigned', 'shared', 'free');
create type public.task_effort as enum ('low', 'medium', 'high', 'very_high');
create type public.week_status as enum ('open', 'in_review', 'closed');
create type public.week_close_reason as enum ('review', 'auto');
create type public.availability_mode as enum ('busy', 'away');
create type public.assignment_source as enum ('assigned', 'shared_quota', 'free_taken');
create type public.review_status as enum ('pending', 'confirmed', 'auto_closed');
create type public.swap_status as enum ('pending', 'accepted', 'rejected', 'cancelled');
create type public.ledger_kind as enum ('task', 'penalty', 'streak_bonus', 'redemption', 'adjustment');
create type public.reward_audience as enum ('all', 'adults', 'minors');
create type public.voucher_status as enum ('requested', 'approved', 'rejected', 'used', 'cancelled');
