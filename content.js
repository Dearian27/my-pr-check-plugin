const STORAGE_KEY = window.MyPrMergeGuard.storageKey;
const NOTICE_ID = "my-pr-merge-guard-notice";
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
let observer;
let scheduled = false;
let lastStateKey = "";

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

function getNoticeContainer(button) {
  return (
    button.closest(".bgColor-muted.borderColor-muted") ||
    button.closest(".merge-pr") ||
    button.closest("form") ||
    button.parentElement
  );
}

function ensureNotice(container, isOwnPr, prAuthor) {
  let notice = document.getElementById(NOTICE_ID);

  if (!container) {
    notice?.remove();
    return;
  }

  if (!notice) {
    notice = document.createElement("div");
    notice.id = NOTICE_ID;
    container.append(notice);
  }

  const nextClass = !currentUsername
    ? "my-pr-merge-guard-notice my-pr-merge-guard-notice--missing"
    : !prAuthor
      ? "my-pr-merge-guard-notice my-pr-merge-guard-notice--missing"
      : isOwnPr
        ? "my-pr-merge-guard-notice my-pr-merge-guard-notice--safe"
        : "my-pr-merge-guard-notice my-pr-merge-guard-notice--warning";
  const nextText = !currentUsername
    ? "Set your GitHub username from the extension popup to enable merge warnings."
    : !prAuthor
      ? "Merge Guard could not detect the PR author on this page."
      : isOwnPr
        ? `Your PR: @${prAuthor}`
        : `Not your PR: @${prAuthor} (you are @${currentUsername})`;

  if (notice.className !== nextClass) {
    notice.className = nextClass;
  }

  if (notice.textContent !== nextText) {
    notice.textContent = nextText;
  }

  notice.dataset.ownerState = isOwnPr ? "own" : "other";
}

function styleButton(button, isOwnPr, prAuthor) {
  if (!button.dataset.originalLabel) {
    button.dataset.originalLabel = button.textContent?.trim() || button.value || "Merge";
  }

  const originalLabel = button.dataset.originalLabel;
  const label = isOwnPr
    ? `${originalLabel} (your PR)`
    : `Not your PR: ${originalLabel}${prAuthor ? ` (@${prAuthor})` : ""}`;

  button.dataset[BUTTON_FLAG] = "true";
  button.dataset.ownerState = isOwnPr ? "own" : "other";
  button.classList.add("my-pr-merge-guard-button");
  button.classList.toggle("my-pr-merge-guard-button--warning", !isOwnPr);
  button.classList.toggle("my-pr-merge-guard-button--safe", isOwnPr);

  if (button.getAttribute("title") !== label) {
    button.setAttribute("title", label);
  }

  if (button.getAttribute("aria-label") !== label) {
    button.setAttribute("aria-label", label);
  }
}

function buildStateKey(mergeButtons, isOwnPr, prAuthor) {
  const buttonSignature = mergeButtons
    .map((button) => button.dataset.originalLabel || button.textContent?.trim() || "")
    .join("|");

  return [currentUsername, prAuthor, isOwnPr ? "own" : "other", mergeButtons.length, buttonSignature].join("::");
}

function updateUi() {
  const mergeButtons = findMergeButtons();
  if (!mergeButtons.length) {
    lastStateKey = "";
    ensureNotice(null, false, "");
    return;
  }

  const prAuthor = getPrAuthor();
  const isOwnPr = Boolean(currentUsername) && currentUsername === prAuthor;
  const nextStateKey = buildStateKey(mergeButtons, isOwnPr, prAuthor);
  const noticeContainer = getNoticeContainer(mergeButtons[0]);

  if (nextStateKey === lastStateKey && document.getElementById(NOTICE_ID)) {
    return;
  }

  lastStateKey = nextStateKey;
  ensureNotice(noticeContainer, isOwnPr, prAuthor);

  for (const button of mergeButtons) {
    styleButton(button, isOwnPr, prAuthor);
  }
}

function scheduleUpdate() {
  if (scheduled) {
    return;
  }

  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;

    if (observer) {
      observer.disconnect();
    }

    try {
      updateUi();
    } finally {
      observer?.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  });
}

async function initialize() {
  currentUsername = await readStoredUsername();
  scheduleUpdate();

  observer = new MutationObserver((mutations) => {
    const hasRelevantChange = mutations.some((mutation) => {
      if (mutation.type !== "childList") {
        return false;
      }

      return [...mutation.addedNodes, ...mutation.removedNodes].some((node) => {
        if (!(node instanceof Element)) {
          return false;
        }

        if (node.id === NOTICE_ID || node.closest?.(`#${NOTICE_ID}`)) {
          return false;
        }

        return true;
      });
    });

    if (hasRelevantChange) {
      scheduleUpdate();
    }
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
  lastStateKey = "";
  scheduleUpdate();
});

initialize();
