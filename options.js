const STORAGE_KEY = window.MyPrMergeGuard.storageKey;

function normalizeUsername(value) {
  return (value || "").trim().replace(/^@/, "");
}

function loadUsername() {
  chrome.storage.sync.get({ [STORAGE_KEY]: "" }, (result) => {
    document.getElementById("github-username").value = result[STORAGE_KEY];
  });
}

function saveUsername(event) {
  event.preventDefault();

  const input = document.getElementById("github-username");
  const status = document.getElementById("status");
  const username = normalizeUsername(input.value);

  chrome.storage.sync.set({ [STORAGE_KEY]: username }, () => {
    status.textContent = username
      ? `Saved @${username}.`
      : "Cleared username. Merge Guard is paused until you set it again.";
  });
}

document.getElementById("settings-form").addEventListener("submit", saveUsername);
loadUsername();
