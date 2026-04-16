#!/usr/bin/env python3
"""
Facebook Page Post Deleter
Deletes all posts from a Facebook Page using the Graph API.

Requirements:
  - A Page Access Token with 'pages_manage_posts' permission
  - Your Facebook Page ID

Usage:
  python delete_posts.py --token YOUR_PAGE_ACCESS_TOKEN --page-id YOUR_PAGE_ID
  python delete_posts.py  # will prompt interactively
"""

import argparse
import sys
import time
import requests

GRAPH_API_BASE = "https://graph.facebook.com/v19.0"


def fetch_posts(page_id: str, token: str) -> list[dict]:
    """Fetch all posts from the page, handling pagination."""
    posts = []
    url = f"{GRAPH_API_BASE}/{page_id}/posts"
    params = {
        "access_token": token,
        "fields": "id,message,created_time",
        "limit": 100,
    }

    while url:
        resp = requests.get(url, params=params, timeout=30)
        data = resp.json()

        if "error" in data:
            err = data["error"]
            print(f"[ERROR] {err.get('message', 'Unknown API error')}")
            print(f"        Code: {err.get('code')}  Subcode: {err.get('error_subcode')}")
            sys.exit(1)

        batch = data.get("data", [])
        posts.extend(batch)
        print(f"  Fetched {len(posts)} posts so far...", end="\r", flush=True)

        next_page = data.get("paging", {}).get("next")
        url = next_page
        params = {}  # next URL already contains all params

    print()
    return posts


def delete_post(post_id: str, token: str) -> bool:
    """Delete a single post. Returns True on success."""
    resp = requests.delete(
        f"{GRAPH_API_BASE}/{post_id}",
        params={"access_token": token},
        timeout=30,
    )
    data = resp.json()

    if isinstance(data, dict) and "error" in data:
        print(f"  [WARN] Could not delete {post_id}: {data['error'].get('message')}")
        return False

    return data is True or data == {"success": True} or resp.status_code == 200


def confirm(prompt: str) -> bool:
    answer = input(prompt + " [y/N]: ").strip().lower()
    return answer in ("y", "yes")


def main():
    parser = argparse.ArgumentParser(description="Delete all posts from a Facebook Page.")
    parser.add_argument("--token", help="Page Access Token (pages_manage_posts permission)")
    parser.add_argument("--page-id", help="Facebook Page ID or username")
    parser.add_argument("--dry-run", action="store_true", help="List posts without deleting")
    parser.add_argument("--delay", type=float, default=0.3, help="Seconds between deletions (default 0.3)")
    args = parser.parse_args()

    token = args.token or input("Page Access Token: ").strip()
    page_id = args.page_id or input("Page ID: ").strip()

    if not token or not page_id:
        print("[ERROR] Both token and page-id are required.")
        sys.exit(1)

    print(f"\nFetching posts from page '{page_id}'...")
    posts = fetch_posts(page_id, token)

    if not posts:
        print("No posts found. Nothing to delete.")
        return

    print(f"\nFound {len(posts)} post(s).")

    if args.dry_run:
        print("\n-- DRY RUN -- Posts that would be deleted:")
        for p in posts:
            msg = (p.get("message") or "")[:60].replace("\n", " ")
            print(f"  [{p['created_time'][:10]}] {p['id']}  {msg}")
        return

    if not confirm(f"\nDelete ALL {len(posts)} posts permanently?"):
        print("Aborted.")
        return

    deleted = 0
    failed = 0

    for i, post in enumerate(posts, 1):
        post_id = post["id"]
        msg = (post.get("message") or "")[:50].replace("\n", " ")
        print(f"  [{i}/{len(posts)}] Deleting {post_id}  {msg}")

        if delete_post(post_id, token):
            deleted += 1
        else:
            failed += 1

        if args.delay > 0:
            time.sleep(args.delay)

    print(f"\nDone. Deleted: {deleted}  Failed: {failed}")


if __name__ == "__main__":
    main()
