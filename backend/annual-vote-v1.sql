-- 麻雀观影护照 · 2026 年度十佳观众票选后端（Supabase PostgreSQL）
-- Run once in the existing Supabase project's SQL editor (then run backend/annual-films-2026.sql).
-- 口径（方案 A）：
--   - pool = 'main'      ：2026 年中国内地首次公映院线片（不按制片年份筛）→ 计入主榜加权总榜
--   - pool = 'rerelease' ：2026 年内地重映影片 → 重映单列榜单，不与主榜混排
--   - 影展片与手填片仅展示于用户个人海报，不入库计票
-- No private passport table is altered. Clients receive aggregates only; ballots and access keys
-- cannot be read through the Data API. Re-running is safe.
begin;

create schema if not exists sparrow_annual;
revoke all on schema sparrow_annual from public, anon, authenticated;

create table if not exists sparrow_annual.settings(
  id boolean primary key default true check(id),
  salt text not null
);
insert into sparrow_annual.settings values(true, gen_random_uuid()::text || gen_random_uuid()::text)
on conflict do nothing;

create table if not exists sparrow_annual.polls(
  year integer primary key,
  closes_at timestamptz not null,
  reveals_at timestamptz not null,
  status text not null default 'auto' check (status in ('auto', 'voting', 'closed', 'revealed'))
);

insert into sparrow_annual.polls(year, closes_at, reveals_at, status)
values (2026, '2027-01-31T23:59:59+08:00'::timestamptz, '2027-02-02T00:00:00+08:00'::timestamptz, 'auto')
on conflict (year) do update
  set closes_at = excluded.closes_at,
      reveals_at = excluded.reveals_at;

create table if not exists sparrow_annual.films(
  year integer not null references sparrow_annual.polls(year) on delete cascade,
  id text not null,
  pool text not null default 'main' check (pool in ('main', 'rerelease')),
  primary key(year, id)
);
alter table sparrow_annual.films add column if not exists pool text not null default 'main';
alter table sparrow_annual.films drop constraint if exists films_pool_check;
alter table sparrow_annual.films add constraint films_pool_check check (pool in ('main', 'rerelease'));

create table if not exists sparrow_annual.ballots(
  year integer not null references sparrow_annual.polls(year) on delete cascade,
  voter text not null,
  unordered boolean not null default false,
  picks text[] not null,
  rereleases text[] not null default '{}',
  bonus text[] not null default '{}',
  blurbs jsonb not null default '{}'::jsonb,
  revision bigint not null default 0 check(revision >= 0),
  updated_at timestamptz not null default now(),
  primary key(year, voter),
  constraint annual_picks_len check (coalesce(array_length(picks, 1), 0) between 3 and 10),
  constraint annual_rereleases_len check (coalesce(array_length(rereleases, 1), 0) <= 10),
  constraint annual_bonus_len check (coalesce(array_length(bonus, 1), 0) <= 3)
);
alter table sparrow_annual.ballots add column if not exists rereleases text[] not null default '{}';

create index if not exists annual_ballots_year on sparrow_annual.ballots(year);

create table if not exists sparrow_annual.limits(
  bucket text primary key,
  started timestamptz not null,
  n integer not null
);

alter table sparrow_annual.settings enable row level security;
alter table sparrow_annual.polls enable row level security;
alter table sparrow_annual.films enable row level security;
alter table sparrow_annual.ballots enable row level security;
alter table sparrow_annual.limits enable row level security;
revoke all on all tables in schema sparrow_annual from public, anon, authenticated;

-- Helper: resolve poll phase from current clock & manual override
create or replace function sparrow_annual.resolve_phase(p sparrow_annual.polls, tick timestamptz)
returns text language sql immutable as $$
  select case
    when p.status = 'revealed' then 'revealed'
    when tick >= p.reveals_at then 'revealed'
    when p.status = 'closed' or tick > p.closes_at then 'counting'
    else 'voting'
  end;
$$;

-- Helper: convex weights [15, 12, 10, 8, 7, 6, 5, 4, 3, 2]
create or replace function sparrow_annual.slot_weight(idx integer, total integer, unordered boolean)
returns numeric language sql immutable as $$
  with w as (select array[15, 12, 10, 8, 7, 6, 5, 4, 3, 2]::numeric[] as arr)
  select case
    when idx < 1 or idx > total or total < 1 or total > 10 then 0::numeric
    when unordered then round((select avg(val) from unnest((select arr[1:total] from w)) as val), 4)
    else (select arr[idx] from w)
  end;
$$;

