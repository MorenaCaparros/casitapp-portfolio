-- Migración 26: un hogar con datos rotos no frena a los demás; topes; consentimiento de analítica.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select tests.make_user('d0000000-0000-0000-0000-000000000001', 'roto@test.dev');
select tests.make_user('d0000000-0000-0000-0000-000000000002', 'sano@test.dev');
select tests.login('d0000000-0000-0000-0000-000000000001');
select public.create_household('Roto', 'couple', 'America/Argentina/Buenos_Aires', 'Uno', true) as roto \gset
select tests.reset();
select tests.login('d0000000-0000-0000-0000-000000000002');
select public.create_household('Sano', 'couple', 'America/Argentina/Buenos_Aires', 'Dos', true) as sano \gset

select throws_ok($$update public.households set review_deadline_offset = interval '300000 years'$$, '23514', null,
  'el plazo de revisión tiene tope');
select throws_ok($$update public.tasks set points_per_time = 2000000000$$, '23514', null, 'los puntos tienen tope');
select throws_ok($$update public.members set analytics_enabled = true$$, '42501', null,
  'nadie escribe el consentimiento directo en la tabla');
select lives_ok($$select public.set_my_analytics(true)$$, 'cada adulto lo cambia por su función');
select tests.reset();

-- Aunque un dato imposible se cuele (acá, sacando el tope), el cierre de los otros hogares sigue.
alter table public.households drop constraint households_review_offset_range;
update public.households set review_deadline_offset = interval '300000 years', review_dow = week_start_dow,
  created_at = now() - interval '1 day' where id = :'roto';
insert into public.weeks (household_id, start_date, end_date, status)
  values (:'roto', '2026-01-05', '2026-01-11', 'in_review');

select lives_ok($$select public.close_due_weeks()$$, 'el cierre no se cae entero');
select ok(exists (select 1 from public.weeks where household_id = :'sano'), 'el hogar sano recibe su semana');
select is((select status::text from public.weeks where household_id = :'roto' and start_date = '2026-01-05'), 'in_review',
  'lo del hogar roto queda como estaba');
select lives_ok($$select public.queue_midweek_reminders()$$, 'los avisos tampoco se caen');

select * from finish();
rollback;
