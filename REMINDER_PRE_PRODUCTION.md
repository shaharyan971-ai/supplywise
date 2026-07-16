# Reminder: Before Production Checklist

**Pick and configure these after complete execution:**

## Deployment Dependencies
- [ ] Vercel/Railway deployment configuration
- [ ] Environment variables in production (Clerk, DB, Redis, Fynd, Amazon)
- [ ] Database migrations applied to production
- [ ] Redis instance (Upstash or similar) for production

## Pre-Production Dependencies
- [ ] **Clerk**: Production keys (pk_live_, sk_live_), webhook secrets
- [ ] **Database**: Production PostgreSQL (Supabase, Neon, Railway)
- [ ] **Sentry**: Error monitoring DSN
- [ ] **Rate limiting**: Redis-backed for API endpoints
- [ ] **Secrets**: Rotate any placeholder/test keys
- [ ] **CI/CD**: Add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY as repo secrets
