FROM node:22-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

USER node

ENV REALTIME_PORT=3001

EXPOSE 3001

CMD ["npm", "start"]