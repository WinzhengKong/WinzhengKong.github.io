# Wenzheng Jiang — Academic Homepage

A lightweight academic homepage for Wenzheng Jiang, adapted from the layout and style of the
[`w-r-s/academic-homepage-template`](https://github.com/w-r-s/academic-homepage-template).

## Preview locally

```bash
python -m http.server 8080 --bind 127.0.0.1
```

Then visit <http://127.0.0.1:8080>.

## Content

- Biography and research interests
- News and publication filters
- Publication cards with previews from News and Research Interests
- A separate [Research Atlas](research-atlas.html) with paper search and a coauthor network
- Education and awards

Both pages are static and can be opened directly. Update profile content in `index.html`,
visual styling in `stylesheet.css`, and the portrait in `images/profile-photo.webp`.

After editing publications in `index.html`, run `python scripts/sync_atlas.py`
with Python 3.9+ and `beautifulsoup4` to refresh `assets/atlas-data.js`.
For a new paper, add a unique `paper-…` row ID, a question in both languages,
and a `TIMELINE` entry with the acceptance or release month and search keywords.
The atlas shows the newest papers first, using entry order within each month.
The network counts distinct coauthor names
from the listed papers after removing equal-contribution markers.

## Visitor counter

The footer displays the site-level visitor count provided by
[Busuanzi](https://ibruce.info/2015/04/04/busuanzi/). It loads only on
`https://winzhengkong.github.io`, not in local previews. If the production domain
changes, update the hostname check in `index.html`.

This is the provider's cumulative visitor metric, not the number of people
currently online or an exact count of distinct individuals. Visitors' browsers
send requests to the third-party service; its availability and counting rules
determine the displayed number. The counter stays hidden if no result is returned.
