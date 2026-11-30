FROM node:20-slim
WORKDIR /app/backend
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib ./lib
COPY catalog-service/src ./catalog-service/src
EXPOSE 4002
CMD ["node", "catalog-service/src/server.js"]
