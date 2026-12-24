# 1. Build the web app
FROM node:22-alpine AS web
WORKDIR /app/resq-bite
COPY resq-bite/package*.json ./
RUN npm ci
COPY resq-bite/ ./
ARG VITE_GOOGLE_MAPS_API_KEY=""
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY
RUN npm run build

# 2. Run the API, which also serves the web app
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ ./
COPY --from=web /app/resq-bite/dist /app/resq-bite/dist
USER node
EXPOSE 5000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:${PORT:-5000}/api/health || exit 1
CMD ["sh", "-c", "node scripts/db.js setup && exec node server.js"]
