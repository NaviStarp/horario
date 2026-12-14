-- ============================================================
-- BASE DE DATOS Y SEGURIDAD SUPABASE: HORARIO & DIARIO PERSONAL
-- ============================================================
-- Ejecuta este script en el Editor SQL de tu proyecto Supabase:
-- https://supabase.com/dashboard/project/_/sql

-- 1. EXTENSIONES
create extension if not exists "uuid-ossp";

-- ============================================================
-- TABLA 1: schedule_blocks (Plantilla de horario)
-- ============================================================
create table if not exists public.schedule_blocks (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    day_group text not null default 'weekdays', -- 'weekdays', 'weekend', 'all', o día específico
    start_time time not null,                  -- ej: '10:30:00'
    end_time time not null,                    -- ej: '11:00:00'
    title text not null,                       -- ej: 'Despertar y desayunar'
    category text not null default 'rutina',   -- 'estudio', 'entreno', 'ocio', 'rutina', 'trabajo'
    sort_order integer not null default 0,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Índices de consulta frecuente
create index if not exists idx_schedule_blocks_user on public.schedule_blocks(user_id, day_group, sort_order);

-- ============================================================
-- TABLA 2: daily_logs (Registro diario y Diario personal)
-- ============================================================
create table if not exists public.daily_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    log_date date not null,                    -- ej: '2026-11-10'
    completed_blocks jsonb not null default '[]'::jsonb, -- array de IDs de schedule_blocks completados
    custom_adjustments jsonb null default '{}'::jsonb,
    diary_content text not null default '',    -- Texto en formato Markdown
    mood text null,                            -- Estado de ánimo ('😊', '🚀', '😴', etc.)
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null,
    constraint unique_user_date unique (user_id, log_date)
);

create index if not exists idx_daily_logs_user_date on public.daily_logs(user_id, log_date);

-- Trigger para actualizar updated_at automáticamente
create or replace function public.set_current_timestamp_updated_at()
returns trigger as $$
begin
    new.updated_at = timezone('utc'::text, now());
    return new;
end;
$$ language plpgsql;

drop trigger if exists trigger_daily_logs_updated_at on public.daily_logs;
create trigger trigger_daily_logs_updated_at
    before update on public.daily_logs
    for each row
    execute function public.set_current_timestamp_updated_at();

