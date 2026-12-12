# Nudge server image. No runtime dependencies, so nothing to npm install.
FROM node:22-slim
WORKDIR /app
COPY package.json ./
COPY src ./src
ENV NODE_ENV=production
EXPOSE 8080
# Runs as root only so it can write to the Fly volume mounted at /data (mounted root-owned).
CMD ["node", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "src/index.ts"]
