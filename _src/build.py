"""Assemble the static site.

Pages live in _src/pages/*.html. The first line of each page is a JSON header:
  <!--{"title": "...", "desc": "...", "nav": "services", "path": "services.html"}-->
Inside pages and partials you can use:
  {{> name}}     include _src/partials/name.html
  {{icon:name}}  inline SVG icon from ICONS below
  {{testimonials}}  testimonials section from _src/data/testimonials.json (renders nothing while empty)
  {{cases}}         case-study cards from _src/data/cases/*.json (renders nothing while there are none)
Optional header keys: "css": ["hero2"], "js": ["hero2"] add css/<name>.css and js/<name>.js to that page.
Case studies: each _src/data/cases/<slug>.json becomes case-<slug>.html using _src/case.html.
Files starting with "_" are samples: never built.
Run:  python _src/build.py
"""
import json, re, pathlib, html as H

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "_src"
SITE = "https://www.syrexio.com"

ICONS = {
    "arrow": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "check": '<path d="M5 12l5 5L20 7"/>',
    "target": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    "pen": '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
    "code": '<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
    "spark": '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    "lock": '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>',
    "phone": '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    "layers": '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 12l10 5 10-5M2 17l10 5 10-5"/>',
    "cloud": '<path d="M17.5 19a4.5 4.5 0 10-1.3-8.8A6 6 0 104 14.5 4.5 4.5 0 008.5 19z"/>',
    "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    "shield": '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    "eye": '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "hand": '<path d="M7 11V6a2 2 0 014 0v5M11 10V4a2 2 0 014 0v6M15 10V6a2 2 0 014 0v8a7 7 0 01-7 7h-1a7 7 0 01-6-3.5L2.5 13a2 2 0 013.4-2L7 13"/>',
    "up": '<path d="M12 19V5M6 11l6-6 6 6"/>',
    "bolt": '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
}

def icon(name):
    return ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>')

def render(text, depth=0):
    if depth > 8:
        raise RuntimeError("include loop")
    text = re.sub(r"\{\{>\s*([\w-]+)\s*\}\}",
                  lambda m: render((SRC / "partials" / f"{m.group(1)}.html").read_text(encoding="utf-8"), depth + 1), text)
    return re.sub(r"\{\{icon:([\w-]+)\}\}", lambda m: icon(m.group(1)), text)

def esc(v):
    return H.escape(str(v), quote=True)

DATA = SRC / "data"

def load_cases():
    out = []
    for f in sorted((DATA / "cases").glob("*.json")):
        c = json.loads(f.read_text(encoding="utf-8"))
        c["slug"] = f.stem.lstrip("_")
        c["sample"] = f.stem.startswith("_")
        out.append(c)
    return out

def case_card(c):
    img = f'<img src="{esc(c["cover"])}" alt="" loading="lazy">' if c.get("cover") else '<div class="cs-ph" aria-hidden="true"></div>'
    top = c.get("results", [])[:1]
    stat = f'<div class="cs-stat"><b>{esc(top[0]["value"])}</b>{esc(top[0]["label"])}</div>' if top else ""
    return (f'<a class="card cs-card spot" href="case-{c["slug"]}.html" data-cursor="Read case">'
            f'<div class="cs-cover">{img}{stat}</div><div class="cs-body"><span class="mono">{esc(c.get("client",""))} · {esc(c.get("industry",""))}</span>'
            f'<h3>{esc(c["title"])}</h3><p>{esc(c.get("summary",""))}</p></div></a>')

def cases_section(cases):
    real = [c for c in cases if not c["sample"]]
    if not real:
        return ""
    return ('<section class="sec" id="cases" style="padding-top:0"><div class="wrap"><div class="sec-head"><div class="rv">'
            '<span class="eyebrow">Case studies</span><h2 class="h-l">Shipped, <span class="serif grad">and measured.</span></h2></div></div>'
            '<div class="grid g2 cs-grid" data-stagger>' + "".join(case_card(c) for c in real) + '</div></div></section>')