-- ============================================================
-- TABLA 3: quick_notes (Notas rápidas / Inbox)
-- ============================================================
create table if not exists public.quick_notes (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    content text not null,
    is_pinned boolean not null default false,
    is_archived boolean not null default false,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_quick_notes_user on public.quick_notes(user_id, is_archived, is_pinned, created_at desc);

-- ============================================================
-- TABLA 4: calendar_events (Eventos, tareas, exámenes y recordatorios)
-- ============================================================
create table if not exists public.calendar_events (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    title text not null,
    event_date date not null,
    event_time time null,
    category text not null default 'evento', -- 'examen', 'tarea', 'recordatorio', 'evento'
    description text null default '',
    is_completed boolean not null default false,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_calendar_events_user_date on public.calendar_events(user_id, event_date);

-- ============================================================
-- TABLA 5: subjects (Asignaturas universitarias)
-- ============================================================
create table if not exists public.subjects (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    name text not null,
    short_name text not null,
    color text not null default '#10b981',
    classroom text null,
    professor text null,
    semester text null,
    is_archived boolean not null default false,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_subjects_user on public.subjects(user_id, is_archived, created_at desc);

-- ============================================================
-- TABLA 6: subject_items (Temario, prácticas/tareas y exámenes)
-- ============================================================
create table if not exists public.subject_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
    subject_id uuid not null references public.subjects(id) on delete cascade,
    kind text not null default 'topic' check (kind in ('topic', 'task', 'exam')),
    title text not null,
    status text not null default 'pending' check (status in ('pending', 'in_progress', 'done')),
    due_date date null,
    weight numeric(5,2) null check (weight is null or (weight >= 0 and weight <= 100)),
    grade numeric(4,2) null check (grade is null or (grade >= 0 and grade <= 10)),
    sort_order integer not null default 0,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_subject_items_subject on public.subject_items(user_id, subject_id, kind, sort_order);
create index if not exists idx_subject_items_due_date on public.subject_items(user_id, due_date) where due_date is not null;

-- ============================================================
-- CONEXIÓN OPCIONAL CON TABLAS EXISTENTES (nullable)
-- ============================================================
alter table public.calendar_events add column if not exists subject_id uuid null references public.subjects(id) on delete set null;
create index if not exists idx_calendar_events_subject on public.calendar_events(user_id, subject_id) where subject_id is not null;

alter table public.quick_notes add column if not exists subject_id uuid null references public.subjects(id) on delete set null;
create index if not exists idx_quick_notes_subject on public.quick_notes(user_id, subject_id) where subject_id is not null;

-- ============================================================
-- ROW LEVEL SECURITY (RLS) - PRIVACIDAD ABSOLUTA
-- ============================================================
-- Activamos RLS en todas las tablas
alter table public.schedule_blocks enable row level security;
alter table public.daily_logs enable row level security;
alter table public.quick_notes enable row level security;
alter table public.calendar_events enable row level security;
alter table public.subjects enable row level security;
alter table public.subject_items enable row level security;

-- Políticas estrictas: auth.uid() = user_id
-- 1. schedule_blocks
drop policy if exists "schedule_blocks_select_policy" on public.schedule_blocks;
create policy "schedule_blocks_select_policy" on public.schedule_blocks
    for select using (auth.uid() = user_id);

drop policy if exists "schedule_blocks_insert_policy" on public.schedule_blocks;
create policy "schedule_blocks_insert_policy" on public.schedule_blocks
    for insert with check (auth.uid() = user_id);

drop policy if exists "schedule_blocks_update_policy" on public.schedule_blocks;
create policy "schedule_blocks_update_policy" on public.schedule_blocks
    for update using (auth.uid() = user_id);

drop policy if exists "schedule_blocks_delete_policy" on public.schedule_blocks;
create policy "schedule_blocks_delete_policy" on public.schedule_blocks
    for delete using (auth.uid() = user_id);

-- 2. daily_logs
drop policy if exists "daily_logs_select_policy" on public.daily_logs;
create policy "daily_logs_select_policy" on public.daily_logs
    for select using (auth.uid() = user_id);

drop policy if exists "daily_logs_insert_policy" on public.daily_logs;
create policy "daily_logs_insert_policy" on public.daily_logs
    for insert with check (auth.uid() = user_id);

drop policy if exists "daily_logs_update_policy" on public.daily_logs;
create policy "daily_logs_update_policy" on public.daily_logs
    for update using (auth.uid() = user_id);

drop policy if exists "daily_logs_delete_policy" on public.daily_logs;
create policy "daily_logs_delete_policy" on public.daily_logs
    for delete using (auth.uid() = user_id);

-- 3. quick_notes
drop policy if exists "quick_notes_select_policy" on public.quick_notes;
create policy "quick_notes_select_policy" on public.quick_notes
    for select using (auth.uid() = user_id);

drop policy if exists "quick_notes_insert_policy" on public.quick_notes;
create policy "quick_notes_insert_policy" on public.quick_notes
    for insert with check (auth.uid() = user_id);

drop policy if exists "quick_notes_update_policy" on public.quick_notes;
create policy "quick_notes_update_policy" on public.quick_notes
    for update using (auth.uid() = user_id);

drop policy if exists "quick_notes_delete_policy" on public.quick_notes;
create policy "quick_notes_delete_policy" on public.quick_notes
    for delete using (auth.uid() = user_id);

-- 4. calendar_events
drop policy if exists "calendar_events_select_policy" on public.calendar_events;
create policy "calendar_events_select_policy" on public.calendar_events
    for select using (auth.uid() = user_id);

drop policy if exists "calendar_events_insert_policy" on public.calendar_events;
create policy "calendar_events_insert_policy" on public.calendar_events
    for insert with check (auth.uid() = user_id);

drop policy if exists "calendar_events_update_policy" on public.calendar_events;
create policy "calendar_events_update_policy" on public.calendar_events
    for update using (auth.uid() = user_id);

drop policy if exists "calendar_events_delete_policy" on public.calendar_events;
create policy "calendar_events_delete_policy" on public.calendar_events
    for delete using (auth.uid() = user_id);

-- 5. subjects
drop policy if exists "subjects_select_policy" on public.subjects;
create policy "subjects_select_policy" on public.subjects
    for select using (auth.uid() = user_id);

drop policy if exists "subjects_insert_policy" on public.subjects;
create policy "subjects_insert_policy" on public.subjects
    for insert with check (auth.uid() = user_id);

drop policy if exists "subjects_update_policy" on public.subjects;
create policy "subjects_update_policy" on public.subjects
    for update using (auth.uid() = user_id);

drop policy if exists "subjects_delete_policy" on public.subjects;
create policy "subjects_delete_policy" on public.subjects
    for delete using (auth.uid() = user_id);

-- 6. subject_items
drop policy if exists "subject_items_select_policy" on public.subject_items;
create policy "subject_items_select_policy" on public.subject_items
    for select using (auth.uid() = user_id);

drop policy if exists "subject_items_insert_policy" on public.subject_items;
create policy "subject_items_insert_policy" on public.subject_items
    for insert with check (auth.uid() = user_id);

drop policy if exists "subject_items_update_policy" on public.subject_items;
create policy "subject_items_update_policy" on public.subject_items
    for update using (auth.uid() = user_id);

drop policy if exists "subject_items_delete_policy" on public.subject_items;
create policy "subject_items_delete_policy" on public.subject_items
    for delete using (auth.uid() = user_id);

-- ============================================================
-- INSTRUCCIONES DE CONFIGURACIÓN DE SEGURIDAD EN SUPABASE:
-- ============================================================
-- 1. Desactivar Registro Público:
--    Panel Supabase -> Authentication -> Configuration -> Sign In / Providers -> Email:
--    Desmarcar la opción "Enable Signups" (Permitir nuevos registros).
--
-- 2. Crear tu usuario administrador:
--    Panel Supabase -> Authentication -> Users -> Click en "Add user" -> "Create user".
--    Ingresa tu correo y una contraseña segura.
--
-- 3. Copiar credenciales a tu archivo .env:
--    Panel Supabase -> Project Settings -> API:
--    - Project URL -> PUBLIC_SUPABASE_URL
--    - anon public key -> PUBLIC_SUPABASE_ANON_KEY
