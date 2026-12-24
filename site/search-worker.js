// Runs one regular expression over the texts it is given. The page ends this worker if it is slow.
onmessage = (e) => {
  const { pattern, flags, texts } = e.data;
  let re;
  try { re = new RegExp(pattern, flags); }
  catch { postMessage({ error: 'This pattern is not finished yet.' }); return; }
  postMessage({ hits: texts.map((t) => re.test(t)) });
};
