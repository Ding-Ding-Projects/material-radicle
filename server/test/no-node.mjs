// Import before server.mjs. Some tests need radicle-httpd to be absent, and a real host may be
// running on this computer at the default address, so point the server at a port nobody serves.
process.env.RADICLE_HTTPD = 'http://127.0.0.1:9';
