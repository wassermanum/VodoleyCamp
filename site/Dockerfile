FROM node:24.24.0-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@10.32.1
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS migrate
COPY tsconfig.json next.config.ts ./
COPY src/ ./src/
CMD ["pnpm","exec","payload","migrate"]

FROM migrate AS build
COPY public/ ./public/
RUN PAYLOAD_SECRET=temporary-build-only DATABASE_URL=postgresql://localhost/build SITE_URL=http://localhost:3000 pnpm build

FROM base AS web
ENV NODE_ENV=production LOCAL_STORAGE_ROOT=/data
RUN mkdir -p /data/media /data/uploads && chown -R node:node /data
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.ts /app/tsconfig.json ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=8s --retries=6 CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","node_modules/next/dist/bin/next","start","--hostname","0.0.0.0"]
