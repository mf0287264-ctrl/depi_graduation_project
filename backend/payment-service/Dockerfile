FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib/ ./lib/
COPY payment-service/src/ ./payment-service/src/
USER node
EXPOSE 4004
CMD ["node", "payment-service/src/server.js"]