PF = json.loads((DATA / "portfolio.json").read_text(encoding="utf-8"))
PF_LABEL = {f["key"]: f["label"] for f in PF["filters"]}

def pf_card(p, i):
    concept = p["cat"] == "concept"
    host = ("concept/" + p["id"]) if concept else p["url"].split("//", 1)[1].rstrip("/")
    return (f'<a class="pf-card" href="{esc(p["url"])}" target="_blank" rel="noopener" data-cat="{p["cat"]}" data-cursor="Visit">'
            f'<div class="pf-screen"><div class="pf-bar" aria-hidden="true"><i></i><i></i><i></i><span>{esc(host)}</span></div>'
            f'<div class="pf-shot"><img src="media/work/{p["id"]}.webp" alt="{esc(p["name"])} website" width="1200" height="600" loading="lazy" decoding="async"></div></div>'
            f'<div class="pf-meta"><span class="pf-n">{i:02d}</span><h3>{esc(p["name"])}</h3>'
            f'<span class="pf-tag">{esc(p["stack"] if not concept else "Concept · " + p["stack"])}</span>'
            f'<span class="pf-go" aria-hidden="true">Visit <svg viewBox="0 0 12 12" width="11" height="11"><path d="M3 9 9 3M4 3h5v5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></span></div></a>')

def portfolio_section(limit=0):
    items = PF["items"]
    total = len(items)
    head = ('<span class="eyebrow">Portfolio</span><h2 class="h-l">Selected <span class="serif grad">work.</span></h2>'
            '<p class="lead">Live client builds across WordPress, Shopify, React and AI, plus concept redesigns of brands we admire.</p>')
    if limit:
        by_id = {p["id"]: p for p in items}
        pick = [by_id[k] for k in PF["featured"][:limit]]
        cards = "".join(pf_card(p, i + 1) for i, p in enumerate(pick))
        return (f'<section class="sec pf" id="portfolio"><div class="wrap"><div class="sec-head"><div class="rv">{head}</div>'
                f'<a class="btn btn-g rv" href="work.html#portfolio">See all {total} projects {{{{icon:arrow}}}}</a></div>'
                f'<div class="pf-grid">{cards}</div></div></section>')
    btns = [f'<button type="button" class="pf-f" data-f="all" aria-pressed="true">All<sup>{total}</sup></button>']
    for f in PF["filters"]:
        n = sum(1 for p in items if p["cat"] == f["key"])
        btns.append(f'<button type="button" class="pf-f" data-f="{f["key"]}" aria-pressed="false">{esc(f["label"])}<sup>{n}</sup></button>')
    cards = "".join(pf_card(p, i + 1) for i, p in enumerate(items))
    return (f'<section class="sec pf" id="portfolio" data-pf><div class="wrap"><div class="sec-head"><div class="rv">{head}</div>'
            f'<div class="pf-total rv" aria-live="polite"><b data-pf-count>{total}</b><span>/ {total} projects</span></div></div>'
            f'<div class="pf-filters" role="group" aria-label="Filter projects">{"".join(btns)}<i class="pf-ind" aria-hidden="true"></i></div>'
            f'<div class="pf-grid">{cards}</div>'
            f'<div class="pf-more" hidden><button type="button" class="btn btn-g" data-pf-more>Show all {total} projects</button></div>'
            '<p class="pf-note">Concept redesigns are self-initiated studies of real brands, built to show what we would do. They are not commissioned by those companies.</p>'
            '</div></section>')

