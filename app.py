import os
import re
import html
import time
import urllib.request
from xml.etree import ElementTree as ET
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

# Cache configuration
CACHE_TIMEOUT = 3600  # 1 hour cache
_cache = {
    'data': None,
    'last_updated': 0
}

def clean_html_to_plain_text(html_str):
    """Converts HTML code block content into clean plain text for sharing."""
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', ' ', html_str)
    # Replace multiple spaces/newlines with a single space
    text = re.sub(r'\s+', ' ', text)
    # Unescape HTML entities (e.g. &amp; -> &, &quot; -> ")
    text = html.unescape(text)
    return text.strip()

def fetch_and_parse_feed():
    """Fetches BigQuery release notes RSS feed and parses it into a structured dictionary."""
    url = 'https://docs.cloud.google.com/feeds/bigquery-release-notes.xml'
    req = urllib.request.Request(
        url, 
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}
    )
    
    with urllib.request.urlopen(req, timeout=15) as response:
        xml_data = response.read()
        
    root = ET.fromstring(xml_data)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title = entry.find('atom:title', ns)
        title_text = title.text.strip() if title is not None else ''
        
        updated = entry.find('atom:updated', ns)
        updated_text = updated.text.strip() if updated is not None else ''
        
        # Get alternate link, or default link
        link = entry.find("atom:link[@rel='alternate']", ns)
        if link is None:
            link = entry.find("atom:link", ns)
        link_href = link.attrib.get('href', '') if link is not None else ''
        
        content = entry.find('atom:content', ns)
        content_html = content.text.strip() if content is not None else ''
        
        # Parse content HTML into sub-items
        sub_items = []
        if content_html:
            # Split content_html by <h3> tags
            parts = re.split(r'<h3[^>]*>(.*?)</h3>', content_html, flags=re.DOTALL | re.IGNORECASE)
            
            if len(parts) > 1:
                # Regex split format: [text_before, heading1, text1, heading2, text2, ...]
                for i in range(1, len(parts), 2):
                    category = parts[i].strip()
                    item_html = parts[i+1].strip() if i+1 < len(parts) else ''
                    
                    plain_text = clean_html_to_plain_text(item_html)
                    
                    sub_items.append({
                        'category': category,
                        'content_html': item_html,
                        'plain_text': plain_text
                    })
            else:
                plain_text = clean_html_to_plain_text(content_html)
                sub_items.append({
                    'category': 'Update',
                    'content_html': content_html,
                    'plain_text': plain_text
                })
        
        # Generate a unique anchor ID based on title (date) to link back
        anchor_id = re.sub(r'[^a-zA-Z0-9]', '_', title_text)
        
        entries.append({
            'date': title_text,
            'updated': updated_text,
            'link': link_href,
            'anchor_id': anchor_id,
            'updates': sub_items
        })
        
    return entries

def get_release_notes(force_refresh=False):
    """Manages cached feed data or forces update."""
    now = time.time()
    is_cached = True
    
    if force_refresh or _cache['data'] is None or (now - _cache['last_updated'] > CACHE_TIMEOUT):
        try:
            data = fetch_and_parse_feed()
            _cache['data'] = data
            _cache['last_updated'] = now
            is_cached = False
        except Exception as e:
            # Fallback to cache if BQ feed is down but we have cached data
            if _cache['data'] is not None:
                return _cache['data'], True, f"Feed fetch failed: {str(e)}. Using cached data."
            raise e
            
    return _cache['data'], is_cached, None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        releases, is_cached, warning = get_release_notes(force_refresh=force_refresh)
        return jsonify({
            'success': True,
            'releases': releases,
            'is_cached': is_cached,
            'warning': warning,
            'last_updated': time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(_cache['last_updated']))
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
