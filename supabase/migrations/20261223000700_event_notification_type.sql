-- On its own: a new enum value cannot be used in the transaction that adds it.
alter type public.notification_type add value 'event';
