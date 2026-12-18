-- Migración 20: en un hogar de pareja, el segundo adulto y el primero se revisan entre sí.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'ana@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bruno@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'carla@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000004', 'dani@test.dev');

-- Hogar de pareja: Ana lo crea e invita a Bruno.
select tests.login('a0000000-0000-0000-0000-000000000001');
select public.create_household('Casa', 'couple', 'America/Argentina/Buenos_Aires', 'Ana');
insert into public.invitations (household_id, role) select household_id, 'adult' from public.members where display_name = 'Ana';
select tests.reset();
select code as pareja_code from public.invitations \gset
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.accept_invitation(:'pareja_code', 'Bruno');
select tests.reset();

select is((select count(*)::int from public.member_validators v join public.members m on m.id = v.member_id where m.display_name in ('Ana', 'Bruno')), 2, 'quedan dos revisiones: Ana→Bruno y Bruno→Ana');
select ok(exists (select 1 from public.member_validators v join public.members a on a.id = v.member_id join public.members b on b.id = v.validator_member_id
  where a.display_name = 'Ana' and b.display_name = 'Bruno'), 'Bruno revisa a Ana');
select ok(exists (select 1 from public.member_validators v join public.members a on a.id = v.member_id join public.members b on b.id = v.validator_member_id
  where a.display_name = 'Bruno' and b.display_name = 'Ana'), 'Ana revisa a Bruno');

-- Hogar familiar: no se asigna nada solo.
select tests.login('a0000000-0000-0000-0000-000000000003');
select public.create_household('Familia', 'family_young_kids', 'America/Argentina/Buenos_Aires', 'Carla');
insert into public.invitations (household_id, role) select household_id, 'adult' from public.members where display_name = 'Carla';
select tests.reset();
select code as familia_code from public.invitations i join public.members m on m.household_id = i.household_id where m.display_name = 'Carla' \gset
select tests.login('a0000000-0000-0000-0000-000000000004');
select public.accept_invitation(:'familia_code', 'Dani');
select tests.reset();
select is((select count(*)::int from public.member_validators v join public.members m on m.id = v.member_id where m.display_name in ('Carla', 'Dani')), 0,
  'en una familia no se asignan validadores solos');

-- Un adolescente que se une a una pareja no entra en la regla.
select tests.make_user('a0000000-0000-0000-0000-000000000005', 'eli@test.dev');
select tests.login('a0000000-0000-0000-0000-000000000001');
insert into public.invitations (household_id, role) select household_id, 'teen' from public.members where display_name = 'Ana';
select tests.reset();
select code as teen_code from public.invitations i join public.members m on m.household_id = i.household_id and m.display_name = 'Ana' where i.role = 'teen' \gset
select tests.login('a0000000-0000-0000-0000-000000000005');
select public.accept_invitation(:'teen_code', 'Eli');
select tests.reset();
select is((select count(*)::int from public.member_validators v join public.members m on m.id = v.member_id where m.display_name in ('Ana', 'Bruno', 'Eli')), 2, 'un adolescente no dispara la regla de pareja');
select is((select count(*)::int from public.member_validators v join public.members m on m.id = v.member_id where m.display_name = 'Eli'), 0, 'ni queda con validadores');

-- La invitación sigue gastándose una vez.
select is((select uses::int from public.invitations where code = :'pareja_code'), 1, 'la invitación se usó una vez');
select tests.make_user('a0000000-0000-0000-0000-000000000006', 'fede@test.dev');
select tests.login('a0000000-0000-0000-0000-000000000006');
select throws_ok(format($$select public.accept_invitation(%L, 'Fede')$$, :'pareja_code'), '22023', null, 'y no se reutiliza');

select * from finish();
rollback;
