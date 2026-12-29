FROM node:24-alpine AS construction
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY vite.config.ts ./
COPY serveur/src ./serveur/src
COPY interface ./interface
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
LABEL application=briefing
ENV NODE_ENV=production
WORKDIR /app
COPY --from=construction /app/package.json ./
COPY --from=construction /app/node_modules ./node_modules
COPY --from=construction /app/dist ./dist
COPY serveur/src ./serveur/src
RUN mkdir /donnees /sauvegardes && chown node:node /donnees /sauvegardes
USER node
EXPOSE 8787
CMD ["node", "serveur/src/index.ts"]
