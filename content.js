(() => {
  function normalizeText(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function isVisible(element) {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();

    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.width > 10 &&
      rect.height > 10
    );
  }

  function getLetterFromCell(element) {
    const text = normalizeText(element.innerText || element.textContent || "");
    const match = text.match(/[a-z]/);

    return match ? match[0] : "";
  }

  function getUsefulTokens(element) {
    const tokens = [];

    tokens.push(element.className || "");
    tokens.push(element.id || "");
    tokens.push(element.getAttribute("aria-label") || "");
    tokens.push(element.getAttribute("data-state") || "");
    tokens.push(element.getAttribute("data-status") || "");
    tokens.push(element.getAttribute("data-testid") || "");

    for (const child of element.querySelectorAll("*")) {
      tokens.push(child.className || "");
      tokens.push(child.getAttribute("aria-label") || "");
      tokens.push(child.getAttribute("data-state") || "");
      tokens.push(child.getAttribute("data-status") || "");
      tokens.push(child.getAttribute("data-testid") || "");
    }

    return normalizeText(tokens.join(" "));
  }

  function parseRgb(color) {
    const match = String(color).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (!match) return null;

    return {
      r: Number(match[1]),
      g: Number(match[2]),
      b: Number(match[3])
    };
  }

  function rgbToHsl({ r, g, b }) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

      switch (max) {
        case r:
          h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
          break;
        case g:
          h = ((b - r) / d + 2) * 60;
          break;
        case b:
          h = ((r - g) / d + 4) * 60;
          break;
      }
    }

    return {
      h,
      s: s * 100,
      l: l * 100
    };
  }

  function guessStatusFromColor(element) {
    const nodes = [element, ...element.querySelectorAll("*")];

    for (const node of nodes) {
      const style = window.getComputedStyle(node);
      const colors = [
        style.backgroundColor,
        style.borderColor,
        style.color
      ];

      for (const color of colors) {
        const rgb = parseRgb(color);
        if (!rgb) continue;

        const hsl = rgbToHsl(rgb);

        // Rouge : lettre bien placée dans beaucoup de jeux type Motus/Tusmo.
        if ((hsl.h <= 20 || hsl.h >= 340) && hsl.s > 40 && hsl.l < 70) {
          return "correct";
        }

        // Jaune/orange : lettre présente mais mal placée.
        if (hsl.h >= 35 && hsl.h <= 75 && hsl.s > 35 && hsl.l < 80) {
          return "present";
        }

        // Gris sombre : lettre absente.
        if (hsl.s < 20 && hsl.l > 20 && hsl.l < 70) {
          return "absent";
        }
      }
    }

    return "unknown";
  }

  function getStatusFromCell(element) {
    const tokens = getUsefulTokens(element);

    if (
      tokens.includes("correct") ||
      tokens.includes("exact") ||
      tokens.includes("good") ||
      tokens.includes("valid") ||
      tokens.includes("bien place") ||
      tokens.includes("rouge")
    ) {
      return "correct";
    }

    if (
      tokens.includes("present") ||
      tokens.includes("misplaced") ||
      tokens.includes("mal place") ||
      tokens.includes("yellow") ||
      tokens.includes("jaune")
    ) {
      return "present";
    }

    if (
      tokens.includes("absent") ||
      tokens.includes("wrong") ||
      tokens.includes("incorrect") ||
      tokens.includes("gray") ||
      tokens.includes("grey") ||
      tokens.includes("gris")
    ) {
      return "absent";
    }

    return guessStatusFromColor(element);
  }

  function looksLikeCell(element) {
    if (!isVisible(element)) return false;

    const rect = element.getBoundingClientRect();
    const ratio = rect.width / rect.height;

    const isSquareLike = ratio > 0.55 && ratio < 1.8;
    const hasReasonableSize = rect.width >= 20 && rect.width <= 120 && rect.height >= 20 && rect.height <= 120;

    const letter = getLetterFromCell(element);
    const tokens = getUsefulTokens(element);

    const hasCellToken =
      tokens.includes("cell") ||
      tokens.includes("tile") ||
      tokens.includes("case") ||
      tokens.includes("letter") ||
      tokens.includes("grid") ||
      tokens.includes("ligne") ||
      tokens.includes("lettre");

    return isSquareLike && hasReasonableSize && (letter || hasCellToken);
  }

  function findCandidateCells() {
    const selectors = [
      "[data-state]",
      "[data-status]",
      "[data-testid*='cell' i]",
      "[data-testid*='tile' i]",
      "[aria-label*='lettre' i]",
      "[aria-label*='letter' i]",
      "[class*='cell' i]",
      "[class*='tile' i]",
      "[class*='case' i]",
      "[class*='letter' i]"
    ];

    const found = new Set();

    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        if (looksLikeCell(element)) {
          found.add(element);
        }
      }
    }

    // Fallback : on tente de repérer les cases par forme/taille même sans classe évidente.
    if (found.size < 5) {
      for (const element of document.querySelectorAll("div, button, span")) {
        if (looksLikeCell(element)) {
          found.add(element);
        }
      }
    }

    return [...found];
  }

  function groupCellsIntoRows(cells) {
    const items = cells
      .map(element => ({
        element,
        rect: element.getBoundingClientRect()
      }))
      .sort((a, b) => {
        const topDiff = a.rect.top - b.rect.top;
        if (Math.abs(topDiff) > 8) return topDiff;
        return a.rect.left - b.rect.left;
      });

    const rows = [];

    for (const item of items) {
      const existingRow = rows.find(row => {
        const rowTop = row[0].rect.top;
        return Math.abs(rowTop - item.rect.top) < Math.max(10, item.rect.height * 0.5);
      });

      if (existingRow) {
        existingRow.push(item);
      } else {
        rows.push([item]);
      }
    }

    return rows
      .map(row => row.sort((a, b) => a.rect.left - b.rect.left))
      .filter(row => row.length >= 3)
      .map(row =>
        row.map(item => {
          const letter = getLetterFromCell(item.element);
          const status = letter ? getStatusFromCell(item.element) : "empty";

          return {
            letter,
            status
          };
        })
      );
  }

  function buildConstraints(rows) {
    const usefulRows = rows.filter(row => row.some(cell => cell.letter));

    if (usefulRows.length === 0) {
      return null;
    }

    const wordLength = Math.max(...usefulRows.map(row => row.length));
    const knownPattern = Array(wordLength).fill(".");
    const includedLetters = new Set();
    const excludedLetters = new Set();
    const presentNotAt = Array.from({ length: wordLength }, () => []);
    const minCounts = {};

    for (const row of usefulRows) {
      const positiveCountsInRow = {};

      row.forEach((cell, index) => {
        const letter = cell.letter;
        if (!letter) return;

        if (cell.status === "correct" || cell.status === "present") {
          positiveCountsInRow[letter] = (positiveCountsInRow[letter] || 0) + 1;
        }

        if (cell.status === "correct") {
          knownPattern[index] = letter;
          includedLetters.add(letter);
        }

        if (cell.status === "present") {
          includedLetters.add(letter);

          if (!presentNotAt[index].includes(letter)) {
            presentNotAt[index].push(letter);
          }
        }
      });

      for (const [letter, count] of Object.entries(positiveCountsInRow)) {
        minCounts[letter] = Math.max(minCounts[letter] || 0, count);
      }
    }

    for (const row of usefulRows) {
      for (const cell of row) {
        const letter = cell.letter;
        if (!letter) continue;

        if (cell.status === "absent" && !includedLetters.has(letter)) {
          excludedLetters.add(letter);
        }
      }
    }

    return {
      wordLength,
      knownPattern: knownPattern.join(""),
      includedLetters: [...includedLetters].sort().join(""),
      excludedLetters: [...excludedLetters].sort().join(""),
      presentNotAt,
      minCounts
    };
  }

  function scanTusmoGrid() {
    const cells = findCandidateCells();
    const rows = groupCellsIntoRows(cells);
    const constraints = buildConstraints(rows);

    return {
      cellsFound: cells.length,
      rows,
      constraints
    };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "GET_TUSMO_GRID") {
      sendResponse(scanTusmoGrid());
    }

    return true;
  });
})();