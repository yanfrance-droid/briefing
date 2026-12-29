FROM node:24-alpine
LABEL application=briefing
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY serveur/src ./serveur/src
RUN mkdir /donnees && chown node:node /donnees
USER node
EXPOSE 8787
CMD ["node", "serveur/src/index.ts"]
