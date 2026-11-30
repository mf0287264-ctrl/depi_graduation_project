FROM node:20-slim
WORKDIR /app/backend
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib ./lib
COPY user-service/src ./user-service/src
EXPOSE 4001
CMD ["node", "user-service/src/server.js"]
