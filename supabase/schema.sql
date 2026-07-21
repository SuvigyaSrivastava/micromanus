-- MicroManus schema. Run this in the Supabase SQL editor.

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  unlocked boolean not null default false,
  unlock_method text, -- 'coupon' | 'stripe'
  credits integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists api_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null, -- 'openai' | 'anthropic' | 'kimi'
  model text not null,
  encrypted_key text not null,
  base_url text, -- optional custom OpenAI-compatible endpoint
  updated_at timestamptz not null default now()
);

create table if not exists threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New research',
  created_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null, -- 'user' | 'assistant'
  content text not null,
  steps jsonb, -- serialized agent steps for the trace view
  model text,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cost_usd numeric(12,6) not null default 0,
  pdf_url text,
  created_at timestamptz not null default now()
);

-- one row per LLM/tool call inside an agent run (feeds the Trace view)
create table if not exists usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid not null references threads(id) on delete cascade,
  message_id uuid references messages(id) on delete cascade,
  kind text not null, -- 'llm' | 'web_search' | 'fetch_page' | 'generate_pdf'
  detail text, -- e.g. search query or url
  model text,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cost_usd numeric(12,6) not null default 0,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

-- auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- RLS
alter table profiles enable row level security;
alter table api_keys enable row level security;
alter table threads enable row level security;
alter table messages enable row level security;
alter table usage_events enable row level security;

create policy "own profile read" on profiles for select using (auth.uid() = id);
create policy "own api key" on api_keys for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own threads" on threads for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own messages" on messages for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own usage" on usage_events for select using (auth.uid() = user_id);

-- storage bucket for generated PDF reports
insert into storage.buckets (id, name, public) values ('reports', 'reports', true)
on conflict (id) do nothing;

create policy "public read reports" on storage.objects for select using (bucket_id = 'reports');
