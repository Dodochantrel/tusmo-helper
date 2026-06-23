function normalizeText(value) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function matchesKnownPattern(word, pattern) {
  if (word.length !== pattern.length) return false;

  for (let i = 0; i < pattern.length; i++) {
    const expected = pattern[i];

    if (expected !== "." && expected !== word[i]) {
      return false;
    }
  }

  return true;
}

function includesAllLetters(word, letters) {
  return [...letters].every(letter => word.includes(letter));
}

function excludesAllLetters(word, letters) {
  return [...letters].every(letter => !word.includes(letter));
}

function scoreWord(word, includedLetters) {
  let score = 0;

  const uniqueLetters = new Set(word);
  score += uniqueLetters.size * 2;

  for (const letter of includedLetters) {
    if (word.includes(letter)) {
      score += 5;
    }
  }

  return score;
}

function solve() {
  const length = Number(document.getElementById("wordLength").value);
  const patternInput = normalizeText(document.getElementById("knownPattern").value);
  const includedLetters = normalizeText(document.getElementById("includedLetters").value);
  const excludedLetters = normalizeText(document.getElementById("excludedLetters").value);

  const pattern = patternInput || ".".repeat(length);

  const results = WORDS
    .map(normalizeText)
    .filter(word => word.length === length)
    .filter(word => matchesKnownPattern(word, pattern))
    .filter(word => includesAllLetters(word, includedLetters))
    .filter(word => excludesAllLetters(word, excludedLetters))
    .map(word => ({
      word,
      score: scoreWord(word, includedLetters)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  renderResults(results);
}

function renderResults(results) {
  const list = document.getElementById("results");
  list.innerHTML = "";

  if (results.length === 0) {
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

document.getElementById("solveBtn").addEventListener("click", solve);