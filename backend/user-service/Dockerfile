FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib/ ./lib/
COPY user-service/src/ ./user-service/src/
COPY data/assets/ ./data/assets/
USER node
EXPOSE 4001
CMD ["node", "user-service/src/server.js"]
