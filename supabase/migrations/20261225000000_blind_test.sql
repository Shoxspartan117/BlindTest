create table public.blind_test_admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.blind_test_rounds (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  sort_order integer not null check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create table public.blind_test_questions (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.blind_test_rounds (id) on delete cascade,
  prompt text not null check (char_length(btrim(prompt)) between 1 and 300),
  choices text[] not null check (
    cardinality(choices) = 4
    and array_lower(choices, 1) = 1
    and array_upper(choices, 1) = 4
    and array_position(choices, null) is null
    and char_length(btrim(choices[1])) between 1 and 200
    and char_length(btrim(choices[2])) between 1 and 200
    and char_length(btrim(choices[3])) between 1 and 200
    and char_length(btrim(choices[4])) between 1 and 200
  ),
  correct_index smallint not null check (correct_index between 0 and 3),
  sort_order integer not null check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create index blind_test_questions_round_order_idx
  on public.blind_test_questions (round_id, sort_order);

create table public.blind_test_players (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (
    char_length(btrim(name)) between 1 and 32
    and name !~ '[[:cntrl:]]'
  ),
  score integer not null default 0 check (score >= 0),
  joined_at timestamptz not null default now()
);

create unique index blind_test_players_name_ci_idx
  on public.blind_test_players (lower(name));

create table public.blind_test_answers (
  question_id uuid not null references public.blind_test_questions (id) on delete cascade,
  player_id uuid not null references public.blind_test_players (user_id) on delete cascade,
  answer_index smallint not null check (answer_index between 0 and 3),
  answered_at timestamptz not null,
  primary key (question_id, player_id)
);

create table public.blind_test_rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('join', 'answer')),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, action)
);

create table public.blind_test_control (
  id text primary key check (id = 'main'),
  phase text not null default 'lobby'
    check (phase in ('lobby', 'playing', 'reveal', 'leaderboard', 'finished')),
  current_question_id uuid references public.blind_test_questions (id) on delete set null,
  started_at timestamptz,
  ends_at timestamptz,
  revealed_at timestamptz,
  answer_count integer not null default 0 check (answer_count >= 0),
  played_question_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

insert into public.blind_test_control (id) values ('main')
on conflict (id) do nothing;

alter table public.blind_test_admin_users enable row level security;
alter table public.blind_test_rounds enable row level security;
alter table public.blind_test_questions enable row level security;
alter table public.blind_test_players enable row level security;
alter table public.blind_test_answers enable row level security;
alter table public.blind_test_rate_limits enable row level security;
alter table public.blind_test_control enable row level security;

create or replace function public.blind_test_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.blind_test_admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.blind_test_is_admin() from public, anon;
grant execute on function public.blind_test_is_admin() to authenticated;

create policy "blind test admins manage rounds"
  on public.blind_test_rounds for all to authenticated
  using (public.blind_test_is_admin())
  with check (public.blind_test_is_admin());

create policy "blind test admins manage questions"
  on public.blind_test_questions for all to authenticated
  using (public.blind_test_is_admin())
  with check (public.blind_test_is_admin());

create policy "blind test players read public scores"
  on public.blind_test_players for select to authenticated
  using (true);

create policy "blind test players read public control"
  on public.blind_test_control for select to authenticated
  using (true);

grant select, insert, update, delete
  on public.blind_test_rounds, public.blind_test_questions
  to authenticated;
grant select on public.blind_test_players, public.blind_test_control
  to authenticated;
revoke all on public.blind_test_admin_users, public.blind_test_answers
  from public, anon, authenticated;
revoke all on public.blind_test_rate_limits from public, anon, authenticated;
revoke insert, update, delete on public.blind_test_players, public.blind_test_control
  from public, anon, authenticated;

create or replace function public.blind_test_guard_catalog()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phase text;
begin
  if not public.blind_test_is_admin() then
    raise exception using message = 'admin_required';
  end if;

  select phase into v_phase
  from public.blind_test_control
  where id = 'main'
  for update;

  if v_phase is distinct from 'lobby' then
    raise exception using message = 'reset_required';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger blind_test_rounds_guard
  before insert or update or delete on public.blind_test_rounds
  for each row execute function public.blind_test_guard_catalog();

create trigger blind_test_questions_guard
  before insert or update or delete on public.blind_test_questions
  for each row execute function public.blind_test_guard_catalog();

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
  ), 0);

  update public.blind_test_control
  set phase = 'reveal',
      revealed_at = v_now,
      updated_at = v_now
  where id = 'main';

  return true;
