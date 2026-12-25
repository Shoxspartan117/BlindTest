-- Run against an initialized project while no game is in progress.
-- All test data and score changes are rolled back.
begin;

do $$
declare
  v_admin uuid;
  v_player uuid;
  v_round uuid := gen_random_uuid();
  v_question uuid := gen_random_uuid();
  v_end timestamptz := clock_timestamp() - interval '1 second';
  v_before integer;
begin
  select user_id into v_admin from public.blind_test_admin_users limit 1;
  select user_id, score into v_player, v_before from public.blind_test_players limit 1;
  if v_admin is null or v_player is null then
    raise exception 'An admin and a player are required for this test';
  end if;

  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform 1 from public.blind_test_control where id = 'main' and phase = 'lobby' for update;
  if not found then
    raise exception 'The game must be in the lobby';
  end if;

  insert into public.blind_test_rounds (id, title, sort_order)
  values (v_round, 'Temporary test round', 0);
  insert into public.blind_test_questions (id, round_id, prompt, choices, correct_index, sort_order)
  values (v_question, v_round, 'Temporary test question', array['A', 'B', 'C', 'D'], 0, 0);
  insert into public.blind_test_answers (question_id, player_id, answer_index, answered_at)
  values (v_question, v_player, 0, v_end - interval '15 seconds');
  update public.blind_test_control
  set phase = 'playing', current_question_id = v_question,
      started_at = v_end - interval '30 seconds', ends_at = v_end
  where id = 'main';

  if not public.blind_test_reveal_due() then
    raise exception 'The expired question was not revealed';
  end if;
  if (select score from public.blind_test_players where user_id = v_player) <> v_before + 500 then
    raise exception 'The correct answer did not receive 500 points';
  end if;
  if (select phase from public.blind_test_control where id = 'main') <> 'reveal' then
    raise exception 'The question is not in the reveal phase';
  end if;

  perform public.blind_test_admin_reset();
  if exists (select 1 from public.blind_test_players)
     or exists (select 1 from public.blind_test_answers)
     or (select phase from public.blind_test_control where id = 'main') <> 'lobby' then
    raise exception 'The game was not reset';
  end if;
  if not exists (select 1 from auth.users where id = v_player) then
    raise exception 'Reset must not delete authentication accounts';
  end if;
end;
$$;

rollback;
