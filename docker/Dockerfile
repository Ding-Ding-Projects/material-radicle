# Material Radicle host: a real Radicle node, radicle-httpd and the Material Radicle web app.
FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY ui/package.json ui/
COPY server/package.json server/
COPY desktop/package.json desktop/
COPY deployer/package.json deployer/
RUN npm ci --no-audit --no-fund --ignore-scripts -w ui -w server
COPY ui ui
COPY server server
RUN npm run build -w ui

FROM debian:bookworm-slim AS radicle
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl xz-utils && rm -rf /var/lib/apt/lists/*
COPY docker/fetch-radicle.sh /fetch-radicle.sh
RUN sh /fetch-radicle.sh /opt/radicle/bin

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git openssh-client tini && rm -rf /var/lib/apt/lists/*
COPY --from=radicle /opt/radicle/bin/ /usr/local/bin/
COPY --from=build /src/ui/dist /app/ui
COPY server/src /app/server/src
COPY docker/entrypoint.sh /entrypoint.sh
ENV RAD_HOME=/radicle PORT=8080 HOST=0.0.0.0
VOLUME /radicle
EXPOSE 8080 8776
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:8080/api/v1/node').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
ENTRYPOINT ["tini", "--", "sh", "/entrypoint.sh"]
LABEL org.opencontainers.image.source=https://github.com/Ding-Ding-Projects/material-radicle \
      org.opencontainers.image.description="Material Radicle: a real Radicle node with radicle-httpd and a Material Design 3 web app" \
      org.opencontainers.image.licenses=MIT
