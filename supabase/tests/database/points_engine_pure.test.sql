-- Migración 6: compute_member_week (cálculo puro). Casos borde del motor de puntos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Atajo: reglas por defecto y tramos 1→0 %, 2→10 %, 3→20 %, 4→30 %.
create function tests.calc(
  p_lines jsonb, p_mode public.availability_mode default null, p_streak integer default 0,
  p_half integer default 50, p_pen boolean default true, p_inc integer default 50, p_prio integer default 100,
  p_tiers jsonb default '[{"weeks":1,"bonus_pct":0},{"weeks":2,"bonus_pct":10},{"weeks":3,"bonus_pct":20},{"weeks":4,"bonus_pct":30}]'
) returns jsonb language sql as $f$
  select public.compute_member_week(p_lines, p_half, p_pen, p_inc, p_prio, p_mode, p_streak, p_tiers);
$f$;

-- Completa / a medio hacer / incompleta ------------------------------------------------------
select is(tests.calc('[{"id":"a","points":10,"quota":7,"completed":7,"half":0}]') ->> 'gain_total', '70', 'completa suma 100 %');
select is(tests.calc('[{"id":"a","points":10,"quota":4,"completed":2,"half":2}]') ->> 'gain_total', '30', 'a medio hacer suma 50 %');
select is(tests.calc('[{"id":"a","points":10,"quota":2,"completed":0,"half":0}]') ->> 'penalty_total', '10', 'incompleta resta 50 %');
select is(tests.calc('[{"id":"a","points":10,"quota":1,"completed":0,"half":0,"priority":true}]') ->> 'penalty_total', '10', 'prioritaria incompleta resta 100 %');
select is(tests.calc('[{"id":"a","points":10,"quota":1,"completed":0,"half":0,"priority":false}]') ->> 'penalty_total', '5', 'la misma tarea no prioritaria resta 50 %');

-- Contador de repeticiones 5/7 ----------------------------------------------------------------
select is(tests.calc('[{"id":"a","points":10,"quota":7,"completed":5,"half":0}]') ->> 'gain_total', '50', 'contador 5/7: suma 5');
select is(tests.calc('[{"id":"a","points":10,"quota":7,"completed":5,"half":0}]') ->> 'penalty_total', '10', 'contador 5/7: 2 incompletas restan 2 x 10 x 50 %');

-- Resta desactivada ------------------------------------------------------------------------------
select is(tests.calc('[{"id":"a","points":10,"quota":7,"completed":5,"half":0}]', p_pen => false) ->> 'penalty_total', '0', 'resta desactivada: no resta');
select is(tests.calc('[{"id":"a","points":10,"quota":7,"completed":5,"half":0}]', p_streak => 4, p_pen => false) ->> 'streak_after', '0',
  'resta desactivada: igual corta la racha');

-- Porcentajes personalizados ---------------------------------------------------------------------
select is(tests.calc('[{"id":"a","points":10,"quota":3,"completed":1,"half":1}]', p_half => 30, p_inc => 20) ->> 'gain_total', '13', 'a medio hacer al 30 %');
select is(tests.calc('[{"id":"a","points":10,"quota":3,"completed":1,"half":1}]', p_half => 30, p_inc => 20) ->> 'penalty_total', '2', 'incompleta al 20 %');
select is(tests.calc('[{"id":"a","points":10,"quota":1,"completed":0,"half":0,"priority":true}]', p_prio => 80) ->> 'penalty_total', '8', 'prioritaria al 80 %');

-- Redondeo (mitades hacia arriba) --------------------------------------------------------------------
select is(tests.calc('[{"id":"a","points":5,"quota":1,"completed":0,"half":1}]') ->> 'gain_total', '3', '2,5 puntos se redondean a 3');
select is(tests.calc('[{"id":"a","points":5,"quota":1,"completed":0,"half":0}]') ->> 'penalty_total', '3', 'resta de 2,5 se redondea a 3');

-- Modos ocupado y ausente -----------------------------------------------------------------------------
select is(tests.calc('[{"id":"a","points":10,"quota":2,"completed":1,"half":0}]', 'busy', 3) ->> 'gain_total', '10', 'ocupado: suma lo que hace');
select is(tests.calc('[{"id":"a","points":10,"quota":2,"completed":1,"half":0}]', 'busy', 3) ->> 'penalty_total', '0', 'ocupado: no resta');
select is(tests.calc('[{"id":"a","points":10,"quota":2,"completed":1,"half":0}]', 'busy', 3) ->> 'streak_after', '3', 'ocupado con incompletas: racha en pausa');
select is(tests.calc('[{"id":"a","points":10,"quota":2,"completed":2,"half":0}]', 'busy', 3) ->> 'bonus', '0', 'ocupado con todo completo: sin bonus');
select is(tests.calc('[{"id":"a","points":10,"quota":2,"completed":2,"half":0}]', 'busy', 3) ->> 'streak_after', '3', 'ocupado con todo completo: racha en pausa');
select is(tests.calc('[{"id":"a","points":10,"quota":1,"completed":0,"half":0}]', 'away', 2) ->> 'penalty_total', '0', 'ausente: no resta');
select is(tests.calc('[{"id":"a","points":10,"quota":1,"completed":1,"half":0}]', 'away', 2) ->> 'streak_after', '2', 'ausente: racha en pausa');

-- Rachas y bonus ------------------------------------------------------------------------------------------
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":10,"half":0}]', null, 0) ->> 'streak_after', '1', 'primera semana perfecta: racha 1');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":10,"half":0}]', null, 0) ->> 'bonus', '0', 'semana 1: bonus 0 %');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":10,"half":0}]', null, 1) ->> 'bonus', '10', 'semana 2: +10 % de 100');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":10,"half":0}]', null, 2) ->> 'bonus', '20', 'semana 3: +20 %');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":10,"half":0}]', null, 3) ->> 'bonus', '30', 'semana 4: +30 %');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":10,"half":0}]', null, 9) ->> 'bonus', '30', 'racha larga: tope en +30 %');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":10,"half":0}]', null, 0,
  p_tiers => '[{"weeks":1,"bonus_pct":5}]') ->> 'bonus', '5', 'tramos personalizados');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":9,"half":0}]', null, 5) ->> 'streak_after', '0', 'una incompleta corta la racha');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":9,"half":1}]', null, 5) ->> 'streak_after', '0', 'una a medio hacer corta la racha');
select is(tests.calc('[{"id":"a","points":10,"quota":10,"completed":9,"half":1}]', null, 5) ->> 'bonus', '0', 'sin bonus si la semana no es perfecta');
select is(tests.calc('[]', null, 4) ->> 'streak_after', '4', 'sin tareas comprometidas: racha en pausa');
select is(tests.calc('[]', null, 4) ->> 'perfect', 'false', 'sin tareas comprometidas: no es semana perfecta');

-- Entradas inválidas ---------------------------------------------------------------------------------------------
select throws_ok($$select tests.calc('[{"id":"a","points":10,"quota":3,"completed":5,"half":0}]')$$, '22023', null, 'contadores que superan la cuota');

select * from finish();
rollback;
