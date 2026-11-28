USE dmce_alumni_connect;

ALTER TABLE mentorship_requests
  MODIFY status ENUM('pending', 'accepted', 'rejected', 'requested', 'declined', 'completed')
    NOT NULL DEFAULT 'pending';

UPDATE mentorship_requests SET status = 'pending' WHERE status = 'requested';
UPDATE mentorship_requests SET status = 'rejected' WHERE status = 'declined';

ALTER TABLE mentorship_requests
  MODIFY status ENUM('pending', 'accepted', 'rejected', 'completed') NOT NULL DEFAULT 'pending',
  ADD COLUMN active_alumni_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (
      CASE WHEN status IN ('pending', 'accepted') THEN alumni_id ELSE NULL END
    ) STORED AFTER status,
  ADD UNIQUE KEY uq_mentorship_active_pair (student_id, active_alumni_id),
  ADD KEY idx_mentorship_status_updated (status, updated_at);
