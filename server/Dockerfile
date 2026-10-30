# ============================================================
# EventOS Server — Multi-Stage Production Dockerfile
# ============================================================

FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache libc6-compat

# Install dependencies
FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Production runtime
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=5000

# Create application directory with proper ownership
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nodejs

COPY --chown=nodejs:nodejs package.json ./
COPY --from=dependencies --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --chown=nodejs:nodejs src ./src
COPY --chown=nodejs:nodejs scripts ./scripts

# Create persistent storage directory
RUN mkdir -p /app/storage && chown -R nodejs:nodejs /app/storage

USER nodejs

EXPOSE 5000

CMD ["node", "src/server.js"]

