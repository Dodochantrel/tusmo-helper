let lexiqueCache = null;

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

  for (const item of correctPositions || []) {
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

    if (knownLetters.has(letter)) {
      continue;
    }

    if (normalizedWord.includes(letter)) {
      return false;
    }
  }

  return true;
}

function scoreWord(word) {
  const commonLetters = "esaitnrulodcmpvqfbghjxyzkw";
  const uniqueLetters = [...new Set(word)];

  return uniqueLetters.reduce((score, letter) => {
    const index = commonLetters.indexOf(letter);

    if (index === -1) {
      return score;
    }

    return score + (commonLetters.length - index);
  }, 0);
}

function getCacheKey(length) {
  return `api_words_fr_length_${length}`;
}

async function getCachedWords(length) {
  const cacheKey = getCacheKey(length);

  return new Promise(resolve => {
    chrome.storage.local.get([cacheKey], result => {
      const cache = result[cacheKey];

      if (!cache) {
        resolve(null);
        return;
      }

      const oneDay = 24 * 60 * 60 * 1000;
      const isExpired = Date.now() - cache.createdAt > oneDay;

      if (isExpired) {
        resolve(null);
        return;
      }

      resolve(cache.words);
    });
  });
}

async function saveCachedWords(length, words) {
  const cacheKey = getCacheKey(length);

  return new Promise(resolve => {
    chrome.storage.local.set({
      [cacheKey]: {
        createdAt: Date.now(),
        words
      }
    }, resolve);
  });
}

async function getWords(length) {

  if (!lexiqueCache) {

    const response = await fetch(
      chrome.runtime.getURL("Lexique383.tsv")
    );

    if (!response.ok) {
      throw new Error("Impossible de charger Lexique383.");
    }

    const text = await response.text();

    lexiqueCache = [...new Set(

      text
        .split("\n")
        .slice(1)
        .map(line => line.split("\t")[0])
        .map(normalizeText)
        .filter(word => /^[a-z]+$/.test(word))
    )];
  }

  return lexiqueCache.filter(
    word => word.length === length
  );

}

async function findPossibleWords(response) {
  const words = await getWords(response.columnCount);

  return words
    .filter(word => wordMatchesConstraints(word, response))
    .sort((a, b) => scoreWord(b) - scoreWord(a) || a.localeCompare(b));
}

function formatPossibleWords(possibleWords) {
  if (!possibleWords || possibleWords.length === 0) {
    return "Aucun mot possible trouvé.";
  }

  return possibleWords
    .slice(0, 50)
    .join(", ");
}

function setCurrentWord(word) {
  const container = document.getElementById("currentWord");

  container.innerHTML = "";

  word.split(" ").forEach(letter => {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.textContent = letter;

    container.appendChild(cell);
  });
}

function setPossibleWords(words) {
  const container = document.getElementById("possibleWords");

  container.innerHTML = "";

  if (!words.length) {
    container.innerHTML = "<p>Aucun mot trouvé.</p>";
    return;
  }

  words.slice(0, 10).forEach(word => {
    const item = document.createElement("div");

    item.className = "possibleWord";
    item.textContent = word.toUpperCase();
    item.dataset.word = word;

    item.addEventListener("click", (e) => {
      sendWordToTusmo(e.currentTarget.dataset.word);
    });

    container.appendChild(item);
  });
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

  chrome.tabs.sendMessage(tab.id, { type: "GET_MOTUS_GRID_INFO" }, async response => {
    if (chrome.runtime.lastError) {
      setResult("Impossible de scanner la page. Recharge Tusmo puis réessaie.");
      return;
    }

    if (!response || response.columnCount === null) {
      setResult("Nombre de lettres introuvable.");
      return;
    }

    try {
      const progressWord = formatProgressWord(
        response.columnCount,
        response.correctPositions
      );
      setCurrentWord(progressWord);

      const disabledLetters = formatDisabledLetters(response.disabledLetters);
      const correctPositions = formatCorrectPositions(response.correctPositions);
      const misplacedLetters = formatMisplacedLetters(response.misplacedPositions);

      setResult([
        `Lettres absentes : ${disabledLetters}`,
        `Positions validées : ${correctPositions}`,
        `Lettres mal placées : ${misplacedLetters}`,
        "",
        "Appel API en cours..."
      ].join("\n"));

      const possibleWords = await findPossibleWords(response);
      setPossibleWords(possibleWords);

      const resultText = [
        `Lettres absentes : ${disabledLetters}`,
        `Positions validées : ${correctPositions}`,
        `Lettres mal placées : ${misplacedLetters}`,
        "",
        `Nombre de mots possibles : ${possibleWords.length}`
      ].join("\n");

      setResult(resultText);
    } catch (error) {
      setResult(`Erreur : ${error.message}`);
    }
  });
}

document.getElementById("scanBtn").addEventListener("click", scanCurrentTab);

function sendWordToTusmo(word) {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    chrome.tabs.sendMessage(tab.id, {
      type: "TYPE_WORD",
      word
    });
  });
}