// A small stand-in for the canvas runtime, only for local pictures. It fills {{ holes }}, runs
// sc-if and sc-for, binds events and re-renders on setState. The canvas serves its own support.js.
(() => {
  class DCLogic {
    constructor(props) { this.props = props; }
    setState(patch) { this.state = { ...this.state, ...(typeof patch === 'function' ? patch(this.state) : patch) }; this.forceUpdate(); }
    forceUpdate() { this.__draw(); }
  }
  window.DCLogic = DCLogic;
  const problems = (window.__problems = []);
  const get = (path, scope) => {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    let x = scope;
    for (const k of path.split('.')) { if (x == null || !(k in Object(x))) { problems.push(`no value for ${path}`); return undefined; } x = x[k]; }
    return x;
  };
  const HOLE = /\{\{([^}]+)\}\}/g;
  function build(node, scope, out) {
    if (node.nodeType === 3) { out.append(document.createTextNode(node.data.replace(HOLE, (_, q) => String(get(q, scope) ?? '')))); return; }
    if (node.nodeType !== 1) return;
    const tag = node.localName;
    const raw = (a) => { const m = /^\{\{([^}]+)\}\}$/.exec(node.getAttribute(a) ?? ''); return m ? get(m[1], scope) : node.getAttribute(a); };
    if (tag === 'sc-if') { if (raw('value')) node.childNodes.forEach((c) => build(c, scope, out)); return; }
    if (tag === 'sc-for') { (raw('list') ?? []).forEach((it, i) => { const s = { ...scope, [node.getAttribute('as')]: it, $index: i }; node.childNodes.forEach((c) => build(c, s, out)); }); return; }
    const el = document.createElementNS(node.namespaceURI, tag);
    for (const a of node.attributes) {
      const whole = /^\{\{([^}]+)\}\}$/.exec(a.value);
      if (!whole) { el.setAttribute(a.name, a.value.replace(HOLE, (_, q) => String(get(q, scope) ?? ''))); continue; }
      const val = get(whole[1], scope);
      if (a.name === 'ref') { el.__ref = val; continue; }
      if (a.name.startsWith('on')) { (el.__on ??= {})[a.name.slice(2)] = val; continue; }
      if (['disabled', 'open', 'checked'].includes(a.name)) { if (val) el.setAttribute(a.name, ''); el.__checked = a.name === 'checked' ? !!val : el.__checked; continue; }
      if (val != null) el.setAttribute(a.name, String(val));
      if (a.name === 'value') el.__value = String(val ?? '');
    }
    node.childNodes.forEach((c) => build(c, scope, el));
    out.append(el);
  }
  function bind(live, next) {
    live.__on = next.__on ?? {};
    if (!live.__bound) { live.__bound = true; for (const t of ['click', 'input', 'change', 'keydown', 'pointerdown', 'pointermove', 'pointerup', 'mouseenter', 'mouseleave', 'focus', 'blur']) live.addEventListener(t, (e) => live.__on[t]?.(e)); }
    if (next.__value !== undefined && live.value !== next.__value) live.value = next.__value;
    if (next.__checked !== undefined) live.checked = next.__checked;
  }
  function morph(live, next) {
    if (live.nodeType === 3) { if (live.data !== next.data) live.data = next.data; return; }
    for (const a of [...live.attributes]) if (!next.hasAttribute(a.name)) live.removeAttribute(a.name);
    for (const a of next.attributes) if (live.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value);
    bind(live, next);
    const a = [...live.childNodes], b = [...next.childNodes];
    b.forEach((n, i) => {
      const l = a[i];
      if (!l) { live.append(n); wire(n); } else if (l.nodeType !== n.nodeType || l.localName !== n.localName) { l.replaceWith(n); wire(n); } else morph(l, n);
    });
    a.slice(b.length).forEach((n) => n.remove());
  }
  const wire = (n) => { if (n.nodeType !== 1) return; bind(n, n); n.querySelectorAll('*').forEach((c) => bind(c, c)); };
  addEventListener('DOMContentLoaded', () => {
    const dc = document.querySelector('x-dc');
    const script = document.querySelector('script[data-dc-script]');
    dc.querySelector('helmet')?.childNodes.forEach((n) => { if (n.nodeType === 1) document.head.append(n.cloneNode(true)); });
    dc.querySelector('helmet')?.remove();
    const template = dc.cloneNode(true);
    dc.innerHTML = '';
    const props = {};
    for (const [k, d] of Object.entries(JSON.parse(script.dataset.props))) if (k !== '$preview') props[k] = d.default;
    const q = new URLSearchParams(location.search);
    for (const [k, x] of q) props[k] = x === 'true' ? true : x === 'false' ? false : x;
    const Component = new Function('DCLogic', `${script.textContent}\nreturn Component;`)(DCLogic);
    const c = new Component(props);
    let mounted = false;
    c.__draw = () => {
      const next = document.createElement('x-dc');
      const vals = c.renderVals();
      template.childNodes.forEach((n) => build(n, vals, next));
      if (!mounted) { dc.replaceChildren(...next.childNodes); wire(dc); } else morph(dc, next);
      dc.querySelectorAll('*').forEach((el) => { if (el.__ref) { el.__ref(el); el.__ref = null; } });
      if (mounted) c.componentDidUpdate?.();
    };
    c.__draw();
    mounted = true;
    c.componentDidMount?.();
    window.__board = c;
  });
})();
