#!/bin/sh
# Starts a fresh Material Radicle host with a real Radicle node on port 8080.
docker rm -f host > /dev/null 2>&1
docker run -d --name host -p 8080:8080 -e RAD_ALIAS=phone-check ghcr.io/ding-ding-projects/material-radicle:latest
for i in $(seq 1 60); do curl -fs http://127.0.0.1:8080/api/v1/node | grep -q running && exit 0; sleep 3; done
docker logs host | tail -60; exit 1
