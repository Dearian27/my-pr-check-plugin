# My PR Merge Guard

Chrome extension that highlights the merge button on GitHub pull requests depending on whether the PR author is you.

## What it does

- Shows a green notice when the PR belongs to your GitHub account.
- Shows a red warning and rewrites the merge button label when the PR belongs to someone else.
- Lets you set your GitHub username from the extension options page.

## Load it in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder: `/Users/dfedy/programmin/my-pr-plugin`.
5. Open the extension options and set your GitHub username.

## Notes

- The extension runs on `https://github.com/*/*/pull/*`.
- GitHub updates parts of the PR page dynamically, so the script keeps watching for UI changes and reapplies the warning state when needed.
