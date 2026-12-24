# Material Radicle host: a real Radicle node, radicle-httpd and the Material Radicle web app.
FROM node:22-trixie-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY ui/package.json ui/
COPY server/package.json server/
COPY desktop/package.json desktop/
COPY deployer/package.json deployer/
RUN npm ci --no-audit --no-fund --ignore-scripts -w ui -w server
COPY ui ui
COPY docs docs
COPY server server
RUN npm run build -w ui

FROM debian:trixie-slim AS radicle
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl xz-utils && rm -rf /var/lib/apt/lists/*
COPY docker/fetch-radicle.sh /fetch-radicle.sh
RUN sh /fetch-radicle.sh /opt/radicle/bin

# Radicle CI: radicle-ci-broker and the native adapter. Its own stage, so the slow part is cached
# while only the app changes. fetch-ci.sh says whether it used release binaries or built them.
FROM debian:trixie-slim AS ci
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl xz-utils && rm -rf /var/lib/apt/lists/*
COPY docker/fetch-ci.sh /fetch-ci.sh
RUN sh /fetch-ci.sh /opt/ci/bin

# Radicle 1.11 needs Git 2.47 or later. Debian 13 (trixie) has it; Debian 12 does not.
FROM node:22-trixie-slim
# The headless Java runtime runs the game servers made on the Minecraft servers page.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git openssh-client tini bash openjdk-25-jre-headless && rm -rf /var/lib/apt/lists/*
COPY --from=radicle /opt/radicle/bin/ /usr/local/bin/
COPY --from=ci /opt/ci/bin/ /usr/local/bin/
COPY --from=build /src/ui/dist /app/ui
COPY server/src /app/server/src
COPY docker/entrypoint.sh /entrypoint.sh
ENV RAD_HOME=/radicle PORT=8080 HOST=0.0.0.0
VOLUME /radicle
EXPOSE 8080 8776 25565
# The node is asked directly, so the check still works when the owner requires sign-in to read.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "Promise.all(['http://127.0.0.1:8081/api/v1/node','http://127.0.0.1:8080/healthz'].map(u=>fetch(u).then(r=>{if(!r.ok)throw r.status;return r.json()}))).then(([n])=>process.exit(n.state==='stopped'?1:0),()=>process.exit(1))"
ENTRYPOINT ["tini", "--", "sh", "/entrypoint.sh"]
LABEL org.opencontainers.image.source=https://github.com/Ding-Ding-Projects/material-radicle \
      org.opencontainers.image.description="Material Radicle: a real Radicle node with radicle-httpd, Radicle CI and a Material Design 3 web app" \
      org.opencontainers.image.licenses=MIT
