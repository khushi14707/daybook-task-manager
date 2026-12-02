// Lightweight in-memory sliding-window rate limiter & security headers middleware

const buckets = new Map();

// Periodically prune expired buckets to avoid memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
}, 60 * 1000).unref();

exports.createRateLimiter = ({ windowMs = 60000, max = 120, message = "Too many requests, please slow down." } = {}) => {
  return (req, res, next) => {
    const key = `${req.ip || "local"}:${req.baseUrl || "global"}`;
    const now = Date.now();
    let entry = buckets.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 1, resetAt: now + windowMs };
      buckets.set(key, entry);
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({ message });
    }
    return next();
  };
};

exports.securityHeaders = (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
};
