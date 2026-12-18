-- Migración 8: recompensas, pedidos, aprobación, canje y saldo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Fixtures ------------------------------------------------------------------------------------------------
select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin A
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto A
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'tina@test.dev');  -- adolescente con cuenta A
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev'); -- admin B
select tests.make_user('c0000000-0000-0000-0000-000000000001', 'dave@test.dev');  -- único adulto de C

insert into public.households (id, name, template) values
  ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens'),
  ('11111111-0000-0000-0000-00000000000b', 'Hogar B', 'couple'),
  ('11111111-0000-0000-0000-00000000000c', 'Hogar C', 'couple');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'Tina', 'teen'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child'),
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'Carol', 'admin'),
  ('22222222-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-00000000000c', 'c0000000-0000-0000-0000-000000000001', 'Dave', 'admin');
update public.member_balances set balance = 100 where member_id in ('22222222-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2');
update public.member_balances set balance = 50 where member_id = '22222222-0000-0000-0000-0000000000a4';
update public.member_balances set balance = 30 where member_id = '22222222-0000-0000-0000-0000000000a3';
update public.member_balances set balance = 50 where member_id = '22222222-0000-0000-0000-0000000000c1';

insert into public.rewards (id, household_id, name, cost, audience, is_shared) values
  ('88888888-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Helado', 40, 'all', false),
  ('88888888-0000-0000-0000-000000000002', '11111111-0000-0000-0000-00000000000a', 'Cena afuera', 30, 'adults', false),
  ('88888888-0000-0000-0000-000000000003', '11111111-0000-0000-0000-00000000000a', 'Plaza', 20, 'minors', false),
  ('88888888-0000-0000-0000-000000000004', '11111111-0000-0000-0000-00000000000a', 'Cine en familia', 60, 'all', true),
  ('88888888-0000-0000-0000-000000000005', '11111111-0000-0000-0000-00000000000c', 'Café', 10, 'all', false);

-- Configuración del catálogo ----------------------------------------------------------------------------------------
select tests.anon();
select throws_ok($$select * from public.rewards$$, '42501', null, 'anon no ve recompensas');
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$insert into public.rewards (household_id, name, cost) values ('11111111-0000-0000-0000-00000000000a', 'X', 5)$$, '42501', null, 'adulto no crea recompensas');
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$insert into public.rewards (household_id, name, cost) values ('11111111-0000-0000-0000-00000000000a', 'Nueva', 5)$$, 'admin crea una recompensa');
select throws_ok($$insert into public.rewards (household_id, name, cost) values ('11111111-0000-0000-0000-00000000000a', 'Gratis', 0)$$, '23514', null, 'el costo tiene que ser positivo');
select tests.login('b0000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.rewards), 0, 'otro hogar no ve recompensas');

-- Pedir -----------------------------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.request_voucher('88888888-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a4')$$, 'un adulto pide un helado para el niño');
select throws_ok($$select public.request_voucher('88888888-0000-0000-0000-000000000002', '22222222-0000-0000-0000-0000000000a4')$$, '22023', null, 'el niño no puede pedir una recompensa de adultos');
select throws_ok($$select public.request_voucher('88888888-0000-0000-0000-000000000003')$$, '22023', null, 'un adulto no puede pedir una recompensa de menores');
select throws_ok($$select public.request_voucher('88888888-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a3')$$, '42501', null, 'no se pide por un adolescente');
select lives_ok($$select public.request_voucher('88888888-0000-0000-0000-000000000004')$$, 'bob pide la recompensa compartida para él');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a4'), 50, 'pedir no descuenta puntos');
select id as v_helado from public.vouchers where reward_id = '88888888-0000-0000-0000-000000000001' \gset
select id as v_cine from public.vouchers where reward_id = '88888888-0000-0000-0000-000000000004' \gset

-- Aprobar ----------------------------------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000003');
select throws_ok(format($$select public.approve_voucher(%L)$$, :'v_helado'), '42501', null, 'un adolescente no aprueba canjes');
select tests.login('b0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.approve_voucher(%L)$$, :'v_helado'), '42501', null, 'otro hogar no aprueba');
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.approve_voucher(%L)$$, :'v_helado'), 'un adulto aprueba el canje del niño');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a4'), 10, 'al aprobar se descuentan los 40 puntos');
select is((select kind::text || ':' || raw_amount || ':' || applied_amount from public.point_ledger where reference_id = :'v_helado'::uuid), 'redemption:-40:-40', 'el ledger registra el canje');
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.approve_voucher(%L)$$, :'v_helado'), '55000', null, 'no se aprueba dos veces');

-- Compartida: la paga solo quien la pide -----------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.approve_voucher(%L)$$, :'v_cine'), 'se aprueba la recompensa compartida');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a1')
  || '/' || (select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a2'), '100/40',
  'la recompensa compartida la paga solo quien la pidió (Bob 100 -> 40, Alice sigue en 100)');

-- Aprobar el propio canje ------------------------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.request_voucher('88888888-0000-0000-0000-000000000002');
select tests.reset();
select id as v_cena from public.vouchers where reward_id = '88888888-0000-0000-0000-000000000002' \gset
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.approve_voucher(%L)$$, :'v_cena'), '42501', null, 'un adulto no aprueba su propio canje si hay otro adulto');
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.approve_voucher(%L)$$, :'v_cena'), 'otro adulto sí lo aprueba');

select tests.login('c0000000-0000-0000-0000-000000000001');
select public.request_voucher('88888888-0000-0000-0000-000000000005');
select tests.reset();
select id as v_cafe from public.vouchers where reward_id = '88888888-0000-0000-0000-000000000005' \gset
select tests.login('c0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.approve_voucher(%L)$$, :'v_cafe'), 'el único adulto puede aprobar su propio canje');

-- Saldo insuficiente al aprobar y rechazo ------------------------------------------------------------------------------------------------------
select tests.reset();
insert into public.vouchers (id, household_id, reward_id, requested_by, cost_snapshot) values
  ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', '88888888-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a4', 40),
  ('99999999-0000-0000-0000-000000000002', '11111111-0000-0000-0000-00000000000a', '88888888-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a4', 40);
select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.approve_voucher('99999999-0000-0000-0000-000000000001')$$, '23514', null, 'saldo insuficiente al aprobar (el niño solo tiene 10)');
select lives_ok($$select public.reject_voucher('99999999-0000-0000-0000-000000000002')$$, 'un adulto rechaza un pedido');
select tests.reset();
select is((select status::text from public.vouchers where id = '99999999-0000-0000-0000-000000000001'), 'requested', 'el pedido rechazado por saldo sigue pendiente');
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a4'), 10, 'el saldo no cambió');

-- Cancelar y usar ---------------------------------------------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000003');
select public.request_voucher('88888888-0000-0000-0000-000000000003');
select tests.reset();
select id as v_plaza from public.vouchers where reward_id = '88888888-0000-0000-0000-000000000003' \gset
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.approve_voucher(%L)$$, :'v_plaza'), 'se aprueba el vale de la adolescente');
select tests.login('a0000000-0000-0000-0000-000000000003');
select lives_ok(format($$select public.use_voucher(%L)$$, :'v_plaza'), 'la adolescente usa su propio vale');
select throws_ok(format($$select public.use_voucher(%L)$$, :'v_helado'), '42501', null, 'una adolescente no usa el vale de otro');
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.use_voucher(%L)$$, :'v_helado'), 'un adulto marca como usado el vale del niño');
select throws_ok(format($$select public.use_voucher(%L)$$, :'v_helado'), '55000', null, 'un vale usado no se usa de nuevo');

select * from finish();
rollback;
