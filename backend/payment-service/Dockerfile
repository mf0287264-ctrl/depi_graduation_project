FROM node:20-slim
WORKDIR /app/backend
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib ./lib
COPY payment-service/src ./payment-service/src
EXPOSE 4004
CMD ["node", "payment-service/src/server.js"]
