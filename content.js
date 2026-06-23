function getDisabledKeys() {
  const disabledKeys = [...document.querySelectorAll(".key.disabled")];

  return [...new Set(
    disabledKeys
      .map(key => key.textContent.trim())
      .filter(letter => letter && letter.length === 1)
  )];
}

function isCorrectLetter(content) {
  if (!content) return false;

  return (
    content.classList.contains("r") ||
    content.classList.contains("bg-blue-primary")
  );
}

function isMisplacedLetter(content) {
  if (!content) return false;

  return content.classList.contains("y");
}

function dedupeCorrectPositions(correctPositions) {
  const map = new Map();

  for (const item of correctPositions) {
    // Une position validée ne peut contenir qu'une seule lettre.
    // Si on retrouve la même position sur plusieurs lignes, on garde une seule entrée.
    map.set(item.position, {
      letter: item.letter,
      position: item.position
    });
  }

  return [...map.values()].sort((a, b) => a.position - b.position);
}

function dedupeMisplacedPositions(misplacedPositions) {
  const map = new Map();

  for (const item of misplacedPositions) {
    // On évite les doublons du type "A pas en 2" répété plusieurs fois.
    const key = `${item.letter}-${item.forbiddenPosition}`;

    map.set(key, {
      letter: item.letter,
      forbiddenPosition: item.forbiddenPosition
    });
  }

  return [...map.values()].sort((a, b) => {
    if (a.letter !== b.letter) {
      return a.letter.localeCompare(b.letter);
    }

    return a.forbiddenPosition - b.forbiddenPosition;
  });
}

function getMotusGridInfo() {
  const grid = document.querySelector(".motus-grid");

  if (!grid) {
    return null;
  }

  const inlineStyle = grid.getAttribute("style");
  const gridTemplateColumns = grid.style.gridTemplateColumns;

  const match = gridTemplateColumns.match(/repeat\((\d+),/);

  if (!match) {
    console.log("Impossible de trouver la valeur repeat(...) dans grid-template-columns.");
    return null;
  }

  const columnCount = Number(match[1]);

  const cells = [...grid.querySelectorAll(".grid-cell")];

  const scannedCells = cells.map((cell, index) => {
    const content = cell.querySelector(".cell-content");
    const value = content ? content.textContent.trim() : "";

    const position = (index % columnCount) + 1;

    return {
      letter: value,
      position,
      isCorrect: isCorrectLetter(content),
      isMisplaced: isMisplacedLetter(content)
    };
  });

  const rawCorrectPositions = scannedCells
    .filter(item => item.letter && item.letter !== "." && item.isCorrect)
    .map(item => ({
      letter: item.letter,
      position: item.position
    }));

  const rawMisplacedPositions = scannedCells
    .filter(item => item.letter && item.letter !== "." && item.isMisplaced)
    .map(item => ({
      letter: item.letter,
      forbiddenPosition: item.position
    }));

  const correctPositions = dedupeCorrectPositions(rawCorrectPositions);
  const misplacedPositions = dedupeMisplacedPositions(rawMisplacedPositions);
  const disabledLetters = getDisabledKeys();

  return {
    inlineStyle,
    gridTemplateColumns,
    columnCount,
    correctPositions,
    misplacedPositions,
    disabledLetters
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  for (const k in window) {
    if (typeof window[k] === "object") {
      try {
        if (JSON.stringify(window[k]).includes("word")) {
          console.log("FOUND:", k);
        }
      } catch {}
    }
  }
  if (message.type === "GET_MOTUS_GRID_INFO") {
    const gridInfo = getMotusGridInfo();

    sendResponse({
      columnCount: gridInfo ? gridInfo.columnCount : null,
      correctPositions: gridInfo ? gridInfo.correctPositions : [],
      misplacedPositions: gridInfo ? gridInfo.misplacedPositions : [],
      disabledLetters: gridInfo ? gridInfo.disabledLetters : []
    });
  } else if (message.type === "TYPE_WORD") {
    const word = message.word.toLowerCase();

    let i = 0;

    const interval = setInterval(() => {
      if (i >= word.length) {
        clearInterval(interval);

        document.dispatchEvent(new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          bubbles: true
        }));

        document.dispatchEvent(new KeyboardEvent("keyup", {
          key: "Enter",
          code: "Enter",
          bubbles: true
        }));

        return;
      }

      const letter = word[i];

      document.dispatchEvent(new KeyboardEvent("keydown", {
        key: letter,
        code: "Key" + letter.toUpperCase(),
        bubbles: true
      }));

      document.dispatchEvent(new KeyboardEvent("keyup", {
        key: letter,
        code: "Key" + letter.toUpperCase(),
        bubbles: true
      }));

      window.dispatchEvent(new KeyboardEvent("keydown", {
        key: letter,
        code: "Key" + letter.toUpperCase(),
        bubbles: true
      }));

      window.dispatchEvent(new KeyboardEvent("keyup", {
        key: letter,
        code: "Key" + letter.toUpperCase(),
        bubbles: true
      }));

      i++;
    }, 120);
  }
});