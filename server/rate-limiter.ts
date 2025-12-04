import { Request, Response, NextFunction } from "express";

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  whitelist?: string[];
}

class RateLimiter {
  private store: Map<string, RateLimitEntry> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.startCleanup();
  }

  private startCleanup() {
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      const entries = Array.from(this.store.entries());
      for (const [key, entry] of entries) {
        if (entry.resetTime < now) {
          this.store.delete(key);
        }
      }
    }, 60000);
  }

  public stop() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }

  public createMiddleware(options: RateLimiterOptions) {
    const {
      windowMs,
      maxRequests,
      message = "Too many requests, please try again later.",
      keyGenerator = (req: Request) => req.ip || "unknown",
      whitelist = [],
    } = options;

    return (req: Request, res: Response, next: NextFunction) => {
      const key = keyGenerator(req);
      
      if (whitelist.includes(key)) {
        return next();
      }

      const now = Date.now();
      let entry = this.store.get(key);

      if (!entry || entry.resetTime < now) {
        entry = {
          count: 1,
          resetTime: now + windowMs,
        };
        this.store.set(key, entry);
      } else {
        entry.count++;
      }

      const remaining = Math.max(0, maxRequests - entry.count);
      const resetTime = Math.ceil((entry.resetTime - now) / 1000);

      res.setHeader("X-RateLimit-Limit", maxRequests.toString());
      res.setHeader("X-RateLimit-Remaining", remaining.toString());
      res.setHeader("X-RateLimit-Reset", resetTime.toString());

      if (entry.count > maxRequests) {
        console.warn(`[RATE-LIMIT] Rate limit exceeded for ${key}: ${entry.count}/${maxRequests}`);
        return res.status(429).json({
          error: message,
          retryAfter: resetTime,
        });
      }

      next();
    };
  }

  public getStats() {
    return {
      activeKeys: this.store.size,
      entries: Array.from(this.store.entries()).map(([key, entry]) => ({
        key: key.substring(0, 20) + "...",
        count: entry.count,
        resetIn: Math.max(0, Math.ceil((entry.resetTime - Date.now()) / 1000)),
      })),
    };
  }
}

export const rateLimiter = new RateLimiter();

export const standardLimiter = rateLimiter.createMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 100,
  message: "Too many requests. Please wait a moment.",
});

export const strictLimiter = rateLimiter.createMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 20,
  message: "Rate limit exceeded. Please try again in a minute.",
});

export const authLimiter = rateLimiter.createMiddleware({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Too many authentication attempts. Please try again later.",
});

export const billingLimiter = rateLimiter.createMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 10,
  message: "Billing rate limit exceeded. Please wait.",
});

export const apiLimiter = rateLimiter.createMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 60,
  message: "API rate limit exceeded.",
});

export const webhookLimiter = rateLimiter.createMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 200,
  message: "Webhook rate limit exceeded.",
});

export function createCustomLimiter(options: RateLimiterOptions) {
  return rateLimiter.createMiddleware(options);
}

export default rateLimiter;