def testimonials_section():
    f = DATA / "testimonials.json"
    items = json.loads(f.read_text(encoding="utf-8")).get("items", []) if f.exists() else []
    if not items:
        return ""
    drafts = [t["name"] for t in items if t.get("draft")]
    if drafts and not getattr(testimonials_section, "warned", False):
        print("WARNING: draft testimonials (replace with real client wording before launch):", ", ".join(drafts))
        testimonials_section.warned = True
    cards = []
    for t in items:
        ph = f'<img src="{esc(t["photo"])}" alt="{esc(t["name"])} logo" width="56" height="56" loading="lazy">' if t.get("photo") else f'<span class="tm-ini">{esc(t["name"][:1])}</span>'
        vid = f'<video src="{esc(t["video"])}" controls preload="none" playsinline></video>' if t.get("video") else ""
        cards.append(f'<figure class="card tm spot">{vid}<blockquote>{esc(t["quote"])}</blockquote><figcaption>{ph}<span><b>{esc(t["name"])}</b>{esc(t.get("role",""))}{", " + esc(t["company"]) if t.get("company") else ""}</span></figcaption></figure>')
    tm_next = ('<a class="card tm tm-next spot" href="contact.html#brief" data-cursor="Start">'
               '<span class="mono">Your project</span><b>Could be the next one here.</b>'
               '<span class="tm-go">Start a project {{icon:arrow}}</span></a>') if len(items) % 3 else ""
    return ('<section class="sec" id="voices" style="padding-top:0"><div class="wrap"><div class="sec-head"><div class="rv">'
            '<span class="eyebrow">Client voices</span><h2 class="h-l">In their <span class="serif grad">words.</span></h2></div></div>'
            '<div class="grid g3 tm-grid" data-stagger>' + "".join(cards) + tm_next + '</div></div></section>')

def case_body(c):
    t = (SRC / "case.html").read_text(encoding="utf-8")
    results = "".join(f'<div class="stat"><div class="lbl">{esc(r["label"])}</div><div class="val">{esc(r["value"])}</div><p>{esc(r.get("note",""))}</p></div>' for r in c.get("results", []))
    steps = "".join(f'<div class="cs-step"><span class="mono">{i+1:02d}</span><h3>{esc(s["title"])}</h3><p>{esc(s["text"])}</p></div>' for i, s in enumerate(c.get("approach", [])))
    gallery = "".join(f'<figure class="cs-shot"><img src="{esc(g["src"])}" alt="{esc(g.get("alt",""))}" loading="lazy"><figcaption>{esc(g.get("caption",""))}</figcaption></figure>' if g.get("src") else f'<figure class="cs-shot"><div class="cs-ph" aria-hidden="true"></div><figcaption>{esc(g.get("caption",""))}</figcaption></figure>' for g in c.get("gallery", []))
    stack = "".join(f'<span class="chip">{esc(x)}</span>' for x in c.get("stack", []))
    q = c.get("quote")
    quote = f'<figure class="cs-quote rv"><blockquote>{esc(q["text"])}</blockquote><figcaption><b>{esc(q["name"])}</b> {esc(q.get("role",""))}</figcaption></figure>' if q and q.get("text") else ""
    cover = f'<img src="{esc(c["cover"])}" alt="">' if c.get("cover") else '<div class="cs-ph" aria-hidden="true"></div>'
    sample = '<div class="cs-sample">Sample case study. Replace the text in _src/data/cases/_example.json with a real project, then rename the file.</div>' if c["sample"] else ""
    rep = {"title": esc(c["title"]), "client": esc(c.get("client","")), "industry": esc(c.get("industry","")), "year": esc(c.get("year","")),
           "duration": esc(c.get("duration","")), "services": esc(", ".join(c.get("services", []))), "summary": esc(c.get("summary","")),
           "challenge": esc(c.get("challenge","")), "solution": esc(c.get("solution","")), "results": results, "steps": steps,
           "nres": str(max(1, len(c.get("results", [])))), "gallery": gallery, "stack": stack, "quote": quote, "cover": cover, "sample": sample}
    for k, v in rep.items():
        t = t.replace("[[" + k + "]]", v)
    return t

