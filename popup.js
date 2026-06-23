function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function countLetter(word, letter) {
  return [...word].filter(char => char === letter).length;
}

function wordMatchesConstraints(word, constraints) {
  const normalizedWord = normalizeText(word);

  if (normalizedWord.length !== constraints.wordLength) {
    return false;
  }

  const pattern = constraints.knownPattern;

  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] !== "." && normalizedWord[i] !== pattern[i]) {
      return false;
    }
  }

  for (let i = 0; i < constraints.presentNotAt.length; i++) {
    const forbiddenAtPosition = constraints.presentNotAt[i] || [];

    if (forbiddenAtPosition.includes(normalizedWord[i])) {
      return false;
    }
  }

  for (const letter of constraints.includedLetters) {
    if (!normalizedWord.includes(letter)) {
      return false;
    }
  }

  for (const letter of constraints.excludedLetters) {
    if (normalizedWord.includes(letter)) {
      return false;
    }
  }

  for (const [letter, minCount] of Object.entries(constraints.minCounts || {})) {
    if (countLetter(normalizedWord, letter) < minCount) {
      return false;
    }
  }

  return true;
}

function scoreWord(word, constraints) {
  const normalizedWord = normalizeText(word);
  const uniqueLetters = new Set(normalizedWord);

  let score = uniqueLetters.size * 3;

  for (const letter of constraints.includedLetters) {
    if (normalizedWord.includes(letter)) {
      score += 8;
    }
  }

  for (let i = 0; i < constraints.knownPattern.length; i++) {
    if (constraints.knownPattern[i] !== "." && normalizedWord[i] === constraints.knownPattern[i]) {
      score += 12;
    }
  }

  return score;
}

function solveFromConstraints(constraints) {
  return WORDS
    .map(normalizeText)
    .filter(word => wordMatchesConstraints(word, constraints))
    .map(word => ({
      word,
      score: scoreWord(word, constraints)
    }))
    .sort((a, b) => b.score - a.score || a.word.localeCompare(b.word))
    .slice(0, 30);
}

function renderConstraints(scanResult) {
  const output = document.getElementById("constraintsOutput");

  if (!scanResult.constraints) {
    output.textContent = "Aucune contrainte détectée.";
    return;
  }

  output.textContent = JSON.stringify(scanResult.constraints, null, 2);
}

function renderResults(results) {
  const list = document.getElementById("results");
  list.innerHTML = "";

  if (!results || results.length === 0) {
    const li = document.createElement("li");
    li.textContent = "Aucun mot trouvé.";
    list.appendChild(li);
    return;
  }

  for (const result of results) {
    const li = document.createElement("li");
    li.textContent = `${result.word} — score ${result.score}`;
    list.appendChild(li);
  }
}

function setStatus(message) {
  document.getElementById("statusBox").textContent = message;
}

async function scanCurrentTab() {
  setStatus("Scan en cours...");

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!tab?.id) {
    setStatus("Impossible de trouver l’onglet actif.");
    return;
  }

  if (!tab.url || !tab.url.includes("tusmo.xyz")) {
    setStatus("Ouvre d’abord une page Tusmo, puis relance le scan.");
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "GET_TUSMO_GRID" }, response => {
    if (chrome.runtime.lastError) {
      setStatus("Content script non chargé. Recharge la page Tusmo puis réessaie.");
      return;
    }

    if (!response) {
      setStatus("Aucune réponse de la page Tusmo.");
      return;
    }

    renderConstraints(response);

    if (!response.constraints) {
      setStatus(`Scan terminé, mais aucune grille exploitable. Cases candidates trouvées : ${response.cellsFound}.`);
      renderResults([]);
      return;
    }

    const results = solveFromConstraints(response.constraints);

    setStatus(
      `Scan OK : ${response.cellsFound} cases trouvées, ${response.rows.length} lignes détectées, ${results.length} suggestions.`
    );

    renderResults(results);
  });
}

document.getElementById("scanBtn").addEventListener("click", scanCurrentTab);