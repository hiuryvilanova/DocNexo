import re
from urllib.parse import unquote

import httpx


def search_duckduckgo(query: str) -> list:
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36"
    }
    url = "https://html.duckduckgo.com/html/"
    try:
        resp = httpx.post(url, data={"q": query}, headers=headers, timeout=10.0)
        if resp.status_code != 200:
            return []

        html = resp.content.decode("utf-8", errors="replace")
        titles = []
        a_tags = re.findall(r'<a\s+([^>]*class="[^"]*result__a[^"]*"[^>]*)>(.*?)</a>', html, re.DOTALL)
        for attrs, content in a_tags:
            href_match = re.search(r'href="([^"]*)"', attrs)
            if href_match:
                titles.append((href_match.group(1), content))

        snippets = re.findall(r'<a class="result__snippet"[^>]*>(.*?)</a>', html, re.DOTALL)
        results = []
        for i in range(min(len(titles), len(snippets))):
            title_text = re.sub(r"<[^>]*>", "", titles[i][1]).strip()
            link = titles[i][0]
            snippet_text = re.sub(r"<[^>]*>", "", snippets[i]).strip()
            if "uddg=" in link:
                uddg_match = re.search(r"uddg=([^&]*)", link)
                if uddg_match:
                    link = unquote(uddg_match.group(1))
            results.append({"title": title_text, "link": link, "snippet": snippet_text})
        return results
    except Exception as e:
        print(f"Error during DuckDuckGo search: {e}")
        return []