LAYOUT = (SRC / "layout.html").read_text(encoding="utf-8")
CASES = load_cases()
PAGES = []
for page in sorted((SRC / "pages").glob("*.html")):
    head, body = page.read_text(encoding="utf-8").split("\n", 1)
    meta = json.loads(head.strip()[4:-3])
    meta.setdefault("path", page.name)
    PAGES.append((meta, body))
for c in CASES:
    if c["sample"]:
        continue   # sample files are kept as a starting point only, never published
    PAGES.append(({"title": f'{c["title"]} · Case study · Syrexio', "desc": c.get("summary", ""), "nav": "work",
                   "path": f'case-{c["slug"]}.html', "noindex": c["sample"]}, case_body(c)))


# ---------- SEO: structured data, robots, heading fixes ----------
import datetime
ORG_ID, SITE_ID = SITE + "/#org", SITE + "/#website"
ORG = {
    "@type": "Organization", "@id": ORG_ID, "name": "Syrexio", "url": SITE + "/",
    "logo": {"@type": "ImageObject", "url": SITE + "/media/icon-512.png", "width": 512, "height": 512},
    "image": SITE + "/media/og.jpg", "email": "hello@syrexio.com",
    "description": "Software and AI engineering studio. We design and build custom web platforms, mobile apps, SaaS and AI products, from first idea to scale.",
    "slogan": "Innovating the future, one product at a time.",
    "knowsAbout": ["Custom web development", "Web application development", "Mobile app development", "React Native",
                   "AI integration", "LLM applications", "Workflow automation", "SaaS development", "UI/UX design",
                   "Cloud architecture", "DevOps", "Technical SEO", "Website performance optimization"],
    "contactPoint": {"@type": "ContactPoint", "contactType": "sales", "email": "hello@syrexio.com",
                     "url": SITE + "/contact.html", "availableLanguage": ["English"]},
}
WEBSITE = {"@type": "WebSite", "@id": SITE_ID, "url": SITE + "/", "name": "Syrexio", "inLanguage": "en", "publisher": {"@id": ORG_ID}}
SERVICES = [
    ("Custom web development", "web", "Fast, secure, search-friendly websites and web platforms built on modern stacks."),
    ("Web and mobile app development", "apps", "Cross-platform web, iOS and Android apps, from MVP to production."),
    ("AI integration and automation", "ai", "Language models, retrieval, agents and workflow automation built in where they save real time."),
    ("SaaS product development", "saas", "Multi-tenant SaaS platforms with billing, roles and analytics."),
    ("UI/UX and product design", "design", "Research, flows and interfaces tested with real users as clickable prototypes."),
    ("Cloud, DevOps and technical consulting", "cloud", "Cloud architecture, CI/CD, monitoring and code and architecture reviews."),
]
PAGE_TYPES = {"about.html": "AboutPage", "contact.html": "ContactPage", "services.html": "CollectionPage", "work.html": "CollectionPage"}

def _txt(s):
    return H.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s))).strip()

def jsonld(meta, url, html):
    path = meta["path"]
    name = meta["title"]
    graph = [ORG, WEBSITE]
    page = {"@type": PAGE_TYPES.get(path, "WebPage"), "@id": url + "#webpage", "url": url, "name": name,
            "description": meta["desc"], "inLanguage": "en", "isPartOf": {"@id": SITE_ID}, "about": {"@id": ORG_ID},
            "primaryImageOfPage": SITE + "/media/og.jpg"}
    if path != "index.html":
        crumb = meta.get("crumb") or re.split(r"\s+[·:|]\s+", name)[0]
        graph.append({"@type": "BreadcrumbList", "@id": url + "#breadcrumb", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": crumb, "item": url}]})
        page["breadcrumb"] = {"@id": url + "#breadcrumb"}
    graph.append(page)
    faqs = re.findall(r"<details[^>]*>\s*<summary>(.*?)</summary>\s*<div class=\"ans\">(.*?)</div>\s*</details>", html, re.S)
    if faqs and path == "index.html":   # the same FAQ appears on several pages; mark it up once
        graph.append({"@type": "FAQPage", "@id": url + "#faq", "isPartOf": {"@id": url + "#webpage"}, "mainEntity": [
            {"@type": "Question", "name": _txt(q), "acceptedAnswer": {"@type": "Answer", "text": _txt(a)}} for q, a in faqs]})
    if path in ("services.html", "index.html"):
        graph.append({"@type": "OfferCatalog", "@id": SITE + "/services.html#catalog", "name": "Syrexio services",
                      "itemListElement": [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": n, "description": d,
                                           "url": f"{SITE}/services.html#{k}", "provider": {"@id": ORG_ID}}} for n, k, d in SERVICES]})
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

