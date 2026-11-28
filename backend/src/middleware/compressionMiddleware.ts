import compression from "compression";

export const compressionMiddleware = compression({
  // Compression level: 0–9
  level: 6,

  // Compress eligible responses of at least 1 KB
  threshold: 1024,

  filter: (req, res) => {
    // Skip Razorpay webhook
    if (req.path === "/api/payments/webhook") {
      return false;
    }

    // Skip Socket.IO requests
    if (req.path.startsWith("/socket.io")) {
      return false;
    }

    // Skip server-sent events
    const contentType = String(
      res.getHeader("Content-Type") ?? "",
    );

    if (contentType.includes("text/event-stream")) {
      return false;
    }

    // Use standard compression filtering
    return compression.filter(req, res);
  },
});
