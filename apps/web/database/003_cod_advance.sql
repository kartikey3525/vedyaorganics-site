-- COD orders are only written to `orders` after Razorpay captures the fixed advance.
ALTER TABLE orders
  MODIFY payment_method ENUM('prepaid', 'cod', 'cod_advance') NOT NULL,
  MODIFY payment_status ENUM('pending', 'failed', 'paid', 'partially_paid', 'partially_refunded', 'refunded') NOT NULL DEFAULT 'pending',
  ADD COLUMN prepaid_amount_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER total_paise,
  ADD COLUMN cod_due_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER prepaid_amount_paise;

CREATE TABLE cod_advance_intents (
  id CHAR(36) PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL UNIQUE,
  razorpay_order_id VARCHAR(100) NOT NULL UNIQUE,
  total_paise BIGINT UNSIGNED NOT NULL,
  deposit_paise BIGINT UNSIGNED NOT NULL,
  delivery_json JSON NULL,
  items_json JSON NULL,
  status ENUM('pending', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cod_advance_expiry (status, expires_at)
) ENGINE=InnoDB;
