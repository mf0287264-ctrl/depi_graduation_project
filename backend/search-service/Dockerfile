FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib/ ./lib/
COPY search-service/src/ ./search-service/src/
USER node
EXPOSE 4003
CMD ["node", "search-service/src/server.js"]
