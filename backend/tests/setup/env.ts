process.env.NODE_ENV = "test";

process.env.LOG_LEVEL = "silent";

// ======================================
// DATABASE
// ======================================

// The isolated database setup will
// replace this URI before integration tests.

process.env.MONGODB_URI =
  "mongodb://127.0.0.1:1/foodnest_test";

// ======================================
// AUTHENTICATION
// ======================================

process.env.JWT_SECRET = "a".repeat(128);

process.env.COOKIE_SAME_SITE = "lax";

// ======================================
// FRONTEND
// ======================================

process.env.FRONTEND_URL =
  "http://localhost:3000";

// ======================================
// RAZORPAY TEST PLACEHOLDERS
// ======================================

process.env.RAZORPAY_KEY_ID =
  "rzp_test_placeholder";

process.env.RAZORPAY_KEY_SECRET =
  "foodnest_test_payment_secret";

process.env.RAZORPAY_WEBHOOK_SECRET =
  "foodnest_test_webhook_secret";

// ======================================
// CLOUDINARY TEST PLACEHOLDERS
// ======================================

process.env.CLOUDINARY_CLOUD_NAME =
  "foodnest-test";

process.env.CLOUDINARY_API_KEY =
  "test-api-key";

process.env.CLOUDINARY_API_SECRET =
  "test-api-secret";

// ======================================
// DISABLE BACKGROUND CLEANUP
// ======================================

process.env.IMAGE_CLEANUP_ENABLED =
  "false";

process.env.IMAGE_CLEANUP_DRY_RUN =
  "true";