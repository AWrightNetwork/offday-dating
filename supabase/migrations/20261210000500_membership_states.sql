-- Membership lifecycle, part 1 of 2: the new status values (agreed model v2, 9 Dec 2026).
-- Postgres needs new enum values committed before they are used, so they get their own migration.
-- The old value 'pending' stays (enum values cannot be dropped) but nothing sets it any more.
alter type public.member_status add value if not exists 'profile_setup';
alter type public.member_status add value if not exists 'in_review';
alter type public.member_status add value if not exists 'rejected';
alter type public.member_status add value if not exists 'removed';
