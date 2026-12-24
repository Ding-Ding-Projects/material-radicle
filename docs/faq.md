# Questions and answers

## How do I start? {#start}
Open Settings, Connection, and type the address of your Radicle HTTP service, or turn on demo data to look around.
[Open connection settings](#/settings/connection)

## Why are the buttons to comment or open issues grey? {#grey-buttons}
They need a Radicle identity on the machine that runs the actions. The desktop app and the Docker host can have one. A browser pointed at a public seed can only read.
[Open the account page](#/signin)

## Why does every page say it cannot reach the node? {#no-node}
The app reads from a radicle-httpd service. Check the address in Settings, Connection. For a local node, start both `rad node start` and `radicle-httpd`.
[Open connection settings](#/settings/connection)

## A repository is missing. Where is it? {#missing-repo}
A node only shows what it seeds. Seed it with `rad seed <id>`, or use Seed on the repository page.
[Open repositories](#/repos)

## Who can see what I do here? {#privacy}
Settings, history and personal wording stay on this device. Actions such as comments are signed with your Radicle identity and travel with the repository.

## Where is my history kept, and can I undo a change? {#history}
The History page keeps up to 2,000 lines on this device. Pick a setting change and choose Put the old value back.
[Open history](#/history)

## Can the app update itself? {#updates}
The desktop app installed with Setup can. It only offers published releases and installs when you choose Restart to install. The portable app and the web app cannot replace themselves.
[Open updates](#/updates)

## Is the installer signed? {#signed}
No. Windows may ask whether you trust it. The updater checks each download against the published SHA-256, which shows the file matches the release, not who made it.

## Can I export 7z or encrypted archives? {#seven-zip}
No. The app can export many file formats and pack them in a plain ZIP. It has no 7z or encryption engine.

## Does the app send problem reports? {#problem-log}
Not unless you turn it on. The problem log starts off, and can only send to a private repository that you choose, from the desktop app.
[Open the problem log](#/problems)
