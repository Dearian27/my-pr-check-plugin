const STORAGE_KEY = "githubUsername";
const BANNER_ID = "my-pr-merge-guard-banner";
const BUTTON_FLAG = "myPrMergeGuardStyled";
const MERGE_LABELS = [
  "merge pull request",
  "squash and merge",
  "rebase and merge",
  "confirm merge",
  "confirm squash and merge",
  "confirm rebase and merge"
];

let currentUsername = "";

function normalizeUsername(value) {
  return (value || "").trim().replace(/^@/, "").toLowerCase();
}

function readStoredUsername() {
  return new Promise((resolve) => {
    chrome.storage.sync.get({ [STORAGE_KEY]: "" }, (result) => {
      resolve(normalizeUsername(result[STORAGE_KEY]));
    });
  });
}

function getPrAuthor() {
  const selectors = [
    ".gh-header-meta .author",
    ".timeline-comment-header .author",
    "[data-testid='issue-metadata-author']",
    ".pull-discussion-timeline .author"
  ];

  for (const selector of selectors) {
    const authorNode = document.querySelector(selector);
    if (authorNode?.textContent) {
      return normalizeUsername(authorNode.textContent);
    }
  }

  return "";
}

function isMergeButton(element) {
  const text = (element.textContent || element.value || "").trim().toLowerCase();
  return MERGE_LABELS.some((label) => text.includes(label));
}

function findMergeButtons() {
  return Array.from(
    document.querySelectorAll("button, input[type='submit']")
  ).filter((element) => {
    if (element.disabled) {
      return false;
    }

    if (element.dataset.disableWith) {
      const disableText = element.dataset.disableWith.toLowerCase();
      if (MERGE_LABELS.some((label) => disableText.includes(label))) {
        return true;
      }
    }

    return isMergeButton(element);
  });
}

function ensureBanner(container, isOwnPr, prAuthor) {
  let banner = document.getElementById(BANNER_ID);

  if (!container) {
    banner?.remove();
    return;
  }

  if (!banner) {
    banner = document.createElement("div");
    banner.id = BANNER_ID;
    container.prepend(banner);
  }

  if (!currentUsername) {
    banner.className = "my-pr-merge-guard-banner my-pr-merge-guard-banner--missing";
    banner.textContent = "Set your GitHub username in the extension options to enable PR merge warnings.";
    return;
  }

  if (!prAuthor) {
    banner.className = "my-pr-merge-guard-banner my-pr-merge-guard-banner--missing";
    banner.textContent = "Merge Guard could not detect the PR author on this page.";
    return;
  }

  if (isOwnPr) {
    banner.className = "my-pr-merge-guard-banner my-pr-merge-guard-banner--safe";
    banner.textContent = `This PR is yours (@${prAuthor}).`;
    return;
  }

  banner.className = "my-pr-merge-guard-banner my-pr-merge-guard-banner--warning";
  banner.textContent = `Careful: this PR belongs to @${prAuthor}, not @${currentUsername}.`;
}

function styleButton(button, isOwnPr, prAuthor) {
  if (!button.dataset.originalLabel) {
    button.dataset.originalLabel = button.textContent?.trim() || button.value || "Merge";
  }

  button.dataset[BUTTON_FLAG] = "true";
  button.classList.add("my-pr-merge-guard-button");
  button.classList.toggle("my-pr-merge-guard-button--warning", !isOwnPr);
  button.classList.toggle("my-pr-merge-guard-button--safe", isOwnPr);

  const originalLabel = button.dataset.originalLabel;
  const label = isOwnPr
    ? `${originalLabel} (your PR)`
    : `Not your PR: ${originalLabel} (@${prAuthor})`;

  if (button.tagName === "INPUT") {
    button.value = label;
  } else {
    button.textContent = label;
  }
}

function updateUi() {
  const mergeButtons = findMergeButtons();
  if (!mergeButtons.length) {
    ensureBanner(null, false, "");
    return;
  }

  const prAuthor = getPrAuthor();
  const isOwnPr = Boolean(currentUsername) && currentUsername === prAuthor;
  const mergeContainer =
    mergeButtons[0].closest(".merge-pr, .discussion-timeline-actions, form, .Box") ||
    mergeButtons[0].parentElement;

  ensureBanner(mergeContainer, isOwnPr, prAuthor);

  for (const button of mergeButtons) {
    styleButton(button, isOwnPr, prAuthor);
  }
}

async function initialize() {
  currentUsername = await readStoredUsername();
  updateUi();

  const observer = new MutationObserver(() => {
    updateUi();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync" || !changes[STORAGE_KEY]) {
    return;
  }

  currentUsername = normalizeUsername(changes[STORAGE_KEY].newValue);
  updateUi();
});

initialize();
