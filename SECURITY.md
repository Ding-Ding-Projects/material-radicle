# Security

Please report a security problem privately through GitHub's "Report a vulnerability" button on this repository's Security tab, not in a public issue.

Include what you found, how to reproduce it and which part it affects (web app, host server, desktop app, deploy app, Docker image or appliance). You will get an answer as soon as someone can look at it.

The host server only runs an allow-listed set of `rad` and `git` commands with argument lists, never through a shell. Passwords are stored only as scrypt hashes. Reports about any way around these are especially welcome.
