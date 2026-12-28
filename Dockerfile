FROM node:22-slim AS release
LABEL org.opencontainers.image.source="https://github.com/stalker-one/ConvertX-main"
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
  ffmpeg \
  imagemagick \
  tar \
  ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

RUN mkdir -p data/uploads data/output

EXPOSE 3000/tcp
ENV PORT=3000
ENV NODE_ENV=production
ENV ALLOW_UNAUTHENTICATED=true

CMD ["node", "dist/server.mjs"]
