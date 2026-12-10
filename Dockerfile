# Playwright image includes Chromium + system deps needed for scans.
FROM mcr.microsoft.com/playwright:v1.56.1-jammy

WORKDIR /app

ENV PORT=4010 \
    SCAN_DB_PATH=/data/scans.db \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    CHROME_NO_SANDBOX=1

# Install dependencies first (better layer cache)
COPY package.json package-lock.json* ./
COPY client/package.json client/package-lock.json ./client/
COPY server/package.json server/package-lock.json ./server/

# Client needs Vite (devDependency) to build — do NOT set NODE_ENV=production yet,
# or npm skips Vite and `npm run build` fails with "vite: not found".
RUN npm install --prefix client \
  && npm install --omit=dev --prefix server \
  # Keep browser binaries in sync with the installed Playwright package version.
  && cd server && npx playwright install chromium

# App source
COPY client ./client
COPY server ./server

# Production UI bundle (Express serves client/dist)
RUN npm run build --prefix client \
  && npm prune --omit=dev --prefix client \
  && mkdir -p /data

ENV NODE_ENV=production

COPY scripts/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 4010

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4010)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server/src/index.js"]
