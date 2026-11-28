USE dmce_alumni_connect;

ALTER TABLE jobs
  ADD COLUMN required_skills TEXT NULL AFTER location,
  ADD COLUMN salary_min DECIMAL(12, 2) NULL AFTER required_skills,
  ADD COLUMN salary_max DECIMAL(12, 2) NULL AFTER salary_min,
  ADD COLUMN salary_currency CHAR(3) NOT NULL DEFAULT 'INR' AFTER salary_max,
  MODIFY COLUMN status ENUM('open', 'closed', 'active', 'inactive', 'removed') NOT NULL DEFAULT 'active';

UPDATE jobs SET status = 'active' WHERE status = 'open';
UPDATE jobs SET status = 'inactive' WHERE status = 'closed';

ALTER TABLE jobs
  DROP INDEX idx_jobs_status_created,
  ADD KEY idx_jobs_status_deadline (status, application_deadline),
  ADD KEY idx_jobs_type_status (job_type, status),
  ADD KEY idx_jobs_location (location),
  ADD KEY idx_jobs_posted_by (posted_by),
  ADD CONSTRAINT chk_jobs_salary_range
    CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_min <= salary_max);

CREATE TABLE applications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  job_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  cover_letter TEXT NULL,
  status ENUM('under_review', 'shortlisted', 'selected', 'not_selected') NOT NULL DEFAULT 'under_review',
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_applications_job_student (job_id, student_id),
  KEY idx_applications_student_applied (student_id, applied_at),
  KEY idx_applications_job_status (job_id, status),
  CONSTRAINT fk_applications_job
    FOREIGN KEY (job_id) REFERENCES jobs (id) ON DELETE CASCADE,
  CONSTRAINT fk_applications_student
    FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;
