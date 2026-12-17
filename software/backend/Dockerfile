FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./

# Install ALL deps including devDeps (need typescript to build)
RUN npm ci

# Copy source
COPY . .

# Compile TypeScript → JavaScript
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy only prod dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy compiled JS from builder
COPY --from=builder --chown=nodejs:nodejs /app/dist ./dist

USER nodejs

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health/live', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Run compiled JS
CMD ["node", "dist/server.js"]