-- Drop older 7-arg signature if re-running after schema upgrade
drop function if exists public.st_annual_submit(text, integer, boolean, text[], text[], jsonb, bigint);

-- 1. Submit or update a voter's ballot (1 passport sync code = 1 ballot, equal weight)
create or replace function public.st_annual_submit(
  code text,
  p_year integer,
  p_unordered boolean,
  p_picks text[],
  p_bonus text[] default '{}',
  p_blurbs jsonb default '{}'::jsonb,
  p_revision bigint default 0,
  p_rereleases text[] default '{}'
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_poll sparrow_annual.polls;
  v_phase text;
  v_salt text;
  v_voter text;
  v_src text;
  v_profile jsonb;
  v_tick timestamptz := clock_timestamp();
  v_k text;
  v_n integer;
  v_has_whitelist boolean;
  v_clean_picks text[] := '{}';
  v_clean_re text[] := '{}';
  v_clean_bonus text[] := '{}';
  v_clean_blurbs jsonb := '{}'::jsonb;
  v_id text;
  v_blurb text;
  v_old_rev bigint;
  v_total integer;
begin
  if code is null or code !~ '^SP-([A-Z2-9]{4}-){5}[A-Z2-9]{4}$'
     or p_year is null or p_picks is null
     or p_revision is null or p_revision < 0 or p_revision > 9007199254740991 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into v_poll from sparrow_annual.polls p where p.year = p_year;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_poll');
  end if;

  v_phase := sparrow_annual.resolve_phase(v_poll, v_tick);
  if v_phase <> 'voting' then
    return jsonb_build_object('ok', false, 'reason', 'closed', 'phase', v_phase);
  end if;

  select s.salt into v_salt from sparrow_annual.settings s where s.id = true;
  v_voter := encode(sha256(convert_to(v_salt || code, 'UTF8')), 'hex');
  v_src := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb->>'x-forwarded-for';
  v_src := encode(sha256(convert_to(v_salt || coalesce(split_part(v_src, ',', 1), 'direct'), 'UTF8')), 'hex');

  perform pg_advisory_xact_lock(hashtextextended('annual:' || p_year::text || ':' || v_voter, 0));

  foreach v_k in array array[
    'av:' || v_voter || ':' || date_trunc('minute', v_tick)::text,
    'aip:' || v_src || ':' || date_trunc('minute', v_tick)::text,
    'aday:' || v_voter || ':' || date_trunc('day', v_tick)::text
  ] loop
    insert into sparrow_annual.limits as l values(v_k, v_tick, 1)
    on conflict(bucket) do update set n = l.n + 1 returning l.n into v_n;
    if v_n > (case when v_k like 'aip:%' then 120 when v_k like 'aday:%' then 60 else 12 end) then
      return jsonb_build_object('ok', false, 'reason', 'rate_limited');
    end if;
  end loop;

  -- Require a real passport sync code (does NOT require films to be pre-marked watched)
  v_profile := public.mg_pull(code)::jsonb;
  if v_profile->'data' is null or v_profile->'data' = 'null'::jsonb then
    return jsonb_build_object('ok', false, 'reason', 'no_passport');
  end if;

  select exists(select 1 from sparrow_annual.films f where f.year = p_year) into v_has_whitelist;

  -- Clean & deduplicate main picks (pool = 'main' only, 3..10)
  foreach v_id in array p_picks loop
    if v_id is null or v_id !~ '^[A-Za-z0-9_-]{1,80}$' then continue; end if;
    if v_id = any(v_clean_picks) then continue; end if;
    if v_has_whitelist and not exists(select 1 from sparrow_annual.films f where f.year = p_year and f.id = v_id and f.pool = 'main') then
      continue;
    end if;
    v_clean_picks := array_append(v_clean_picks, v_id);
    exit when array_length(v_clean_picks, 1) >= 10;
  end loop;

  if coalesce(array_length(v_clean_picks, 1), 0) < 3 then
    return jsonb_build_object('ok', false, 'reason', 'too_few_picks', 'min', 3);
  end if;

  -- Clean & deduplicate separate re-release votes (pool = 'rerelease' only, 0..10)
  if p_rereleases is not null then
    foreach v_id in array p_rereleases loop
      if v_id is null or v_id !~ '^[A-Za-z0-9_-]{1,80}$' then continue; end if;
      if v_id = any(v_clean_re) then continue; end if;
      if v_has_whitelist and not exists(select 1 from sparrow_annual.films f where f.year = p_year and f.id = v_id and f.pool = 'rerelease') then
        continue;
      end if;
      v_clean_re := array_append(v_clean_re, v_id);
      exit when array_length(v_clean_re, 1) >= 10;
    end loop;
  end if;

  -- Clean & deduplicate bonus (max 3, disjoint from picks & rereleases; accepts main or rerelease)
  if p_bonus is not null then
    foreach v_id in array p_bonus loop
      if v_id is null or v_id !~ '^[A-Za-z0-9_-]{1,80}$' then continue; end if;
      if v_id = any(v_clean_picks) or v_id = any(v_clean_re) or v_id = any(v_clean_bonus) then continue; end if;
      if v_has_whitelist and not exists(select 1 from sparrow_annual.films f where f.year = p_year and f.id = v_id) then
        continue;
      end if;
      v_clean_bonus := array_append(v_clean_bonus, v_id);
      exit when array_length(v_clean_bonus, 1) >= 3;
    end loop;
  end if;

  -- Clean blurbs (only for submitted picks/rereleases/bonus, max 40 chars each)
  if p_blurbs is not null and jsonb_typeof(p_blurbs) = 'object' then
    foreach v_id in array (v_clean_picks || v_clean_re || v_clean_bonus) loop
      if p_blurbs ? v_id and jsonb_typeof(p_blurbs->v_id) = 'string' then
        v_blurb := left(btrim(regexp_replace(p_blurbs->>v_id, '\s+', ' ', 'g')), 40);
        if v_blurb <> '' then
          v_clean_blurbs := v_clean_blurbs || jsonb_build_object(v_id, v_blurb);
        end if;
      end if;
    end loop;
  end if;

  select b.revision into v_old_rev from sparrow_annual.ballots b where b.year = p_year and b.voter = v_voter;
  if v_old_rev is not null and v_old_rev > p_revision then
    return jsonb_build_object('ok', false, 'reason', 'stale');
  end if;

  insert into sparrow_annual.ballots as b(year, voter, unordered, picks, rereleases, bonus, blurbs, revision, updated_at)
  values(p_year, v_voter, coalesce(p_unordered, false), v_clean_picks, v_clean_re, v_clean_bonus, v_clean_blurbs, p_revision, v_tick)
  on conflict (year, voter) do update
    set unordered = excluded.unordered,
        picks = excluded.picks,
        rereleases = excluded.rereleases,
        bonus = excluded.bonus,
        blurbs = excluded.blurbs,
        revision = excluded.revision,
        updated_at = excluded.updated_at;

  delete from sparrow_annual.limits l where l.started < v_tick - interval '2 days';
  select count(*) into v_total from sparrow_annual.ballots b where b.year = p_year;

  return jsonb_build_object(
    'ok', true,
    'year', p_year,
    'phase', v_phase,
    'ballotCount', v_total,
    'picks', to_jsonb(v_clean_picks),
    'rereleases', to_jsonb(v_clean_re),
    'bonus', to_jsonb(v_clean_bonus),
    'unordered', coalesce(p_unordered, false),
    'revision', p_revision,
    'updatedAt', v_tick
  );
end;
$$;

-- 2. Read the caller's own submitted ballot + current poll metadata
create or replace function public.st_annual_mine(code text, p_year integer default 2026)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_poll sparrow_annual.polls;
  v_salt text;
  v_voter text;
  v_b sparrow_annual.ballots;
  v_total integer;
  v_tick timestamptz := clock_timestamp();
begin
  select * into v_poll from sparrow_annual.polls p where p.year = p_year;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_poll');
  end if;
  select count(*) into v_total from sparrow_annual.ballots b where b.year = p_year;

  if code is null or code !~ '^SP-([A-Z2-9]{4}-){5}[A-Z2-9]{4}$' then
    return jsonb_build_object(
      'ok', true,
      'year', p_year,
      'phase', sparrow_annual.resolve_phase(v_poll, v_tick),
      'closesAt', v_poll.closes_at,
      'revealsAt', v_poll.reveals_at,
      'ballotCount', v_total,
      'mine', null
    );
  end if;

  select s.salt into v_salt from sparrow_annual.settings s where s.id = true;
  v_voter := encode(sha256(convert_to(v_salt || code, 'UTF8')), 'hex');
  select * into v_b from sparrow_annual.ballots b where b.year = p_year and b.voter = v_voter;

  return jsonb_build_object(
    'ok', true,
    'year', p_year,
    'phase', sparrow_annual.resolve_phase(v_poll, v_tick),
    'closesAt', v_poll.closes_at,
    'revealsAt', v_poll.reveals_at,
    'ballotCount', v_total,
    'mine', case when found then jsonb_build_object(
      'unordered', v_b.unordered,
      'picks', to_jsonb(v_b.picks),
      'rereleases', to_jsonb(v_b.rereleases),
      'bonus', to_jsonb(v_b.bonus),
      'blurbs', v_b.blurbs,
      'revision', v_b.revision,
      'updatedAt', v_b.updated_at
    ) else null end
  );
end;
$$;

-- 3. Read poll status (blind during voting/counting; full main + separate rerelease aggregates + anonymous Taste Twins after reveal)
create or replace function public.st_annual_results(p_year integer default 2026, code text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_poll sparrow_annual.polls;
  v_phase text;
  v_tick timestamptz := clock_timestamp();
  v_total integer;
  v_salt text;
  v_voter text := null;
  v_mine jsonb := null;
  v_films jsonb := '[]'::jsonb;
  v_rereleases jsonb := '[]'::jsonb;
  v_twins jsonb := '[]'::jsonb;
  v_b sparrow_annual.ballots;
begin
  select * into v_poll from sparrow_annual.polls p where p.year = p_year;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_poll');
  end if;

  v_phase := sparrow_annual.resolve_phase(v_poll, v_tick);
  select count(*) into v_total from sparrow_annual.ballots b where b.year = p_year;

  if code is not null and code ~ '^SP-([A-Z2-9]{4}-){5}[A-Z2-9]{4}$' then
    select s.salt into v_salt from sparrow_annual.settings s where s.id = true;
    v_voter := encode(sha256(convert_to(v_salt || code, 'UTF8')), 'hex');
    select * into v_b from sparrow_annual.ballots b where b.year = p_year and b.voter = v_voter;
    if found then
      v_mine := jsonb_build_object(
        'unordered', v_b.unordered,
        'picks', to_jsonb(v_b.picks),
        'rereleases', to_jsonb(v_b.rereleases),
        'bonus', to_jsonb(v_b.bonus),
        'blurbs', v_b.blurbs,
        'revision', v_b.revision,
        'updatedAt', v_b.updated_at
      );
    end if;
  end if;

  -- Blind voting & counting: never expose rankings or per-film counts before reveal
  if v_phase <> 'revealed' then
    return jsonb_build_object(
      'ok', true,
      'version', 1,
      'year', p_year,
      'phase', v_phase,
      'closesAt', v_poll.closes_at,
      'revealsAt', v_poll.reveals_at,
      'ballotCount', v_total,
      'mine', v_mine
    );
  end if;

  -- Revealed: Main Chart (2026 mainland first-run) + Special Mentions
  with pick_rows as (
    select
      u.film_id as id,
      sparrow_annual.slot_weight(u.ord::integer, array_length(b.picks, 1), b.unordered) as pts,
      b.unordered,
      u.ord::integer as rk,
      nullif(btrim(coalesce(b.blurbs->>u.film_id, '')), '') as blurb
    from sparrow_annual.ballots b
    cross join lateral unnest(b.picks) with ordinality as u(film_id, ord)
    where b.year = p_year
  ),
  bonus_rows as (
    select
      u.film_id as id,
      nullif(btrim(coalesce(b.blurbs->>u.film_id, '')), '') as blurb
    from sparrow_annual.ballots b
    cross join lateral unnest(b.bonus) as u(film_id)
    where b.year = p_year
  ),
  p_agg as (
    select
      id,
      round(sum(pts), 2) as score,
      count(*)::integer as voters,
      count(*) filter (where not unordered and rk = 1)::integer as firsts,
      count(*) filter (where not unordered and rk <= 3)::integer as top3,
      case when count(*) filter (where not unordered) > 0
           then round(avg(rk) filter (where not unordered), 1)
           else null end as avg_rank,
      (array_agg(distinct blurb) filter (where blurb is not null))[1:10] as p_blurbs
    from pick_rows
    group by id
  ),
  b_agg as (
    select
      id,
      count(*)::integer as bonus,
      (array_agg(distinct blurb) filter (where blurb is not null))[1:6] as b_blurbs
    from bonus_rows
    group by id
  ),
  combined as (
    select
      coalesce(p.id, bn.id) as id,
      coalesce(p.score, 0) as score,
      coalesce(p.voters, 0) as voters,
      coalesce(p.firsts, 0) as firsts,
      coalesce(p.top3, 0) as top3,
      coalesce(bn.bonus, 0) as bonus,
      p.avg_rank,
      coalesce(p.p_blurbs, bn.b_blurbs, '{}'::text[]) as blurbs
    from p_agg p
    full outer join b_agg bn on bn.id = p.id
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'score', c.score,
      'voters', c.voters,
      'firsts', c.firsts,
      'top3', c.top3,
      'bonus', c.bonus,
      'avgRank', c.avg_rank,
      'blurbs', to_jsonb(c.blurbs)
    )
    order by c.score desc, c.firsts desc, c.top3 desc, c.voters desc, c.bonus desc, c.id asc
  ), '[]'::jsonb)
  into v_films
  from combined c;

  -- Separate Re-release Chart (2026 重映单列)
  with re_rows as (
    select
      u.film_id as id,
      nullif(btrim(coalesce(b.blurbs->>u.film_id, '')), '') as blurb
    from sparrow_annual.ballots b
    cross join lateral unnest(b.rereleases) as u(film_id)
    where b.year = p_year
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'voters', r.voters,
      'blurbs', to_jsonb(coalesce(r.r_blurbs, '{}'::text[]))
    )
    order by r.voters desc, r.id asc
  ), '[]'::jsonb)
  into v_rereleases
  from (
    select
      id,
      count(*)::integer as voters,
      (array_agg(distinct blurb) filter (where blurb is not null))[1:8] as r_blurbs
    from re_rows
    group by id
  ) r;

  -- Compute Top 3 anonymous Taste Twins via cosine similarity on main picks
  if v_voter is not null and v_mine is not null then
    with my_vec as (
      select
        u.film_id as id,
        sparrow_annual.slot_weight(u.ord::integer, array_length(b.picks, 1), b.unordered) as w
      from sparrow_annual.ballots b
      cross join lateral unnest(b.picks) with ordinality as u(film_id, ord)
      where b.year = p_year and b.voter = v_voter
    ),
    my_norm as (
      select sqrt(sum(w * w)) as n from my_vec
    ),
    other_vecs as (
      select
        b.voter,
        b.picks,
        u.film_id as id,
        sparrow_annual.slot_weight(u.ord::integer, array_length(b.picks, 1), b.unordered) as w
      from sparrow_annual.ballots b
      cross join lateral unnest(b.picks) with ordinality as u(film_id, ord)
      where b.year = p_year and b.voter <> v_voter
    ),
    scored as (
      select
        o.voter,
        o.picks,
        sum(coalesce(m.w, 0) * o.w) as dot,
        sqrt(sum(o.w * o.w)) as onorm,
        array_agg(o.id) filter (where m.id is not null) as shared,
        array_agg(o.id) filter (where m.id is null) as unseen
      from other_vecs o
      left join my_vec m on m.id = o.id
      group by o.voter, o.picks
      having sum(coalesce(m.w, 0) * o.w) > 0
    )
    select coalesce(jsonb_agg(t), '[]'::jsonb)
    into v_twins
    from (
      select jsonb_build_object(
        'pct', round((s.dot / nullif((select n from my_norm) * s.onorm, 0)) * 100)::integer,
        'sharedCount', coalesce(array_length(s.shared, 1), 0),
        'shared', to_jsonb(coalesce(s.shared, '{}'::text[])),
        'recs', to_jsonb((coalesce(s.unseen, '{}'::text[]))[1:3])
      ) as t
      from scored s
      order by (s.dot / nullif((select n from my_norm) * s.onorm, 0)) desc, coalesce(array_length(s.shared, 1), 0) desc
      limit 3
    ) top_twins;
  end if;

  return jsonb_build_object(
    'ok', true,
    'version', 1,
    'year', p_year,
    'phase', v_phase,
    'closesAt', v_poll.closes_at,
    'revealsAt', v_poll.reveals_at,
    'ballotCount', v_total,
    'films', v_films,
    'rereleases', v_rereleases,
    'mine', v_mine,
    'twins', v_twins
  );
end;
$$;

revoke all on function sparrow_annual.resolve_phase(sparrow_annual.polls, timestamptz) from public, anon, authenticated;
revoke all on function sparrow_annual.slot_weight(integer, integer, boolean) from public, anon, authenticated;
revoke all on function public.st_annual_submit(text, integer, boolean, text[], text[], jsonb, bigint, text[]) from public, anon, authenticated;
revoke all on function public.st_annual_mine(text, integer) from public, anon, authenticated;
revoke all on function public.st_annual_results(integer, text) from public, anon, authenticated;
grant execute on function public.st_annual_submit(text, integer, boolean, text[], text[], jsonb, bigint, text[]) to anon, authenticated;
grant execute on function public.st_annual_mine(text, integer) to anon, authenticated;
grant execute on function public.st_annual_results(integer, text) to anon, authenticated;

commit;
