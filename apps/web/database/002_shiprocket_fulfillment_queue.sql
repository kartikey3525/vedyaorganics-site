-- Run once against the existing order database before enabling automatic fulfillment.
-- This assumes no order currently has multiple shipment rows; review duplicates first.
ALTER TABLE shipments
  ADD COLUMN pickup_requested_at TIMESTAMP NULL DEFAULT NULL,
  ADD UNIQUE KEY uq_shipments_order_id (order_id);

CREATE TABLE fulfillment_jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id CHAR(36) NOT NULL UNIQUE,
  state ENUM('pending', 'processing', 'failed', 'complete') NOT NULL DEFAULT 'pending',
  attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMP NULL DEFAULT NULL,
  lease_expires_at TIMESTAMP NULL DEFAULT NULL,
  last_error_code VARCHAR(40) NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_fulfillment_due (state, next_attempt_at, lease_expires_at)
) ENGINE=InnoDB;
