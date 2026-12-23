-- Summit Shores HOA portal: enums and tables.

-- Nothing in this project is reachable by API roles unless granted explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

create schema private;
revoke all on schema private from public;

create type public.user_role as enum ('homeowner', 'board_member', 'super_admin');
create type public.account_status as enum ('active', 'deactivated');
create type public.conversation_category as enum ('general_question', 'maintenance_request', 'complaint', 'community_concern', 'other');
create type public.conversation_status as enum ('pending', 'in_progress', 'resolved', 'closed');
create type public.conversation_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.announcement_category as enum ('general', 'emergency', 'maintenance', 'board_communication', 'meeting_notice');
create type public.announcement_status as enum ('draft', 'pending_approval', 'approved', 'rejected', 'published');
create type public.announcement_audience as enum ('all_homeowners', 'selected_homeowners');
create type public.document_category as enum ('meeting_minutes', 'policy', 'community_guideline', 'financial_report', 'meeting_agenda', 'important_notice', 'other');
create type public.document_access as enum ('all_members', 'board', 'admins');
create type public.notification_type as enum ('announcement', 'request_reply', 'request_status', 'document', 'alert');
create type public.email_delivery_status as enum ('queued', 'sent', 'delivered', 'failed');

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  unit_number text not null check (char_length(btrim(unit_number)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index properties_unit_number_key on public.properties (lower(unit_number));

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  email text not null unique check (email = lower(email)),
  role public.user_role not null default 'homeowner',
  status public.account_status not null default 'active',
  property_id uuid references public.properties (id) on delete restrict,
  -- Empty until the address is proven. Notifications must never be emailed to an unverified address.
  email_verified_at timestamptz,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'deactivated') = (deactivated_at is not null))
);
create index profiles_property_id_idx on public.profiles (property_id);
create index profiles_role_status_idx on public.profiles (role, status);

create table public.user_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  -- Super admins are promoted deliberately, never invited.
  role public.user_role not null check (role <> 'super_admin'),
  property_id uuid references public.properties (id) on delete restrict,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  invited_by uuid references public.profiles (id) on delete set null,
  claimed_at timestamptz,
  accepted_at timestamptz,
  accepted_user_id uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (accepted_at is null or revoked_at is null)
);
create unique index user_invitations_one_open_per_email on public.user_invitations (email)
  where accepted_at is null and revoked_at is null;
create index user_invitations_property_id_idx on public.user_invitations (property_id);
create index user_invitations_invited_by_idx on public.user_invitations (invited_by);
create index user_invitations_accepted_user_id_idx on public.user_invitations (accepted_user_id);

create sequence public.conversation_reference_seq;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  reference_number text not null unique
    default ('SSH-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.conversation_reference_seq')::text, 5, '0')),
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  category public.conversation_category not null,
  description text not null check (char_length(btrim(description)) between 1 and 10000),
  submitted_by uuid not null references public.profiles (id) on delete restrict,
  assigned_to uuid references public.profiles (id) on delete set null,
  status public.conversation_status not null default 'pending',
  priority public.conversation_priority not null default 'normal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_submitted_by_idx on public.conversations (submitted_by, updated_at desc);
create index conversations_assigned_to_idx on public.conversations (assigned_to, updated_at desc);
create index conversations_status_idx on public.conversations (status, updated_at desc);

create table public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete restrict,
  sender_id uuid not null references public.profiles (id) on delete restrict,
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  created_at timestamptz not null default now()
);
create index conversation_messages_conversation_idx on public.conversation_messages (conversation_id, created_at);
create index conversation_messages_sender_idx on public.conversation_messages (sender_id);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  content text not null check (char_length(btrim(content)) between 1 and 50000),
  category public.announcement_category not null default 'general',
  audience public.announcement_audience not null default 'all_homeowners',
  status public.announcement_status not null default 'draft',
  created_by uuid not null references public.profiles (id) on delete restrict,
  reviewed_by uuid references public.profiles (id) on delete restrict,
  reviewed_at timestamptz,
  rejection_reason text check (char_length(rejection_reason) <= 2000),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Nothing can be marked published without a recorded reviewer and date.
  check (status <> 'published' or (published_at is not null and reviewed_by is not null))
);
create index announcements_status_idx on public.announcements (status, published_at desc);
create index announcements_created_by_idx on public.announcements (created_by);
create index announcements_reviewed_by_idx on public.announcements (reviewed_by);

create table public.announcement_recipients (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (announcement_id, user_id)
);
create index announcement_recipients_user_id_idx on public.announcement_recipients (user_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (char_length(description) <= 2000),
  category public.document_category not null default 'other',
  access_level public.document_access not null default 'admins',
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_created_at_idx on public.documents (created_at desc);
create index documents_category_idx on public.documents (category);
create index documents_uploaded_by_idx on public.documents (uploaded_by);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  title text not null check (char_length(title) between 1 and 200),
  body text check (char_length(body) <= 1000),
  -- Portal paths only: a notification can never link to another site.
  link_path text check (link_path ~ '^/[^/\\]' or link_path = '/'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  -- A person, not an address: the recipient is always resolved from a stored record.
  recipient_id uuid references public.profiles (id) on delete set null,
  invitation_id uuid references public.user_invitations (id) on delete set null,
  recipient_email text not null,
  template text not null,
  dedupe_key text not null unique,
  status public.email_delivery_status not null default 'queued',
  provider_message_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index email_delivery_logs_recipient_idx on public.email_delivery_logs (recipient_id, created_at desc);
create index email_delivery_logs_invitation_idx on public.email_delivery_logs (invitation_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  -- Deliberately not a foreign key: the log must outlive the account.
  actor_id uuid,
  actor_name text,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
