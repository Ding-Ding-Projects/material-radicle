# Troubleshooting

## The app says it needs a Radicle identity

The page you use has no `rad` behind it. Use the Docker host, the appliance, or add a host in the Windows app.

## "radicle-httpd did not answer"

Check the address under Settings, Connect to a node, and press Test connection.

## A repository does not show up

Your node must seed it, and reach a node that has it. Connect to a peer and sync.

## "This host already has an owner"

A host has one account. Sign in with it.

## A push or merge is refused

Read the message: the working copy may have uncommitted changes, someone else may have pushed first, or the remote is a folder the app will not push to.

## The Windows app warns about an unknown publisher

The files are not code signed. Compare the SHA-256 value on the download page before you run them.
