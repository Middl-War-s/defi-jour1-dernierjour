-- M2: new enum values (separate migration: they cannot be used in the same transaction).
alter type task_status add value if not exists 'pending_approval';
alter type task_status add value if not exists 'rejected';
alter type equipment_status add value if not exists 'reserved';
alter type equipment_status add value if not exists 'maintenance';
