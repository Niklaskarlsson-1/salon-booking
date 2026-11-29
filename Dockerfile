# Bygger klienten och kör servern, som då även levererar React-appen.
FROM node:22-alpine

# Prisma behöver OpenSSL.
RUN apk add --no-cache openssl

WORKDIR /app

# Installera beroenden först, så att Docker kan återanvända lagret när bara koden ändras.
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY server/prisma/schema.prisma server/prisma/
COPY client/package.json client/
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

# Kör nya migrationer och fyll på exempeldata innan servern startar.
CMD ["sh", "-c", "npm run db:migrate -w server && npm run db:seed -w server && npm start"]
