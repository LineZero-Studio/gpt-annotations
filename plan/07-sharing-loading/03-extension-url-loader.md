# Extension URL Loader

## Sequence

- Epic: 07-sharing-loading
- Order: 3
- Depends on: Share Session Flow, Load Session API

## Goal

Open a shared session via an extension URL containing a session slug, and via manual session ID input in the side panel.

## Scope

- Extension load page that parses the slug from the URL and fetches the snapshot.
- Manual input field in the side panel for pasting a session ID.
- After load, branch to live-pin or read-only render based on whether the current page matches the snapshot's ChatGPT conversation ID.
- Persist a short-lived pending-load record in `chrome.storage.local` if any tab change is needed.

## Acceptance Criteria

- Opening an extension URL containing a known slug renders the session.
- Manual session ID load renders the session.
- A loaded shared session is read-only until a fork-triggering action.
- Pending-load record survives a tab change and is consumed exactly once.
