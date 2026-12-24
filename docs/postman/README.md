# Postman collection

`material-radicle.postman_collection.json` is the web API of a Material Radicle host, in Postman
collection format 2.1. The API client inside the app shows the same file, read only.

| Folder | Covers |
| --- | --- |
| This host | Health, what the host can do, and running an allow-listed action |
| Sign in | The owner account and sessions |
| Node, Repositories, Issues and patches | The read-only radicle-httpd API that the host passes on |

Set `base` to the address of your host. No password or token is stored in the file. A test in
`server/test/postman.test.mjs` fails when the host gains a route that is missing here.
