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
  delete from public.blind_test_answers where player_id is not null;
  delete from public.blind_test_players where user_id is not null;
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
