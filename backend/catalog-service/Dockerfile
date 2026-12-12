FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib/ ./lib/
COPY catalog-service/src/ ./catalog-service/src/
COPY data/assets/ ./data/assets/
USER node
EXPOSE 4002
CMD ["node", "catalog-service/src/server.js"]
