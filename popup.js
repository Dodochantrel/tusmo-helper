function setResult(message) {
  document.getElementById("scanResult").textContent = message;
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function normalizeLetter(value) {
  return normalizeText(value).charAt(0);
}

function formatProgressWord(columnCount, correctPositions) {
  const word = Array(columnCount).fill("_");

  if (!correctPositions || correctPositions.length === 0) {
    return word.join(" ");
  }

  for (const item of correctPositions) {
    if (!item.position || !item.letter) continue;

    word[item.position - 1] = item.letter.toUpperCase();
  }

  return word.join(" ");
}

function formatDisabledLetters(disabledLetters) {
  if (!disabledLetters || disabledLetters.length === 0) {
    return "Aucune lettre absente détectée.";
  }

  return disabledLetters.join(" ");
}

function formatMisplacedLetters(misplacedPositions) {
  if (!misplacedPositions || misplacedPositions.length === 0) {
    return "Aucune lettre mal placée détectée.";
  }

  return misplacedPositions
    .map(item => `${item.letter} pas en ${item.forbiddenPosition}`)
    .join(", ");
}

function formatCorrectPositions(correctPositions) {
  if (!correctPositions || correctPositions.length === 0) {
    return "Aucune position validée.";
  }

  return correctPositions
    .map(item => `${item.letter} en ${item.position}`)
    .join(", ");
}

function getKnownLetters(correctPositions, misplacedPositions) {
  const knownLetters = new Set();

  for (const item of correctPositions || []) {
    knownLetters.add(normalizeLetter(item.letter));
  }

  for (const item of misplacedPositions || []) {
    knownLetters.add(normalizeLetter(item.letter));
  }

  return knownLetters;
}

function wordMatchesConstraints(word, response) {
  const normalizedWord = normalizeText(word);

  if (normalizedWord.length !== response.columnCount) {
    return false;
  }

  for (const item of response.correctPositions || []) {
    const letter = normalizeLetter(item.letter);
    const index = item.position - 1;

    if (normalizedWord[index] !== letter) {
      return false;
    }
  }

  for (const item of response.misplacedPositions || []) {
    const letter = normalizeLetter(item.letter);
    const index = item.forbiddenPosition - 1;

    if (!normalizedWord.includes(letter)) {
      return false;
    }

    if (normalizedWord[index] === letter) {
      return false;
    }
  }

  const knownLetters = getKnownLetters(
    response.correctPositions,
    response.misplacedPositions
  );

  for (const disabledLetter of response.disabledLetters || []) {
    const letter = normalizeLetter(disabledLetter);

    // Sécurité : si une lettre est connue comme présente, on ne l'exclut pas.
    if (knownLetters.has(letter)) {
      continue;
    }

    if (normalizedWord.includes(letter)) {
      return false;
    }
  }

  return true;
}

function findPossibleWords(response) {
  if (!Array.isArray(WORDS)) {
    return [];
  }

  return WORDS
    .filter(word => wordMatchesConstraints(word, response))
    .map(word => normalizeText(word))
    .sort((a, b) => a.localeCompare(b));
}

function formatPossibleWords(possibleWords) {
  if (!possibleWords || possibleWords.length === 0) {
    return "Aucun mot possible trouvé dans la liste.";
  }

  return possibleWords
    .slice(0, 30)
    .join(", ");
}

async function scanCurrentTab() {
  setResult("Scan en cours...");

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!tab?.id) {
    setResult("Impossible de trouver l’onglet actif.");
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "GET_MOTUS_GRID_INFO" }, response => {
    if (chrome.runtime.lastError) {
      setResult("Impossible de scanner la page. Recharge Tusmo puis réessaie.");
      return;
    }

    if (!response || response.columnCount === null) {
      setResult("Nombre de lettres introuvable.");
      return;
    }

    const progressWord = formatProgressWord(
      response.columnCount,
      response.correctPositions
    );

    const disabledLetters = formatDisabledLetters(response.disabledLetters);
    const correctPositions = formatCorrectPositions(response.correctPositions);
    const misplacedLetters = formatMisplacedLetters(response.misplacedPositions);

    const possibleWords = findPossibleWords(response);
    const possibleWordsText = formatPossibleWords(possibleWords);

    const resultText = [
      progressWord,
      "",
      `Lettres absentes : ${disabledLetters}`,
      `Positions validées : ${correctPositions}`,
      `Lettres mal placées : ${misplacedLetters}`,
      "",
      `Mots possibles (${possibleWords.length}) :`,
      possibleWordsText
    ].join("\n");

    setResult(resultText);
  });
}

document.getElementById("scanBtn").addEventListener("click", scanCurrentTab);