end;
$$;

create or replace function public.blind_test_check_rate_limit(p_action text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_now timestamptz := clock_timestamp();
  v_count integer;
begin
  insert into public.blind_test_rate_limits (user_id, action, window_started_at, request_count)
  values (v_user_id, p_action, v_now, 1)
  on conflict (user_id, action) do update
  set window_started_at = case
        when public.blind_test_rate_limits.window_started_at <= v_now - interval '10 seconds'
          then v_now
        else public.blind_test_rate_limits.window_started_at
      end,
      request_count = case
        when public.blind_test_rate_limits.window_started_at <= v_now - interval '10 seconds'
          then 1
        else public.blind_test_rate_limits.request_count + 1
      end
  returning request_count into v_count;

  return v_count <= 40;
end;
$$;

create or replace function public.blind_test_get_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_control public.blind_test_control%rowtype;
  v_question public.blind_test_questions%rowtype;
  v_round_title text;
  v_total integer;
  v_question_number integer;
  v_my_player jsonb;
  v_my_answer smallint;
  v_now timestamptz;
begin
  if (select auth.uid()) is null then
    raise exception using message = 'authentication_required';
  end if;

  perform public.blind_test_reveal_due();
  v_now := clock_timestamp();

  select * into v_control
  from public.blind_test_control
  where id = 'main';

  select count(*)::integer into v_total
  from public.blind_test_questions;

  if v_control.current_question_id is not null then
    select q.* into v_question
    from public.blind_test_questions q
    where q.id = v_control.current_question_id;
    select r.title into v_round_title
    from public.blind_test_questions q
    join public.blind_test_rounds r on r.id = q.round_id
    where q.id = v_control.current_question_id;

    select position::integer into v_question_number
    from (
      select q.id, row_number() over (
        order by r.sort_order, q.sort_order, r.id, q.id
      ) as position
      from public.blind_test_questions q
      join public.blind_test_rounds r on r.id = q.round_id
    ) ordered_questions
    where id = v_control.current_question_id;

    select answer_index into v_my_answer
    from public.blind_test_answers
    where question_id = v_control.current_question_id
      and player_id = (select auth.uid());
  end if;

  select jsonb_build_object('id', p.user_id, 'name', p.name, 'score', p.score)
  into v_my_player
  from public.blind_test_players p
  where p.user_id = (select auth.uid());

  return jsonb_build_object(
    'phase', v_control.phase,
    'serverNow', floor(extract(epoch from v_now) * 1000)::bigint,
    'durationMs', 30000,
    'answerCount', v_control.answer_count,
    'questionNumber', v_question_number,
    'totalQuestions', v_total,
    'myAnswerIndex', v_my_answer,
    'player', v_my_player,
    'leaderboard', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', p.user_id, 'name', p.name, 'score', p.score)
        order by p.score desc, lower(p.name), p.user_id
      )
      from public.blind_test_players p
    ), '[]'::jsonb),
    'question', case
      when v_control.current_question_id is null then null
      else jsonb_build_object(
        'roundId', v_question.round_id,
        'roundTitle', v_round_title,
        'id', v_question.id,
        'prompt', v_question.prompt,
        'choices', v_question.choices,
        'startedAt', floor(extract(epoch from v_control.started_at) * 1000)::bigint,
        'endsAt', floor(extract(epoch from v_control.ends_at) * 1000)::bigint,
        'correctIndex', case when v_control.phase = 'playing' then null else v_question.correct_index end
      )
    end,
    'podium', case when v_control.phase = 'finished' then (
      select coalesce(jsonb_agg(ranked.player order by ranked.position), '[]'::jsonb)
      from (
        select row_number() over (order by p.score desc, lower(p.name), p.user_id) as position,
          jsonb_build_object('id', p.user_id, 'name', p.name, 'score', p.score) as player
        from public.blind_test_players p
        order by p.score desc, lower(p.name), p.user_id
        limit 3
      ) ranked
    ) else null end
  );
