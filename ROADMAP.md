# Roadmap

A tick means it is on `main` and passed its checks. Anything not proved for real says so.

## App
- [x] Radicle and Git actions, proved by the live two-node test
- [x] New Settings page and modern look
- [x] New repository from the Repositories page, one-click setup in Docker and host update, tried in the packaged Windows app
- [ ] One-click setup on a computer without Docker: covered by tests with a stand-in installer only
- [ ] GitHub mode: built on `work/github-build`, not merged
- [ ] Workspace, personal and records features: partly built on `work/feat-*`
- [ ] Local tools, API client, test machines, game servers: design only
- [ ] Chinese text on every page
- [ ] Open the installed Windows app on a real desktop

## Deploy app
- [x] Docker on this computer and over SSH, VMware, VirtualBox, tested with stand-in tools
- [ ] One real deployment on each target
- [ ] USB and Raspberry Pi: on `work/deploy-flash`, not merged
- [ ] AWS container and AWS virtual machine: on `work/deploy-aws`, not merged
- [x] Independent audit of the rebuilt window (with a fake Docker engine; no real deploy, VM, SSH or keyboard-only pass)

## Host
- [x] Docker image that runs Radicle 1.11, checked by the live test
- [x] Appliance on Ubuntu 26.04 that booted with a running node in its release check

## Website
- [x] New pages, documentation, wiki content and link check
- [x] Independent audit (local build; the Cloudflare job fix has not run on GitHub yet, and the PDF pages were not inspected by eye)
