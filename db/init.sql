-- ARTPOLIO 데이터베이스 (Docker의 PostgreSQL이 처음 켜질 때 자동 실행)
create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  name text not null default '',
  title text not null default '',
  bio text not null default '',
  handle text unique not null,
  link text not null default '',
  name_groups jsonb not null default '[]',
  settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists artworks (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  title text not null default '',
  work text not null default '',
  character text not null default '',
  visibility text not null default 'public' check (visibility in ('featured', 'public', 'private')),
  pick boolean not null default false,
  sns_url text not null default '',
  description text not null default '',
  period jsonb not null,
  w int not null default 1,
  h int not null default 1,
  image_path text,
  timelapse jsonb,
  tags jsonb not null default '[]',
  redraw_of text,
  forms jsonb not null default '[]',
  couples jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists artworks_user_idx on artworks (user_id);
