# Imagen única para api y web. Se elige la app con --build-arg APP=api|web
FROM node:24-alpine AS build
RUN npm install -g pnpm@12.14.0
WORKDIR /repo
COPY . .
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN pnpm install --frozen-lockfile && pnpm -r build

FROM node:24-alpine AS runner
RUN npm install -g pnpm@12.14.0
WORKDIR /repo
ARG APP
ENV NODE_ENV=production APP=$APP
COPY --from=build /repo /repo
CMD ["sh", "-c", "pnpm --filter @smart-collections/$APP start"]