def promote_h1(html, needle):
    """Turn the first <h2> containing `needle` into the page's <h1> (for pages whose main heading lives in a shared partial)."""
    m = re.search(r"<h2(\b[^>]*)>((?:(?!</h2>).)*?" + re.escape(needle) + r".*?)</h2>", html, re.S)
    return html[:m.start()] + f"<h1{m.group(1)}>{m.group(2)}</h1>" + html[m.end():] if m else html

ROBOTS_INDEX = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"

import hashlib
_ver = {}
def bust(html):
    """Add ?v=<content hash> to local css/js links so browsers fetch the new file after every change."""
    def ver(m):
        rel = m.group(2)
        if rel not in _ver:
            f = ROOT / rel
            _ver[rel] = hashlib.md5(f.read_bytes()).hexdigest()[:8] if f.exists() else None
        v = _ver[rel]
        return f'{m.group(1)}="{rel}?v={v}"' if v else m.group(0)
    return re.sub(r'(href|src)="((?:css|js)/[\w./-]+\.(?:css|js))"', ver, html)

built = []
for meta, body in PAGES:
    path = meta["path"]
    html = LAYOUT
    for key in ("title", "desc"):
        html = html.replace("{{" + key + "}}", meta[key])
    html = html.replace("{{url}}", SITE + "/" + ("" if path == "index.html" else path))
    html = html.replace("{{body}}", body)
    html = html.replace("{{testimonials}}", testimonials_section()).replace("{{cases}}", cases_section(CASES))
    html = re.sub(r"\{\{portfolio(?::(\d+))?\}\}", lambda m: portfolio_section(int(m.group(1) or 0)), html)
    html = html.replace("{{head_extra}}", "".join(f'<link rel="stylesheet" href="css/{n}.css">' for n in meta.get("css", [])))
    html = html.replace("{{js_extra}}", "".join(f'<script src="js/{n}.js" defer></script>' for n in meta.get("js", [])))
    html = html.replace("{{robots}}", "noindex, follow" if meta.get("noindex") else ROBOTS_INDEX)
    html = render(html)
    if meta.get("h1"):
        html = promote_h1(html, meta["h1"])
    html = html.replace("{{jsonld}}", jsonld(meta, SITE + "/" + ("" if path == "index.html" else path), html))
    nav = meta.get("nav", "")
    if nav:
        html = html.replace(f'data-nav="{nav}"', f'data-nav="{nav}" aria-current="page"')
    html = bust(html)
    html = re.sub(r"<!--(?!\[if).*?-->\s*", "", html, flags=re.S)
    (ROOT / path).write_text(html, encoding="utf-8")
    if not meta.get("noindex"):
        src = SRC / "pages" / path
        stamp = max([src.stat().st_mtime if src.exists() else 0, (SRC / "layout.html").stat().st_mtime])
        built.append((path, datetime.date.fromtimestamp(stamp).isoformat()))
    print("built", path)

built.sort(key=lambda b: (b[0] != "index.html", b[0]))
urls = "\n".join(f"  <url><loc>{SITE}/{'' if p == 'index.html' else p}</loc><lastmod>{d}</lastmod></url>" for p, d in built)
(ROOT / "sitemap.xml").write_text(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n',
    encoding="utf-8")
print("built sitemap.xml")
