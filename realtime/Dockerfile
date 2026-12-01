FROM node:22-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

RUN mkdir -p /app/data \
    && chown -R node:node /app/data \
    && chmod 700 /app/data

USER node

ENV REALTIME_PORT=3001

EXPOSE 3001

CMD ["npm", "start"]