end;
$$;

create or replace function public.blind_test_join(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_control public.blind_test_control%rowtype;
  v_player public.blind_test_players%rowtype;
begin
  if v_user_id is null then
    raise exception using message = 'authentication_required';
  end if;
  if not public.blind_test_check_rate_limit('join') then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 32
     or p_name ~ '[[:cntrl:]]' then
    raise exception using message = 'invalid_name';
  end if;

  select * into v_control
  from public.blind_test_control
  where id = 'main'
  for update;

  select * into v_player
  from public.blind_test_players
  where user_id = v_user_id;

  if found then
    return jsonb_build_object('ok', true, 'id', v_player.user_id, 'name', v_player.name, 'score', v_player.score);
  end if;
  if v_control.phase = 'finished' then
    raise exception using message = 'game_finished';
  end if;
  if (select count(*) from public.blind_test_players) >= 80 then
    raise exception using message = 'room_full';
  end if;

  insert into public.blind_test_players (user_id, name)
  values (v_user_id, btrim(p_name))
  returning * into v_player;

  return jsonb_build_object('ok', true, 'id', v_player.user_id, 'name', v_player.name, 'score', v_player.score);
exception
  when unique_violation then
    raise exception using message = 'name_taken';
end;
$$;

create or replace function public.blind_test_submit_answer(p_answer_index integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_control public.blind_test_control%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if (select auth.uid()) is null then
    raise exception using message = 'authentication_required';
  end if;
  if not public.blind_test_check_rate_limit('answer') then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if p_answer_index is null or p_answer_index not between 0 and 3 then
    raise exception using message = 'invalid_answer';
  end if;

  perform public.blind_test_reveal_due();
  select * into v_control
  from public.blind_test_control
  where id = 'main'
  for update;

  if not exists (
    select 1 from public.blind_test_players
    where user_id = (select auth.uid())
  ) then
    raise exception using message = 'not_joined';
  end if;
  if v_control.phase <> 'playing' or v_control.current_question_id is null
     or v_now >= v_control.ends_at then
    raise exception using message = 'not_playing';
  end if;

  insert into public.blind_test_answers (question_id, player_id, answer_index, answered_at)
  values (v_control.current_question_id, (select auth.uid()), p_answer_index, v_now)
  on conflict (question_id, player_id) do nothing;

  if not found then
    raise exception using message = 'already_answered';
  end if;

  update public.blind_test_control
  set answer_count = answer_count + 1,
      updated_at = v_now
  where id = 'main';

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.blind_test_admin_start(p_question_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_control public.blind_test_control%rowtype;
  v_question public.blind_test_questions%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if not public.blind_test_is_admin() then
    raise exception using message = 'admin_required';
  end if;

  perform public.blind_test_reveal_due();
  select * into v_control
  from public.blind_test_control
  where id = 'main'
  for update;

  if v_control.phase = 'playing' then
    raise exception using message = 'question_in_progress';
  end if;
  if v_control.phase = 'finished' then
    raise exception using message = 'game_finished';
  end if;
  select * into v_question from public.blind_test_questions where id = p_question_id;
  if not found then
    raise exception using message = 'question_not_found';
  end if;
  if p_question_id = any(v_control.played_question_ids) then
    raise exception using message = 'already_played';
  end if;

  update public.blind_test_control
  set phase = 'playing',
      current_question_id = p_question_id,
      started_at = v_now,
      ends_at = v_now + interval '30 seconds',
      revealed_at = null,
      answer_count = 0,
      played_question_ids = array_append(played_question_ids, p_question_id),
      updated_at = v_now
  where id = 'main';

  return public.blind_test_get_state();
end;
$$;

create or replace function public.blind_test_admin_reveal()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_control public.blind_test_control%rowtype;
begin
  if not public.blind_test_is_admin() then
    raise exception using message = 'admin_required';
  end if;
  perform public.blind_test_reveal_due();
  select * into v_control from public.blind_test_control where id = 'main';
  if v_control.current_question_id is null then
    raise exception using message = 'no_question';
  end if;
  if v_control.phase = 'playing' then
    raise exception using message = 'question_in_progress';
  end if;
  return public.blind_test_get_state();
end;
$$;

create or replace function public.blind_test_admin_leaderboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_control public.blind_test_control%rowtype;
begin
  if not public.blind_test_is_admin() then
    raise exception using message = 'admin_required';
  end if;
  perform public.blind_test_reveal_due();
  select * into v_control from public.blind_test_control where id = 'main' for update;
  if v_control.phase = 'playing' then
    raise exception using message = 'question_in_progress';
  end if;
  if v_control.phase = 'finished' then
    raise exception using message = 'game_finished';
  end if;
  update public.blind_test_control set phase = 'leaderboard', updated_at = clock_timestamp()
  where id = 'main';
  return public.blind_test_get_state();
end;
$$;

create or replace function public.blind_test_admin_finish()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_control public.blind_test_control%rowtype;
begin
  if not public.blind_test_is_admin() then
    raise exception using message = 'admin_required';
  end if;
  perform public.blind_test_reveal_due();
  select * into v_control from public.blind_test_control where id = 'main' for update;
  if v_control.phase = 'playing' then
    raise exception using message = 'question_in_progress';
  end if;
  update public.blind_test_control set phase = 'finished', updated_at = clock_timestamp()
  where id = 'main';
  return public.blind_test_get_state();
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
  update public.blind_test_players set score = 0;
  delete from public.blind_test_answers;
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

revoke all on function public.blind_test_guard_catalog() from public, anon, authenticated;
revoke all on function public.blind_test_reveal_due() from public, anon, authenticated;
revoke all on function public.blind_test_check_rate_limit(text) from public, anon, authenticated;
revoke all on function public.blind_test_get_state() from public, anon;
revoke all on function public.blind_test_join(text) from public, anon;
revoke all on function public.blind_test_submit_answer(integer) from public, anon;
revoke all on function public.blind_test_admin_start(uuid) from public, anon;
revoke all on function public.blind_test_admin_reveal() from public, anon;
revoke all on function public.blind_test_admin_leaderboard() from public, anon;
revoke all on function public.blind_test_admin_finish() from public, anon;
revoke all on function public.blind_test_admin_reset() from public, anon;

grant execute on function public.blind_test_get_state() to authenticated;
grant execute on function public.blind_test_join(text) to authenticated;
grant execute on function public.blind_test_submit_answer(integer) to authenticated;
grant execute on function public.blind_test_admin_start(uuid) to authenticated;
grant execute on function public.blind_test_admin_reveal() to authenticated;
grant execute on function public.blind_test_admin_leaderboard() to authenticated;
grant execute on function public.blind_test_admin_finish() to authenticated;
grant execute on function public.blind_test_admin_reset() to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'blind_test_control'
  ) then
    execute 'alter publication supabase_realtime add table public.blind_test_control';
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'blind_test_players'
  ) then
    execute 'alter publication supabase_realtime add table public.blind_test_players';
  end if;
end
$$;
