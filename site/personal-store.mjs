// The site and the demo app share one address, so the site keeps its own copies. This has to run
// before the shared parts read what is saved.
globalThis.MR_STORE = 'site.';
