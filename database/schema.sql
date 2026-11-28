CREATE DATABASE IF NOT EXISTS dmce_alumni_connect
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dmce_alumni_connect;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'alumni', 'admin') NOT NULL,
  status ENUM('active', 'pending', 'suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS profiles (
  user_id BIGINT UNSIGNED NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  department VARCHAR(120) NOT NULL,
  graduation_year YEAR NULL,
  current_position VARCHAR(150) NULL,
  company VARCHAR(150) NULL,
  location VARCHAR(150) NULL,
  bio TEXT NULL,
  skills TEXT NULL,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_profiles_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_career_preferences (
  student_id BIGINT UNSIGNED NOT NULL,
  skills VARCHAR(1000) NOT NULL DEFAULT '',
  career_interests VARCHAR(500) NOT NULL DEFAULT '',
  preferred_industry VARCHAR(150) NOT NULL DEFAULT '',
  career_goal VARCHAR(500) NOT NULL DEFAULT '',
  preferred_technologies VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id),
  CONSTRAINT fk_career_preferences_student
    FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS jobs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  posted_by BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  company VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  job_type ENUM('internship', 'full_time', 'part_time', 'contract') NOT NULL,
  location VARCHAR(150) NOT NULL,
  required_skills TEXT NULL,
  salary_min DECIMAL(12, 2) NULL,
  salary_max DECIMAL(12, 2) NULL,
  salary_currency CHAR(3) NOT NULL DEFAULT 'INR',
  application_url VARCHAR(2048) NULL,
  application_deadline DATE NULL,
  status ENUM('active', 'inactive', 'removed') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_jobs_status_deadline (status, application_deadline),
  KEY idx_jobs_type_status (job_type, status),
  KEY idx_jobs_location (location),
  KEY idx_jobs_posted_by (posted_by),
  CONSTRAINT fk_jobs_user
    FOREIGN KEY (posted_by) REFERENCES users (id),
  CONSTRAINT chk_jobs_salary_range
    CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_min <= salary_max)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS applications (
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

CREATE TABLE IF NOT EXISTS mentorship_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id BIGINT UNSIGNED NOT NULL,
  alumni_id BIGINT UNSIGNED NOT NULL,
  message TEXT NOT NULL,
  status ENUM('pending', 'accepted', 'rejected', 'completed') NOT NULL DEFAULT 'pending',
  active_alumni_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (
      CASE WHEN status IN ('pending', 'accepted') THEN alumni_id ELSE NULL END
    ) STORED,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mentorship_active_pair (student_id, active_alumni_id),
  KEY idx_mentorship_student_status (student_id, status),
  KEY idx_mentorship_alumni_status (alumni_id, status),
  KEY idx_mentorship_status_updated (status, updated_at),
  CONSTRAINT fk_mentorship_student
    FOREIGN KEY (student_id) REFERENCES users (id),
  CONSTRAINT fk_mentorship_alumni
    FOREIGN KEY (alumni_id) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_sessions (
  session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  expires INT UNSIGNED NOT NULL,
  data MEDIUMTEXT COLLATE utf8mb4_bin,
  PRIMARY KEY (session_id),
  KEY idx_user_sessions_expires (expires)
) ENGINE=InnoDB;
