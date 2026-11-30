FROM node:20-slim
WORKDIR /app/backend
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib ./lib
COPY search-service/src ./search-service/src
EXPOSE 4003
CMD ["node", "search-service/src/server.js"]
