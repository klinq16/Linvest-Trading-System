FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-noto-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY *.mjs ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8101 CHROME_PATH=/usr/bin/chromium CHROME_NO_SANDBOX=1
USER node
EXPOSE 8101
CMD ["node", "server.mjs"]
