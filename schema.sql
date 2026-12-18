create table if not exists users(id uuid primary key default gen_random_uuid(), email text unique not null, password_hash text not null, key_hash text unique not null);
create table if not exists jobs(id uuid primary key default gen_random_uuid(), user_id uuid not null references users, type text not null, payload jsonb not null,
 status text not null check(status in('queued','delayed','active','completed','failed','cancelled')), priority int not null, max_attempts int not null, timeout_ms int not null,
 idem_key text, request_hash text not null, current_attempt uuid, enqueued_at timestamptz, last_error text, created_at timestamptz default now(), finished_at timestamptz, unique(user_id,idem_key));
create table if not exists attempts(id uuid primary key default gen_random_uuid(), job_id uuid not null references jobs, status text not null, error text, started_at timestamptz default now(), finished_at timestamptz);
create table if not exists sessions(token_hash text primary key, user_id uuid not null references users, expires_at timestamptz not null);
alter table jobs add column if not exists run_at timestamptz;
alter table jobs add column if not exists replay_of uuid;
create table if not exists job_logs(id bigserial primary key, job_id uuid not null references jobs, attempt_id uuid, level text not null, message text not null, at timestamptz default now());
create table if not exists workers(id text primary key, hostname text not null, concurrency int not null, last_heartbeat timestamptz not null);
create table if not exists api_keys(id uuid primary key default gen_random_uuid(), user_id uuid not null references users, name text not null, prefix text not null, key_hash text unique not null, created_at timestamptz default now(), revoked_at timestamptz);
