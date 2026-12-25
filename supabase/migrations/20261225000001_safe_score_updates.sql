create or replace function public.blind_test_reveal_due()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_control public.blind_test_control%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  select * into v_control
  from public.blind_test_control
  where id = 'main'
  for update;

  if v_control.phase <> 'playing' or v_control.ends_at > v_now then
    return false;
  end if;

  update public.blind_test_players p
  set score = p.score + coalesce((
    select sum(
      round(
        1000.0 * greatest(
          0,
          least(30000, floor(extract(epoch from (v_control.ends_at - a.answered_at)) * 1000))
        ) / 30000
      )::integer
    )
    from public.blind_test_answers a
    join public.blind_test_questions q on q.id = a.question_id
    where a.question_id = v_control.current_question_id
      and a.player_id = p.user_id
      and a.answer_index = q.correct_index
  ), 0)
  where p.user_id is not null;

  update public.blind_test_control
  set phase = 'reveal',
      revealed_at = v_now,
      updated_at = v_now
  where id = 'main';

  return true;
end;
$$;

create or replace function public.blind_test_admin_reset()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.blind_test_is_admin() then
    raise exception using message = 'admin_required';
  end if;
  perform 1 from public.blind_test_control where id = 'main' for update;
  update public.blind_test_players set score = 0 where user_id is not null;
  delete from public.blind_test_answers where player_id is not null;
  update public.blind_test_control
  set phase = 'lobby',
      current_question_id = null,
      started_at = null,
      ends_at = null,
      revealed_at = null,
      answer_count = 0,
      played_question_ids = '{}',
      updated_at = clock_timestamp()
  where id = 'main';
  return jsonb_build_object('ok', true);
end;
$$;
