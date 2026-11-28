USE dmce_alumni_connect;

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
